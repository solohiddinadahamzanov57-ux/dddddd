"use client";
import clsx from "clsx";
import { Banknote, Bike, LocateFixed, Smartphone, Store } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import dynamic from "next/dynamic";
import { useState } from "react";
import useSWR from "swr";
import { Link, useRouter } from "@/i18n/routing";
import { api } from "@/lib/api";
import { device, write } from "@/lib/device";
import { deliversIn, deliveryOpen } from "@/lib/delivery";
import { normalizePhone } from "@/lib/phone";
import { hhmm, isOpen, windowText } from "@/lib/time";
import { ApiError, type Box, type Order } from "@/lib/types";
import { QrPay } from "./qr-pay";
import { Button, Field, Notice, Sheet, Stepper, useErrorText, useSom } from "./ui";

const LeafletMap = dynamic(() => import("./map"), { ssr: false });
const NO_PINS: never[] = [];

export function Checkout({ box, open, onClose }: { box: Box; open: boolean; onClose: () => void }) {
  const t = useTranslations();
  return (
    <Sheet open={open} onClose={onClose} title={t("pay.title")}>
      <Form box={box} />
    </Sheet>
  );
}

function Form({ box }: { box: Box }) {
  const t = useTranslations();
  const som = useSom();
  const lang = useLocale();
  const errorText = useErrorText();
  const router = useRouter();
  const { data: config } = useSWR("config", api.config);
  const [qty, setQty] = useState(1);
  const [name, setName] = useState(() => device.get("name") ?? "");
  const [phone, setPhone] = useState(() => device.get("phone") ?? "");
  const [deliver, setDeliver] = useState(false);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [paying, setPaying] = useState<Order | null>(null);
  const max = Math.max(1, Math.min(box.left, 3));
  const count = Math.min(qty, max);
  const badName = name.trim().length < 2;
  const e164 = normalizePhone(phone);
  const canDeliver = !!config && config.delivery !== "off" && deliversIn(box.venue.city) && deliveryOpen(box);
  const delivery = canDeliver && deliver;
  const total = som(box.price * count + (delivery ? (quote?.fee ?? 0) : 0));

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (badName || !e164 || (delivery && !quote)) return;
    setBusy(true);
    setError("");
    try {
      const order = await api.reserve({ boxId: box.id, qty: count, name: name.trim(), phone: e164, quoteId: delivery ? quote!.id : undefined });
      write("name", name.trim());
      write("phone", phone);
      device.addOrder(order.token);
      if (order.status !== "awaiting_payment") return router.push(`/orders/${order.token}`);
      if (config?.payment === "online") {
        const url = await api.payUrl(order.token, lang).catch(() => null);
        if (url) return window.location.assign(url);
      }
      setPaying(order);
    } catch (err) {
      setError(errorText(err));
      if (err instanceof ApiError && err.code === "quote_expired") setQuote(null);
    }
    setBusy(false);
  }

  if (paying) return <Pay order={paying} />;
  const online = config?.payment !== "at_pickup";
  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface p-4">
        <div className="min-w-0"><p className="truncate font-bold">{box.venue.name}</p><p className="text-[15px] text-muted">{t("detail.pickup")}: {windowText(box)}</p></div>
        <Stepper label={t("pay.qty")} value={count} max={max} onChange={setQty} />
      </div>
      {canDeliver && (
        <div role="group" aria-label={t("pay.how")} className="grid grid-cols-2 gap-2">
          {[false, true].map((d) => <button key={String(d)} type="button" aria-pressed={d === deliver} onClick={() => setDeliver(d)} className={clsx("flex min-h-14 items-center justify-center gap-2 rounded-2xl border-[1.5px] px-2 font-semibold", d === deliver ? "border-brand bg-brand-soft text-brand" : "border-line bg-surface")}>{d ? <Bike className="size-5 shrink-0" /> : <Store className="size-5 shrink-0" />}{t(d ? "pay.delivery" : "pay.pickup")}</button>)}
        </div>
      )}
      {delivery && <DeliveryFields box={box} test={config.delivery === "test"} quote={quote} onQuote={setQuote} missing={tried} />}
      <Field label={t("pay.name")} error={tried && badName ? t("error.bad_input") : undefined}><input className="field" autoComplete="given-name" maxLength={60} value={name} aria-invalid={tried && badName} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label={t("pay.phone")} hint={t("pay.phoneHint")} error={tried && !e164 ? t("error.bad_phone") : undefined}><input className="field" type="tel" inputMode="tel" autoComplete="tel" placeholder="0555 123 456" maxLength={24} value={phone} aria-invalid={tried && !e164} onChange={(e) => setPhone(e.target.value)} /></Field>
      <div>
        <p className="mb-1.5 text-[15px] font-medium">{t("pay.method")}</p>
        <div className="flex items-center gap-3 rounded-2xl border-[1.5px] border-brand bg-brand-soft p-4">
          {online ? <Smartphone className="size-6 text-brand" /> : <Banknote className="size-6 text-brand" />}
          <div><p className="font-semibold">{t(online ? "pay.online" : "pay.atPickup")}</p><p className="text-sm text-muted">{t(config?.payment === "qr" ? "pay.qrHint" : online ? "pay.onlineHint" : "pay.atPickupHint")}</p></div>
        </div>
      </div>
      {delivery && quote && (
        <dl className="space-y-1.5 rounded-2xl bg-surface p-4">
          <div className="flex justify-between"><dt>{t("pay.sumBoxes")}</dt><dd className="font-semibold">{som(box.price * count)}</dd></div>
          <div className="flex justify-between"><dt>{t("pay.sumDelivery")}</dt><dd className="font-semibold">{som(quote.fee)}</dd></div>
        </dl>
      )}
      <p className="text-[15px] text-muted">{isOpen(box) ? t("pay.noCancel") : t("pay.cancelRule", { time: hhmm(box.start) })} {online && <b className="font-semibold text-ink">{t(delivery ? "pay.noDeliveryRefund" : "pay.noShow")} </b>}{t("pay.agree")} <Link href="/terms" className="underline">{t("profile.terms")}</Link>.</p>
      {error && <Notice>{error}</Notice>}
      <Button type="submit" busy={busy} disabled={!config || (delivery && !quote)} className="w-full">{t(online ? "pay.payBtn" : "pay.reserveBtn", { sum: total })}</Button>
    </form>
  );
}

