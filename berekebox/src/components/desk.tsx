"use client";
import clsx from "clsx";
import { ArrowLeft, BellRing, Bike, CircleCheck, Moon, PackagePlus, RotateCcw } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import useSWR from "swr";
import { Link } from "@/i18n/routing";
import { api } from "@/lib/api";
import { takeTokenFromHash, useDevice, write } from "@/lib/device";
import { commission, PRICE_TIERS } from "@/lib/money";
import { bishkekDay, bishkekISO, dayMonth, hhmm, isOver, isToday, windowText } from "@/lib/time";
import { categories, type BoxInput, type Order, type PartnerState } from "@/lib/types";
import { BoxArt } from "./art";
import { useBoxName } from "./box-card";
import { courierRunning } from "./orders";
import { btn, Button, Chip, Empty, Field, LinkSheet, Notice, partnerLink, Sheet, Stepper, useErrorText, useSom } from "./ui";

export function Desk() {
  const t = useTranslations();
  const token = useDevice("partner");
  useEffect(() => takeTokenFromHash("partner"), []);
  const { data, mutate, error } = useSWR(token === undefined ? null : ["partner", token], async () => {
    if (!api.demo && !token) return null;
    const s = await api.partner(token ?? "");
    if (!s?.orders.some(courierRunning)) return s;
    await api.syncDeliveries();
    return api.partner(token ?? "");
  }, { refreshInterval: 12_000 });
  const [tab, setTab] = useState<"today" | "bookings" | "money">("today");
  if (error && !data) return <Empty title={t("app.offline")} text={t("error.unknown")}><Button onClick={() => mutate()}>{t("app.retry")}</Button></Empty>;
  if (data === undefined) return <div className="pulse mx-auto mt-20 h-80 max-w-2xl bg-sunken sm:rounded-3xl" />;
  if (data === null) return <Empty art={<BoxArt category="coffee" />} title={t("desk.noAccess")} text={t("desk.noAccessText")}><Link href="/partner" className={btn("soft")}>{t("join.formTitle")}</Link></Empty>;

  const cashier = data.role === "cashier";
  const waiting = data.orders.filter((o) => o.status === "reserved").length;
  const promo = data.venue.promoUntil && new Date(data.venue.promoUntil) > new Date() ? data.venue.promoUntil : null;
  return (
    <main className="mx-auto max-w-2xl px-4 pb-16">
      <header className="flex items-center gap-2 pt-3">
        <Link href="/" aria-label={t("detail.toList")} className="-ml-2 grid size-11 shrink-0 place-items-center"><ArrowLeft className="size-6" /></Link>
        <div className="min-w-0"><h1 className="truncate text-xl font-bold">{data.venue.name}</h1><p className="truncate text-sm text-muted">{promo ? t("desk.promo", { date: dayMonth(promo) }) : data.venue.address}</p></div>
      </header>
      {!cashier && <div role="tablist" className="sticky top-0 z-30 -mx-4 grid grid-cols-3 border-b border-line bg-bg px-4 pt-2">
        {(["today", "bookings", "money"] as const).map((k) => (
          <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => setTab(k)} className={clsx("min-h-12 border-b-[3px] font-semibold", tab === k ? "border-brand text-brand" : "border-transparent text-muted")}>
            {t(`desk.${k}`)}{k === "bookings" && waiting > 0 && <span className="ml-1.5 rounded-full bg-sun px-2 py-0.5 text-sm text-on-sun">{waiting}</span>}
          </button>
        ))}
      </div>}
      {!cashier && tab === "today" && <Today s={data} token={token ?? ""} refresh={mutate} />}
      {(cashier || tab === "bookings") && <Bookings s={data} token={token ?? ""} refresh={mutate} />}
      {!cashier && tab === "money" && <Money s={data} token={token ?? ""} refresh={mutate} />}
    </main>
  );
}

type P = { s: PartnerState; token: string; refresh: () => Promise<unknown> };

function useAction(refresh: () => Promise<unknown>) {
  const errorText = useErrorText();
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    setError("");
    try {
      await fn();
      await refresh();
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    } finally {
      setBusy("");
    }
  };
  return { busy, error, run };
}

