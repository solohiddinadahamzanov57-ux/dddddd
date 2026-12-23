# BerekeBox

Surprise boxes of leftover food for pickup, across Kyrgyzstan. Next.js, Supabase, Vercel.

```
npm install
npm run dev
```

Without environment variables the app runs on invented, on-device demo data.
To use the database, copy `.env.example` to `.env.local` and fill in the project address and publishable key.

## Database
`supabase/migrations` holds the schema, access functions and scheduled jobs; `demo.sql` adds invented venues.
`supabase/test.sql` and `test2.sql` test them on a local Postgres that has the `anon` and `authenticated` roles (order: 0001, test, 0003, 0004, 0005, 0006, test2, test3).
Going live is a button at the bottom of the admin page: it deletes demo venues and test orders, once.

An admin link is `/ru/admin#<secret>`; only the hash is stored. To issue one, generate a long random secret and run:
`insert into access_links (token_hash, role) values (decode('<sha256 of the secret, hex>', 'hex'), 'admin');`

## Telegram alerts (optional)
1. Create a bot with BotFather. Save its token in Supabase Vault as `telegram_bot_token`, and its username in `private.settings` as `telegram_bot`.
2. Set `TELEGRAM_WEBHOOK_SECRET` on Vercel, and call Telegram's `setWebhook` with `https://<domain>/api/telegram` and the same `secret_token`.

## Payment by QR transfer
In the admin page upload a screenshot of your bank's QR code or enter the phone number for transfers (or both), enter the recipient name, choose "My QR" and save. Buyers transfer to that code and press "I've paid"; each transfer waits under "Transfers to check" until the admin confirms it against the bank account. An unconfirmed transfer never gives out a box. To hear about transfers at once, connect the Telegram bot and press the button in the same section.

## Online payment (Finik)
1. In the admin page press "Create Finik keys". Upload `finik_public.pem` in Finik's account, section Keys, client type Web.
2. On Vercel set `FINIK_API_KEY`, `FINIK_ACCOUNT_ID`, `FINIK_PRIVATE_KEY` (contents of `finik_private.pem`) and `FINIK_ENV=prod`, then redeploy.
3. The admin page shows "Connected"; choose Online and save.

`/api/pay` opens a payment page, `/api/finik` receives signed confirmations. The site must be reachable from outside, so this does not work on a protected preview.

## Delivery (Yandex)
Set `YANDEX_DELIVERY_TOKEN` on Vercel, redeploy, choose Yandex in the admin page. The venue calls the courier when the box is packed; `/api/delivery/sync` follows it, driven by open pages and by a database job every minute.

`SERVER_SECRET` must be set for both; store its hash with
`insert into private.settings values ('server_hash', '<sha256 of the secret, hex>');`
