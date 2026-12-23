import { ApiError, type Order } from "../types";
import type { Api } from "./contract";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Every call is one database function; it checks the caller's secret itself and raises a short error code. */
export async function rpc<T = void>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${url}/rest/v1/rpc/${name}`, { method: "POST", headers: { apikey: key!, "Content-Type": "application/json" }, body: JSON.stringify(args), cache: "no-store", signal: AbortSignal.timeout(15_000) });
  } catch {
    throw new ApiError("unknown");
  }
  const text = await res.text();
  if (!res.ok) {
    let code = "unknown";
    try {
      code = JSON.parse(text).message;
    } catch {
      /* not JSON: a gateway error page */
    }
    throw new ApiError(code);
  }
  return (text ? JSON.parse(text) : undefined) as T;
}
/** Our own server routes, for what needs keys. */
async function server<T>(path: string, body: object): Promise<T> {
  const res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(30_000) }).catch(() => null);
  const json = await res?.json().catch(() => null);
  if (!res?.ok || !json) throw new ApiError(json?.error ?? "unknown");
  return json;
}
const isUuid = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

export const supabaseApi: Api = {
  demo: false,
  config: () => rpc("shop_config"),
  boxes: (city) => rpc("get_boxes", { p_city: city }),
  box: async (id) => (isUuid(id) ? rpc("get_box", { p_id: id }) : null),
  reviews: (id) => rpc("get_reviews", { p_venue: id }),
  applyVenue: (v) => rpc("apply_venue", { p_name: v.name, p_category: v.category, p_city: v.city, p_address: v.address, p_lat: v.lat, p_lng: v.lng, p_contact: v.contact, p_phone: v.phone }),

  reserve: (p) => rpc<Order>("reserve_box", { p_box: p.boxId, p_qty: p.qty, p_name: p.name, p_phone: p.phone, p_quote: p.quoteId ?? null }),
  quote: (boxId, to) => server("/api/delivery/quote", { boxId, ...to }),
  payUrl: async (token, lang) => (await server<{ url: string }>("/api/pay", { token, lang })).url,
  payTest: (token) => rpc("pay_test", { p_token: token }),
  claimPaid: (token, payer) => rpc("claim_paid", { p_token: token, p_payer: payer }),
  orders: (tokens) => rpc("get_orders", { p_tokens: tokens }),
  cancel: (token) => rpc("cancel_order", { p_token: token }),
  rate: (token, stars, comment) => rpc("rate_order", { p_token: token, p_stars: stars, p_comment: comment }),
  report: (token, text) => rpc("report_problem", { p_token: token, p_text: text }),

  partner: (token) => rpc("partner_state", { p_token: token }),
  publish: (token, box) => rpc("partner_publish", { p_token: token, p_box: box }),
  repeatLast: (token) => rpc("partner_repeat", { p_token: token }),
  setClosedToday: (token, closed) => rpc("partner_closed", { p_token: token, p_closed: closed }),
  removeBox: (token, id) => rpc("partner_remove_box", { p_token: token, p_box: id }),
  redeem: (token, code) => rpc("partner_redeem", { p_token: token, p_code: code }),
  callCourier: (token, id) => rpc("partner_call_courier", { p_token: token, p_order: id }),
  syncDeliveries: () => server<void>("/api/delivery/sync", {}).catch(() => {}),
  setPayoutTo: (token, text) => rpc("partner_payout_to", { p_token: token, p_text: text }),
  cancelBooking: (token, id) => rpc("partner_cancel_order", { p_token: token, p_order: id }),
  newCashierLink: (token) => rpc("partner_cashier_link", { p_token: token }),

  admin: (token) => rpc("admin_state", { p_token: token }),
  setVenueStatus: (token, id, status) => rpc("admin_venue_status", { p_token: token, p_venue: id, p_status: status }),
  setVerified: (token, id, on) => rpc("admin_verify", { p_token: token, p_venue: id, p_on: on }),
  newVenueLink: (token, id) => rpc("admin_venue_link", { p_token: token, p_venue: id }),
  hideBox: (token, id, hidden) => rpc("admin_hide_box", { p_token: token, p_box: id, p_hidden: hidden }),
  checkPayment: (token, id, ok) => rpc("admin_payment", { p_token: token, p_order: id, p_ok: ok }),
  savePayQr: (token, qr) => rpc("admin_pay_qr", { p_token: token, p_text: qr.text, p_name: qr.name, p_phone: qr.phone }),
  markPayoutSent: (token, id) => rpc("admin_payout_sent", { p_token: token, p_payout: id }),
  markRefunded: (token, id) => rpc("admin_refunded", { p_token: token, p_order: id }),
  markDuesPaid: (token, id, sum) => rpc("admin_dues_paid", { p_token: token, p_venue: id, p_sum: sum }),
  markExtraReturned: (token, txn) => rpc("admin_extra_returned", { p_token: token, p_txn: txn }),
  serverStatus: () => fetch("/api/status").then((r) => r.json()),
  saveConfig: (token, c) => rpc("admin_config", { p_token: token, p_payment: c.payment, p_delivery: c.delivery, p_support: c.support, p_operator: c.operator, p_url: location.origin }),
  goLive: (token, payment) => rpc("admin_go_live", { p_token: token, p_payment: payment }),
  resolveProblem: (token, id, refund) => rpc("admin_resolve", { p_token: token, p_order: id, p_refund: refund }),
};