function Today({ s, token, refresh }: P) {
  const t = useTranslations();
  const som = useSom();
  const { busy, error, run } = useAction(refresh);
  const [form, setForm] = useState(false);
  const name = useBoxName();
  const canRepeat = s.last && (!s.last.bestBefore || s.last.bestBefore >= bishkekDay());
  const live = s.boxes.filter((b) => isToday(b.start) && !isOver(b));
  return (
    <div className="space-y-4 pt-5">
      {s.closedToday ? (
        <div className="rounded-3xl bg-surface p-6 text-center"><Moon className="mx-auto size-8 text-muted" /><p className="mt-3 text-lg font-bold">{t("desk.closed")}</p><Button variant="soft" busy={busy === "open"} className="mt-4" onClick={() => run("open", () => api.setClosedToday(token, false))}>{t("desk.reopen")}</Button></div>
      ) : (
        <>
          {s.last && canRepeat && (
            <button type="button" disabled={!!busy} onClick={() => run("repeat", () => api.repeatLast(token))} className="flex w-full items-center gap-4 rounded-3xl bg-brand p-5 text-left text-on-brand transition active:scale-[.98] disabled:opacity-60">
              <RotateCcw className={clsx("size-9 shrink-0", busy === "repeat" && "animate-spin")} />
              <span><b className="block text-xl">{t("desk.repeat")}</b><span className="mt-0.5 block">{s.last.title && `${s.last.title} · `}{t("order.boxes", { n: s.last.qty })} · {som(s.last.price)} · {windowText(s.last)}</span></span>
            </button>
          )}
          <div className="grid grid-cols-2 gap-2">
            <Button variant={s.last ? "soft" : "primary"} className="px-3!" onClick={() => setForm(true)}><PackagePlus className="size-5 shrink-0" />{t("desk.new")}</Button>
            <Button variant="ghost" className="px-3!" disabled={live.some((b) => b.total > 0)} busy={busy === "close"} onClick={() => run("close", () => api.setClosedToday(token, true))}>{t("desk.none")}</Button>
          </div>
        </>
      )}
      {error && <Notice>{error}</Notice>}
      {!live.length && !s.closedToday && <p className="py-8 text-center text-muted">{t("desk.empty")}</p>}
      {live.filter((b) => b.total > 0).map((b) => (
        <article key={b.id} className="overflow-hidden rounded-3xl bg-surface">
          <div className="flex">
            <BoxArt category={b.category} className="w-28 shrink-0" />
            <div className="min-w-0 flex-1 p-4"><div className="flex items-baseline justify-between gap-2"><b className="truncate">{name(b)}</b><b className="shrink-0 text-price">{som(b.price)}</b></div><p className="text-[15px] text-muted">{windowText(b)}</p><p className="mt-2 font-medium">{t("desk.sold", { a: b.total - b.left, b: b.total })}</p>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-sunken"><div className="h-full bg-brand" style={{ width: `${((b.total - b.left) / b.total) * 100}%` }} /></div></div>
          </div>
          {b.left > 0 && <button type="button" disabled={!!busy} onClick={() => run(b.id, () => api.removeBox(token, b.id))} className="min-h-12 w-full border-t border-line font-medium text-danger">{t("desk.remove")}</button>}
        </article>
      ))}
      {s.telegramCode && <a href={s.telegramCode} target="_blank" rel="noopener" className="flex items-center gap-4 rounded-3xl bg-surface p-5"><BellRing className="size-7 shrink-0 text-brand" /><span><b className="block">{t("desk.telegram")}</b><span className="text-[15px] text-muted">{t("desk.telegramText")}</span></span></a>}
      <Sheet open={form} onClose={() => setForm(false)} title={t("desk.new")}><BoxForm s={s} token={token} onDone={() => { setForm(false); refresh(); }} /></Sheet>
    </div>
  );
}

