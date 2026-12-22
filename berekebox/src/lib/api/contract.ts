import type { AdminState, Box, BoxInput, Order, PartnerState, PaymentMode, Review, VenueInput, VenueStatus } from "../types";

/** Everything the screens need. Implemented by `demo.ts` (on-device data) and `supabase.ts`. Failures throw ApiError. */
export interface Api {
  demo: boolean;
  paymentMode(): Promise<PaymentMode>;
  boxes(city: string): Promise<Box[]>;
  box(id: string): Promise<Box | null>;
  reviews(venueId: string): Promise<Review[]>;
  applyVenue(v: VenueInput): Promise<void>;

  reserve(p: { boxId: string; qty: number; name: string; phone: string }): Promise<Order>;
  payTest(token: string): Promise<void>;
  orders(tokens: string[]): Promise<Order[]>;
  cancel(token: string): Promise<void>;
  rate(token: string, stars: number, comment: string): Promise<void>;

  /** null means the link is missing, revoked or wrong. */
  partner(token: string): Promise<PartnerState | null>;
  publish(token: string, b: BoxInput): Promise<void>;
  repeatLast(token: string): Promise<void>;
  setClosedToday(token: string, closed: boolean): Promise<void>;
  removeBox(token: string, boxId: string): Promise<void>;
  redeem(token: string, code: string): Promise<Order>;

  admin(token: string): Promise<AdminState | null>;
  setVenueStatus(token: string, venueId: string, status: VenueStatus): Promise<void>;
  /** Issues a new venue link secret and revokes the previous one. */
  newVenueLink(token: string, venueId: string): Promise<string>;
  hideBox(token: string, boxId: string, hidden: boolean): Promise<void>;
  markPayoutSent(token: string, payoutId: string): Promise<void>;
  markRefunded(token: string, orderId: string): Promise<void>;
}
