"use client";
import clsx from "clsx";
import { ArrowLeft, BellRing, CircleCheck, Moon, PackagePlus, RotateCcw } from "lucide-react";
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
import { btn, Button, Chip, Empty, Field, Notice, Sheet, Stepper, useErrorText, useSom } from "./ui";

export function Desk() {
  const t = useTranslations();
  const token = useDevice("partner");
  useEffect(() => takeTokenFromHash("partner"), []);
  const { data, mutate, error } = useSWR(token === undefined ? null : ["partner", token], () => (api.demo || token ? api.partner(token ?? "") : null), { refreshInterval: 15_000 });
  const [tab, setTab] = useState<"today" | "bookings" | "money">("today");
  if (error && !data) return <Empty title={t("app.offline")} text={t("error.unknown")}><Button onClick={() => mutate()}>{t("app.retry")}</Button></Empty>;
  if (data === undefined) return <div className="pulse mx-auto mt-20 h-80 max-w-2xl bg-sunken sm:rounded-3xl" />;
  if (data === null) return <Empty art={<BoxArt category="coffee" />} title={t("desk.noAccess")} text={t("desk.noAccessText")}><Link href="/partner" className={btn("soft")}>{t("join.formTitle")}</Link></Empty>;

  const waiting = data.orders.filter((o) => o.status === "reserved").length;
  const promo = data.venue.promoUntil && new Date(data.venue.promoUntil) > new Date() ? data.venue.promoUntil : null;
  return (
    <main className="mx-auto max-w-2xl px-4 pb-16">
      <header className="flex items-center gap-2 pt-3">
        <Link href="/" aria-label={t("detail.toList")} className="-ml-2 grid size-11 shrink-0 place-items-center"><ArrowLeft className="size-6" /></Link>
        <div className="min-w-0"><h1 className="truncate text-xl font-bold">{data.venue.name}</h1><p className="truncate text-sm text-muted">{promo ? t("desk.promo", { date: dayMonth(promo) }) : data.venue.address}</p></div>
      </header>
      <div role="tablist" className="sticky top-0 z-30 -mx-4 grid grid-cols-3 border-b border-line bg-bg px-4 pt-2">
        {(["today", "bookings", "money"] as const).map((k) => (
          <button key={k} role="tab" type="button" aria-selected={tab === k} onClick={() => setTab(k)} className={clsx("min-h-12 border-b-[3px] font-semibold", tab === k ? "border-brand text-brand" : "border-transparent text-muted")}>
            {t(`desk.${k}`)}{k === "bookings" && waiting > 0 && <span className="ml-1.5 rounded-full bg-sun px-2 py-0.5 text-sm text-on-sun">{waiting}</span>}
          </button>
        ))}
      </div>
      {tab === "today" && <Today s={data} token={token ?? ""} refresh={mutate} />}
      {tab === "bookings" && <Bookings s={data} token={token ?? ""} refresh={mutate} />}
      {tab === "money" && <Money s={data} />}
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
  const live = s.boxes.filter((b) => isToday(b.start) && !isOver(b));
  return (
    <div className="space-y-4 pt-5">
      {s.closedToday ? (
        <div className="rounded-3xl bg-surface p-6 text-center"><Moon className="mx-auto size-8 text-muted" /><p className="mt-3 text-lg font-bold">{t("desk.closed")}</p><Button variant="soft" busy={busy === "open"} className="mt-4" onClick={() => run("open", () => api.setClosedToday(token, false))}>{t("desk.reopen")}</Button></div>
      ) : (
        <>
          {s.last && (
            <button type="button" disabled={!!busy} onClick={() => run("repeat", () => api.repeatLast(token))} className="flex w-full items-center gap-4 rounded-3xl bg-brand p-5 text-left text-on-brand transition active:scale-[.98] disabled:opacity-60">
              <RotateCcw className={clsx("size-9 shrink-0", busy === "repeat" && "animate-spin")} />
              <span><b className="block text-xl">{t("desk.repeat")}</b><span className="mt-0.5 block">{t("order.boxes", { n: s.last.qty })} · {som(s.last.price)} · {windowText(s.last)}</span></span>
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
            <div className="min-w-0 flex-1 p-4"><div className="flex items-baseline justify-between gap-2"><b className="truncate">{t(`box.${b.category}`)}</b><b className="shrink-0 text-price">{som(b.price)}</b></div><p className="text-[15px] text-muted">{windowText(b)}</p><p className="mt-2 font-medium">{t("desk.sold", { a: b.total - b.left, b: b.total })}</p>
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
  const low = Number(worth) < price * 2;
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (low) return;
    setBusy(true);
    setError("");
    const day = bishkekDay();
    const b: BoxInput = { category, price, value: Number(worth), qty, start: bishkekISO(day, from), end: bishkekISO(day, to), note: note.trim() };
    try {
      await api.publish(token, b);
      onDone();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }
  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="no-bar -mx-5 flex gap-2 overflow-x-auto px-5">{categories.map((c) => <Chip key={c} on={c === category} onClick={() => setCategory(c)}>{t(`cat.${c}`)}</Chip>)}</div>
      <div>
        <p className="mb-2 text-[15px] font-medium">{t("desk.price")}</p>
        <div className="grid grid-cols-3 gap-2">{PRICE_TIERS.map((p) => <button key={p} type="button" aria-pressed={p === price} onClick={() => { setPrice(p); if (Number(worth) < p * 2) setWorth(String(p * 2)); }} className={clsx("min-h-14 rounded-2xl border-[1.5px] text-lg font-bold", p === price ? "border-brand bg-brand-soft text-brand" : "border-line bg-surface")}>{som(p)}</button>)}</div>
        <p className="mt-2 font-medium text-brand">{t("desk.youGet", { sum: som(price - commission(price, 1, promo)) })}</p>
      </div>
      <div className="flex items-center justify-between gap-3"><p className="text-[15px] font-medium">{t("desk.qty")}</p><Stepper label={t("desk.qty")} value={qty} max={50} onChange={setQty} /></div>
      <Field label={t("desk.worth")} hint={t("desk.worthHint")} error={low ? t("desk.worthHint") : undefined}><input className="field" inputMode="numeric" maxLength={5} value={worth} aria-invalid={low} onChange={(e) => setWorth(e.target.value.replace(/\D/g, ""))} /></Field>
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

function Bookings({ s, token, refresh }: P) {
  const t = useTranslations();
  const som = useSom();
  const { busy, error, run } = useAction(refresh);
  const [code, setCode] = useState("");
  const [given, setGiven] = useState<Order | null>(null);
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
          <li key={o.id} className="flex items-center justify-between gap-3 py-4">
            <div className="min-w-0"><p className="truncate font-bold">{o.name} <span className="font-medium text-muted">{t("order.boxes", { n: o.qty })}</span></p><p className="text-[15px] text-muted">{windowText(o.box)} · {o.payment === "paid" ? t("desk.prepaid") : som(o.amount)}</p></div>
            <span className={clsx("shrink-0 rounded-full px-3 py-1 text-sm font-semibold", o.status === "reserved" ? "bg-sun text-on-sun" : "bg-sunken text-muted")}>{t(`status.${o.status}`)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Money({ s }: { s: PartnerState }) {
  const t = useTranslations("desk");
  const som = useSom();
  return (
    <div className="pt-5">
      <p className="rounded-2xl bg-sunken px-4 py-3 text-[15px] text-pretty">{t("payoutInfo")}</p>
      {!s.payouts.length && <p className="py-8 text-center text-muted">{t("noPayouts")}</p>}
      <ul className="mt-3 divide-y divide-line">
        {s.payouts.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3 py-4"><div><p className="font-bold">{dayMonth(`${p.day}T06:00:00Z`)}</p><p className="text-[15px] text-muted">{som(p.gross)}, {t("fee", { sum: som(p.commission) })}</p></div><div className="text-right"><p className="text-lg font-bold">{som(p.net)}</p><p className={clsx("text-sm font-medium", p.status === "sent" ? "text-brand" : "text-muted")}>{t(p.status)}</p></div></li>
        ))}
      </ul>
      {!api.demo && <Button variant="ghost" className="mt-8 w-full" onClick={() => write("partner", null)}>{t("logout")}</Button>}
    </div>
  );
}
