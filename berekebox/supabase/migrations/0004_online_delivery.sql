-- Real online payment, courier delivery, commission owed for boxes paid at the venue, and launch settings.
-- The app server proves itself with one secret (SERVER_SECRET); only its hash is stored, in private.settings 'server_hash'.
insert into private.settings values ('delivery', 'off') on conflict do nothing; -- off | test | on

alter table public.venues add payout_to text not null default '' check (char_length(payout_to) <= 200);

alter table public.orders
  add pay_id uuid not null default gen_random_uuid() unique, -- the payment provider knows the order by this id only
  add pay_url text,
  add commission_paid_at timestamptz, -- boxes paid at the venue: when the venue settled the commission
  add delivery jsonb, -- address, note, lat, lng
  add delivery_fee integer not null default 0 check (delivery_fee >= 0),
  add delivery_state text check (delivery_state in ('waiting', 'searching', 'to_venue', 'on_way', 'delivered', 'failed', 'returned')),
  add delivery_try integer not null default 0,
  add delivery_error text,
  add delivery_cost integer, -- what the courier service charged
  add claim_id text,
  add track_url text,
  add courier_at timestamptz, -- when the venue asked for a courier
  add synced_at timestamptz,
  add constraint delivery_whole check ((delivery is null) = (delivery_state is null));
create index on public.orders (synced_at) where delivery_state in ('searching', 'to_venue', 'on_way');

create table private.payments (
  txn text primary key,
  order_id uuid not null references public.orders on delete cascade,
  amount integer not null,
  extra boolean not null, -- paid twice or the wrong sum: must be returned by hand
  returned_at timestamptz,
  created_at timestamptz not null default now()
);
create index on private.payments (order_id);
create table private.quotes (
  id uuid primary key default gen_random_uuid(),
  box_id uuid not null references public.boxes on delete cascade,
  delivery jsonb not null,
  fee integer not null check (fee > 0),
  created_at timestamptz not null default now()
);
create index on private.quotes (box_id);
alter table private.payments enable row level security;
alter table private.quotes enable row level security;

create function private.put_setting(k text, v text) returns void language sql set search_path = '' as $$
  insert into private.settings values (k, v) on conflict (key) do update set value = excluded.value
$$;
create function private.need_server(p_secret text) returns void language plpgsql stable set search_path = '' as $$
begin
  if coalesce(encode(private.hash(p_secret), 'hex') <> private.setting('server_hash'), true) then raise exception 'forbidden'; end if;
end $$;

-- A payment can be confirmed a moment after the deadline, so stock is freed two minutes later than the buyer is told.
create or replace function private.release_expired() returns void language sql set search_path = '' as $$
  with gone as (
    update public.orders set status = 'cancelled' where status = 'awaiting_payment' and pay_by < now() - interval '2 minutes' returning box_id, qty
  ), sums as (select box_id, sum(qty)::int q from gone group by box_id)
  update public.boxes b set remaining = least(b.total, b.remaining + s.q) from sums s where b.id = s.box_id
$$;

-- The venue sees that a courier comes, never the buyer's address.
create or replace function private.order_json(o public.orders, p_token text default '') returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', o.id, 'token', p_token, 'code', case when p_token = '' then '' else o.code end, 'status', o.status, 'payment', o.payment, 'qty', o.qty, 'amount', o.amount,
    'commission', o.commission, 'name', o.name, 'phone', o.phone, 'stars', o.stars, 'createdAt', o.created_at, 'payBy', o.pay_by, 'seen', o.seen_at is not null, 'problem', o.problem, 'problemOpen', o.problem_open,
    'delivery', case when o.delivery is not null then jsonb_build_object('state', o.delivery_state, 'fee', o.delivery_fee, 'track', o.track_url, 'address', case when p_token = '' then '' else o.delivery->>'address' end) end,
    'box', private.box_json(b)) from public.boxes b where b.id = o.box_id
$$;

create function public.shop_config() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('payment', private.setting('payment_mode'), 'delivery', case when private.setting('payment_mode') = 'at_pickup' then 'off' else private.setting('delivery') end,
    'support', coalesce(private.setting('support'), ''), 'operator', coalesce(private.setting('operator'), ''))