function BoxForm({ s, token, onDone }: { s: PartnerState; token: string; onDone: () => void }) {
  const t = useTranslations();
  const som = useSom();
  const errorText = useErrorText();
  const last = s.last;
  const [kind, setKind] = useState(last?.kind ?? (s.venue.category === "grocery" ? "item" : "surprise"));
  const [title, setTitle] = useState(last?.title ?? "");
  const [until, setUntil] = useState(last?.bestBefore && last.bestBefore >= bishkekDay() ? last.bestBefore : "");
  const [tried, setTried] = useState(false);
  const item = kind === "item";
  const [category, setCategory] = useState(last?.category ?? s.venue.category);
  const [price, setPrice] = useState(last?.price ?? 150);
  const [worth, setWorth] = useState(String(last?.value ?? 300));
  const [qty, setQty] = useState(last?.qty ?? 3);
  const [from, setFrom] = useState(last ? hhmm(last.start) : "19:00");
  const [to, setTo] = useState(last ? hhmm(last.end) : "21:00");
  const [note, setNote] = useState(last?.note ?? "");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const promo = !!s.venue.promoUntil && new Date(s.venue.promoUntil) > new Date();
  const low = item ? Number(worth) * 4 < price * 5 : Number(worth) < price * 2;
  const bad = low || price < 50 || (item && (title.trim().length < 2 || until < bishkekDay()));
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (bad) return;
    setBusy(true);
    setError("");
    const day = bishkekDay();
    const b: BoxInput = { kind, title: item ? title.trim() : "", bestBefore: item ? until : null, category, price, value: Number(worth), qty, start: bishkekISO(day, from), end: bishkekISO(day, to), note: note.trim() };
    try {
      await api.publish(token, b);
      onDone();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div className="grid grid-cols-2 gap-2">{(["surprise", "item"] as const).map((k) => <button key={k} type="button" aria-pressed={k === kind} onClick={() => { setKind(k); if (k === "surprise" && !PRICE_TIERS.some((p) => p === price)) setPrice(PRICE_TIERS[0]); }} className={clsx("min-h-12 rounded-2xl border-[1.5px] px-2 font-semibold", k === kind ? "border-brand bg-brand-soft text-brand" : "border-line bg-surface")}>{t(k === "item" ? "desk.kindItem" : "desk.kindBox")}</button>)}</div>
      <div className="no-bar -mx-5 flex gap-2 overflow-x-auto px-5">{categories.map((c) => <Chip key={c} on={c === category} onClick={() => setCategory(c)}>{t(`cat.${c}`)}</Chip>)}</div>
      {item && (
        <>
          <Field label={t("desk.itemName")} error={tried && title.trim().length < 2 ? t("error.bad_input") : undefined}><input className="field" maxLength={60} placeholder={t("desk.itemNamePh")} value={title} onChange={(e) => setTitle(e.target.value)} /></Field>
          <Field label={t("desk.bestBefore")} error={tried && until < bishkekDay() ? t("error.bad_input") : undefined}><input className="field" type="date" min={bishkekDay()} value={until} onChange={(e) => setUntil(e.target.value)} /></Field>
        </>
      )}
      <div>
        <p className="mb-2 text-[15px] font-medium">{t("desk.price")}</p>
        {item ? <input aria-label={t("desk.price")} className="field" inputMode="numeric" maxLength={5} value={price || ""} aria-invalid={price < 50} onChange={(e) => setPrice(Number(e.target.value.replace(/\D/g, "")))} /> : <div className="grid grid-cols-3 gap-2">{PRICE_TIERS.map((p) => <button key={p} type="button" aria-pressed={p === price} onClick={() => { setPrice(p); if (Number(worth) < p * 2) setWorth(String(p * 2)); }} className={clsx("min-h-14 rounded-2xl border-[1.5px] text-lg font-bold", p === price ? "border-brand bg-brand-soft text-brand" : "border-line bg-surface")}>{som(p)}</button>)}</div>}
        <p className="mt-2 font-medium text-brand">{t("desk.youGet", { sum: som(Math.max(0, price - commission(price, 1, promo))) })}</p>
      </div>
      <div className="flex items-center justify-between gap-3"><p className="text-[15px] font-medium">{t(item ? "desk.qtyItem" : "desk.qty")}</p><Stepper label={t("desk.qty")} value={qty} max={50} onChange={setQty} /></div>
      <Field label={t(item ? "desk.itemWorth" : "desk.worth")} hint={t(item ? "desk.itemWorthHint" : "desk.worthHint")} error={low ? t(item ? "desk.itemWorthHint" : "desk.worthHint") : undefined}><input className="field" inputMode="numeric" maxLength={5} value={worth} aria-invalid={low} onChange={(e) => setWorth(e.target.value.replace(/\D/g, ""))} /></Field>
      <fieldset><legend className="mb-1.5 text-[15px] font-medium">{t("desk.window")}</legend><div className="flex items-center gap-2"><TimeSelect label={`${t("desk.window")} 1`} value={from} onChange={setFrom} />–<TimeSelect label={`${t("desk.window")} 2`} value={to} onChange={setTo} /></div></fieldset>
      <Field label={t("desk.note")}><input className="field" maxLength={80} placeholder={t("desk.notePh")} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
      {error && <Notice>{error}</Notice>}
      <Button type="submit" busy={busy} className="w-full">{t("desk.publish")}</Button>
    </form>
  );
}

