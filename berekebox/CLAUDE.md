# BerekeBox

PWA for Kyrgyzstan: venues sell leftover food as discounted surprise boxes, buyers pick them up with a 4-digit code.
This folder is a self-contained project. The rest of the repository (Driver Desk, RentOS) is unrelated: do not touch it.

## Rules
- Languages ru, ky, uz (Latin), en. Edit `scripts/messages.tsv`, then `node scripts/build-messages.mjs`. Never edit `messages/*.json` by hand.
- All windows are Asia/Bishkek time, whatever the device zone. Use `src/lib/time.ts`.
- Money is whole som. Commission lives in `src/lib/money.ts` and, authoritatively, in the database.
- Screens talk only to `src/lib/api` (`contract.ts`). `demo.ts` keeps data on the device, `supabase.ts` is the real backend.
- The repository is public: no secrets, tokens, personal data or business plans in it.
- Keys are used only in `src/lib/server` and `src/app/api`. The database trusts the app server by `SERVER_SECRET`, never by origin.
- `amount` on an order is food only; the courier fee is separate and carries no commission.
- Colours come from the tokens in `globals.css`; the ram's-horn ornament in `art.tsx` is the only decoration.

## Checks
`npm test`, `npm run typecheck`, `npm run build`, then `npx next start -p 3100` and `BASE=http://localhost:3100 npm run test:e2e`.
`e2e/live.mjs` walks buyer, owner, cashier and admin through the real database (test payment mode only).