$$;

-- Buyer -----------------------------------------------------------------------------------------------------------

drop function public.reserve_box(uuid, int, text, text);
create function public.reserve_box(p_box uuid, p_qty int, p_name text, p_phone text, p_quote uuid default null) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  b public.boxes; v public.venues; o public.orders; q private.quotes;
  secret text := private.new_secret();
  prepay boolean := private.setting('payment_mode') <> 'at_pickup';
  c text;
begin
  if p_qty is null or p_qty not between 1 and 3 or char_length(trim(coalesce(p_name, ''))) not between 2 and 60 then raise exception 'bad_input'; end if;
  if coalesce(p_phone, '') !~ '^\+\d{10,15}$' then raise exception 'bad_phone'; end if;
  perform private.throttle('reserve', 20, interval '1 hour'); -- mobile carriers share one address between many people
  perform private.release_expired();
  perform pg_advisory_xact_lock(hashtextextended(p_phone, 1));
  if (select count(*) from public.orders where phone = p_phone and status in ('awaiting_payment', 'reserved')) >= 2 then raise exception 'limit'; end if;

  select * into b from public.boxes where id = p_box for update; -- buyers of the same box queue here
  if not found or b.hidden then raise exception 'sold_out'; end if;
  if b.ends_at <= now() then raise exception 'closed'; end if;
  if b.remaining < p_qty then raise exception 'sold_out'; end if;
  select * into v from public.venues where id = b.venue_id for share;
  if v.status <> 'active' then raise exception 'sold_out'; end if;
  if p_quote is not null then
    if not prepay or private.setting('delivery') = 'off' or b.ends_at < now() + interval '20 minutes' then raise exception 'no_delivery'; end if;
    delete from private.quotes where id = p_quote and box_id = b.id and created_at > now() - interval '10 minutes' returning * into q;
    if q.id is null then raise exception 'quote_expired'; end if;
  end if;
  update public.boxes set remaining = remaining - p_qty where id = b.id;

  -- One lock per venue, so two boxes cannot hand out the same code at once.
  perform pg_advisory_xact_lock(hashtextextended(v.id::text, 2));
  loop
    c := lpad(floor(random() * 10000)::int::text, 4, '0');
    exit when not exists (select 1 from public.orders x join public.boxes y on y.id = x.box_id where y.venue_id = v.id and x.code = c and x.status in ('awaiting_payment', 'reserved'));
  end loop;
  insert into public.orders (token_hash, code, box_id, qty, amount, commission, status, name, phone, pay_by, delivery, delivery_fee, delivery_state)
  values (private.hash(secret), c, b.id, p_qty, b.price * p_qty, private.commission(b.price, p_qty, coalesce(v.promo_until > now(), false)),
    case when prepay then 'awaiting_payment' else 'reserved' end, trim(p_name), p_phone, case when prepay then now() + interval '10 minutes' end,
    q.delivery, coalesce(q.fee, 0), case when q.id is not null then 'waiting' end)
  returning * into o;
  return private.order_json(o, secret);
end $$;

-- A delivered order counts as handed over once the courier has it, so "it never came" is accepted after that too.
create or replace function public.report_problem(p_token text, p_text text) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.orders o set problem = left(trim(coalesce(p_text, '')), 300), problem_open = true from public.boxes b
  where o.token_hash = private.hash(p_token) and b.id = o.box_id and o.problem is null and (o.status in ('reserved', 'no_show') or (o.status = 'picked_up' and o.delivery is not null))
    and b.starts_at <= now() and b.ends_at > now() - interval '1 day';
  if not found then raise exception 'too_late'; end if;
end $$;

-- Venue -----------------------------------------------------------------------------------------------------------

