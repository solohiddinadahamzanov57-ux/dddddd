-- Run once, by hand, before the public launch. DELETES demo venues and every test order.
-- payment_mode: 'at_pickup' (buyer pays the venue) until a payment provider is connected, then 'online'.
begin;
select cron.unschedule('demo-day');
drop function private.demo_day();
drop table private.demo_boxes;
delete from public.venues where is_demo;
delete from public.orders;
delete from public.payouts;
update public.boxes set remaining = total;
update public.venues set rating_sum = 0, rating_count = 0;
update private.settings set value = 'at_pickup' where key = 'payment_mode';
commit;
