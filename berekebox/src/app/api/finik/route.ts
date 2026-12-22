import { rpc } from "@/lib/api/supabase";
import { canonical, finik, verify } from "@/lib/server/finik";
import { serverSecret } from "@/lib/server/http";

/** Payment confirmations. Finik repeats them until it gets 200, so anything we could not store answers with an error. */
export async function POST(req: Request) {
  const c = finik();
  if (!c) return new Response(null, { status: 404 });
  const body = await req.json().catch(() => null);
  const time = Number(req.headers.get("x-api-timestamp"));
  if (!body || typeof body !== "object" || !(Math.abs(Date.now() - time) < 5 * 6e4)) return new Response(null, { status: 400 });
  const text = canonical(new URL(req.url).pathname, req.headers.get("host") ?? "", Object.fromEntries(req.headers), body);
  if (!verify(text, req.headers.get("signature") ?? "", c.env)) return new Response(null, { status: 401 });

  const payId = String(body.fields?.paymentId ?? "");
  if (String(body.status).toLowerCase() !== "succeeded" || !/^[0-9a-f-]{36}$/i.test(payId)) return new Response(null);
  const txn = String(body.id ?? body.transactionId);
  const result = await rpc<string>("server_paid", { p_secret: serverSecret(), p_pay_id: payId, p_txn: txn, p_amount: Math.floor(Number(body.amount)) }).catch((e) => {
    console.error("payment not stored", txn, e);
    return null;
  });
  if (result === "unknown" || result === "extra") console.error("payment needs attention", result, txn, payId);
  return new Response(null, { status: result ? 200 : 500 });
}