create or replace function public.partner_redeem(p_token text, p_code text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := private.staff_venue(p_token); o public.orders;
begin
  update public.orders x set status = 'picked_up', picked_up_at = now() from public.boxes b
  where b.id = x.box_id and b.venue_id = v and x.code = p_code and x.status = 'reserved' and x.delivery is null and private.day_of(b.starts_at) = private.today() returning x.* into o;
  if o.id is null then raise exception 'bad_code'; end if;
  return private.order_json(o);
end $$;

create or replace function public.partner_cancel_order(p_token text, p_order uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v uuid := private.partner_venue(p_token);
begin
  update public.orders o set status = 'cancelled', payment = case when payment = 'paid' then 'refund_due' else payment end from public.boxes b
  where o.id = p_order and b.id = o.box_id and b.venue_id = v and o.status = 'reserved' and coalesce(o.delivery_state, 'waiting') in ('waiting', 'failed');
  if not found then raise exception 'too_late'; end if;
end $$;

-- "Packed, send a courier". The app server does the rest.
create function public.partner_call_courier(p_token text, p_order uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v uuid := private.staff_venue(p_token);
begin
  update public.orders o set delivery_state = 'searching', delivery_try = delivery_try + 1, delivery_error = null, claim_id = null, track_url = null, courier_at = now(), synced_at = null from public.boxes b
  where o.id = p_order and b.id = o.box_id and b.venue_id = v and o.status = 'reserved' and o.delivery_state in ('waiting', 'failed') and b.starts_at <= now();
  if not found then raise exception 'too_late'; end if;
end $$;

create function public.partner_payout_to(p_token text, p_text text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if char_length(trim(coalesce(p_text, ''))) not between 4 and 200 then raise exception 'bad_input'; end if;
  update public.venues set payout_to = trim(p_text) where id = private.partner_venue(p_token);
end $$;

-- Commission on boxes the buyer paid for at the venue.
create function private.due(p_venue uuid) returns bigint language sql stable set search_path = '' as $$
  select coalesce(sum(o.commission), 0) from public.orders o join public.boxes b on b.id = o.box_id
  where b.venue_id = p_venue and o.status = 'picked_up' and o.payment = 'unpaid' and o.commission_paid_at is null
$$;

alter function public.partner_state(text) rename to partner_base;
alter function public.partner_base(text) set schema private;
create function public.partner_state(p_token text) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare s jsonb := private.partner_base(p_token);
begin
  if s is null or s->>'role' <> 'partner' then return s; end if;
  return s || jsonb_build_object('due', private.due((s->'venue'->>'id')::uuid), 'payoutTo', (select payout_to from public.venues where id = (s->'venue'->>'id')::uuid));
end $$;

-- App server ------------------------------------------------------------------------------------------------------

create function public.server_ping(p_secret text) returns boolean language plpgsql stable security definer set search_path = '' as $$
begin perform private.need_server(p_secret); return true; end $$;

-- What to charge for this order, or 'expired'.
create function public.server_pay_start(p_secret text, p_token text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare r jsonb;
begin
  perform private.need_server(p_secret);
  if private.setting('payment_mode') <> 'online' then raise exception 'forbidden'; end if;
  select jsonb_build_object('payId', o.pay_id, 'amount', o.amount + o.delivery_fee, 'payBy', o.pay_by, 'url', o.pay_url, 'venue', v.name) into r
  from public.orders o join public.boxes b on b.id = o.box_id join public.venues v on v.id = b.venue_id
  where o.token_hash = private.hash(p_token) and o.status = 'awaiting_payment' and o.pay_by > now() + interval '20 seconds';
  if r is null then raise exception 'expired'; end if;
  return r;
end $$;
create function public.server_pay_url(p_secret text, p_pay_id uuid, p_url text) returns void language plpgsql security definer set search_path = '' as $$
begin perform private.need_server(p_secret); update public.orders set pay_url = p_url where pay_id = p_pay_id; end $$;

-- Money arrived. Safe to call any number of times; nothing that was paid is ever dropped silently.
create function public.server_paid(p_secret text, p_pay_id uuid, p_txn text, p_amount int) returns text language plpgsql security definer set search_path = '' as $$
declare o public.orders; good boolean; r text;
begin
  perform private.need_server(p_secret);
  select * into o from public.orders where pay_id = p_pay_id for update;
  if not found then return 'unknown'; end if;
  if exists (select 1 from private.payments where txn = p_txn) then return 'repeat'; end if;
  good := p_amount = o.amount + o.delivery_fee and o.payment = 'unpaid';
  insert into private.payments (txn, order_id, amount, extra) values (p_txn, o.id, p_amount, not good);
  if not good then return 'extra'; end if;
  if o.status = 'awaiting_payment' then
    update public.orders set status = 'reserved', payment = 'paid', pay_by = null where id = o.id;
    return 'paid';
  end if;
  update public.orders set payment = 'refund_due' where id = o.id; -- too late: the box is back on sale
  return 'late';
end $$;

create function public.server_quote_start(p_secret text, p_box uuid, p_ip text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb; k bytea := private.hash(coalesce(p_ip, '') || private.setting('ip_salt'));
begin
  perform private.need_server(p_secret);
  if (select count(*) from private.hits where ip_hash = k and kind = 'quote' and at > now() - interval '1 hour') >= 60 then raise exception 'too_many'; end if;
  insert into private.hits (ip_hash, kind) values (k, 'quote');
  select jsonb_build_object('mode', private.setting('delivery'), 'lat', v.lat, 'lng', v.lng, 'address', v.address, 'city', v.city) into r from public.boxes b join public.venues v on v.id = b.venue_id
  where b.id = p_box and not b.hidden and b.remaining > 0 and v.status = 'active' and b.ends_at > now() + interval '20 minutes'
    and v.city in ('osh', 'bishkek', 'jalal-abad') and private.setting('delivery') <> 'off' and private.setting('payment_mode') <> 'at_pickup';
  if r is null then raise exception 'no_delivery'; end if;
  return r;
end $$;
create function public.server_quote_save(p_secret text, p_box uuid, p_delivery jsonb, p_fee int) returns uuid language plpgsql security definer set search_path = '' as $$
declare r uuid;
begin
  perform private.need_server(p_secret);
  delete from private.quotes where created_at < now() - interval '1 hour';
  insert into private.quotes (box_id, delivery, fee) values (p_box, p_delivery, p_fee) returning id into r;
  return r;
end $$;

-- Deliveries to look at now. Each is leased for ten seconds, so parallel calls never work on the same one.
create function public.server_deliveries(p_secret text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare r jsonb;
begin
  perform private.need_server(p_secret);
  with pick as (
    select id from public.orders where delivery_state in ('searching', 'to_venue', 'on_way') and (synced_at is null or synced_at < now() - interval '10 seconds')
    order by synced_at nulls first limit 8 for update skip locked
  ), got as (update public.orders o set synced_at = now() from pick where o.id = pick.id returning o.*)
  select coalesce(jsonb_agg(jsonb_build_object('id', g.id, 'try', g.delivery_try, 'claimId', g.claim_id, 'state', g.delivery_state, 'track', g.track_url, 'since', g.courier_at, 'mode', private.setting('delivery'), 'fee', g.delivery_fee, 'qty', g.qty, 'amount', g.amount,
    'name', g.name, 'phone', g.phone, 'to', g.delivery, 'support', coalesce(private.setting('support'), ''),
    'venue', jsonb_build_object('name', v.name, 'phone', v.phone, 'address', v.address, 'lat', v.lat, 'lng', v.lng))), '[]') into r
  from got g join public.boxes b on b.id = g.box_id join public.venues v on v.id = b.venue_id;
  return r;
end $$;

create function public.server_delivery_set(p_secret text, p_order uuid, p_try int, p_state text, p_claim text, p_track text, p_cost int, p_error text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_server(p_secret);
  update public.orders set
    delivery_state = p_state, claim_id = coalesce(p_claim, claim_id), track_url = coalesce(p_track, track_url), delivery_cost = coalesce(p_cost, delivery_cost), delivery_error = p_error,
    -- The venue has done its part once the courier holds the bag.
    status = case when status = 'reserved' and p_state in ('on_way', 'delivered', 'returned') then 'picked_up' else status end,
    picked_up_at = case when status = 'reserved' and p_state in ('on_way', 'delivered', 'returned') then now() else picked_up_at end,
    -- The bag left the venue but did not arrive: a person decides about the money.
    problem = case when status = 'picked_up' and p_state in ('failed', 'returned') then coalesce(problem, '') else problem end,
    problem_open = problem_open or (status = 'picked_up' and p_state in ('failed', 'returned')) or p_state = 'returned'
  where id = p_order and delivery_try = p_try and delivery_state in ('searching', 'to_venue', 'on_way');
end $$;

-- Admin -----------------------------------------------------------------------------------------------------------

alter function public.admin_state(text) rename to admin_base;
alter function public.admin_base(text) set schema private;
create function public.admin_state(p_token text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s jsonb := private.admin_base(p_token);
begin
  if s is null then return null; end if;
  return s || jsonb_build_object(
    'config', public.shop_config(),
    'live', private.setting('live_at') is not null,
    'demoVenues', (select count(*) from public.venues where is_demo),
    'telegram', private.setting('telegram_bot') is not null,
    'payouts', (select coalesce(jsonb_agg(private.payout_json(p) || jsonb_build_object('payoutTo', coalesce(nullif(v.payout_to, ''), v.phone)) order by p.status, p.day desc), '[]') from public.payouts p join public.venues v on v.id = p.venue_id where p.status = 'pending' or p.day > private.today() - 14),
    'dues', (select coalesce(jsonb_agg(jsonb_build_object('venueId', v.id, 'name', v.name, 'phone', v.phone, 'sum', private.due(v.id)) order by private.due(v.id) desc), '[]') from public.venues v where private.due(v.id) > 0),
    'extra', (select coalesce(jsonb_agg(jsonb_build_object('txn', p.txn, 'amount', p.amount, 'name', o.name, 'phone', o.phone) order by p.created_at), '[]') from private.payments p join public.orders o on o.id = p.order_id where p.extra and p.returned_at is null),
    -- Phone someone: a complaint, a booking the venue has not opened, a courier that did not come, or nobody called one.
    'attention', (select coalesce(jsonb_agg(private.order_json(o) order by o.problem_open desc, b.starts_at), '[]') from public.orders o join public.boxes b on b.id = o.box_id
      where o.problem_open or (o.status = 'reserved' and b.ends_at > now() and ((o.seen_at is null and b.starts_at < now() + interval '1 hour') or o.delivery_state = 'failed' or (o.delivery_state = 'waiting' and b.ends_at < now() + interval '45 minutes')))));
end $$;

create function public.admin_dues_paid(p_token text, p_venue uuid, p_sum int) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_admin(p_token);
  perform 1 from public.venues where id = p_venue for update;
  -- A box handed over since the admin looked would change the sum: make them look again.
  if private.due(p_venue) <> p_sum then raise exception 'changed'; end if;
  update public.orders o set commission_paid_at = now() from public.boxes b where b.id = o.box_id and b.venue_id = p_venue and o.status = 'picked_up' and o.payment = 'unpaid' and o.commission_paid_at is null;
end $$;
create function public.admin_extra_returned(p_token text, p_txn text) returns void language plpgsql security definer set search_path = '' as $$
begin perform private.need_admin(p_token); update private.payments set returned_at = now() where txn = p_txn and extra; end $$;

create function public.admin_config(p_token text, p_payment text, p_delivery text, p_support text, p_operator text, p_url text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_admin(p_token);
  if p_payment not in ('at_pickup', 'test', 'online') or p_delivery not in ('off', 'test', 'on') or p_url !~ '^https?://[^/]+$' or coalesce(p_support, '') !~ '^(\+\d{10,15})?$' or char_length(coalesce(p_operator, '')) > 200 then raise exception 'bad_input'; end if;
  -- Simulated money must never buy a real box or a real courier.
  if (p_payment = 'test' and private.setting('live_at') is not null) or (p_delivery = 'on' and p_payment <> 'online') or (p_delivery = 'test' and p_payment <> 'test') then raise exception 'bad_input'; end if;
  perform private.put_setting('payment_mode', p_payment);
  perform private.put_setting('delivery', p_delivery);
  perform private.put_setting('support', coalesce(p_support, ''));
  perform private.put_setting('operator', trim(coalesce(p_operator, '')));
  perform private.put_setting('app_url', p_url);
end $$;

-- Once only: removes demo venues and every test order, and starts taking real ones.
create function public.admin_go_live(p_token text, p_payment text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_admin(p_token);
  if private.setting('live_at') is not null or p_payment not in ('at_pickup', 'online') then raise exception 'forbidden'; end if;
  delete from public.orders where true;
  delete from public.payouts where true;
  delete from public.venues where is_demo;
  update public.boxes set remaining = total where true;
  update public.venues set rating_sum = 0, rating_count = 0 where true;
  perform private.put_setting('payment_mode', p_payment);
  perform private.put_setting('delivery', 'off');
  perform private.put_setting('live_at', now()::text);
end $$;

-- Jobs ------------------------------------------------------------------------------------------------------------

create or replace function private.tidy() returns void language sql set search_path = '' as $$
  select private.release_expired();
  update public.orders o set status = 'no_show' from public.boxes b where b.id = o.box_id and o.status = 'reserved' and o.delivery is null and b.ends_at < now() - interval '30 minutes';
  -- The venue never sent the delivery: not the buyer's fault.
  update public.orders o set status = 'cancelled', payment = case when payment = 'paid' then 'refund_due' else payment end from public.boxes b
  where b.id = o.box_id and o.status = 'reserved' and o.delivery_state in ('waiting', 'failed') and b.ends_at < now() - interval '30 minutes';
  delete from private.hits where at < now() - interval '1 day';
$$;

-- Wakes the app server while a courier is on the way, in case nobody has the page open.
create function private.wake_couriers() returns void language plpgsql set search_path = '' as $$
begin
  if private.setting('app_url') is not null and exists (select 1 from public.orders where delivery_state in ('searching', 'to_venue', 'on_way')) then
    perform net.http_post(url := private.setting('app_url') || '/api/delivery/sync', body := '{}'::jsonb);
  end if;
end $$;
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then perform cron.schedule('wake-couriers', '* * * * *', 'select private.wake_couriers()'); end if;
end $$;

-- Same alert as before, plus a mark for orders that need a courier.
create or replace function private.order_alert() returns trigger language plpgsql security definer set search_path = '' as $$
declare v public.venues; b public.boxes;
begin
  if new.status not in ('reserved', 'cancelled') or (tg_op = 'UPDATE' and (old.status = new.status or old.status not in ('awaiting_payment', 'reserved') or (old.status = 'awaiting_payment' and new.status = 'cancelled'))) then return new; end if;
  select * into b from public.boxes where id = new.box_id;
  select * into v from public.venues where id = b.venue_id;
  -- An alert must never break a booking.
  begin
    perform private.telegram(v.telegram_chat_id, case new.status when 'reserved' then '🟢 ' else '🔴 Отмена / Bekor / Жокко чыкты: ' end || case when new.delivery is not null then '🛵 Доставка / Yetkazish / Жеткирүү. ' else '' end || new.name || ' × ' || new.qty || E'\n'
      || to_char(b.starts_at at time zone 'Asia/Bishkek', 'HH24:MI') || '–' || to_char(b.ends_at at time zone 'Asia/Bishkek', 'HH24:MI') || ', ' || new.amount || ' сом');
  exception when others then raise warning 'telegram: %', sqlerrm;
  end;
  return new;
end $$;

-- Permissions -----------------------------------------------------------------------------------------------------

revoke execute on all functions in schema private from public, anon, authenticated;
do $$
declare f regprocedure;
begin
  foreach f in array array['public.shop_config()', 'public.reserve_box(uuid,int,text,text,uuid)', 'public.partner_call_courier(text,uuid)', 'public.partner_payout_to(text,text)', 'public.partner_state(text)',
    'public.server_ping(text)', 'public.server_pay_start(text,text)', 'public.server_pay_url(text,uuid,text)', 'public.server_paid(text,uuid,text,int)', 'public.server_quote_start(text,uuid,text)', 'public.server_quote_save(text,uuid,jsonb,int)', 'public.server_deliveries(text)', 'public.server_delivery_set(text,uuid,int,text,text,text,int,text)',
    'public.admin_state(text)', 'public.admin_dues_paid(text,uuid,int)', 'public.admin_extra_returned(text,text)', 'public.admin_config(text,text,text,text,text,text)', 'public.admin_go_live(text,text)']::regprocedure[]
  loop
    execute format('revoke execute on function %s from public', f);
    execute format('grant execute on function %s to anon, authenticated', f);
  end loop;
end $$;
