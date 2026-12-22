import { rpc } from "@/lib/api/supabase";
import { createPayment } from "@/lib/server/finik";
import { answer, serverSecret } from "@/lib/server/http";

/** Opens (or reopens) the payment page of an unpaid booking. */
export async function POST(req: Request) {
  return answer(async () => {
    const { token, lang } = await req.json();
    const p_secret = serverSecret();
    const o = await rpc<{ payId: string; amount: number; payBy: string; url: string | null; venue: string }>("server_pay_start", { p_secret, p_token: String(token) });
    if (o.url) return { url: o.url };
    const locale = ["ru", "ky", "uz", "en"].includes(lang) ? lang : "ru";
    const { origin } = new URL(req.url);
    // The order's secret stays on the phone: the return page finds the latest booking there.
    const url = await createPayment({ id: o.payId, amount: o.amount, until: o.payBy, lang: locale, title: o.venue, redirect: `${origin}/${locale}/orders/back`, webhook: `${origin}/api/finik` });
    await rpc("server_pay_url", { p_secret, p_pay_id: o.payId, p_url: url });
    return { url };
  });
}
