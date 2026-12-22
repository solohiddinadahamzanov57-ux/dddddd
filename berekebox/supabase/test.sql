-- Run on a scratch database: psql -v ON_ERROR_STOP=1 -f migrations/0001_core.sql -f test.sql
\set QUIET on
set client_min_messages = warning;
create function pg_temp.fails(q text, want text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then
    if sqlerrm = want or sqlstate = want then return; end if;
    raise exception 'expected %, got % (%): %', want, sqlerrm, sqlstate, q;
  end;
  raise exception 'expected %, but it succeeded: %', want, q;
end $$;
create function pg_temp.ok(c boolean, what text) returns void language plpgsql as $$ begin if c is not true then raise exception 'FAILED: %', what; end if; end $$;

insert into public.access_links (token_hash, role) values (private.hash('adm'), 'admin');
set role anon;
select pg_temp.fails('select * from public.orders', '42501');
select pg_temp.fails('select * from private.settings', '42501');
select pg_temp.fails('select private.nightly_payouts()', '42501');
select public.apply_venue('Нан', 'bakery', 'osh', 'ул. Тест, 1', 40.5, 72.8, 'Али', '+996555000001');
select public.apply_venue('Самса', 'samsa', 'osh', 'ул. Тест, 2', 40.5, 72.8, 'Вали', '+996555000002');
select pg_temp.fails($q$select public.apply_venue('X', 'bakery', 'osh', 'ул. Тест, 1', 40.5, 72.8, 'Али', '+996555000001')$q$, 'bad_input');
select pg_temp.fails($q$select public.apply_venue('Токио', 'bakery', 'osh', 'ул. Тест, 1', 35.6, 139.7, 'Али', '+996555000001')$q$, 'bad_input');
select pg_temp.ok(public.admin_state('nope') is null, 'wrong admin secret sees nothing');
select pg_temp.fails($q$select public.admin_venue_link('nope', gen_random_uuid())$q$, 'forbidden');
select v->>'id' as v1 from jsonb_array_elements(public.admin_state('adm')->'venues') v where v->>'name' = 'Нан' \gset
select v->>'id' as v2 from jsonb_array_elements(public.admin_state('adm')->'venues') v where v->>'name' = 'Самса' \gset
select public.admin_venue_status('adm', :'v1', 'active'); select public.admin_venue_status('adm', :'v2', 'active');
select public.admin_venue_link('adm', :'v1') as p1 \gset
select public.admin_venue_link('adm', :'v2') as p2 \gset
select pg_temp.ok(public.partner_state('nope') is null, 'wrong partner secret');
select pg_temp.ok(public.partner_state(:'p1')->'venue'->>'promoUntil' is not null, 'promo given on approval');
select pg_temp.fails($q$select public.partner_repeat('$q$ || :'p1' || $q$')$q$, 'no_last');
select pg_temp.fails($q$select public.partner_publish('nope',jsonb_build_object('kind','surprise','category','bakery','price',100,'value',300,'qty',2,'start',now(),'end',now()+interval '1 hour','note',''))$q$, 'forbidden');
select pg_temp.fails($q$select public.partner_publish('$q$ || :'p1' || $q$',jsonb_build_object('kind','surprise','category','bakery','price',100,'value',150,'qty',2,'start',now(),'end',now()+interval '1 hour','note',''))$q$, 'bad_input');
select pg_temp.fails($q$select public.partner_publish('$q$ || :'p1' || $q$',jsonb_build_object('kind','surprise','category','bakery','price',100,'value',200,'qty',2,'start',now(),'end',now()-interval '1 hour','note',''))$q$, 'bad_window');
select public.partner_publish(:'p1', jsonb_build_object('kind','surprise','category','bakery','price',100,'value',300,'qty',3,'start',now() + interval '1 minute','end',now() + interval '2 minutes','note','4 шт.'));
select public.get_boxes('osh')->0->>'id' as b1 \gset
select pg_temp.ok(jsonb_array_length(public.get_boxes('bishkek')) = 0, 'cities are separate');

select public.reserve_box(:'b1', 2, 'Айгерим', '+996700000001') as o1 \gset
select :'o1'::jsonb->>'token' as t1, :'o1'::jsonb->>'code' as c1 \gset
select pg_temp.ok((:'o1'::jsonb->>'commission')::int = 20, 'promo commission 10%');
select pg_temp.fails(format('select public.reserve_box(%L, 2, %L, %L)', :'b1', 'Bek', '+996700000002'), 'sold_out');
select pg_temp.fails(format('select public.reserve_box(%L, 9, %L, %L)', :'b1', 'Bek', '+996700000002'), 'bad_input');
select public.reserve_box(:'b1', 1, 'Bek', '+996700000001')->>'token' as t2 \gset
select pg_temp.fails(format('select public.reserve_box(%L, 1, %L, %L)', :'b1', 'Bek', '+996700000001'), 'limit');
select public.cancel_order(:'t2');
select pg_temp.ok((public.get_box(:'b1')->>'left')::int = 1, 'cancel returns stock');
select pg_temp.fails(format('select public.partner_redeem(%L, %L)', :'p1', :'c1'), 'bad_code'); -- not paid yet
select public.pay_test(:'t1');
select pg_temp.fails(format('select public.pay_test(%L)', :'t1'), 'expired');
select pg_temp.fails(format('select public.partner_redeem(%L, %L)', :'p2', :'c1'), 'bad_code'); -- other venue
select pg_temp.ok(public.partner_state(:'p1')->'orders'->0->>'code' = '', 'venue never sees the code');
select pg_temp.ok((public.partner_redeem(:'p1', :'c1')->>'amount')::int = 200, 'redeem');
select pg_temp.fails(format('select public.partner_redeem(%L, %L)', :'p1', :'c1'), 'bad_code');
select public.rate_order(:'t1', 5, 'Супер');
select pg_temp.fails(format('select public.rate_order(%L, 1, %L)', :'t1', ''), 'bad_input');
select pg_temp.ok(public.get_reviews(:'v1')->0->>'comment' = 'Супер', 'review visible');
select pg_temp.ok(public.get_orders(array['nope']) = '[]', 'unknown token');

-- venue cancels a paid order -> refund
select public.reserve_box(:'b1', 1, 'Нур', '+996700000003') as o3 \gset
select public.pay_test(:'o3'::jsonb->>'token');
select pg_temp.fails(format('select public.partner_cancel_order(%L, %L)', :'p2', :'o3'::jsonb->>'id'), 'too_late');
select public.partner_cancel_order(:'p1', (:'o3'::jsonb->>'id')::uuid);
select pg_temp.ok(jsonb_array_length(public.admin_state('adm')->'refunds') = 1, 'refund queued');
select public.partner_repeat(:'p1');
select public.admin_venue_link('adm', :'v1') as p1b \gset
select pg_temp.ok(public.partner_state(:'p1') is null and public.partner_state(:'p1b') is not null, 'new link revokes old');

-- till link, exact products, complaints, verification
select public.partner_cashier_link(:'p1b') as k1 \gset
select pg_temp.ok(public.partner_state(:'k1')->>'role' = 'cashier' and public.partner_state(:'k1')->'week' = 'null' and public.partner_state(:'k1')->'payouts' = '[]', 'cashier sees no money');
select pg_temp.fails(format('select public.partner_repeat(%L)', :'k1'), 'forbidden');
select pg_temp.fails(format('select public.partner_cashier_link(%L)', :'k1'), 'forbidden');
select pg_temp.fails(format('select public.partner_publish(%L, %L)', :'p2', jsonb_build_object('kind','item','title','Йогурт','category','grocery','price',80,'value',100,'qty',5,'start',now(),'end',now()+interval '1 minute','bestBefore','2020-01-01')), 'bad_input');
select pg_temp.fails(format('select public.partner_publish(%L, %L)', :'p2', jsonb_build_object('kind','item','title','','category','grocery','price',80,'value',100,'qty',5,'start',now(),'end',now()+interval '1 minute','bestBefore','2099-01-01')), 'bad_input');
select public.partner_publish(:'p2', jsonb_build_object('kind','item','title','Йогурт','category','grocery','price',80,'value',100,'qty',5,'start',now(),'end',now()+interval '1 minute','bestBefore',current_date+2));
select x->>'id' as bi from jsonb_array_elements(public.get_boxes('osh')) x where x->>'title' = 'Йогурт' \gset
select public.reserve_box(:'bi', 1, 'Жалоба', '+996700000009') as o9 \gset
select public.pay_test(:'o9'::jsonb->>'token');
select pg_temp.ok((public.get_orders(array[:'o9'::jsonb->>'token'])->0->>'seen')::boolean = false, 'not seen yet');
select pg_temp.ok(jsonb_array_length(public.admin_state('adm')->'attention') = 1, 'unseen booking alerts admin');
select public.partner_state(:'p2') is not null;
select pg_temp.ok((public.get_orders(array[:'o9'::jsonb->>'token'])->0->>'seen')::boolean, 'seen after venue looks');
select pg_temp.fails(format('select public.report_problem(%L, %L)', :'t1', 'x'), 'too_late');
select public.report_problem(:'o9'::jsonb->>'token', 'Не дали');
select pg_temp.ok((public.admin_state('adm')->'attention'->0->>'problemOpen')::boolean, 'complaint reaches admin');
select public.admin_resolve('adm', (:'o9'::jsonb->>'id')::uuid, true);
select pg_temp.ok(public.get_orders(array[:'o9'::jsonb->>'token'])->0->>'payment' = 'refund_due', 'complaint refunded');
select public.admin_verify('adm', :'v1', true);
select pg_temp.ok((public.get_box(:'b1')->'venue'->>'verified')::boolean, 'verified badge');
reset role;

-- jobs
select pg_temp.ok(private.nightly_payouts() = 0, 'today is not paid out yet');
update public.orders set picked_up_at = now() - interval '1 day' where status = 'picked_up';
select pg_temp.ok(private.nightly_payouts() = 1 and private.nightly_payouts() = 0, 'payout once');
select pg_temp.ok((select (gross, commission, net, boxes) = (200, 20, 180, 2) from public.payouts), 'payout sums');
select x->>'id' as b2 from jsonb_array_elements(public.get_boxes('osh')) x where (x->>'left')::int = 3 \gset
select public.reserve_box(:'b2', 1, 'Late', '+996700000004')->>'token' as t4 \gset
update public.orders set pay_by = now() - interval '3 minutes' where status = 'awaiting_payment';
select private.tidy();
select pg_temp.ok(public.get_orders(array[:'t4'])->0->>'status' = 'cancelled', 'hold expires');
select pg_temp.ok((public.get_box(:'b2')->>'left')::int = 3, 'expired stock returned');
select pg_temp.ok(private.commission(100,1,false) = 20 and private.commission(150,2,false) = 60 and private.commission(80,3,false) = 60 and private.commission(250,2,true) = 50, 'commission table');
\echo database ok
