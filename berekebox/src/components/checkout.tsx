"use client";
import { Banknote, Smartphone } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import useSWR from "swr";
import { Link, useRouter } from "@/i18n/routing";
import { api } from "@/lib/api";
import { device, write } from "@/lib/device";
import { normalizePhone } from "@/lib/phone";
import { hhmm, isOpen, windowText } from "@/lib/time";
import type { Box, Order } from "@/lib/types";
import { Button, Field, Notice, Sheet, Stepper, useErrorText, useSom } from "./ui";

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
  const errorText = useErrorText();
  const router = useRouter();
  const { data: mode } = useSWR("mode", api.paymentMode);
  const [qty, setQty] = useState(1);
  const [name, setName] = useState(() => device.get("name") ?? "");
  const [phone, setPhone] = useState(() => device.get("phone") ?? "");
  const [tried, setTried] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [paying, setPaying] = useState<Order | null>(null);
  const max = Math.max(1, Math.min(box.left, 3));
  const count = Math.min(qty, max);
  const badName = name.trim().length < 2;
  const e164 = normalizePhone(phone);
  const total = som(box.price * count);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setTried(true);
    if (badName || !e164) return;
    setBusy(true);
    setError("");
    try {
      const order = await api.reserve({ boxId: box.id, qty: count, name: name.trim(), phone: e164 });
      write("name", name.trim());
      write("phone", phone);
      device.addOrder(order.token);
      if (order.status === "awaiting_payment") setPaying(order);
      else router.push(`/orders/${order.token}`);
    } catch (err) {
      setError(errorText(err));
    }
    setBusy(false);
  }

  if (paying) return <TestPay order={paying} />;
  const online = mode !== "at_pickup";
  return (
    <form onSubmit={submit} noValidate className="space-y-5">
      <div className="flex items-center justify-between gap-3 rounded-2xl bg-surface p-4">
        <div className="min-w-0"><p className="truncate font-bold">{box.venue.name}</p><p className="text-[15px] text-muted">{t("detail.pickup")}: {windowText(box)}</p></div>
        <Stepper label={t("pay.qty")} value={count} max={max} onChange={setQty} />
      </div>
      <Field label={t("pay.name")} error={tried && badName ? t("error.bad_input") : undefined}><input className="field" autoComplete="given-name" maxLength={60} value={name} aria-invalid={tried && badName} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label={t("pay.phone")} hint={t("pay.phoneHint")} error={tried && !e164 ? t("error.bad_phone") : undefined}><input className="field" type="tel" inputMode="tel" autoComplete="tel" placeholder="0555 123 456" maxLength={24} value={phone} aria-invalid={tried && !e164} onChange={(e) => setPhone(e.target.value)} /></Field>
      <div>
        <p className="mb-1.5 text-[15px] font-medium">{t("pay.method")}</p>
        <div className="flex items-center gap-3 rounded-2xl border-[1.5px] border-brand bg-brand-soft p-4">
          {online ? <Smartphone className="size-6 text-brand" /> : <Banknote className="size-6 text-brand" />}
          <div><p className="font-semibold">{t(online ? "pay.online" : "pay.atPickup")}</p><p className="text-sm text-muted">{t(online ? "pay.onlineHint" : "pay.atPickupHint")}</p></div>
        </div>
      </div>
      <p className="text-[15px] text-muted">{isOpen(box) ? t("pay.noCancel") : t("pay.cancelRule", { time: hhmm(box.start) })} {online && <b className="font-semibold text-ink">{t("pay.noShow")} </b>}{t("pay.agree")} <Link href="/terms" className="underline">{t("profile.terms")}</Link>.</p>
      {error && <Notice>{error}</Notice>}
      <Button type="submit" busy={busy} disabled={!mode} className="w-full">{t(online ? "pay.payBtn" : "pay.reserveBtn", { sum: total })}</Button>
    </form>
  );
}

export function TestPay({ order }: { order: Order }) {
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
        <p className="mt-3 text-4xl font-extrabold">{som(order.amount)}</p>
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
