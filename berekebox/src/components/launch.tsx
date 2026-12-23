"use client";
import clsx from "clsx";
import { Check, Minus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import useSWR from "swr";
import { api } from "@/lib/api";
import { normalizePhone } from "@/lib/phone";
import type { AdminState, ShopConfig } from "@/lib/types";
import { qrPng, readQr } from "./qr-pay";
import { Button, Chip, Field, Notice, Sheet, useErrorText } from "./ui";

/** Everything the owner needs to go from the demo to real orders, without touching the database. */
export function Launch({ s, token, onDone }: { s: AdminState; token: string; onDone: () => Promise<unknown> }) {
  const t = useTranslations();
  const errorText = useErrorText();
  const { data: ready } = useSWR("server-status", api.serverStatus);
  const [c, set] = useState<ShopConfig>(s.config);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [ask, setAsk] = useState(false);
  const edit = (p: Partial<ShopConfig>) => { set({ ...c, ...p }); setSaved(false); };
  const canOnline = !!ready?.server && (s.live ? ready.finik === "prod" : !!ready.finik);
  const qr = c.qr ?? { text: "", name: "", phone: "" };
  const payPhone = qr.phone ? normalizePhone(qr.phone) : "";
  const canQr = !!(qr.text || payPhone) && payPhone !== null && qr.name.trim().length > 1;
  const startWith = s.config.payment === "qr" ? "qr" : s.config.payment === "online" && ready?.finik === "prod" ? "online" : "at_pickup";
  const phone = c.support ? normalizePhone(c.support) : "";

  async function run(key: string, fn: () => Promise<unknown>) {
    setBusy(key);
    setError("");
    try {
      await fn();
      await onDone();
      return true;
    } catch (e) {
      setError(errorText(e));
      return false;
    } finally {
      setBusy("");
    }
  }
  const checks: [string, boolean, string?][] = [
    ["cServer", !!ready?.server],
    ["cFinik", !!ready?.finik, ready?.finik === "beta" ? "cBeta" : undefined],
    ["cYandex", !!ready?.yandex],
    ["cTelegram", s.telegram],
  ];
  return (
    <section className="mt-10 rounded-3xl bg-surface p-5 md:p-7">
      <h2 className="text-xl font-bold">{t("admin.launch")}</h2>
      <p className={clsx("mt-1 font-medium", s.live ? "text-brand" : "text-muted")}>{s.live ? t("admin.live") : t("admin.notLive", { n: s.demoVenues })}</p>
      <ul className="mt-4 grid gap-x-8 sm:grid-cols-2">
        {checks.map(([k, ok, note]) => <li key={k} className="flex min-h-11 items-center gap-2 border-b border-line"><span className="flex-1">{t(`admin.${k}`)}</span><span className={clsx("flex items-center gap-1 text-[15px] font-medium", ok && !note ? "text-brand" : "text-muted")}>{ok ? <Check className="size-4" /> : <Minus className="size-4" />}{t(`admin.${note ?? (ok ? "cOk" : "cNo")}`)}</span></li>)}
      </ul>
      <form className="mt-6 space-y-5" noValidate onSubmit={async (e) => {
        e.preventDefault();
        if (phone === null || payPhone === null) return setError(t("error.bad_phone"));
        if (await run("save", async () => {
          const q = canQr ? { text: qr.text, name: qr.name.trim(), phone: payPhone! } : null;
          if (q && (q.text !== s.config.qr?.text || q.name !== s.config.qr.name || q.phone !== s.config.qr.phone)) await api.savePayQr(token, q);
          await api.saveConfig(token, { ...c, support: phone });
        })) setSaved(true);
      }}>
        <div><p className="mb-2 text-[15px] font-medium">{t("admin.payment")}</p><div className="flex flex-wrap gap-2">
          {(["test", "at_pickup", "qr", "online"] as const).filter((m) => m !== "test" || !s.live).map((m) => <Chip key={m} type="button" on={c.payment === m} disabled={(m === "online" && !canOnline) || (m === "qr" && !canQr)} className="disabled:opacity-45" onClick={() => edit({ payment: m, delivery: m === "test" ? "test" : "off" })}>{t(`admin.p_${m}`)}</Chip>)}
        </div></div>
        {c.payment !== "at_pickup" && <div><p className="mb-2 text-[15px] font-medium">{t("pay.delivery")}</p><div className="flex flex-wrap gap-2">
          {(["off", c.payment === "test" ? "test" : "on"] as const).map((m) => <Chip key={m} type="button" on={c.delivery === m} disabled={m === "on" && !ready?.yandex} className="disabled:opacity-45" onClick={() => edit({ delivery: m })}>{t(`admin.d_${m}`)}</Chip>)}
        </div></div>}
        <div className="space-y-4 rounded-2xl border border-line p-4">
          <div><p className="font-bold">{t("admin.qr")}</p><p className="mt-1 text-[15px] text-pretty text-muted">{t("admin.qrText")}</p></div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {c.qr?.text && <img src={qrPng(c.qr.text)} alt={t("admin.qr")} className="w-40 rounded-xl" />}
          <Field label={t("admin.qrFile")}><input type="file" accept="image/*" className="block w-full text-[15px] file:mr-3 file:min-h-11 file:rounded-full file:border-0 file:bg-brand-soft file:px-4 file:font-semibold file:text-brand" onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            setError("");
            const text = await readQr(file);
            if (text) edit({ qr: { ...qr, text } });
            else setError(t("admin.qrBad"));
          }} /></Field>
          <Field label={t("admin.payPhone")}><input className="field" type="tel" maxLength={24} placeholder="0555 123 456" value={qr.phone} onChange={(e) => edit({ qr: { ...qr, phone: e.target.value } })} /></Field>
          <Field label={t("admin.qrName")} hint={t("admin.qrNameHint")}><input className="field" maxLength={80} value={qr.name} onChange={(e) => edit({ qr: { ...qr, name: e.target.value } })} /></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t("admin.support")}><input className="field" type="tel" maxLength={24} placeholder="0555 123 456" value={c.support} onChange={(e) => edit({ support: e.target.value })} /></Field>
          <Field label={t("admin.operator")}><input className="field" maxLength={200} value={c.operator} onChange={(e) => edit({ operator: e.target.value })} /></Field>
        </div>
        {error && <Notice>{error}</Notice>}
        <div className="flex flex-wrap gap-2">
          <Button type="submit" variant="soft" busy={busy === "save"}>{t(saved ? "desk.saved" : "desk.save")}</Button>
          <Button type="button" variant="ghost" busy={busy === "keys"} onClick={() => run("keys", makeKeys)}>{t("admin.keys")}</Button>
        </div>
        <p className="text-[15px] text-pretty text-muted">{t("admin.keysText")}</p>
      </form>
      {!s.live && <div className="mt-6 border-t border-line pt-6">
        <Button variant="danger" disabled={!s.config.support || !s.config.operator} onClick={() => setAsk(true)}>{t("admin.go")}</Button>
        {(!s.config.support || !s.config.operator) && <p className="mt-2 text-[15px] text-muted">{t("admin.goNeed")}</p>}
      </div>}
      <Sheet open={ask} onClose={() => setAsk(false)} title={t("admin.go")}>
        <p className="text-pretty">{t("admin.goText")}</p>
        <p className="mt-3 mb-5 font-semibold">{t("admin.goPay", { mode: t(`admin.p_${startWith}`) })}</p>
        <div className="grid gap-2">
          <Button variant="danger" busy={busy === "go"} onClick={async () => { if (await run("go", () => api.goLive(token, startWith))) set({ ...s.config, payment: startWith, delivery: "off" }); setAsk(false); }}>{t("admin.go")}</Button>
          <Button variant="ghost" onClick={() => setAsk(false)}>{t("app.close")}</Button>
        </div>
      </Sheet>
    </section>
  );
}

