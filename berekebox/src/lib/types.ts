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
  /** Someone from the team visited the venue. */
  verified: boolean;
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
  /** surprise: unknown contents. item: one named product close to its best-before date. */
  kind: "surprise" | "item";
  title: string;
  bestBefore: string | null;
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
  /** Transfer to our QR code. checking: the buyer says it is sent. rejected: no transfer was found. */
  claim: "checking" | "rejected" | null;
  /** The venue's screen has shown this booking. */
  seen: boolean;
  problem: string | null;
  problemOpen: boolean;
  /** null: the buyer comes for it. The fee is on top of `amount`. The address is empty in venue views. */
  delivery: { state: DeliveryState; fee: number; track: string | null; address: string } | null;
  box: Box;
};

/** waiting: the venue has not called a courier yet. failed: no courier came, the venue may call again. returned: the courier brought it back. */
export type DeliveryState = "waiting" | "searching" | "to_venue" | "on_way" | "delivered" | "failed" | "returned";
export type DeliveryTo = { address: string; note: string; lat: number; lng: number };

export type Review = { name: string; stars: number; comment: string; createdAt: string };
export type Payout = { id: string; day: string; gross: number; commission: number; net: number; boxes: number; status: "pending" | "sent"; venueName: string; /** Admin only: where to transfer. */ payoutTo?: string };
/** at_pickup: pay the venue directly. test: simulated payment page, no money moves. online: a real payment provider. qr: a bank transfer to our QR code that the admin checks by hand. */
export type PaymentMode = "at_pickup" | "test" | "online" | "qr";

export type DeliveryMode = "off" | "test" | "on";
export type ShopConfig = { payment: PaymentMode; delivery: DeliveryMode; /** Phone, "" when unset. */ support: string; /** Legal name of the seller of the service. */ operator: string; qr: PayQr | null };
/** What our payment QR says ("" without one), whose name the bank shows, and a phone for transfers ("" without one). */
export type PayQr = { text: string; name: string; phone: string };
/** Which services have their keys on the app server. */
export type ServerStatus = { server: boolean; finik: "beta" | "prod" | null; yandex: boolean };

export type BoxInput = Pick<Box, "kind" | "title" | "bestBefore"> & { price: number; value: number; qty: number; start: string; end: string; note: string; category: Category };
export type VenueInput = { name: string; category: Category; city: string; address: string; lat: number; lng: number; contact: string; phone: string };

/** ready: waits for our transfer. today: handed over, counted tonight. coming: paid, not collected yet. */
export type Balance = { ready: number; today: number; coming: number };
export type WeekStats = { boxes: number; earned: number; noShow: number; buyers: number };
/** A cashier sees bookings only: no payouts, stats or publishing. */
export type PartnerState = { role: "partner" | "cashier"; week: WeekStats | null; venue: Venue; closedToday: boolean; boxes: Box[]; last: BoxInput | null; orders: Order[]; payouts: Payout[]; telegramCode: string | null; balance?: Balance; /** Commission owed for boxes paid at the venue. Owner only. */ due?: number; payoutTo?: string };
export type AdminVenue = Venue & { contact: string; boxesToday: number };
export type AdminState = {
  venues: AdminVenue[];
  boxes: Box[];
  payouts: Payout[];
  refunds: Order[];
  /** Complaints, and bookings a venue has not looked at shortly before pickup. */
  attention: Order[];
  stats: { activeVenues: number; listed: number; pickedUp: number; noShow: number; /** Prepaid no-shows: the platform keeps the whole amount. */ kept: number; revenue: number; commission: number; avgRating: number | null };
  /** Transfers that buyers say they made. */
  checks: (Order & { payer: string; claimedAt: string })[];
  /** Owed to all venues together. */
  owed: number;
  /** Link that connects the admin's own Telegram; null when done or without a bot. */
  telegramCode: string | null;
  config: ShopConfig;
  live: boolean;
  demoVenues: number;
  telegram: boolean;
  dues: { venueId: string; name: string; phone: string; sum: number }[];
  /** Paid twice or with a wrong sum. */
  extra: { txn: string; amount: number; name: string; phone: string }[];
};

export class ApiError extends Error {
  code: string;
  constructor(code: string) {
    super(code);
    this.code = code;
  }
}
