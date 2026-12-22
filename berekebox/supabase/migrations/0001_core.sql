-- BerekeBox core. Tables are closed to the API (RLS on, no policies): every read and write goes through the
-- security-definer functions at the bottom, which check the caller's secret and return exactly what a screen needs.
-- Failures are raised with a short code as the message (sold_out, limit, ...) that the app translates.

create schema if not exists private;
revoke all on schema private from public;

create table public.cities (id text primary key);
insert into public.cities values ('osh'),('bishkek'),('jalal-abad'),('karakol'),('tokmok'),('uzgen'),('kara-balta'),('balykchy'),('naryn'),('talas'),('batken'),('kyzyl-kiya');

create table public.venues (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 2 and 120),
  category text not null check (category in ('bakery','samsa','sweets','coffee','meals','grocery')),
  city text not null references public.cities,
  address text not null check (char_length(address) between 4 and 200),
  lat double precision not null check (lat between 39 and 43.5),
  lng double precision not null check (lng between 69 and 80.5),
  contact text not null check (char_length(contact) between 2 and 120),
  phone text not null check (phone ~ '^\+\d{10,15}$'),
  status text not null default 'pending' check (status in ('pending','active','blocked')),
  promo_until timestamptz,
  verified_at timestamptz, -- someone from the team visited the venue
  closed_on date,
  rating_sum integer not null default 0,
  rating_count integer not null default 0,
  telegram_code text not null default replace(gen_random_uuid()::text, '-', ''),
  telegram_chat_id bigint,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.venues (city) where status = 'active';

create table public.boxes (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues on delete cascade,
  kind text not null default 'surprise' check (kind in ('surprise','item')),
  category text not null check (category in ('bakery','samsa','sweets','coffee','meals','grocery')),
  title text not null default '' check (char_length(title) <= 60),
  best_before date,
  note text not null default '' check (char_length(note) <= 80),
  price integer not null check (price between 50 and 5000),
  value integer not null,
  total integer not null check (total between 0 and 50),
  remaining integer not null,
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  -- A surprise box is worth at least twice its price. An exact product is at least 20% off, named and dated.
  check (case kind when 'surprise' then value >= price * 2 else value * 4 >= price * 5 and char_length(title) >= 2 and best_before is not null end),
  check (best_before is null or best_before >= (ends_at at time zone 'Asia/Bishkek')::date),
  check (remaining between 0 and total),
  check (ends_at > starts_at and ends_at <= starts_at + interval '18 hours')
);
create index on public.boxes (venue_id, starts_at desc);
create index on public.boxes (ends_at);

create table public.payouts (
  id uuid primary key default gen_random_uuid(),
  venue_id uuid not null references public.venues on delete cascade,
  day date not null,
  gross integer not null,
  commission integer not null,
  net integer not null check (net = gross - commission),
  boxes integer not null,
  status text not null default 'pending' check (status in ('pending','sent')),
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.payouts (venue_id, day desc);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  token_hash bytea not null unique,
  code text not null check (code ~ '^\d{4}$'),
  box_id uuid not null references public.boxes on delete cascade,
  qty integer not null check (qty between 1 and 3),
  amount integer not null,
  commission integer not null,
  status text not null check (status in ('awaiting_payment','reserved','picked_up','cancelled','no_show')),
  payment text not null default 'unpaid' check (payment in ('unpaid','paid','refund_due','refunded')),
  name text not null check (char_length(name) between 2 and 60),
  phone text not null check (phone ~ '^\+\d{10,15}$'),
  stars smallint check (stars between 1 and 5),
  comment text not null default '' check (char_length(comment) <= 300),
  seen_at timestamptz, -- the venue's screen has shown this order
  problem text check (char_length(problem) <= 300), -- buyer says the box was not handed over
  problem_open boolean not null default false,
  payout_id uuid references public.payouts on delete set null,
  pay_by timestamptz,
  picked_up_at timestamptz,
  rated_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.orders (box_id);
create index on public.orders (phone) where status in ('awaiting_payment','reserved');
create index on public.orders (payout_id);
create index on public.orders (created_at);

-- Venue and admin sign in with a 244-bit secret link. Only its hash is stored.
create table public.access_links (
  token_hash bytea primary key,
  role text not null check (role in ('partner','cashier','admin')),
  venue_id uuid references public.venues on delete cascade,
  created_at timestamptz not null default now(),
  check ((role = 'admin') = (venue_id is null))
);
create index on public.access_links (venue_id);

alter table public.cities enable row level security;
alter table public.venues enable row level security;
alter table public.boxes enable row level security;
alter table public.payouts enable row level security;
alter table public.orders enable row level security;
alter table public.access_links enable row level security;

create table private.settings (key text primary key, value text not null);
insert into private.settings values ('payment_mode', 'test'), ('ip_salt', gen_random_uuid()::text);
create table private.hits (ip_hash bytea not null, kind text not null, at timestamptz not null default now());
create index on private.hits (ip_hash, kind, at);
alter table private.settings enable row level security;
alter table private.hits enable row level security;

-- Helpers ---------------------------------------------------------------------------------------------------------

create function private.setting(k text) returns text language sql stable set search_path = '' as $$ select value from private.settings where key = k $$;
create function private.new_secret() returns text language sql volatile set search_path = '' as $$ select replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '') $$;
create function private.hash(t text) returns bytea language sql immutable set search_path = '' as $$ select sha256(convert_to(coalesce(t, ''), 'UTF8')) $$;
create function private.today() returns date language sql stable set search_path = '' as $$ select (now() at time zone 'Asia/Bishkek')::date $$;
create function private.day_of(t timestamptz) returns date language sql immutable set search_path = '' as $$ select (t at time zone 'Asia/Bishkek')::date $$;

