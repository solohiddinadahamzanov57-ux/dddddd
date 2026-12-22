-- Prepaid boxes nobody collected: the platform keeps the full amount, the venue is not paid. Show it to the admin.
create or replace function public.admin_state(p_token text) returns jsonb language plpgsql stable security definer set search_path = '' as $$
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
      'kept', coalesce(sum(amount) filter (where status = 'no_show' and payment = 'paid' and not problem_open), 0),
      'avgRating', round(avg(stars), 1)) from public.orders where created_at > now() - interval '7 days'));
end $$;
