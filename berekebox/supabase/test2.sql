-- Payment, delivery and launch. Runs after test.sql and every migration, on the same scratch database:
-- psql -v ON_ERROR_STOP=1 -f 0001 -f test.sql -f 0003 -f 0004 -f 0005 -f test2.sql
select private.put_setting('server_hash', encode(private.hash('srv'), 'hex'));
delete from public.orders;
update public.venues set promo_until = null;
select public.admin_venue_link('adm', :'v1') as p1 \gset
set role anon;
select pg_temp.fails($q$select public.server_ping('nope')$q$, 'forbidden');
select pg_temp.fails($q$select public.server_paid(null, gen_random_uuid(), 'x', 1)$q$, 'forbidden');
select pg_temp.fails($q$select public.server_deliveries('nope')$q$, 'forbidden');
select pg_temp.fails('select private.admin_base(''adm'')', '42501');
select pg_temp.fails($q$select public.admin_config('nope','online','on','','','https://a.b')$q$, 'forbidden');
select pg_temp.fails($q$select public.admin_config('adm','test','on','','','https://a.b')$q$, 'bad_input');
select public.admin_config('adm', 'online', 'on', '+996700111222', 'ИП Тест', 'https://a.b');
select pg_temp.ok(public.shop_config()->>'support' = '+996700111222', 'support contact');
select public.partner_publish(:'p1', jsonb_build_object('kind','surprise','category','bakery','price',100,'value',300,'qty',9,'start',now() - interval '1 minute','end',now() + interval '2 hours','note','online'));
select x->>'id' as b from jsonb_array_elements(public.get_boxes('osh')) x where x->>'note' = 'online' \gset

-- paid in time
select public.reserve_box(:'b', 2, 'Айгерим', '+996700000101') as o \gset
select :'o'::jsonb->>'token' as t \gset
select pg_temp.fails(format('select public.pay_test(%L)', :'t'), 'forbidden');
select public.server_pay_start('srv', :'t') as pay \gset
select :'pay'::jsonb->>'payId' as pid \gset
select pg_temp.ok((:'pay'::jsonb->>'amount')::int = 200, 'charge');
select pg_temp.ok(public.server_paid('srv', :'pid', 'txn1', 200) = 'paid' and public.server_paid('srv', :'pid', 'txn1', 200) = 'repeat', 'paid once');
select pg_temp.ok(public.get_orders(array[:'t'])->0->>'status' = 'reserved', 'reserved after payment');
select pg_temp.ok(public.server_paid('srv', :'pid', 'txn2', 200) = 'extra' and public.server_paid('srv', gen_random_uuid(), 'txn3', 200) = 'unknown', 'second payment kept aside');
select pg_temp.ok(jsonb_array_length(public.admin_state('adm')->'extra') = 1, 'admin sees double payment');
select public.admin_extra_returned('adm', 'txn2');
select pg_temp.ok(public.admin_state('adm')->'extra' = '[]', 'double payment returned');
-- wrong sum and late money
select public.reserve_box(:'b', 1, 'Late', '+996700000102')->>'token' as t2 \gset
select public.server_pay_start('srv', :'t2')->>'payId' as pid2 \gset
select pg_temp.ok(public.server_paid('srv', :'pid2', 'txn4', 1) = 'extra' and public.get_orders(array[:'t2'])->0->>'status' = 'awaiting_payment', 'wrong sum does not buy');
select public.cancel_order(:'t2');
select pg_temp.fails(format('select public.server_pay_start(%L, %L)', 'srv', :'t2'), 'expired');
select pg_temp.ok(public.server_paid('srv', :'pid2', 'txn5', 100) = 'late', 'late money noticed');
select pg_temp.ok(public.get_orders(array[:'t2'])->0->>'payment' = 'refund_due', 'late money is refunded');

