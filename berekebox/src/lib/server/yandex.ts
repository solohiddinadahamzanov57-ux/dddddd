import { cityNameRu, costLimit } from "../delivery.ts";
import type { DeliveryState } from "../types";

/** Yandex Delivery express API, https://yandex.com/support/delivery-profile/en/api/express/ */
const BASE = "https://b2b.taxi.yandex.net/b2b/cargo/integration/v2";
type Point = { lat: number; lng: number };
export type Job = {
  id: string; try: number; claimId: string | null; state: DeliveryState; track: string | null; since: string; mode: string; fee: number; qty: number; amount: number; name: string; phone: string; support: string;
  to: Point & { address: string; note?: string };
  venue: Point & { name: string; phone: string; address: string };
};
export type Step = { state: DeliveryState; claim?: string; track?: string; cost?: number; error?: string };

export const yandexReady = () => !!process.env.YANDEX_DELIVERY_TOKEN;

class HttpError extends Error {
  status: number;
  constructor(status: number, text: string) {
    super(`Yandex ${status}: ${text.slice(0, 300)}`);
    this.status = status;
  }
}
async function call(path: string, body?: object, method = "POST") {
  const res = await fetch(`${BASE}/${path}`, { method, headers: { Authorization: `Bearer ${process.env.YANDEX_DELIVERY_TOKEN}`, "Accept-Language": "ru", "Content-Type": "application/json" }, body: body && JSON.stringify(body), cache: "no-store", signal: AbortSignal.timeout(12_000) });
  const text = await res.text();
  if (!res.ok) throw new HttpError(res.status, text);
  return JSON.parse(text);
}
const options = () => ({ taxi_class: process.env.YANDEX_TAXI_CLASS || "express" });
const at = (p: Point) => [p.lng, p.lat]; // longitude first
/** A box is about the size of a shopping bag. */
const goods = (qty: number) => ({ quantity: qty, weight: 1.5, size: { length: 0.3, width: 0.25, height: 0.2 } });

export async function price(from: Point & { address: string; city: string }, to: Point & { address: string }): Promise<number> {
  const city = cityNameRu(from.city);
  const r = await call("check-price", {
    items: [{ ...goods(1), pickup_point: 1, dropoff_point: 2 }],
    route_points: [{ id: 1, coordinates: at(from), fullname: `${city}, ${from.address}` }, { id: 2, coordinates: at(to), fullname: `${city}, ${to.address}` }],
    requirements: options(),
  });
  const sum = Number(r.price);
  if (!(sum > 0) || r.currency_rules?.code !== "KGS") throw new Error(`Unexpected price ${r.price} ${r.currency_rules?.code}`);
  return sum;
}

const states: Record<string, DeliveryState> = {
  performer_found: "to_venue", pickup_arrived: "to_venue", ready_for_pickup_confirmation: "to_venue",
  pickuped: "on_way", delivery_arrived: "on_way", ready_for_delivery_confirmation: "on_way", pay_waiting: "on_way",
  delivered: "delivered", delivered_finish: "delivered",
  returning: "returned", return_arrived: "returned", ready_for_return_confirmation: "returned", returned: "returned", returned_finish: "returned",
  estimating_failed: "failed", performer_not_found: "failed", failed: "failed", cancelled: "failed", cancelled_with_payment: "failed", cancelled_by_taxi: "failed", cancelled_with_items_on_hands: "failed",
};
export const stateOf = (status: string): DeliveryState => states[status] ?? "searching";

const contact = (name: string, phone: string) => ({ name, phone });
async function create(j: Job): Promise<string> {
  const r = await call(`claims/create?request_id=${j.id}-${j.try}`, {
    items: [{ ...goods(j.qty), title: "BerekeBox", pickup_point: 1, droppof_point: 2, cost_value: (j.amount / j.qty).toFixed(2), cost_currency: "KGS" }], // "droppof" is how the API spells it
    route_points: [
      { point_id: 1, visit_order: 1, type: "source", contact: contact(j.venue.name, j.venue.phone), address: { fullname: j.venue.address, coordinates: at(j.venue) }, skip_confirmation: true },
      { point_id: 2, visit_order: 2, type: "destination", contact: contact(j.name, j.phone), address: { fullname: j.to.address, coordinates: at(j.to), comment: j.to.note || undefined } },
    ],
    ...(j.support && { emergency_contact: contact("BerekeBox", j.support) }),
    client_requirements: options(),
    comment: `BerekeBox: ${j.venue.name}, ${j.name}`,
  });
  return r.id;
}

/** Moves one delivery forward as far as possible right now. `save` records the claim before anything else can fail. */
export async function advance(j: Job, save: (s: Step) => Promise<void>, pause = 1500): Promise<Step> {
  let claim = j.claimId;
  try {
    if (!claim) {
      claim = await create(j);
      await save({ state: "searching", claim });
    }
    for (let i = 0; ; i++) {
      const c = await call(`claims/info?claim_id=${claim}`, {});
      const cost = Number(c.pricing?.final_price ?? c.pricing?.offer?.price_with_vat ?? c.pricing?.offer?.price) || undefined;
      if (c.status === "ready_for_approval") {
        // Not confirming costs nothing: Yandex drops the claim after ten minutes.
        if (!cost || (c.pricing.currency && c.pricing.currency !== "KGS") || cost > costLimit(j.fee)) return { state: "failed", cost, error: `price ${cost ?? "?"} for ${j.fee}` };
        await call(`claims/accept?claim_id=${claim}`, { version: c.version });
        return { state: "searching", cost };
      }
      if ((c.status === "new" || c.status === "estimating") && i < 4) {
        await new Promise((r) => setTimeout(r, pause));
        continue;
      }
      const state = stateOf(c.status);
      const moving = state === "to_venue" || state === "on_way";
      const track = moving && !j.track ? await call(`claims/tracking-links?claim_id=${claim}`, undefined, "GET").then((r) => r.route_points?.find((p: { type: string }) => p.type === "destination")?.sharing_link).catch(() => undefined) : undefined;
      return { state, cost, track, error: state === "failed" || state === "returned" ? c.status : undefined };
    }
  } catch (e) {
    console.error("delivery", j.id, e);
    // Refused outright: say so. Anything else (timeout, 5xx, a claim being processed) is tried again with the same request id.
    const refused = e instanceof HttpError && e.status >= 400 && e.status < 500 && ![404, 409, 429].includes(e.status);
    if (!claim && (refused || Date.now() - +new Date(j.since) > 15 * 6e4)) return { state: "failed", error: (e as Error).message.slice(0, 200) };
    return { state: j.state };
  }
}