/** Half-hour steps: faster than a clock picker and always 24-hour. */
const slots = Array.from({ length: 36 }, (_, i) => `${String(6 + (i >> 1)).padStart(2, "0")}:${i % 2 ? "30" : "00"}`);
function TimeSelect({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <select aria-label={label} className="field text-lg font-semibold" value={value} onChange={(e) => onChange(e.target.value)}>
      {(slots.includes(value) ? slots : [value, ...slots]).map((s) => <option key={s}>{s}</option>)}
    </select>
  );
}

const canCall = (o: Order) => o.delivery?.state === "waiting" || o.delivery?.state === "failed";

function Bookings({ s, token, refresh }: P) {
  const t = useTranslations();
  const som = useSom();
  const { busy, error, run } = useAction(refresh);
  const [code, setCode] = useState("");
  const [given, setGiven] = useState<Order | null>(null);
  const [cant, setCant] = useState<Order | null>(null);
  const orders = s.orders.filter((o) => isToday(o.box.start)).sort((a, b) => Number(b.status === "reserved") - Number(a.status === "reserved"));
  return (
    <div className="space-y-5 pt-5">
      <form className="rounded-3xl bg-surface p-5" onSubmit={async (e) => {
        e.preventDefault();
        setGiven(null);
        let o: Order | undefined;
        if (await run("code", async () => { o = await api.redeem(token, code); })) { setGiven(o!); setCode(""); }
      }}>
        <label htmlFor="code" className="mb-2 block font-semibold">{t("desk.enterCode")}</label>
        <input id="code" inputMode="numeric" autoComplete="off" maxLength={4} placeholder="0000" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} className="field h-20 text-center font-display text-4xl! tracking-[.3em]" />
        <Button type="submit" busy={busy === "code"} disabled={code.length !== 4} className="mt-3 w-full">{t("desk.give")}</Button>
      </form>
      {error && <Notice>{error}</Notice>}
      {given && (
        <div role="status" className="flex items-center gap-4 rounded-3xl bg-brand-soft p-5"><CircleCheck className="size-9 shrink-0 text-brand" /><div><p className="text-lg font-bold">{t("desk.given", { name: given.name, n: given.qty })}</p><p className="font-medium">{given.payment === "paid" ? t("desk.prepaid") : t("desk.takeCash", { sum: som(given.amount) })}</p></div></div>
      )}
      {!orders.length && <p className="py-8 text-center text-muted">{t("desk.noBookings")}</p>}
      <ul className="divide-y divide-line">
        {orders.map((o) => (
          <li key={o.id} className="py-4"><div className="flex items-center justify-between gap-3">
            <div className="min-w-0"><p className="truncate font-bold">{o.name} <span className="font-medium text-muted">{t("order.boxes", { n: o.qty })}</span></p><p className="text-[15px] text-muted">{windowText(o.box)} · {o.payment === "paid" ? t("desk.prepaid") : som(o.amount)}</p>{o.delivery && (o.status === "reserved" || o.status === "picked_up") && <p className="mt-1 flex items-center gap-1.5 font-semibold text-brand"><Bike className="size-5 shrink-0" />{t(`desk.d_${o.delivery.state}`)}</p>}</div>
            <span className={clsx("shrink-0 rounded-full px-3 py-1 text-sm font-semibold", o.status === "reserved" ? "bg-sun text-on-sun" : "bg-sunken text-muted")}>{t(`status.${o.status}`)}</span></div>
            {o.status === "reserved" && <div className="mt-2 flex flex-wrap gap-2">{o.delivery && canCall(o) && (new Date(o.box.start) <= new Date() ? <Button className="min-h-12! basis-full" busy={busy === o.id} onClick={() => run(o.id, async () => { await api.callCourier(token, o.id); await api.syncDeliveries(); })}>{t(o.delivery.state === "failed" ? "desk.dAgain" : "desk.dCall")}</Button> : <p className="basis-full text-[15px] text-muted">{t("desk.dFrom", { time: hhmm(o.box.start) })}</p>)}{!s.venue.demo && <a href={`tel:${o.phone}`} className={btn("ghost", "min-h-11! px-4! text-[15px]!")}>{o.phone}</a>}{(!o.delivery || canCall(o)) && <Button variant="ghost" className="min-h-11! px-4! text-[15px]! text-danger!" onClick={() => setCant(o)}>{t("desk.cant")}</Button>}</div>}
          </li>
        ))}
      </ul>
      <Sheet open={!!cant} onClose={() => setCant(null)} title={`${t("desk.cant")}: ${cant?.name ?? ""}`}>
        <p className="mb-5 text-muted">{t("desk.cantText")}</p>
        <div className="grid gap-2"><Button variant="danger" busy={busy === "cant"} onClick={async () => { await run("cant", () => api.cancelBooking(token, cant!.id)); setCant(null); }}>{t("order.cancel")}</Button><Button variant="ghost" onClick={() => setCant(null)}>{t("order.keep")}</Button></div>
      </Sheet>
    </div>
  );
}

