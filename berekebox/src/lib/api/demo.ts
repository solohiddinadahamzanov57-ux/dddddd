import { distanceKm } from "../cities";
import { MAX_KM, simFee, simState } from "../delivery";
import { commission, PROMO_MONTHS, PROMO_VENUES } from "../money";
import { bishkekDay, bishkekISO, isOver, isToday } from "../time";
import { ApiError, type AdminVenue, type Box, type BoxInput, type Order, type DeliveryTo, type Payout, type PublicVenue, type Review, type ShopConfig, type Venue, type VenueStatus } from "../types";
import type { Api } from "./contract";
import { demoBoxes, demoReviews, demoVenues } from "./seed";

type Row = Omit<Box, "venue"> & { venueId: string };
type DB = { config?: ShopConfig; quotes?: Record<string, { fee: number; to: DeliveryTo }>; day: string; venues: AdminVenue[]; boxes: Row[]; orders: (Omit<Order, "box"> & { boxId: string; courierAt?: string; payer?: string; claimedAt?: string })[]; reviews: Record<string, Review[]>; payouts: Payout[]; closed: string[] };

const configOf = (db: DB): ShopConfig => db.config ?? { payment: "test", delivery: "test", support: "", operator: "", qr: null };
const uid = () => crypto.randomUUID().replaceAll("-", "");
const in2Months = () => new Date(Date.now() + PROMO_MONTHS * 30.4 * 864e5).toISOString();
const now = () => new Date().toISOString();

function seed(): DB {
  const day = bishkekDay();
  const yesterday = new Date(Date.now() - 864e5).toISOString();
  const venues = demoVenues.map(([id, name, category, city, address, lat, lng, rating, reviews], i): AdminVenue => ({
    id, name, category, city, address, lat, lng, rating, reviews, phone: "+996555000000", status: "active", promoUntil: i < 8 ? in2Months() : null, verified: true, demo: true, contact: "Demo", boxesToday: 0,
  }));
  venues.push({ ...venues[0], id: "v90", name: "Чайхана «Сулайман»", category: "meals", address: "ул. Курманжан-Датка, 5", lat: 40.5279, lng: 72.7899, rating: null, reviews: 0, verified: false, status: "pending", promoUntil: null, contact: "Азизбек" });
  return {
    day,
    venues,
    boxes: demoBoxes.map(([venueId, price, value, total, left, s, e, note, title, days], i) => ({
      id: `b${i + 1}`, venueId, kind: days == null ? ("surprise" as const) : ("item" as const), title: title ?? "", bestBefore: days == null ? null : bishkekDay(new Date(Date.now() + days * 864e5)), category: venues.find((v) => v.id === venueId)!.category, note, price, value, total, left, start: bishkekISO(day, s), end: bishkekISO(day, e), hidden: false,
    })),
    orders: [
      ["4821", "Айгерим", 1], ["7350", "Нурлан", 2], ["1946", "Bekzod", 1],
    ].map(([code, name, qty], i) => ({
      token: `seed${i}`, id: `seed${i}`, code: String(code), status: "reserved" as const, payment: i === 2 ? ("unpaid" as const) : ("paid" as const), qty: Number(qty), amount: 100 * Number(qty), commission: 10 * Number(qty), name: String(name), phone: "+996555000000", stars: null, createdAt: now(), payBy: null, claim: null, seen: true, problem: null, problemOpen: false, delivery: null, boxId: "b1",
    })),
    reviews: Object.fromEntries(venues.map((v) => [v.id, v.reviews ? demoReviews.map(([name, stars, comment]) => ({ name, stars, comment, createdAt: yesterday })) : []])),
    payouts: [{ id: "p1", day: bishkekDay(new Date(Date.now() - 864e5)), gross: 600, commission: 60, net: 540, boxes: 6, status: "sent", venueName: venues[0].name }],
    closed: [],
  };
}

const KEY = "bb:demo-db2";
function load(): DB {
  const raw = localStorage.getItem(KEY);
  if (raw) {
    const db: DB = JSON.parse(raw);
    if (db.day === bishkekDay()) return db;
  }
  const db = seed();
  save(db);
  return db;
}
const save = (db: DB) => localStorage.setItem(KEY, JSON.stringify(db));
const wait = () => new Promise((r) => setTimeout(r, 250));

