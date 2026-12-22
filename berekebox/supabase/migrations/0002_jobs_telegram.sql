-- Scheduled jobs and Telegram alerts to venues.
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('tidy', '* * * * *', 'select private.tidy()');
select cron.schedule('nightly-payouts', '30 18 * * *', 'select private.nightly_payouts()'); -- 00:30 in Bishkek

-- Off until both exist: private.settings 'telegram_bot' (bot username) and Vault secret 'telegram_bot_token'.
create function private.telegram(p_chat bigint, p_text text) returns void language plpgsql security definer set search_path = '' as $$
declare tok text;
begin
  select decrypted_secret into tok from vault.decrypted_secrets where name = 'telegram_bot_token';
  if tok is null or p_chat is null then return; end if;
  perform net.http_post(url := 'https://api.telegram.org/bot' || tok || '/sendMessage', body := jsonb_build_object('chat_id', p_chat, 'text', p_text));
end $$;
revoke execute on function private.telegram(bigint, text) from public;

create function private.order_alert() returns trigger language plpgsql security definer set search_path = '' as $$
declare v public.venues; b public.boxes;
begin
  if new.status not in ('reserved', 'cancelled') or (tg_op = 'UPDATE' and (old.status = new.status or old.status not in ('awaiting_payment', 'reserved') or (old.status = 'awaiting_payment' and new.status = 'cancelled'))) then return new; end if;
  select * into b from public.boxes where id = new.box_id;
  select * into v from public.venues where id = b.venue_id;
  -- An alert must never break a booking.
  begin
    perform private.telegram(v.telegram_chat_id, case new.status when 'reserved' then '🟢 ' else '🔴 Отмена / Bekor / Жокко чыкты: ' end || new.name || ' × ' || new.qty || E'\n'
      || to_char(b.starts_at at time zone 'Asia/Bishkek', 'HH24:MI') || '–' || to_char(b.ends_at at time zone 'Asia/Bishkek', 'HH24:MI') || ', ' || new.amount || ' сом');
  exception when others then raise warning 'telegram: %', sqlerrm;
  end;
  return new;
end $$;
create trigger order_alert after insert or update of status on public.orders for each row execute function private.order_alert();
revoke execute on function private.order_alert() from public;

-- Called by /api/telegram when a venue presses Start with its personal code.
create function public.telegram_link(p_code text, p_chat bigint) returns text language sql security definer set search_path = '' as $$
  update public.venues set telegram_chat_id = p_chat, telegram_code = replace(gen_random_uuid()::text, '-', '') where telegram_code = p_code and char_length(p_code) = 32 returning name
$$;
revoke execute on function public.telegram_link(text, bigint) from public;
grant execute on function public.telegram_link(text, bigint) to anon, authenticated;