-- 20%, at least 20 som per box; 10% without the floor during the promo. Mirrors src/lib/money.ts.
create function private.commission(price int, qty int, promo boolean) returns int language sql immutable set search_path = '' as $$
  select least(case when promo then round(price * 0.10)::int else greatest(20, round(price * 0.20)::int) end, price) * qty
$$;

create function private.throttle(p_kind text, p_max int, p_window interval) returns void language plpgsql set search_path = '' as $$
declare
  h json := nullif(current_setting('request.headers', true), '')::json;
  ip text := coalesce(h->>'cf-connecting-ip', split_part(h->>'x-forwarded-for', ',', 1));
  k bytea;
begin
  if ip is null then return; end if;
  k := private.hash(ip || private.setting('ip_salt'));
  if (select count(*) from private.hits where ip_hash = k and kind = p_kind and at > now() - p_window) >= p_max then raise exception 'too_many'; end if;
  insert into private.hits (ip_hash, kind) values (k, p_kind);
end $$;

-- Unpaid holds go back on sale.
create function private.release_expired() returns void language sql set search_path = '' as $$
  with gone as (
    update public.orders set status = 'cancelled' where status = 'awaiting_payment' and pay_by < now() returning box_id, qty
  ), sums as (select box_id, sum(qty)::int q from gone group by box_id)
  update public.boxes b set remaining = least(b.total, b.remaining + s.q) from sums s where b.id = s.box_id
$$;

create function private.public_venue(v public.venues) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', v.id, 'name', v.name, 'category', v.category, 'city', v.city, 'address', v.address, 'lat', v.lat, 'lng', v.lng, 'phone', v.phone,
    'rating', case when v.rating_count > 0 then round(v.rating_sum::numeric / v.rating_count, 1) end, 'reviews', v.rating_count, 'verified', v.verified_at is not null, 'demo', v.is_demo)
$$;
create function private.full_venue(v public.venues) returns jsonb language sql stable set search_path = '' as $$
  select private.public_venue(v) || jsonb_build_object('status', v.status, 'promoUntil', v.promo_until)
$$;
create function private.box_json(b public.boxes) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', b.id, 'kind', b.kind, 'title', b.title, 'bestBefore', b.best_before, 'category', b.category, 'note', b.note, 'price', b.price, 'value', b.value, 'total', b.total, 'left', b.remaining,
    'start', b.starts_at, 'end', b.ends_at, 'hidden', b.hidden, 'venue', private.public_venue(v)) from public.venues v where v.id = b.venue_id