-- delivery
select pg_temp.fails(format('select public.reserve_box(%L, 1, %L, %L, gen_random_uuid())', :'b', 'Bek', '+996700000103'), 'quote_expired');
select pg_temp.ok(public.server_quote_start('srv', :'b', '1.1.1.1')->>'mode' = 'on', 'quote allowed');
select public.server_quote_save('srv', :'b', '{"address":"ул. Дом, 5","note":"","lat":40.5,"lng":72.8}', 150) as q \gset
select public.reserve_box(:'b', 1, 'Доставка', '+996700000103', :'q') as d \gset
select :'d'::jsonb->>'token' as td, :'d'::jsonb->>'id' as did, :'d'::jsonb->>'code' as dc \gset
select pg_temp.fails(format('select public.reserve_box(%L, 1, %L, %L, %L)', :'b', 'Bek', '+996700000104', :'q'), 'quote_expired');
select public.server_pay_start('srv', :'td') as pay3 \gset
select pg_temp.ok((:'pay3'::jsonb->>'amount')::int = 250, 'food plus delivery');
select pg_temp.fails(format('select public.partner_call_courier(%L, %L)', :'p1', :'did'), 'too_late'); -- unpaid
select public.server_paid('srv', (:'pay3'::jsonb->>'payId')::uuid, 'txn6', 250);
select pg_temp.fails(format('select public.partner_redeem(%L, %L)', :'p1', :'dc'), 'bad_code'); -- a code cannot take a delivery order
select pg_temp.ok((select x->'delivery'->>'address' from jsonb_array_elements(public.partner_state(:'p1')->'orders') x where x->>'id' = :'did') = '', 'venue does not see the address');
select public.partner_call_courier(:'p1', :'did');
select pg_temp.fails(format('select public.partner_cancel_order(%L, %L)', :'p1', :'did'), 'too_late');
select public.server_deliveries('srv') as list \gset
select pg_temp.ok(jsonb_array_length(:'list'::jsonb) = 1 and public.server_deliveries('srv') = '[]', 'one worker per delivery');
select public.server_delivery_set('srv', :'did', 1, 'failed', 'c1', null, null, 'performer_not_found');
select pg_temp.ok((select count(*) from jsonb_array_elements(public.admin_state('adm')->'attention') x where x->>'id' = :'did') = 1, 'admin told that no courier came');
select public.partner_call_courier(:'p1', :'did');
select public.server_delivery_set('srv', :'did', 1, 'delivered', 'c1', null, null, null); -- stale answer about the first courier
select pg_temp.ok(public.get_orders(array[:'td'])->0->'delivery'->>'state' = 'searching', 'stale answer ignored');
select public.server_delivery_set('srv', :'did', 2, 'on_way', 'c2', 'https://t', 140, null);
select pg_temp.ok(public.get_orders(array[:'td'])->0->>'status' = 'picked_up', 'courier has the bag');
select public.server_delivery_set('srv', :'did', 2, 'returned', null, null, null, 'returning');
select pg_temp.ok((public.get_orders(array[:'td'])->0->>'problemOpen')::boolean, 'returned bag needs a person');
select public.admin_resolve('adm', :'did', true);
select pg_temp.ok(public.get_orders(array[:'td'])->0->>'payment' = 'refund_due', 'undelivered refunded');
-- the venue forgot to send it
select public.server_quote_save('srv', :'b', '{"address":"ул. Дом, 5"}', 150) as q2 \gset
select public.reserve_box(:'b', 1, 'Забыли', '+996700000105', :'q2')->>'token' as t6 \gset
select public.server_paid('srv', (public.server_pay_start('srv', :'t6')->>'payId')::uuid, 'txn7', 250);
reset role;
update public.boxes set starts_at = now() - interval '3 hours', ends_at = now() - interval '1 hour' where id = :'b';
select private.tidy();
select pg_temp.ok((public.get_orders(array[:'t6'])->0->>'payment') = 'refund_due' and (public.get_orders(array[:'t'])->0->>'status') = 'no_show', 'unsent delivery refunded, no-show kept');

-- paid at the venue: commission is owed
set role anon;
select public.admin_config('adm', 'at_pickup', 'off', '', '', 'https://a.b');
select public.partner_publish(:'p1', jsonb_build_object('kind','surprise','category','bakery','price',150,'value',300,'qty',2,'start',now() - interval '1 minute','end',now() + interval '2 hours','note','cash'));
select x->>'id' as b3 from jsonb_array_elements(public.get_boxes('osh')) x where x->>'note' = 'cash' \gset
select public.partner_redeem(:'p1', public.reserve_box(:'b3', 1, 'Наличка', '+996700000106')->>'code');
select pg_temp.ok((public.partner_state(:'p1')->>'due')::int = 30 and (public.admin_state('adm')->'dues'->0->>'sum')::int = 30, 'commission owed');
select pg_temp.fails(format('select public.admin_dues_paid(%L, %L, 10)', 'adm', :'v1'), 'changed');
select public.admin_dues_paid('adm', :'v1', 30);
select pg_temp.ok(public.admin_state('adm')->'dues' = '[]', 'commission settled');
select public.partner_payout_to(:'p1', 'Finik 0555 000 001');

-- launch, once
select pg_temp.fails($q$select public.admin_go_live('nope', 'online')$q$, 'forbidden');
select public.admin_go_live('adm', 'at_pickup');
select pg_temp.fails($q$select public.admin_go_live('adm', 'online')$q$, 'forbidden');
select pg_temp.fails($q$select public.admin_config('adm','test','off','','','https://a.b')$q$, 'bad_input');
select pg_temp.ok((public.admin_state('adm')->>'live')::boolean and public.admin_state('adm')->'refunds' = '[]', 'live and clean');
reset role;
\echo database2 ok
