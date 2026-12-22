-- Payment by bank transfer to the platform's own QR code, checked by a person, and a running balance for venues.
insert into private.settings values ('admin_code', replace(gen_random_uuid()::text, '-', '')) on conflict do nothing;

alter table public.orders
  add payer text check (char_length(payer) <= 80), -- name the bank shows for the sender
  add claimed_at timestamptz, -- the buyer says the transfer is made
  add rejected_at timestamptz; -- the admin looked and found no transfer
create index on public.orders (claimed_at) where claimed_at is not null and payment = 'unpaid';

-- A claimed transfer keeps its box until a person has looked at the bank account.
create or replace function private.release_expired() returns void language sql set search_path = '' as $$
  with gone as (
    update public.orders set status = 'cancelled' where status = 'awaiting_payment' and claimed_at is null and pay_by < now() - interval '2 minutes' returning box_id, qty
  ), sums as (select box_id, sum(qty)::int q from gone group by box_id)
  update public.boxes b set remaining = least(b.total, b.remaining + s.q) from sums s where b.id = s.box_id
$$;

create or replace function private.order_json(o public.orders, p_token text default '') returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', o.id, 'token', p_token, 'code', case when p_token = '' then '' else o.code end, 'status', o.status, 'payment', o.payment, 'qty', o.qty, 'amount', o.amount,
    'commission', o.commission, 'name', o.name, 'phone', o.phone, 'stars', o.stars, 'createdAt', o.created_at, 'payBy', o.pay_by, 'claim', case when o.rejected_at is not null then 'rejected' when o.claimed_at is not null and o.payment = 'unpaid' then 'checking' end, 'seen', o.seen_at is not null, 'problem', o.problem, 'problemOpen', o.problem_open,
    'delivery', case when o.delivery is not null then jsonb_build_object('state', o.delivery_state, 'fee', o.delivery_fee, 'track', o.track_url, 'address', case when p_token = '' then '' else o.delivery->>'address' end) end,
    'box', private.box_json(b)) from public.boxes b where b.id = o.box_id
$$;

create or replace function public.shop_config() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('payment', private.setting('payment_mode'), 'delivery', case when private.setting('payment_mode') = 'at_pickup' then 'off' else private.setting('delivery') end,
    'support', coalesce(private.setting('support'), ''), 'operator', coalesce(private.setting('operator'), ''),
    'qr', case when private.setting('pay_qr') is not null then jsonb_build_object('text', private.setting('pay_qr'), 'name', private.setting('pay_qr_name')) end)
$$;

-- What the platform owes a venue. ready: counted, waits for the transfer. today: handed over, counted tonight. coming: paid, not collected yet.
create function private.balance(p_venue uuid) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('ready', (select coalesce(sum(net), 0) from public.payouts where venue_id = p_venue and status = 'pending'),
    'today', coalesce(sum(o.amount - o.commission) filter (where o.status = 'picked_up' and o.payout_id is null and not o.problem_open), 0),
    'coming', coalesce(sum(o.amount - o.commission) filter (where o.status = 'reserved'), 0))
  from public.orders o join public.boxes b on b.id = o.box_id where b.venue_id = p_venue and o.payment = 'paid'
$$;

-- Buyer: "I have paid". Accepted for a day after the hold ran out too, so that money sent late is found and returned.
create function public.claim_paid(p_token text, p_payer text) returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  if char_length(trim(coalesce(p_payer, ''))) not between 2 and 80 then raise exception 'bad_input'; end if;
  if private.setting('payment_mode') <> 'qr' then raise exception 'forbidden'; end if;
  perform private.throttle('claim', 30, interval '1 hour');
  select * into o from public.orders where token_hash = private.hash(p_token) for update;
  if not found or o.payment <> 'unpaid' or o.pay_by is null or o.status not in ('awaiting_payment', 'cancelled') or o.rejected_at is not null or o.created_at < now() - interval '1 day' then raise exception 'expired'; end if;
  if o.claimed_at is not null then return; end if;
  update public.orders set payer = trim(p_payer), claimed_at = now() where id = o.id;
  begin
    perform private.telegram(private.setting('admin_chat')::bigint, '💰 ' || trim(p_payer) || ', ' || (o.amount + o.delivery_fee) || ' сом. Проверьте перевод и подтвердите в админке.');
  exception when others then raise warning 'telegram: %', sqlerrm;
  end;
end $$;

create or replace function public.cancel_order(p_token text) returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders; b public.boxes;
begin
  select * into o from public.orders where token_hash = private.hash(p_token) for update;
  if not found or o.status not in ('awaiting_payment', 'reserved') or (o.status = 'awaiting_payment' and o.claimed_at is not null) then raise exception 'too_late'; end if;
  select * into b from public.boxes where id = o.box_id for update;
  if o.status = 'reserved' and b.starts_at <= now() then raise exception 'too_late'; end if;
  update public.orders set status = 'cancelled', payment = case when payment = 'paid' then 'refund_due' else payment end where id = o.id;
  update public.boxes set remaining = least(total, remaining + o.qty) where id = b.id;
end $$;

create or replace function public.partner_state(p_token text) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare s jsonb := private.partner_base(p_token);
begin
  if s is null or s->>'role' <> 'partner' then return s; end if;
  return s || jsonb_build_object('balance', private.balance((s->'venue'->>'id')::uuid), 'due', private.due((s->'venue'->>'id')::uuid), 'payoutTo', (select payout_to from public.venues where id = (s->'venue'->>'id')::uuid));
end $$;