$$;
create function private.order_json(o public.orders, p_token text default '') returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', o.id, 'token', p_token, 'code', case when p_token = '' then '' else o.code end, 'status', o.status, 'payment', o.payment, 'qty', o.qty, 'amount', o.amount,
    'commission', o.commission, 'name', o.name, 'phone', o.phone, 'stars', o.stars, 'createdAt', o.created_at, 'payBy', o.pay_by, 'seen', o.seen_at is not null, 'problem', o.problem, 'problemOpen', o.problem_open, 'box', private.box_json(b)) from public.boxes b where b.id = o.box_id
$$;
create function private.payout_json(p public.payouts) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('id', p.id, 'day', p.day, 'gross', p.gross, 'commission', p.commission, 'net', p.net, 'boxes', p.boxes, 'status', p.status, 'venueName', v.name) from public.venues v where v.id = p.venue_id
$$;

create function private.partner_venue(p_token text) returns uuid language plpgsql stable set search_path = '' as $$
declare v uuid;
begin
  select venue_id into v from public.access_links where token_hash = private.hash(p_token) and role = 'partner';
  if v is null then raise exception 'forbidden'; end if;
  return v;
end $$;
-- The till link can see and hand over bookings, nothing else.
create function private.staff_venue(p_token text) returns uuid language plpgsql stable set search_path = '' as $$
declare v uuid;
begin
  select venue_id into v from public.access_links where token_hash = private.hash(p_token) and role in ('partner', 'cashier');
  if v is null then raise exception 'forbidden'; end if;
  return v;
end $$;
create function private.is_admin(p_token text) returns boolean language sql stable set search_path = '' as $$
  select exists (select 1 from public.access_links where token_hash = private.hash(p_token) and role = 'admin')
$$;
create function private.need_admin(p_token text) returns void language plpgsql stable set search_path = '' as $$
begin if not private.is_admin(p_token) then raise exception 'forbidden'; end if; end $$;

-- Buyer -----------------------------------------------------------------------------------------------------------

create function public.payment_mode() returns text language sql stable security definer set search_path = '' as $$ select private.setting('payment_mode') $$;

create function public.get_boxes(p_city text) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.box_json(b) order by b.ends_at), '[]') from public.boxes b join public.venues v on v.id = b.venue_id
  where v.city = p_city and v.status = 'active' and not b.hidden and b.total > 0 and b.ends_at > now()
$$;