/** The key pair is made in this browser; the private half never passes through our server. */
async function makeKeys() {
  const pair = await crypto.subtle.generateKey({ name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"]);
  const save = async (name: string, label: string, format: "spki" | "pkcs8", key: CryptoKey) => {
    const b64 = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.exportKey(format, key))));
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([`-----BEGIN ${label}-----\n${b64.match(/.{1,64}/g)!.join("\n")}\n-----END ${label}-----\n`], { type: "application/x-pem-file" }));
    a.download = name;
    a.click();
  };
  await save("finik_public.pem", "PUBLIC KEY", "spki", pair.publicKey);
  await new Promise((r) => setTimeout(r, 600)); // phones drop a second download that starts at once
  await save("finik_private.pem", "PRIVATE KEY", "pkcs8", pair.privateKey);
}

/** Top of the legal pages: who provides the service, or a draft warning until that is set. */
export function LegalNote({ draft }: { draft: string }) {
  const t = useTranslations("profile");
  const { data: c } = useSWR("config", api.config);
  if (!c) return null;
  return <p className="mt-2 rounded-2xl bg-sunken px-4 py-3 text-[15px]">{c.operator ? <>{t("operator")}: {c.operator}{c.support && <>, <a className="underline" href={`tel:${c.support}`}>{c.support}</a></>}</> : draft}</p>;
}