create or replace function public.admin_state(p_token text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare s jsonb := private.admin_base(p_token);
begin
  if s is null then return null; end if;
  return s || jsonb_build_object(
    'config', public.shop_config(),
    'checks', (select coalesce(jsonb_agg(private.order_json(o) || jsonb_build_object('payer', o.payer, 'claimedAt', o.claimed_at) order by o.claimed_at), '[]') from public.orders o where o.claimed_at is not null and o.rejected_at is null and o.payment = 'unpaid'),
    'owed', (select coalesce(sum((b->>'ready')::int + (b->>'today')::int), 0) from public.venues v, private.balance(v.id) b),
    'telegramCode', case when private.setting('telegram_bot') is not null and private.setting('admin_chat') is null then 'https://t.me/' || private.setting('telegram_bot') || '?start=' || private.setting('admin_code') end,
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

-- The admin compared the claim with the bank account.
create function public.admin_payment(p_token text, p_order uuid, p_ok boolean) returns text language plpgsql security definer set search_path = '' as $$
declare o public.orders; b public.boxes;
begin
  perform private.need_admin(p_token);
  select * into o from public.orders where id = p_order for update;
  if not found or p_ok is null or o.claimed_at is null or o.rejected_at is not null or o.payment <> 'unpaid' then raise exception 'changed'; end if;
  select * into b from public.boxes where id = o.box_id for update;
  if p_ok then
    insert into private.payments (txn, order_id, amount, extra) values ('qr-' || o.id, o.id, o.amount + o.delivery_fee, false);
    -- Checked so late that the buyer cannot collect: that is our delay, so the money goes back.
    if o.status = 'awaiting_payment' and b.ends_at > now() and (b.ends_at > now() + interval '15 minutes' or o.claimed_at > now() - interval '10 minutes') then
      update public.orders set status = 'reserved', payment = 'paid', pay_by = null where id = o.id;
      return 'paid';
    end if;
    update public.orders set status = 'cancelled', payment = 'refund_due' where id = o.id;
  else
    update public.orders set status = 'cancelled', rejected_at = now() where id = o.id;
  end if;
  if o.status = 'awaiting_payment' then update public.boxes set remaining = least(total, remaining + o.qty) where id = b.id; end if;
  return case when p_ok then 'late' else 'rejected' end;
end $$;

create function public.admin_pay_qr(p_token text, p_text text, p_name text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_admin(p_token);
  if char_length(trim(coalesce(p_text, ''))) not between 8 and 1000 or char_length(trim(coalesce(p_name, ''))) not between 2 and 80 then raise exception 'bad_input'; end if;
  perform private.put_setting('pay_qr', trim(p_text));
  perform private.put_setting('pay_qr_name', trim(p_name));
end $$;

create or replace function public.admin_config(p_token text, p_payment text, p_delivery text, p_support text, p_operator text, p_url text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_admin(p_token);
  if p_payment not in ('at_pickup', 'test', 'online', 'qr') or p_delivery not in ('off', 'test', 'on') or p_url !~ '^https?://[^/]+$' or coalesce(p_support, '') !~ '^(\+\d{10,15})?$' or char_length(coalesce(p_operator, '')) > 200 then raise exception 'bad_input'; end if;
  -- Simulated money must never buy a real box or a real courier.
  if (p_payment = 'test' and private.setting('live_at') is not null) or (p_delivery = 'on' and p_payment not in ('online', 'qr')) or (p_delivery = 'test' and p_payment <> 'test')
    or (p_payment = 'qr' and private.setting('pay_qr') is null) then raise exception 'bad_input'; end if;
  perform private.put_setting('payment_mode', p_payment);
  perform private.put_setting('delivery', p_delivery);
  perform private.put_setting('support', coalesce(p_support, ''));
  perform private.put_setting('operator', trim(coalesce(p_operator, '')));
  perform private.put_setting('app_url', p_url);
end $$;

create or replace function public.admin_go_live(p_token text, p_payment text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_admin(p_token);
  if private.setting('live_at') is not null or p_payment not in ('at_pickup', 'online', 'qr') or (p_payment = 'qr' and private.setting('pay_qr') is null) then raise exception 'forbidden'; end if;
  delete from public.orders where true;
  delete from public.payouts where true;
  delete from public.venues where is_demo;
  update public.boxes set remaining = total where true;
  update public.venues set rating_sum = 0, rating_count = 0 where true;
  perform private.put_setting('payment_mode', p_payment);
  perform private.put_setting('delivery', 'off');
  perform private.put_setting('live_at', now()::text);
end $$;

-- The admin connects a chat with a code of their own, to hear about transfers at once.
create or replace function public.telegram_link(p_code text, p_chat bigint) returns text language plpgsql security definer set search_path = '' as $$
declare r text;
begin
  if char_length(p_code) <> 32 then return null; end if;
  if p_code = private.setting('admin_code') then
    perform private.put_setting('admin_chat', p_chat::text);
    perform private.put_setting('admin_code', replace(gen_random_uuid()::text, '-', ''));
    return 'BerekeBox';
  end if;
  update public.venues set telegram_chat_id = p_chat, telegram_code = replace(gen_random_uuid()::text, '-', '') where telegram_code = p_code returning name into r;
  return r;
end $$;

revoke execute on all functions in schema private from public, anon, authenticated;
revoke execute on function public.claim_paid(text, text), public.admin_payment(text, uuid, boolean), public.admin_pay_qr(text, text, text) from public;
grant execute on function public.claim_paid(text, text), public.admin_payment(text, uuid, boolean), public.admin_pay_qr(text, text, text) to anon, authenticated;
