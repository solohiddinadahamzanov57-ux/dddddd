"use client";
import { ChevronLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import dynamic from "next/dynamic";
import { useState } from "react";
import { Link } from "@/i18n/routing";
import { api } from "@/lib/api";
import { cities, cityById } from "@/lib/cities";
import { commission, PRICE_TIERS } from "@/lib/money";
import { normalizePhone } from "@/lib/phone";
import { categories, type Category } from "@/lib/types";
import { BoxArt, Logo, Ornament } from "./art";
import { useCity } from "./pickers";
import { btn, Button, Chip, Empty, Field, Notice, Stepper, useErrorText, useSom } from "./ui";

const LeafletMap = dynamic(() => import("./map"), { ssr: false });

export function Join() {
  const t = useTranslations();
  const [done, setDone] = useState(false);
  return (
    <main className="mx-auto max-w-2xl pb-12">
      <div className="relative overflow-hidden rounded-b-[2.5rem] bg-[#14693f] px-5 pt-3 pb-9 text-white">
        <Ornament id="join" className="absolute inset-0 text-[#1b7a4b]" />
        <div className="relative">
          <Link href="/profile" aria-label={t("app.back")} className="-ml-2 grid size-11 place-items-center"><ChevronLeft className="size-7" /></Link>
          <Logo className="mt-2 size-11 text-[#ffc94d]" />
          <h1 className="mt-4 text-3xl leading-tight font-extrabold text-balance">{t("join.title")}</h1>
          <p className="mt-3 text-lg text-pretty text-white/90">{t("join.text")}</p>
          <p className="mt-5 rounded-2xl bg-[#ffc94d] px-4 py-3 font-bold text-[#14261c]">{t("join.promo")}</p>
        </div>
      </div>
      <div className="px-4">
        {done ? (
          <Empty art={<BoxArt category="bakery" />} title={t("join.done")} text={t("join.doneText")}><Link href="/" className={btn("soft")}>{t("detail.toList")}</Link></Empty>
        ) : (
          <><Calculator /><JoinForm onDone={() => { setDone(true); window.scrollTo(0, 0); }} /></>
        )}
      </div>
    </main>
  );
}

function Calculator() {
  const t = useTranslations("join");
  const som = useSom();
  const [price, setPrice] = useState<number>(150);
  const [qty, setQty] = useState(5);
  return (
    <section className="mt-8 rounded-3xl bg-surface p-5">
      <h2 className="text-xl font-bold">{t("calcTitle")}</h2>
      <p className="mt-4 mb-2 text-[15px] font-medium">{t("calcPrice")}</p>
      <div className="flex gap-2">{PRICE_TIERS.map((p) => <Chip key={p} on={p === price} onClick={() => setPrice(p)}>{som(p)}</Chip>)}</div>
      <div className="mt-4 flex items-center justify-between gap-3"><p className="text-[15px] font-medium">{t("calcQty")}</p><Stepper label={t("calcQty")} value={qty} max={30} onChange={setQty} /></div>
      <p className="mt-5 text-3xl font-extrabold text-brand">{som((price * qty - commission(price, qty, false)) * 30)}</p>
      <p className="font-medium">{t("calcMonth")}</p>
      <p className="mt-2 text-sm text-muted">{t("calcFee")}</p>
    </section>
  );
}

function JoinForm({ onDone }: { onDone: () => void }) {
  const t = useTranslations();
  const errorText = useErrorText();
  const saved = useCity() ?? "osh";
  const [f, set] = useState({ name: "", category: "bakery" as Category, city: "", address: "", contact: "", phone: "" });
  const [pin, setPin] = useState<{ lat: number; lng: number } | null>(null);
  const [safe, setSafe] = useState(false);
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const city = f.city || saved;
  const phone = normalizePhone(f.phone);
  const bad = { name: f.name.trim().length < 2, address: f.address.trim().length < 4, contact: f.contact.trim().length < 2, phone: !phone };
  const text = (k: "name" | "address" | "contact", ac?: string) => (
    <Field label={t(`join.${k}`)} error={tried && bad[k] ? t("error.bad_input") : undefined}>
      <input className="field" maxLength={120} autoComplete={ac} value={f[k]} aria-invalid={tried && bad[k]} onChange={(e) => set({ ...f, [k]: e.target.value })} />
    </Field>
  );
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (Object.values(bad).some(Boolean) || !pin || !safe) return setError(t("error.bad_input"));
    setBusy(true);
    setError("");
    try {
      await api.applyVenue({ ...f, city, name: f.name.trim(), address: f.address.trim(), contact: f.contact.trim(), phone: phone!, ...pin });
      onDone();
    } catch (err) {
      setError(errorText(err));
      setBusy(false);
    }
  }
  const pins = pin ? [{ id: "me", ...pin, text: f.name || "●" }] : [];
  return (
    <form onSubmit={submit} noValidate className="mt-9 space-y-5">
      <h2 className="text-2xl font-bold">{t("join.formTitle")}</h2>
      {text("name", "organization")}
      <div><p className="mb-2 text-[15px] font-medium">{t("join.type")}</p><div className="flex flex-wrap gap-2">{categories.map((c) => <Chip key={c} on={c === f.category} onClick={() => set({ ...f, category: c })}>{t(`cat.${c}`)}</Chip>)}</div></div>
      <Field label={t("start.city")}><select className="field" value={city} onChange={(e) => { set({ ...f, city: e.target.value }); setPin(null); }}>{cities.map((c) => <option key={c.id} value={c.id}>{t(`city.${c.id}`)}</option>)}</select></Field>
      {text("address", "street-address")}
      <div>
        <p className={`mb-2 text-[15px] font-medium ${tried && !pin ? "text-danger" : ""}`}>{t("join.pin")}</p>
        <LeafletMap label={t("join.pin")} center={cityById(city)} pins={pins} onPick={setPin} className="h-64 overflow-hidden rounded-3xl" />
      </div>
      {text("contact", "name")}
      <Field label={t("join.phone")} error={tried && bad.phone ? t("error.bad_phone") : undefined}><input className="field" type="tel" autoComplete="tel" placeholder="0555 123 456" maxLength={24} value={f.phone} aria-invalid={tried && bad.phone} onChange={(e) => set({ ...f, phone: e.target.value })} /></Field>
      <label className={`flex items-start gap-3 rounded-2xl bg-surface p-4 ${tried && !safe ? "text-danger" : ""}`}><input type="checkbox" className="mt-0.5 size-6 shrink-0 accent-brand" checked={safe} onChange={(e) => setSafe(e.target.checked)} />{t("join.safe")}</label>
      {error && <Notice>{error}</Notice>}
      <Button type="submit" busy={busy} className="w-full">{t("join.send")}</Button>
    </form>
  );
}
