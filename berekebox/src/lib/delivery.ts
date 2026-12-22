import type { DeliveryState } from "./types";

/** Yandex Delivery works in these cities of Kyrgyzstan. Mirrored in `server_quote_start`. */
const names: Record<string, string> = { osh: "Ош", bishkek: "Бишкек", "jalal-abad": "Джалал-Абад" };
export const deliversIn = (city: string) => city in names;
export const cityNameRu = (city: string) => names[city] ?? "";
export const MAX_KM = 15;
/** A courier needs time to arrive before the window closes. */
export const deliveryOpen = (box: { end: string }) => +new Date(box.end) - Date.now() > 20 * 6e4;

/** The price can move between checkout and pickup: a 10% margin, rounded up to 10 som. */
export const feeFor = (price: number) => Math.ceil((price * 1.1) / 10) * 10;
/** Above this the claim is not confirmed, so the platform never pays for an unexpectedly dear ride. */
export const costLimit = (fee: number) => Math.round(fee * 1.25);

/** Test mode: an invented price and a courier that arrives within a minute. */
export const simFee = (km: number) => feeFor(90 + 25 * km);
export function simState(since: string, now = Date.now()): DeliveryState {
  const s = (now - +new Date(since)) / 1000;
  return s < 15 ? "searching" : s < 30 ? "to_venue" : s < 60 ? "on_way" : "delivered";
}
