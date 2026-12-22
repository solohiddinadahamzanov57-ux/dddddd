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
`supabase/test.sql` tests the first migration on a local Postgres that has the `anon` and `authenticated` roles.
`supabase/go-live.sql` deletes demo venues and test orders. Run it once, by hand, just before the public launch.

An admin link is `/ru/admin#<secret>`; only the hash is stored. To issue one, generate a long random secret and run:
`insert into access_links (token_hash, role) values (decode('<sha256 of the secret, hex>', 'hex'), 'admin');`

## Telegram alerts (optional)
1. Create a bot with BotFather. Save its token in Supabase Vault as `telegram_bot_token`, and its username in `private.settings` as `telegram_bot`.
2. Set `TELEGRAM_WEBHOOK_SECRET` on Vercel, and call Telegram's `setWebhook` with `https://<domain>/api/telegram` and the same `secret_token`.
