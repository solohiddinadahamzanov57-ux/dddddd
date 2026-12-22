export type Category = "bakery" | "samsa" | "sweets" | "coffee" | "meals" | "grocery";
export const categories: Category[] = ["bakery", "samsa", "sweets", "coffee", "meals", "grocery"];

export type VenueStatus = "pending" | "active" | "blocked";
export type Venue = {
  id: string;
  name: string;
  category: Category;
  city: string;
  address: string;
  lat: number;
  lng: number;
  phone: string;
  rating: number | null;
  reviews: number;
  status: VenueStatus;
  /** Reduced 10% commission applies until this moment. */
  promoUntil: string | null;
  demo: boolean;
};

/** Venue fields that are safe to show to anyone. */
export type PublicVenue = Omit<Venue, "status" | "promoUntil">;

export type Box = {
  id: string;
  venue: PublicVenue;
  category: Category;
  note: string;
  price: number;
  value: number;
  total: number;
  left: number;
  start: string;
  end: string;
  hidden: boolean;
};

export type OrderStatus = "awaiting_payment" | "reserved" | "picked_up" | "cancelled" | "no_show";
export type PaymentStatus = "unpaid" | "paid" | "refund_due" | "refunded";
export type Order = {
  /** Secret held only by the buyer's device; empty in venue/admin views. */
  token: string;
  id: string;
  code: string;
  status: OrderStatus;
  payment: PaymentStatus;
  qty: number;
  amount: number;
  commission: number;
  name: string;
  phone: string;
  stars: number | null;
  createdAt: string;
  payBy: string | null;
  box: Box;
};

export type Review = { name: string; stars: number; comment: string; createdAt: string };
export type Payout = { id: string; day: string; gross: number; commission: number; net: number; boxes: number; status: "pending" | "sent"; venueName: string };
/** at_pickup: pay the venue directly. test: simulated MBank screen, no money moves. mbank: real acquiring. */
export type PaymentMode = "at_pickup" | "test" | "mbank";

export type BoxInput = { price: number; value: number; qty: number; start: string; end: string; note: string; category: Category };
export type VenueInput = { name: string; category: Category; city: string; address: string; lat: number; lng: number; contact: string; phone: string };

export type PartnerState = { venue: Venue; closedToday: boolean; boxes: Box[]; last: BoxInput | null; orders: Order[]; payouts: Payout[]; telegramCode: string | null };
export type AdminVenue = Venue & { contact: string; boxesToday: number };
export type AdminState = {
  venues: AdminVenue[];
  boxes: Box[];
  payouts: Payout[];
  refunds: Order[];
  stats: { activeVenues: number; listed: number; pickedUp: number; noShow: number; revenue: number; commission: number; avgRating: number | null };
  paymentMode: PaymentMode;
};

export class ApiError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}