const venueOf = (db: DB, id: string): Venue => db.venues.find((v) => v.id === id)!;
function toBox(db: DB, r: Row): Box {
  const { venueId, ...rest } = r;
  const { status: _s, promoUntil: _p, contact: _c, boxesToday: _b, ...venue } = venueOf(db, venueId) as AdminVenue;
  return { ...rest, venue: venue as PublicVenue };
}
const toOrder = (db: DB, o: DB["orders"][number]): Order => {
  const { boxId, ...rest } = o;
  return { ...rest, box: toBox(db, db.boxes.find((b) => b.id === boxId)!) };
};
function moveCouriers(db: DB) {
  for (const o of db.orders) {
    if (!o.delivery || !o.courierAt || o.delivery.state === "delivered") continue;
    o.delivery.state = simState(o.courierAt);
    if (o.status === "reserved" && (o.delivery.state === "on_way" || o.delivery.state === "delivered")) o.status = "picked_up";
  }
}
async function tx<T>(fn: (db: DB) => T): Promise<T> {
  await wait();
  const db = load();
  moveCouriers(db);
  const out = fn(db);
  save(db);
  return out;
}
const fail = (code: string): never => {
  throw new ApiError(code);
};
const MINE = "v1";
const owed = (list: DB["orders"]) => list.filter((o) => o.payment === "paid").reduce((a, o) => a + o.amount - o.commission, 0);

function insertBox(db: DB, b: BoxInput) {
  if (!(b.start < b.end) || isOver(b)) fail("bad_window");
  if (b.price < 50 || b.qty < 1 || (b.kind === "item" ? b.value * 4 < b.price * 5 || b.title.length < 2 || !b.bestBefore || b.bestBefore < bishkekDay(new Date(b.end)) : b.value < b.price * 2)) fail("bad_input");
  db.closed = db.closed.filter((v) => v !== MINE);
  db.boxes.unshift({ id: uid(), venueId: MINE, kind: b.kind, title: b.title, bestBefore: b.bestBefore, category: b.category, note: b.note, price: b.price, value: b.value, total: b.qty, left: b.qty, start: b.start, end: b.end, hidden: false });
}
const lastOf = (db: DB): BoxInput | null => {
  const r = db.boxes.find((b) => b.venueId === MINE);
  return r ? { kind: r.kind, title: r.title, bestBefore: r.bestBefore, price: r.price, value: r.value, qty: r.total, start: r.start, end: r.end, note: r.note, category: r.category } : null;
};

