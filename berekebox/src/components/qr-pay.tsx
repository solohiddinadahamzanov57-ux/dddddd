"use client";
import { Check, Clock, Copy, Download, Smartphone } from "lucide-react";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";
import useSWR, { useSWRConfig } from "swr";
import encodeQR from "qr";
import decodeQR from "qr/decode.js";
import { useRouter } from "@/i18n/routing";
import { api } from "@/lib/api";
import { device } from "@/lib/device";
import { hhmm } from "@/lib/time";
import type { Order, ShopConfig } from "@/lib/types";
import { btn, Button, Field, Notice, useErrorText, useSom } from "./ui";

/** A PNG, so that a phone can save it and open it in a bank app. */
export function qrPng(text: string) {
  const cells = encodeQR(text, "raw", { border: 3 });
  const scale = Math.ceil(600 / cells.length);
  const c = document.createElement("canvas");
  c.width = c.height = cells.length * scale;
  const g = c.getContext("2d")!;
  g.fillStyle = "#fff";
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = "#000";
  cells.forEach((row, y) => row.forEach((on, x) => on && g.fillRect(x * scale, y * scale, scale, scale)));
  return c.toDataURL("image/png");
}

/** Text of the QR code in a photo or screenshot; null when none is found. */
export async function readQr(file: Blob): Promise<string | null> {
  const img = await createImageBitmap(file).catch(() => null);
  if (!img) return null;
  for (const side of [900, 1600, 500]) {
    const k = Math.min(1, side / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    const g = c.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, c.width, c.height);
    g.drawImage(img, 0, 0, c.width, c.height);
    try {
      const { data, width, height } = g.getImageData(0, 0, c.width, c.height);
      const text = decodeQR({ data, width, height });
      if (text.trim().length >= 8) return text.trim();
    } catch {
      /* not readable at this size */
    }
  }
  return null;
}

/** Transfer to our QR code or phone number. The buyer says it is sent, a person checks the account. */
export function QrPay({ order, config }: { order: Order; config: ShopConfig }) {
  const t = useTranslations();
  const som = useSom();
  const text = config.qr?.text ?? "";
  const png = useMemo(() => (text ? qrPng(text) : ""), [text]);
  const phone = config.qr?.phone ?? "";
  const [copied, setCopied] = useState(false);
  const sum = som(order.amount + (order.delivery?.fee ?? 0));
  if (order.claim === "checking") {
    return (
      <div role="status" className="rounded-3xl bg-surface p-6 text-center">
        <Clock className="mx-auto size-10 text-brand" />
        <p className="mt-3 text-xl font-bold text-balance">{t("pay.checking")}</p>
        <p className="mt-2 text-pretty text-muted">{t("pay.checkingText", { sum })}</p>
        <Support config={config} />
      </div>
    );
  }
  return (
    <div className="space-y-5">
      <div className="rounded-3xl bg-surface p-5 text-center">
        <p className="text-4xl font-extrabold">{sum}</p>
        <p className="mt-1 text-[15px] text-muted">{t("pay.qrTo", { name: config.qr?.name ?? "" })}</p>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {png && <img src={png} alt={t("pay.qrAlt")} className="mx-auto mt-4 w-52 rounded-xl" />}
        {phone && <div className="mt-4 rounded-2xl bg-sunken p-4">
          <p className="text-[15px] text-muted">{t("pay.phoneTo")}</p>
          <p className="my-1 text-xl font-bold">{phone.replace(/^\+996(\d{3})(\d{3})(\d{3})$/, "+996 $1 $2 $3")}</p>
          <button type="button" onClick={() => navigator.clipboard.writeText(phone).then(() => setCopied(true))} className="inline-flex min-h-11 items-center gap-2 font-semibold text-brand">{copied ? <Check className="size-5" /> : <Copy className="size-5" />}{t(copied ? "admin.copied" : "pay.phoneCopy")}</button>
        </div>}
        <div className="mt-4 grid gap-2 empty:hidden">
          {/^https:\/\//.test(text) && <a href={text} target="_blank" rel="noopener" className={btn("primary")}><Smartphone className="size-5" />{t("pay.qrOpen")}</a>}
          {png && <a href={png} download="berekebox-qr.png" className={btn("soft")}><Download className="size-5" />{t("pay.qrSave")}</a>}
        </div>
      </div>
      <p className="text-[15px] text-pretty text-muted">{t(text ? "pay.qrSteps" : "pay.phoneSteps", { sum })}</p>
      {order.payBy && <p className="text-center font-medium">{t("pay.hold", { time: hhmm(order.payBy) })}</p>}
      <Claim order={order} />
    </div>
  );
}

function Claim({ order }: { order: Order }) {
  const t = useTranslations();
  const errorText = useErrorText();
  const router = useRouter();
  const { mutate } = useSWRConfig();
  const [payer, setPayer] = useState(() => device.get("name") ?? "");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const bad = payer.trim().length < 2;
  return (
    <form noValidate className="space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      setTried(true);
      if (bad) return;
      setBusy(true);
      setError("");
      try {
        await api.claimPaid(order.token, payer.trim());
        await mutate((k) => Array.isArray(k) && k[0] === "orders");
        router.push(`/orders/${order.token}`);
      } catch (err) {
        setError(errorText(err));
      }
      setBusy(false);
    }}>
      <Field label={t("pay.payer")} hint={t("pay.payerHint")} error={tried && bad ? t("error.bad_input") : undefined}><input className="field" maxLength={80} value={payer} aria-invalid={tried && bad} onChange={(e) => setPayer(e.target.value)} /></Field>
      {error && <Notice>{error}</Notice>}
      <Button type="submit" busy={busy} className="w-full">{t("pay.iPaid")}</Button>
    </form>
  );
}

/** On a cancelled booking: money may have been sent after the hold ran out, or was not found. */
export function LateClaim({ order: o }: { order: Order }) {
  const t = useTranslations("pay");
  const { data: config } = useSWR("config", api.config);
  if (o.status !== "cancelled" || o.payment !== "unpaid" || !config) return null;
  if (o.claim === "rejected") return <div className="mt-4 rounded-3xl bg-surface p-5"><p className="font-bold">{t("rejected")}</p><p className="mt-1 text-[15px] text-pretty text-muted">{t("rejectedText")}</p><Support config={config} /></div>;
  if (o.claim === "checking") return <div className="mt-4"><Notice tone="brand">{t("lateChecking")}</Notice></div>;
  if (config.payment !== "qr" || !o.payBy || Date.now() - +new Date(o.createdAt) > 864e5) return null;
  return <section className="mt-4 rounded-3xl bg-surface p-5"><h2 className="font-bold">{t("late")}</h2><p className="mt-1 mb-4 text-[15px] text-pretty text-muted">{t("lateText")}</p><Claim order={o} /></section>;
}

function Support({ config }: { config: ShopConfig }) {
  const t = useTranslations("profile");
  return config.support ? <a href={`https://wa.me/${config.support.slice(1)}`} target="_blank" rel="noopener" className={btn("ghost", "mt-4")}>{t("support")}</a> : null;
}