create function public.get_box(p_id uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select private.box_json(b) from public.boxes b join public.venues v on v.id = b.venue_id where b.id = p_id and not b.hidden and b.total > 0 and v.status = 'active'
$$;

create function public.get_reviews(p_venue uuid) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', split_part(r.name, ' ', 1), 'stars', r.stars, 'comment', r.comment, 'createdAt', r.rated_at) order by r.rated_at desc), '[]')
  from (select o.* from public.orders o join public.boxes b on b.id = o.box_id where b.venue_id = p_venue and o.stars is not null order by o.rated_at desc limit 20) r
$$;

create function public.apply_venue(p_name text, p_category text, p_city text, p_address text, p_lat double precision, p_lng double precision, p_contact text, p_phone text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.throttle('apply', 5, interval '1 day');
  insert into public.venues (name, category, city, address, lat, lng, contact, phone) values (trim(p_name), p_category, p_city, trim(p_address), p_lat, p_lng, trim(p_contact), p_phone);
exception when check_violation or not_null_violation or foreign_key_violation then raise exception 'bad_input';
end $$;

create function public.reserve_box(p_box uuid, p_qty int, p_name text, p_phone text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  b public.boxes; v public.venues; o public.orders;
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
  update public.boxes set remaining = remaining - p_qty where id = b.id;

  -- One lock per venue, so two boxes cannot hand out the same code at once.
  perform pg_advisory_xact_lock(hashtextextended(v.id::text, 2));
  loop
    c := lpad(floor(random() * 10000)::int::text, 4, '0');
    exit when not exists (select 1 from public.orders x join public.boxes y on y.id = x.box_id where y.venue_id = v.id and x.code = c and x.status in ('awaiting_payment', 'reserved'));
  end loop;
  insert into public.orders (token_hash, code, box_id, qty, amount, commission, status, name, phone, pay_by)
  values (private.hash(secret), c, b.id, p_qty, b.price * p_qty, private.commission(b.price, p_qty, coalesce(v.promo_until > now(), false)),
    case when prepay then 'awaiting_payment' else 'reserved' end, trim(p_name), p_phone, case when prepay then now() + interval '10 minutes' end)
  returning * into o;
  return private.order_json(o, secret);
end $$;

-- Simulated payment. Refuses to run once real acquiring is on.
create function public.pay_test(p_token text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if private.setting('payment_mode') <> 'test' then raise exception 'forbidden'; end if;
  update public.orders set status = 'reserved', payment = 'paid', pay_by = null where token_hash = private.hash(p_token) and status = 'awaiting_payment' and pay_by > now();
  if not found then raise exception 'expired'; end if;
end $$;

create function public.get_orders(p_tokens text[]) returns jsonb language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(private.order_json(o, t.tok) order by o.created_at desc), '[]')
  from (select distinct unnest(p_tokens[1:100]) tok) t join public.orders o on o.token_hash = private.hash(t.tok)
$$;

create function public.cancel_order(p_token text) returns void language plpgsql security definer set search_path = '' as $$
declare o public.orders; b public.boxes;
begin
  select * into o from public.orders where token_hash = private.hash(p_token) for update;
  if not found or o.status not in ('awaiting_payment', 'reserved') then raise exception 'too_late'; end if;
  select * into b from public.boxes where id = o.box_id for update;
  if o.status = 'reserved' and b.starts_at <= now() then raise exception 'too_late'; end if;
  update public.orders set status = 'cancelled', payment = case when payment = 'paid' then 'refund_due' else payment end where id = o.id;
  update public.boxes set remaining = least(total, remaining + o.qty) where id = b.id;
end $$;

create function public.rate_order(p_token text, p_stars int, p_comment text) returns void language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if p_stars is null or p_stars not between 1 and 5 or char_length(coalesce(p_comment, '')) > 300 then raise exception 'bad_input'; end if;
  update public.orders o set stars = p_stars, comment = trim(coalesce(p_comment, '')), rated_at = now() from public.boxes b
  where o.token_hash = private.hash(p_token) and o.status = 'picked_up' and o.stars is null and b.id = o.box_id returning b.venue_id into v;
  if v is null then raise exception 'bad_input'; end if;
  update public.venues set rating_sum = rating_sum + p_stars, rating_count = rating_count + 1 where id = v;
end $$;

-- "They did not give me the box": opens a case for the admin.
create function public.report_problem(p_token text, p_text text) returns void language plpgsql security definer set search_path = '' as $$
begin
  update public.orders o set problem = left(trim(coalesce(p_text, '')), 300), problem_open = true from public.boxes b
  where o.token_hash = private.hash(p_token) and b.id = o.box_id and o.problem is null and o.status in ('reserved', 'no_show') and b.starts_at <= now() and b.ends_at > now() - interval '1 day';
  if not found then raise exception 'too_late'; end if;
end $$;

-- Venue -----------------------------------------------------------------------------------------------------------

create function private.last_box(p_venue uuid) returns public.boxes language sql stable set search_path = '' as $$
  select * from public.boxes where venue_id = p_venue order by created_at desc limit 1
$$;

create function private.add_box(p_venue uuid, b jsonb) returns void language plpgsql set search_path = '' as $$
declare s timestamptz := (b->>'start')::timestamptz; e timestamptz := (b->>'end')::timestamptz; q int := (b->>'qty')::int;
begin
  if (select status from public.venues where id = p_venue) <> 'active' then raise exception 'forbidden'; end if;
  if s is null or e is null or e <= s or e <= now() then raise exception 'bad_window'; end if;
  if q is null or q < 1 or s > now() + interval '2 days' then raise exception 'bad_input'; end if;
  if (select count(*) from public.boxes where venue_id = p_venue and created_at > now() - interval '1 day') >= 100 then raise exception 'too_many'; end if;
  insert into public.boxes (venue_id, kind, category, title, best_before, price, value, total, remaining, starts_at, ends_at, note)
  values (p_venue, b->>'kind', b->>'category', trim(coalesce(b->>'title', '')), (b->>'bestBefore')::date, (b->>'price')::int, (b->>'value')::int, q, q, s, e, trim(coalesce(b->>'note', '')));
  update public.venues set closed_on = null where id = p_venue;
exception when check_violation or not_null_violation or data_exception then raise exception 'bad_input';
end $$;

create function private.input_json(l public.boxes) returns jsonb language sql stable set search_path = '' as $$
  select jsonb_build_object('kind', l.kind, 'title', l.title, 'bestBefore', l.best_before, 'category', l.category, 'price', l.price, 'value', l.value, 'qty', greatest(l.total, 1), 'start', l.starts_at, 'end', l.ends_at, 'note', l.note)
$$;

-- Not read-only: opening the screen is what marks bookings as seen, so the buyer knows the venue is expecting them.
create function public.partner_state(p_token text) returns jsonb language plpgsql volatile security definer set search_path = '' as $$
declare v public.venues; l public.boxes; r text; bot text := private.setting('telegram_bot');
begin
  select a.role into r from public.access_links a where a.token_hash = private.hash(p_token) and a.role in ('partner', 'cashier');
  if r is null then return null; end if;
  select x.* into v from public.venues x where x.id = private.staff_venue(p_token);
  update public.orders o set seen_at = now() from public.boxes b where b.id = o.box_id and b.venue_id = v.id and o.seen_at is null and o.status = 'reserved';
  l := private.last_box(v.id);
  return jsonb_build_object(
    'role', r,
    'venue', private.full_venue(v),
    'closedToday', coalesce(v.closed_on = private.today(), false),
    'boxes', (select coalesce(jsonb_agg(private.box_json(b) order by b.created_at desc), '[]') from public.boxes b where b.venue_id = v.id and b.ends_at > now() - interval '1 day'),
    'last', case when r = 'partner' and l.id is not null then private.input_json(l) end,
    'orders', (select coalesce(jsonb_agg(private.order_json(o) order by o.created_at desc), '[]') from public.orders o join public.boxes b on b.id = o.box_id where b.venue_id = v.id and b.ends_at > now() - interval '1 day' and o.status <> 'awaiting_payment'),
    'payouts', case when r = 'partner' then (select coalesce(jsonb_agg(private.payout_json(p) order by p.day desc), '[]') from public.payouts p where p.venue_id = v.id and p.day > private.today() - 60) else '[]' end,
    'week', case when r = 'partner' then (select jsonb_build_object('boxes', coalesce(sum(o.qty) filter (where o.status = 'picked_up'), 0), 'earned', coalesce(sum(o.amount - o.commission) filter (where o.status = 'picked_up'), 0), 'noShow', coalesce(sum(o.qty) filter (where o.status = 'no_show'), 0),
        'buyers', count(distinct o.phone) filter (where o.status = 'picked_up')) from public.orders o join public.boxes b on b.id = o.box_id where b.venue_id = v.id and o.created_at > now() - interval '7 days') end,
    'telegramCode', case when r = 'partner' and bot is not null and v.telegram_chat_id is null then 'https://t.me/' || bot || '?start=' || v.telegram_code end);
end $$;

create function public.partner_publish(p_token text, p_box jsonb) returns void language sql security definer set search_path = '' as $$
  select private.add_box(private.partner_venue(p_token), p_box)
$$;

create function public.partner_cashier_link(p_token text) returns text language plpgsql security definer set search_path = '' as $$
declare v uuid := private.partner_venue(p_token); secret text := private.new_secret();
begin
  delete from public.access_links where venue_id = v and role = 'cashier';
  insert into public.access_links (token_hash, role, venue_id) values (private.hash(secret), 'cashier', v);
  return secret;
end $$;

-- Same box, same clock times, today.
create function public.partner_repeat(p_token text) returns void language plpgsql security definer set search_path = '' as $$
declare v uuid := private.partner_venue(p_token); l public.boxes := private.last_box(v); shift interval;
begin
  if l.id is null then raise exception 'no_last'; end if;
  shift := make_interval(days => private.today() - private.day_of(l.starts_at));
  -- A product keeps its own best-before date, so an outdated one is refused rather than relisted.
  perform private.add_box(v, private.input_json(l) || jsonb_build_object('start', l.starts_at + shift, 'end', l.ends_at + shift));
end $$;

create function public.partner_closed(p_token text, p_closed boolean) returns void language sql security definer set search_path = '' as $$
  update public.venues set closed_on = case when p_closed then private.today() end where id = private.partner_venue(p_token)
$$;

-- Unsold stock leaves the shelf; boxes already reserved stay valid.
create function public.partner_remove_box(p_token text, p_box uuid) returns void language sql security definer set search_path = '' as $$
  update public.boxes set total = total - remaining, remaining = 0 where id = p_box and venue_id = private.partner_venue(p_token)
$$;

create function public.partner_redeem(p_token text, p_code text) returns jsonb language plpgsql security definer set search_path = '' as $$
declare v uuid := private.staff_venue(p_token); o public.orders;
begin
  update public.orders x set status = 'picked_up', picked_up_at = now() from public.boxes b
  where b.id = x.box_id and b.venue_id = v and x.code = p_code and x.status = 'reserved' and private.day_of(b.starts_at) = private.today() returning x.* into o;
  if o.id is null then raise exception 'bad_code'; end if;
  return private.order_json(o);
end $$;

-- The venue cannot hand the box over: the buyer gets the money back and the box is not resold.
create function public.partner_cancel_order(p_token text, p_order uuid) returns void language plpgsql security definer set search_path = '' as $$
declare v uuid := private.partner_venue(p_token);
begin
  update public.orders o set status = 'cancelled', payment = case when payment = 'paid' then 'refund_due' else payment end from public.boxes b
  where o.id = p_order and b.id = o.box_id and b.venue_id = v and o.status = 'reserved';
  if not found then raise exception 'too_late'; end if;
end $$;

-- Admin -----------------------------------------------------------------------------------------------------------

create function public.admin_state(p_token text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin(p_token) then return null; end if;
  return jsonb_build_object(
    'paymentMode', private.setting('payment_mode'),
    'venues', (select coalesce(jsonb_agg(private.full_venue(v) || jsonb_build_object('contact', v.contact, 'boxesToday', (select count(*) from public.boxes b where b.venue_id = v.id and private.day_of(b.starts_at) = private.today())) order by v.created_at desc), '[]') from public.venues v),
    'boxes', (select coalesce(jsonb_agg(private.box_json(b) order by b.ends_at), '[]') from public.boxes b where b.ends_at > now() and b.total > 0),
    'payouts', (select coalesce(jsonb_agg(private.payout_json(p) order by p.status, p.day desc), '[]') from public.payouts p where p.status = 'pending' or p.day > private.today() - 14),
    'refunds', (select coalesce(jsonb_agg(private.order_json(o) order by o.created_at), '[]') from public.orders o where o.payment = 'refund_due'),
    -- Someone must phone the venue: a complaint, or a booking it has not looked at with pickup under an hour away.
    'attention', (select coalesce(jsonb_agg(private.order_json(o) order by o.problem_open desc, b.starts_at), '[]') from public.orders o join public.boxes b on b.id = o.box_id
      where o.problem_open or (o.seen_at is null and o.status = 'reserved' and b.starts_at < now() + interval '1 hour' and b.ends_at > now())),
    'stats', (select jsonb_build_object(
      'activeVenues', (select count(*) from public.venues where status = 'active'),
      'listed', (select coalesce(sum(total), 0) from public.boxes where created_at > now() - interval '7 days'),
      'pickedUp', coalesce(sum(qty) filter (where status = 'picked_up'), 0),
      'noShow', coalesce(sum(qty) filter (where status = 'no_show'), 0),
      'revenue', coalesce(sum(amount) filter (where status = 'picked_up'), 0),
      'commission', coalesce(sum(commission) filter (where status = 'picked_up'), 0),
      'avgRating', round(avg(stars), 1)) from public.orders where created_at > now() - interval '7 days'));
end $$;

-- First 15 approved real venues get the 10% rate for two months.
create function public.admin_venue_status(p_token text, p_venue uuid, p_status text) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_admin(p_token);
  if p_status not in ('active', 'blocked') then raise exception 'bad_input'; end if;
  perform pg_advisory_xact_lock(3);
  update public.venues set
    promo_until = case when p_status = 'active' and status = 'pending' and not is_demo and (select count(*) from public.venues where promo_until is not null and not is_demo) < 15 then now() + interval '2 months' else promo_until end,
    status = p_status where id = p_venue;
end $$;

create function public.admin_verify(p_token text, p_venue uuid, p_on boolean) returns void language plpgsql security definer set search_path = '' as $$
begin perform private.need_admin(p_token); update public.venues set verified_at = case when p_on then now() end where id = p_venue; end $$;

create function public.admin_resolve(p_token text, p_order uuid, p_refund boolean) returns void language plpgsql security definer set search_path = '' as $$
begin
  perform private.need_admin(p_token);
  update public.orders set problem_open = false, status = case when p_refund then 'cancelled' else status end, payment = case when p_refund and payment = 'paid' then 'refund_due' else payment end
  where id = p_order and problem_open and status in ('reserved', 'no_show', 'picked_up');
end $$;

create function public.admin_venue_link(p_token text, p_venue uuid) returns text language plpgsql security definer set search_path = '' as $$
declare secret text := private.new_secret();
begin
  perform private.need_admin(p_token);
  delete from public.access_links where venue_id = p_venue;
  insert into public.access_links (token_hash, role, venue_id) values (private.hash(secret), 'partner', p_venue);
  return secret;
end $$;

create function public.admin_hide_box(p_token text, p_box uuid, p_hidden boolean) returns void language plpgsql security definer set search_path = '' as $$
begin perform private.need_admin(p_token); update public.boxes set hidden = p_hidden where id = p_box; end $$;
create function public.admin_payout_sent(p_token text, p_payout uuid) returns void language plpgsql security definer set search_path = '' as $$
begin perform private.need_admin(p_token); update public.payouts set status = 'sent', sent_at = now() where id = p_payout and status = 'pending'; end $$;
create function public.admin_refunded(p_token text, p_order uuid) returns void language plpgsql security definer set search_path = '' as $$
begin perform private.need_admin(p_token); update public.orders set payment = 'refunded' where id = p_order and payment = 'refund_due'; end $$;

-- Jobs ------------------------------------------------------------------------------------------------------------

-- After midnight in Bishkek: one payout per venue and day for collected boxes that were paid through the app.
create function private.nightly_payouts() returns int language plpgsql set search_path = '' as $$
declare r record; pid uuid; n int := 0;
begin
  perform pg_advisory_xact_lock(4);
  for r in
    select b.venue_id, private.day_of(o.picked_up_at) d, sum(o.amount)::int g, sum(o.commission)::int c, sum(o.qty)::int q, array_agg(o.id) ids
    from public.orders o join public.boxes b on b.id = o.box_id
    where o.status = 'picked_up' and o.payment = 'paid' and not o.problem_open and o.payout_id is null and private.day_of(o.picked_up_at) < private.today() group by 1, 2
  loop
    insert into public.payouts (venue_id, day, gross, commission, net, boxes) values (r.venue_id, r.d, r.g, r.c, r.g - r.c, r.q) returning id into pid;
    update public.orders set payout_id = pid where id = any (r.ids);
    n := n + 1;
  end loop;
  return n;
end $$;

create function private.tidy() returns void language sql set search_path = '' as $$
  select private.release_expired();
  update public.orders o set status = 'no_show' from public.boxes b where b.id = o.box_id and o.status = 'reserved' and b.ends_at < now() - interval '30 minutes';
  delete from private.hits where at < now() - interval '1 day';
$$;

-- Permissions -----------------------------------------------------------------------------------------------------

revoke execute on all functions in schema private from public;
revoke execute on all functions in schema public from public;
grant execute on function public.payment_mode(), public.get_boxes(text), public.get_box(uuid), public.get_reviews(uuid), public.apply_venue(text, text, text, text, double precision, double precision, text, text),
  public.reserve_box(uuid, int, text, text), public.pay_test(text), public.get_orders(text[]), public.cancel_order(text), public.rate_order(text, int, text), public.report_problem(text, text),
  public.partner_state(text), public.partner_publish(text, jsonb), public.partner_cashier_link(text), public.partner_repeat(text), public.partner_closed(text, boolean), public.partner_remove_box(text, uuid), public.partner_redeem(text, text), public.partner_cancel_order(text, uuid),
  public.admin_state(text), public.admin_venue_status(text, uuid, text), public.admin_venue_link(text, uuid), public.admin_verify(text, uuid, boolean), public.admin_resolve(text, uuid, boolean), public.admin_hide_box(text, uuid, boolean), public.admin_payout_sent(text, uuid), public.admin_refunded(text, uuid)
to anon, authenticated;
