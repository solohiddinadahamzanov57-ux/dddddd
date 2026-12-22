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
const isUuid = (id: string) => /^[0-9a-f-]{36}$/i.test(id);

export const supabaseApi: Api = {
  demo: false,
  paymentMode: () => rpc("payment_mode"),
  boxes: (city) => rpc("get_boxes", { p_city: city }),
  box: async (id) => (isUuid(id) ? rpc("get_box", { p_id: id }) : null),
  reviews: (id) => rpc("get_reviews", { p_venue: id }),
  applyVenue: (v) => rpc("apply_venue", { p_name: v.name, p_category: v.category, p_city: v.city, p_address: v.address, p_lat: v.lat, p_lng: v.lng, p_contact: v.contact, p_phone: v.phone }),

  reserve: (p) => rpc<Order>("reserve_box", { p_box: p.boxId, p_qty: p.qty, p_name: p.name, p_phone: p.phone }),
  payTest: (token) => rpc("pay_test", { p_token: token }),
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
  cancelBooking: (token, id) => rpc("partner_cancel_order", { p_token: token, p_order: id }),
  newCashierLink: (token) => rpc("partner_cashier_link", { p_token: token }),

  admin: (token) => rpc("admin_state", { p_token: token }),
  setVenueStatus: (token, id, status) => rpc("admin_venue_status", { p_token: token, p_venue: id, p_status: status }),
  setVerified: (token, id, on) => rpc("admin_verify", { p_token: token, p_venue: id, p_on: on }),
  newVenueLink: (token, id) => rpc("admin_venue_link", { p_token: token, p_venue: id }),
  hideBox: (token, id, hidden) => rpc("admin_hide_box", { p_token: token, p_box: id, p_hidden: hidden }),
  markPayoutSent: (token, id) => rpc("admin_payout_sent", { p_token: token, p_payout: id }),
  markRefunded: (token, id) => rpc("admin_refunded", { p_token: token, p_order: id }),
  resolveProblem: (token, id, refund) => rpc("admin_resolve", { p_token: token, p_order: id, p_refund: refund }),
};