export const demoApi: Api = {
  demo: true,
  config: () => tx(configOf),
  quote: (boxId, to) =>
    tx((db) => {
      const km = distanceKm(venueOf(db, (db.boxes.find((b) => b.id === boxId) ?? fail("sold_out")).venueId), to);
      if (km > MAX_KM) fail("too_far");
      const id = uid();
      const fee = simFee(km);
      (db.quotes ??= {})[id] = { fee, to };
      return { id, fee };
    }),
  payUrl: async () => fail("unknown"),
  boxes: (city) => tx((db) => db.boxes.filter((b) => !b.hidden && !isOver(b) && venueOf(db, b.venueId).city === city && venueOf(db, b.venueId).status === "active").map((b) => toBox(db, b))),
  box: (id) => tx((db) => { const r = db.boxes.find((b) => b.id === id && !b.hidden); return r ? toBox(db, r) : null; }),
  reviews: (id) => tx((db) => db.reviews[id] ?? []),
  applyVenue: (v) => tx((db) => { db.venues.push({ ...v, id: uid(), rating: null, reviews: 0, verified: false, status: "pending", promoUntil: null, demo: true, boxesToday: 0 }); }),

  reserve: ({ boxId, qty, name, phone, quoteId }) =>
    tx((db) => {
      const r = db.boxes.find((b) => b.id === boxId) ?? fail("sold_out");
      if (isOver(r)) fail("closed");
      if (r.left < qty) fail("sold_out");
      if (db.orders.filter((o) => o.phone === phone && (o.status === "reserved" || o.status === "awaiting_payment")).length >= 2) fail("limit");
      r.left -= qty;
      const promo = !!venueOf(db, r.venueId).promoUntil;
      const q = quoteId ? (db.quotes?.[quoteId] ?? fail("quote_expired")) : null;
      const o: DB["orders"][number] = { token: uid(), id: uid(), code: String(Math.floor(1000 + Math.random() * 9000)), status: "awaiting_payment" as const, payment: "unpaid" as const, qty, amount: r.price * qty, commission: commission(r.price, qty, promo), name, phone, stars: null, createdAt: now(), payBy: new Date(Date.now() + 10 * 6e4).toISOString(), claim: null, seen: false, problem: null, problemOpen: false, delivery: q && { state: "waiting", fee: q.fee, track: null, address: q.to.address }, boxId };
      db.orders.unshift(o);
      return toOrder(db, o);
    }),
  payTest: (token) => tx((db) => { const o = db.orders.find((x) => x.token === token)!; o.status = "reserved"; o.payment = "paid"; }),
  claimPaid: (token, payer) => tx((db) => { Object.assign(db.orders.find((x) => x.token === token)!, { claim: "checking", payer, claimedAt: now() }); }),
  orders: (tokens) => tx((db) => db.orders.filter((o) => tokens.includes(o.token)).map((o) => toOrder(db, o))),
  cancel: (token) =>
    tx((db) => {
      const o = db.orders.find((x) => x.token === token)!;
      const r = db.boxes.find((b) => b.id === o.boxId)!;
      if (o.status === "reserved" && new Date(r.start) <= new Date()) fail("too_late");
      o.status = "cancelled";
      if (o.payment === "paid") o.payment = "refund_due";
      r.left += o.qty;
    }),
  report: (token, text) => tx((db) => { const o = db.orders.find((x) => x.token === token)!; o.problem = text; o.problemOpen = true; }),
  rate: (token, stars, comment) =>
    tx((db) => {
      const o = db.orders.find((x) => x.token === token)!;
      o.stars = stars;
      const v = venueOf(db, db.boxes.find((b) => b.id === o.boxId)!.venueId);
      v.rating = ((v.rating ?? 0) * v.reviews + stars) / (v.reviews + 1);
      v.reviews++;
      (db.reviews[v.id] ??= []).unshift({ name: o.name, stars, comment, createdAt: now() });
    }),

  partner: () =>
    tx((db) => {
      const boxes = db.boxes.filter((b) => b.venueId === MINE).map((b) => toBox(db, b));
      const mine = db.orders.filter((o) => boxes.some((b) => b.id === o.boxId) && o.status !== "awaiting_payment");
      mine.forEach((o) => (o.seen = true));
      const done = mine.filter((o) => o.status === "picked_up");
      const week = { boxes: 14 + done.reduce((a, o) => a + o.qty, 0), earned: 1260 + done.reduce((a, o) => a + o.amount - o.commission, 0), noShow: 1, buyers: 11 + done.length };
      return { role: "partner", week, venue: venueOf(db, MINE), closedToday: db.closed.includes(MINE), boxes, last: lastOf(db), orders: mine.map((o) => ({ ...toOrder(db, o), token: "" })), payouts: db.payouts, telegramCode: null, balance: { ready: 0, today: owed(done), coming: owed(mine.filter((o) => o.status === "reserved")) }, due: 0, payoutTo: "Finik 0555 000 000" };
    }),
  publish: (_t, b) => tx((db) => insertBox(db, b)),
  repeatLast: () => tx((db) => insertBox(db, lastOf(db) ?? fail("no_last"))),
  setClosedToday: (_t, closed) => tx((db) => { db.closed = closed ? [MINE] : []; }),
  removeBox: (_t, id) => tx((db) => { const r = db.boxes.find((b) => b.id === id)!; r.total -= r.left; r.left = 0; }),
  redeem: (_t, code) =>
    tx((db) => {
      const o = db.orders.find((x) => x.code === code && x.status === "reserved" && !x.delivery && db.boxes.find((b) => b.id === x.boxId)?.venueId === MINE) ?? fail("bad_code");
      const before = toOrder(db, o);
      o.status = "picked_up";
      return before;
    }),
  callCourier: (_t, id) => tx((db) => { const o = db.orders.find((x) => x.id === id)!; o.courierAt = now(); o.delivery!.state = "searching"; }),
  syncDeliveries: async () => {},
  setPayoutTo: async () => {},
  cancelBooking: (_t, id) =>
    tx((db) => {
      const o = db.orders.find((x) => x.id === id)!;
      o.status = "cancelled";
      if (o.payment === "paid") o.payment = "refund_due";
    }),
  newCashierLink: async () => uid(),

  admin: () =>
    tx((db) => {
      const done = db.orders.filter((o) => o.status === "picked_up");
      return {
        venues: db.venues.map((v) => ({ ...v, boxesToday: db.boxes.filter((b) => b.venueId === v.id && isToday(b.start)).length })),
        boxes: db.boxes.filter((b) => !isOver(b)).map((b) => toBox(db, b)),
        payouts: db.payouts,
        refunds: db.orders.filter((o) => o.payment === "refund_due").map((o) => toOrder(db, o)),
        attention: db.orders.filter((o) => o.problemOpen).map((o) => toOrder(db, o)),
        stats: { activeVenues: db.venues.filter((v) => v.status === "active").length, listed: db.boxes.reduce((a, b) => a + b.total, 0), pickedUp: done.reduce((a, o) => a + o.qty, 0), noShow: 0, kept: 0, revenue: done.reduce((a, o) => a + o.amount, 0), commission: done.reduce((a, o) => a + o.commission, 0), avgRating: 4.6 },
        checks: db.orders.filter((o) => o.claim === "checking").map((o) => ({ ...toOrder(db, o), payer: o.payer!, claimedAt: o.claimedAt! })), owed: owed(done), telegramCode: null, config: configOf(db), live: false, demoVenues: db.venues.length, telegram: false, dues: [], extra: [],
      };
    }),
  setVenueStatus: (_t, id, status: VenueStatus) =>
    tx((db) => {
      const v = venueOf(db, id);
      if (v.status === "pending" && status === "active" && db.venues.filter((x) => x.promoUntil).length < PROMO_VENUES) v.promoUntil = in2Months();
      v.status = status;
    }),
  setVerified: (_t, id, on) => tx((db) => { venueOf(db, id).verified = on; }),
  resolveProblem: (_t, id, refund) =>
    tx((db) => {
      const o = db.orders.find((x) => x.id === id)!;
      o.problemOpen = false;
      if (refund) Object.assign(o, { status: "cancelled", payment: o.payment === "paid" ? "refund_due" : o.payment });
    }),
  newVenueLink: async () => uid(),
  hideBox: (_t, id, hidden) => tx((db) => { db.boxes.find((b) => b.id === id)!.hidden = hidden; }),
  markPayoutSent: (_t, id) => tx((db) => { db.payouts.find((p) => p.id === id)!.status = "sent"; }),
  markDuesPaid: async () => {},
  markExtraReturned: async () => {},
  serverStatus: async () => ({ server: false, finik: null, yandex: false }),
  saveConfig: (_t, c) => tx((db) => { db.config = { ...c, qr: configOf(db).qr }; }),
  savePayQr: (_t, qr) => tx((db) => { db.config = { ...configOf(db), qr }; }),
  checkPayment: (_t, id, ok) =>
    tx((db) => {
      const o = db.orders.find((x) => x.id === id)!;
      Object.assign(o, ok ? { status: "reserved", payment: "paid", payBy: null, claim: null } : { status: "cancelled", claim: "rejected" });
      if (!ok) db.boxes.find((b) => b.id === o.boxId)!.left += o.qty;
      return ok ? ("paid" as const) : ("rejected" as const);
    }),
  goLive: async () => {},
  markRefunded: (_t, id) => tx((db) => { db.orders.find((o) => o.id === id)!.payment = "refunded"; }),
};
