-- Transfers to the platform's QR code and venue balances. Runs after 0006 and test2.sql on the same scratch database.
delete from public.orders;
delete from public.payouts;
update public.venues set promo_until = null;
select public.admin_venue_link('adm', :'v1') as p1 \gset
set role anon;
select pg_temp.fails($q$select public.admin_pay_qr('nope','https://bank/qr','Я')$q$, 'forbidden');
select pg_temp.fails($q$select public.admin_config('adm','qr','off','','','https://a.b')$q$, 'bad_input'); -- no QR yet
select pg_temp.fails($q$select public.admin_pay_qr('adm','','Я','')$q$, 'bad_input');
select pg_temp.fails($q$select public.admin_pay_qr('adm','','Азиз','0555')$q$, 'bad_input');
select public.admin_pay_qr('adm', '', 'Азиз А.', '+996700000999');
select pg_temp.ok(public.shop_config()->'qr' = '{"text":"","name":"Азиз А.","phone":"+996700000999"}', 'phone without a QR');
select public.admin_pay_qr('adm', 'https://bank.example/qr/#000201', 'Азиз А.');
select public.admin_config('adm', 'qr', 'off', '', '', 'https://a.b');
select pg_temp.ok(public.shop_config()->'qr'->>'name' = 'Азиз А.', 'buyers see the QR');
select public.partner_publish(:'p1', jsonb_build_object('kind','surprise','category','bakery','price',100,'value',300,'qty',9,'start',now() - interval '1 minute','end',now() + interval '2 hours','note','qr'));
select x->>'id' as b from jsonb_array_elements(public.get_boxes('osh')) x where x->>'note' = 'qr' \gset

select public.reserve_box(:'b', 2, 'Айгерим', '+996700000201') as o \gset
select :'o'::jsonb->>'token' as t, :'o'::jsonb->>'id' as i, :'o'::jsonb->>'code' as c \gset
select pg_temp.fails(format('select public.admin_payment(%L, %L, true)', 'adm', :'i'), 'changed'); -- not claimed
select pg_temp.fails(format('select public.claim_paid(%L, %L)', :'t', ' '), 'bad_input');
select public.claim_paid(:'t', 'Айгерим К.');
select public.claim_paid(:'t', 'Другой');
select pg_temp.ok(public.get_orders(array[:'t'])->0->>'claim' = 'checking', 'buyer sees checking');
select pg_temp.ok(not public.get_orders(array[:'t'])->0 ? 'payer' and public.admin_state('adm')->'checks'->0->>'payer' = 'Айгерим К.', 'admin sees the first claim');
select pg_temp.fails(format('select public.cancel_order(%L)', :'t'), 'too_late');
select pg_temp.fails(format('select public.partner_redeem(%L, %L)', :'p1', :'c'), 'bad_code'); -- nothing before the check
reset role;
update public.orders set pay_by = now() - interval '1 hour' where id = :'i';
select private.tidy();
set role anon;
select pg_temp.ok(public.get_orders(array[:'t'])->0->>'status' = 'awaiting_payment', 'claim holds the box');
select pg_temp.fails(format('select public.admin_payment(%L, %L, true)', 'nope', :'i'), 'forbidden');
select pg_temp.ok(public.admin_payment('adm', :'i', true) = 'paid', 'confirmed');
select pg_temp.fails(format('select public.admin_payment(%L, %L, false)', 'adm', :'i'), 'changed');
select pg_temp.ok(public.partner_state(:'p1')->'balance' = '{"ready":0,"today":0,"coming":160}', 'coming');
select public.partner_redeem(:'p1', :'c') \gset r_
select pg_temp.ok(public.partner_state(:'p1')->'balance' = '{"ready":0,"today":160,"coming":0}' and (public.admin_state('adm')->>'owed')::int = 160, 'today');
reset role;
update public.orders set picked_up_at = now() - interval '1 day' where id = :'i';
select private.nightly_payouts();
set role anon;
select pg_temp.ok(public.partner_state(:'p1')->'balance' = '{"ready":160,"today":0,"coming":0}', 'ready');
select public.admin_payout_sent('adm', (public.admin_state('adm')->'payouts'->0->>'id')::uuid);
select pg_temp.ok(public.partner_state(:'p1')->'balance' = '{"ready":0,"today":0,"coming":0}' and (public.admin_state('adm')->>'owed')::int = 0, 'paid out');

-- no transfer found: the box goes back on sale, once
select public.reserve_box(:'b', 3, 'Ложь', '+996700000202') as o \gset
select :'o'::jsonb->>'token' as t, :'o'::jsonb->>'id' as i \gset
select public.claim_paid(:'t', 'Никто');
select pg_temp.ok(public.admin_payment('adm', :'i', false) = 'rejected', 'answer');
select pg_temp.ok((public.get_box(:'b')->>'left')::int = 7, 'stock is back');
select pg_temp.ok(public.get_orders(array[:'t'])->0->>'claim' = 'rejected', 'buyer is told');
select pg_temp.fails(format('select public.claim_paid(%L, %L)', :'t', 'Никто'), 'expired');

-- paid after the hold ran out: stock already returned, money goes back
select public.reserve_box(:'b', 1, 'Поздно', '+996700000203') as o \gset
select :'o'::jsonb->>'token' as t, :'o'::jsonb->>'id' as i \gset
reset role;
update public.orders set pay_by = now() - interval '5 minutes' where id = :'i';
select private.tidy();
set role anon;
select pg_temp.ok((public.get_box(:'b')->>'left')::int = 7, 'released');
select public.claim_paid(:'t', 'Поздно П.');
select pg_temp.ok(public.admin_payment('adm', :'i', true) = 'late', 'answer');
select pg_temp.ok((public.get_box(:'b')->>'left')::int = 7 and public.get_orders(array[:'t'])->0->>'payment' = 'refund_due', 'late transfer is refunded');

-- confirmed too close to the end after a long wait: our delay, so a refund
select public.reserve_box(:'b', 1, 'Ждал', '+996700000204') as o \gset
select :'o'::jsonb->>'token' as t, :'o'::jsonb->>'id' as i \gset
select public.claim_paid(:'t', 'Ждал Ж.');
reset role;
update public.orders set claimed_at = now() - interval '1 hour' where id = :'i';
update public.boxes set ends_at = now() + interval '5 minutes' where id = :'b';
set role anon;
select pg_temp.ok(public.admin_payment('adm', :'i', true) = 'late', 'answer');
select pg_temp.ok(public.get_orders(array[:'t'])->0->>'payment' = 'refund_due', 'slow check is refunded');

-- the admin's own Telegram
reset role;
select private.setting('admin_code') as ac \gset
set role anon;
select pg_temp.ok(public.telegram_link(:'ac', 77) = 'BerekeBox' and public.telegram_link(:'ac', 78) is null, 'admin chat is linked once');
reset role;
select pg_temp.ok(private.setting('admin_chat') = '77', 'admin chat');
select 'database3 ok' as result;