function Money({ s, token, refresh }: P) {
  const t = useTranslations("desk");
  const som = useSom();
  const { busy, error, run } = useAction(refresh);
  const [link, setLink] = useState("");
  const [to, setTo] = useState(s.payoutTo ?? "");
  const w = s.week;
  const b = s.balance;
  return (
    <div className="pt-5">
      {b && (
        <section className="mb-6 rounded-3xl bg-brand p-5 text-on-brand">
          <h2 className="font-medium">{t("balance")}</h2>
          <p className="mt-1 text-4xl font-extrabold">{som(b.ready + b.today)}</p>
          <dl className="mt-4 space-y-1.5 text-[15px]">{(["ready", "today", "coming"] as const).filter((k) => b[k] > 0).map((k) => <div key={k} className="flex justify-between gap-3"><dt>{t(`b_${k}`)}</dt><dd className="shrink-0 font-bold">{som(b[k])}</dd></div>)}</dl>
        </section>
      )}
      {w && (
        <section className="mb-5">
          <h2 className="mb-3 text-lg font-bold">{t("week")}</h2>
          <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-3xl bg-line">
            <div className="col-span-3 bg-surface p-4"><dt className="text-sm text-muted">{t("wEarned")}</dt><dd className="mt-1 text-4xl font-extrabold text-brand">{som(w.earned)}</dd></div>
            {([["wBoxes", w.boxes], ["wBuyers", w.buyers], ["wNoShow", w.noShow]] as const).map(([k, n]) => <div key={k} className="bg-surface p-4"><dt className="text-sm text-muted">{t(k)}</dt><dd className="mt-1 text-2xl font-extrabold">{n}</dd></div>)}
          </dl>
        </section>
      )}
      {!!s.due && <div className="mb-3 rounded-3xl bg-sun p-5 text-on-sun"><p className="text-xl font-bold">{t("due", { sum: som(s.due) })}</p><p className="mt-1 text-[15px]">{t("dueText")}</p></div>}
      <p className="rounded-2xl bg-sunken px-4 py-3 text-[15px] text-pretty">{t("payoutInfo")}</p>
      {!s.payouts.length && <p className="py-8 text-center text-muted">{t("noPayouts")}</p>}
      <ul className="mt-3 divide-y divide-line">
        {s.payouts.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3 py-4"><div><p className="font-bold">{dayMonth(`${p.day}T06:00:00Z`)}</p><p className="text-[15px] text-muted">{som(p.gross)}, {t("fee", { sum: som(p.commission) })}</p></div><div className="text-right"><p className="text-lg font-bold">{som(p.net)}</p><p className={clsx("text-sm font-medium", p.status === "sent" ? "text-brand" : "text-muted")}>{t(p.status)}</p></div></li>
        ))}
      </ul>
      <form className="mt-6 rounded-3xl bg-surface p-5" onSubmit={(e) => { e.preventDefault(); run("to", () => api.setPayoutTo(token, to)); }}>
        <Field label={t("payoutTo")} hint={t("payoutToHint")}><input className="field" maxLength={200} value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        <Button type="submit" variant="soft" className="mt-3 w-full" busy={busy === "to"} disabled={to.trim().length < 4 || to.trim() === s.payoutTo}>{t(to.trim() && to.trim() === s.payoutTo ? "saved" : "save")}</Button>
      </form>
      <section className="mt-4 rounded-3xl bg-surface p-5">
        <h2 className="text-lg font-bold">{t("cashier")}</h2>
        <p className="mt-1 mb-4 text-[15px] text-muted">{t("cashierText")}</p>
        <Button variant="soft" className="w-full" busy={busy === "link"} onClick={() => run("link", async () => setLink(partnerLink(await api.newCashierLink(token))))}>{t("cashierBtn")}</Button>
        {error && <div className="mt-3"><Notice>{error}</Notice></div>}
      </section>
      <LinkSheet link={link} onClose={() => setLink("")} title={t("cashier")} text={t("cashierText")} />
      {!api.demo && <Button variant="ghost" className="mt-8 w-full" onClick={() => write("partner", null)}>{t("logout")}</Button>}
    </div>
  );
}
