import type { AdminState, Box, BoxInput, DeliveryTo, Order, PartnerState, PayQr, Review, ServerStatus, ShopConfig, VenueInput, VenueStatus } from "../types";

/** Everything the screens need. Implemented by `demo.ts` (on-device data) and `supabase.ts`. Failures throw ApiError. */
export interface Api {
  demo: boolean;
  config(): Promise<ShopConfig>;
  boxes(city: string): Promise<Box[]>;
  box(id: string): Promise<Box | null>;
  reviews(venueId: string): Promise<Review[]>;
  applyVenue(v: VenueInput): Promise<void>;

  /** The price of a courier, valid for ten minutes. */
  quote(boxId: string, to: DeliveryTo): Promise<{ id: string; fee: number }>;
  reserve(p: { boxId: string; qty: number; name: string; phone: string; quoteId?: string }): Promise<Order>;
  /** Address of the provider's payment page. */
  payUrl(token: string, lang: string): Promise<string>;
  payTest(token: string): Promise<void>;
  /** "I have paid": payer is the sender's name in the bank. */
  claimPaid(token: string, payer: string): Promise<void>;
  orders(tokens: string[]): Promise<Order[]>;
  cancel(token: string): Promise<void>;
  /** The box was not handed over. */
  report(token: string, text: string): Promise<void>;
  rate(token: string, stars: number, comment: string): Promise<void>;

  /** null means the link is missing, revoked or wrong. */
  partner(token: string): Promise<PartnerState | null>;
  publish(token: string, b: BoxInput): Promise<void>;
  repeatLast(token: string): Promise<void>;
  setClosedToday(token: string, closed: boolean): Promise<void>;
  removeBox(token: string, boxId: string): Promise<void>;
  redeem(token: string, code: string): Promise<Order>;
  callCourier(token: string, orderId: string): Promise<void>;
  /** Asks the server to refresh running deliveries. Never fails. */
  syncDeliveries(): Promise<void>;
  setPayoutTo(token: string, text: string): Promise<void>;
  cancelBooking(token: string, orderId: string): Promise<void>;
  /** Issues a till-only link secret and revokes the previous one. */
  newCashierLink(token: string): Promise<string>;

  admin(token: string): Promise<AdminState | null>;
  setVenueStatus(token: string, venueId: string, status: VenueStatus): Promise<void>;
  setVerified(token: string, venueId: string, on: boolean): Promise<void>;
  resolveProblem(token: string, orderId: string, refund: boolean): Promise<void>;
  /** Issues a new venue link secret and revokes the previous one. */
  newVenueLink(token: string, venueId: string): Promise<string>;
  hideBox(token: string, boxId: string, hidden: boolean): Promise<void>;
  /** Whether the transfer has arrived. "late": it has, but the box is gone, so it goes to refunds. */
  checkPayment(token: string, orderId: string, ok: boolean): Promise<"paid" | "late" | "rejected">;
  savePayQr(token: string, qr: PayQr): Promise<void>;
  markPayoutSent(token: string, payoutId: string): Promise<void>;
  markRefunded(token: string, orderId: string): Promise<void>;
  markDuesPaid(token: string, venueId: string, sum: number): Promise<void>;
  markExtraReturned(token: string, txn: string): Promise<void>;
  serverStatus(): Promise<ServerStatus>;
  saveConfig(token: string, c: ShopConfig): Promise<void>;
  /** Once: deletes demo venues and test orders. */
  goLive(token: string, payment: "at_pickup" | "online" | "qr"): Promise<void>;
}
