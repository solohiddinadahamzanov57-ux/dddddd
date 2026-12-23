-- Transfers can go to a phone number too, with or without a QR code. 'pay_qr' is then an empty string.
create or replace function public.shop_config() returns jsonb language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('payment', private.setting('payment_mode'), 'delivery', case when private.setting('payment_mode') = 'at_pickup' then 'off' else private.setting('delivery') end,
    'support', coalesce(private.setting('support'), ''), 'operator', coalesce(private.setting('operator'), ''),
    'qr', case when private.setting('pay_qr') is not null then jsonb_build_object('text', private.setting('pay_qr'), 'name', private.setting('pay_qr_name'), 'phone', coalesce(private.setting('pay_phone'), '')) end)
$$;

drop function public.admin_pay_qr(text, text, text);
create function public.admin_pay_qr(p_token text, p_text text, p_name text, p_phone text default '') returns void language plpgsql security definer set search_path = '' as $$
declare t text := trim(coalesce(p_text, '')); f text := coalesce(p_phone, '');
begin
  perform private.need_admin(p_token);
  if (t = '' and f = '') or (t <> '' and char_length(t) not between 8 and 1000) or f !~ '^(\+\d{10,15})?$' or char_length(trim(coalesce(p_name, ''))) not between 2 and 80 then raise exception 'bad_input'; end if;
  perform private.put_setting('pay_qr', t);
  perform private.put_setting('pay_qr_name', trim(p_name));
  perform private.put_setting('pay_phone', f);
end $$;
revoke execute on function public.admin_pay_qr(text, text, text, text) from public;
grant execute on function public.admin_pay_qr(text, text, text, text) to anon, authenticated;