type Quote = { id: string; fee: number };
function DeliveryFields({ box, test, quote, onQuote, missing }: { box: Box; test: boolean; quote: Quote | null; onQuote: (q: Quote | null) => void; missing: boolean }) {
  const t = useTranslations();
  const som = useSom();
  const errorText = useErrorText();
  const [address, setAddress] = useState(() => device.get("address") ?? "");
  const [note, setNote] = useState(() => device.get("address-note") ?? "");
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [tried, setTried] = useState(missing);
  const badAddress = address.trim().length < 4;
  // Any change makes the old price wrong.
  const edit = <T,>(set: (v: T) => void) => (v: T) => { set(v); onQuote(null); };
  const movePin = edit(setPin);
  async function ask() {
    setTried(true);
    if (badAddress || !pin) return;
    setBusy(true);
    setError("");
    try {
      onQuote(await api.quote(box.id, { address: address.trim(), note: note.trim(), ...pin }));
      write("address", address.trim());
      write("address-note", note.trim());
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(false);
  }
  return (
    <div className="space-y-4">
      <p className="text-[15px] text-muted">{t("pay.deliveryText")}</p>
      <Field label={t("pay.address")} error={tried && badAddress ? t("error.bad_input") : undefined}><input className="field" autoComplete="street-address" maxLength={160} placeholder={t("pay.addressPh")} value={address} aria-invalid={tried && badAddress} onChange={(e) => edit(setAddress)(e.target.value)} /></Field>
      <Field label={t("pay.addressNote")}><input className="field" maxLength={160} value={note} onChange={(e) => edit(setNote)(e.target.value)} /></Field>
      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <p className={clsx("text-[15px] font-medium", tried && !pin && "text-danger")}>{t("pay.pin")}</p>
          <button type="button" className="flex min-h-11 shrink-0 items-center gap-1.5 font-semibold text-brand" onClick={() => { setError(""); navigator.geolocation?.getCurrentPosition((p) => movePin({ lat: p.coords.latitude, lng: p.coords.longitude }), () => setError(t("pay.noGeo")), { timeout: 10_000, enableHighAccuracy: true }); }}><LocateFixed className="size-5" />{t("pay.here")}</button>
        </div>
        <LeafletMap label={t("pay.pin")} center={pin ?? box.venue} pins={NO_PINS} me={pin} onPick={movePin} className="h-56 overflow-hidden rounded-3xl" />
      </div>
      {error && <Notice>{error}</Notice>}
      {quote ? <Notice tone="brand">{t("order.dSum", { sum: som(quote.fee) })}{test && `. ${t("pay.sumTest")}`}</Notice> : <Button type="button" variant="soft" busy={busy} className="w-full" onClick={ask}>{t("pay.quote")}</Button>}
    </div>
  );
}

/** The unpaid step, in checkout and on the booking page. */
export function Pay({ order }: { order: Order }) {
  const { data: config } = useSWR("config", api.config);
  if (!config) return <div className="pulse h-48 rounded-3xl bg-sunken" />;
  if (config.payment === "qr" || order.claim) return <QrPay order={order} config={config} />;
  return config.payment === "online" ? <OnlinePay order={order} /> : <TestPay order={order} />;
}

function OnlinePay({ order }: { order: Order }) {
  const t = useTranslations();
  const som = useSom();
  const lang = useLocale();
  const errorText = useErrorText();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const sum = som(order.amount + (order.delivery?.fee ?? 0));
  return (
    <div className="space-y-5">
      <div className="rounded-3xl bg-surface p-6 text-center"><p className="font-bold">{order.box.venue.name}</p><p className="mt-3 text-4xl font-extrabold">{sum}</p><p className="mt-3 text-[15px] text-pretty text-muted">{t("pay.finikText")}</p></div>
      {order.payBy && <p className="text-center font-medium">{t("pay.hold", { time: hhmm(order.payBy) })}</p>}
      {error && <Notice>{error}</Notice>}
      <Button className="w-full" busy={busy} onClick={async () => {
        setBusy(true);
        setError("");
        try {
          window.location.assign(await api.payUrl(order.token, lang));
        } catch (e) {
          setError(errorText(e));
          setBusy(false);
        }
      }}>{t("pay.goPay", { sum })}</Button>
      <p className="text-center text-[15px] text-pretty text-muted">{t("pay.waiting")}</p>
    </div>
  );
}

function TestPay({ order }: { order: Order }) {
  const t = useTranslations();
  const som = useSom();
  const errorText = useErrorText();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <div className="space-y-5">
      <div className="rounded-3xl border-2 border-dashed border-line bg-surface p-6 text-center">
        <p className="font-bold">{t("pay.testTitle")}</p>
        <p className="mt-3 text-4xl font-extrabold">{som(order.amount + (order.delivery?.fee ?? 0))}</p>
        <p className="mt-3 text-[15px] text-pretty text-muted">{t("pay.testText")}</p>
      </div>
      {order.payBy && <p className="text-center font-medium">{t("pay.hold", { time: hhmm(order.payBy) })}</p>}
      {error && <Notice>{error}</Notice>}
      <Button
        className="w-full"
        busy={busy}
        onClick={async () => {
          setBusy(true);
          try {
            await api.payTest(order.token);
            router.push(`/orders/${order.token}`);
          } catch (e) {
            setError(errorText(e));
            setBusy(false);
          }
        }}
      >
        {t("pay.testBtn")}
      </Button>
    </div>
  );
}
