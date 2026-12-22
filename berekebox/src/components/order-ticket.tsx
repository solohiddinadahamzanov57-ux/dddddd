"use client";
import clsx from "clsx";
import { Navigation, Phone, Star } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Link } from "@/i18n/routing";
import { api } from "@/lib/api";
import { routeUrl } from "@/lib/cities";
import { dayMonth, isOpen, isOver, windowText } from "@/lib/time";
import type { Order } from "@/lib/types";
import { Ornament } from "./art";
import { TestPay } from "./checkout";
import { useOrders } from "./orders";
import { btn, Button, Empty, Notice, PageHead, Sheet, useErrorText, useSom } from "./ui";

export function OrderTicket({ token }: { token: string }) {
  const t = useTranslations();
  const som = useSom();
  const errorText = useErrorText();
  const { data, mutate, offline } = useOrders();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const o = data?.find((x) => x.token === token);

  if (!data) return <div className="pulse mt-20 h-96 rounded-3xl bg-sunken" />;
  if (!o) return <Empty title={t("detail.gone")}><Link href="/orders" className={btn("soft")}>{t("order.title")}</Link></Empty>;
  const live = o.status === "reserved";
  const canCancel = live && new Date(o.box.start) > new Date();

  async function cancel() {
    setBusy(true);
    try {
      await api.cancel(token);
      setAsk(false);
    } catch (e) {
      setError(errorText(e));
      setAsk(false);
    }
    await mutate();
    setBusy(false);
  }

  return (
    <div className="mx-auto max-w-md pb-10">
      <PageHead title={t(o.status === "awaiting_payment" ? "pay.title" : `status.${o.status}`)} back="/orders" />
      {offline && <div className="mb-3"><Notice tone="brand">{t("app.offline")}. {t("app.offlineText")}</Notice></div>}
      {o.status === "awaiting_payment" ? (
        <TestPay order={o} />
      ) : (
        <div className={clsx("ticket relative overflow-hidden rounded-3xl", live ? "bg-[#14693f] text-white" : "bg-sunken text-ink")}>
          {live && <Ornament id="ticket" className="absolute inset-0 text-[#19754a]" />}
          <div className="relative flex h-64 flex-col items-center justify-center px-6 text-center">
            <p className={live ? "text-white/90" : "text-muted"}>{t("order.code")}</p>
            <p className={clsx("my-2 pl-[.12em] font-display text-[4rem] leading-none font-bold tracking-[.12em]", live ? "text-[#ffc94d]" : "text-muted line-through")}>{o.code}</p>
            {live && <p className="font-medium">{t("order.codeHint")}</p>}
            {live && <Countdown order={o} />}
          </div>
          <div className="relative mx-6 border-t-2 border-dashed border-current/30" />
          <div className="relative space-y-3 px-6 py-6">
            <div className="flex items-baseline justify-between gap-3"><p className="text-lg font-bold">{o.box.venue.name}</p><p className="shrink-0">{t("order.boxes", { n: o.qty })}</p></div>
            <p>{o.box.venue.address}</p>
            <p className="font-semibold">{dayMonth(o.box.start)}, {windowText(o.box)}</p>
            <p>{o.payment === "refund_due" || o.payment === "refunded" ? t(`status.${o.payment}`) : t(o.payment === "paid" ? "order.paid" : "order.payAt", { sum: som(o.amount) })}</p>
          </div>
        </div>
      )}
      {error && <div className="mt-4"><Notice>{error}</Notice></div>}
      {live && (
        <div className="mt-4 grid grid-cols-2 gap-2">
          <a href={routeUrl(o.box.venue)} target="_blank" rel="noopener" className={btn("primary", "px-3! text-[15px]!")}><Navigation className="size-4 shrink-0" />{t("detail.route")}</a>
          <a href={`tel:${o.box.venue.phone}`} className={btn("ghost", "px-3! text-[15px]!")}><Phone className="size-4 shrink-0" />{t("detail.call")}</a>
          {canCancel && <Button variant="danger" className="col-span-2 mt-2" onClick={() => setAsk(true)}>{t("order.cancel")}</Button>}
        </div>
      )}
      {o.status === "picked_up" && <Rate order={o} onDone={mutate} />}
      <Sheet open={ask} onClose={() => setAsk(false)} title={t("order.cancelAsk")}>
        <p className="mb-5 text-muted">{t(o.payment === "paid" ? "order.cancelRefund" : "order.cancelText")}</p>
        <div className="grid gap-2"><Button variant="danger" busy={busy} onClick={cancel}>{t("order.cancel")}</Button><Button variant="ghost" onClick={() => setAsk(false)}>{t("order.keep")}</Button></div>
      </Sheet>
    </div>
  );
}

function Countdown({ order: { box } }: { order: Order }) {
  const t = useTranslations("order");
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const i = setInterval(() => setNow(new Date()), 10_000);
    return () => clearInterval(i);
  }, []);
  const left = (iso: string) => {
    const m = Math.max(1, Math.ceil((+new Date(iso) - +now) / 6e4));
    return m >= 60 ? t("hm", { h: Math.floor(m / 60), m: m % 60 }) : t("min", { m });
  };
  const text = isOver(box, now) ? t("over") : isOpen(box, now) ? t("closesIn", { time: left(box.end) }) : t("opensIn", { time: left(box.start) });
  return <p className="mt-4 rounded-full bg-black/25 px-4 py-1.5 text-[15px] font-medium">{text}</p>;
}

function Rate({ order, onDone }: { order: Order; onDone: () => void }) {
  const t = useTranslations("order");
  const errorText = useErrorText();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  if (order.stars) return <div className="mt-4"><Notice tone="brand">{t("thanks")}</Notice></div>;
  return (
    <section className="mt-4 rounded-3xl bg-surface p-5">
      <h2 className="text-center text-xl font-bold">{t("rate")}</h2>
      <div className="my-3 flex justify-center">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" aria-label={`${n}/5`} aria-pressed={stars === n} onClick={() => setStars(n)} className="grid size-13 place-items-center"><Star className={clsx("size-9", n <= stars ? "fill-sun text-sun" : "text-muted")} /></button>
        ))}
      </div>
      {stars > 0 && (
        <div className="space-y-3">
          <textarea className="field h-24 py-3" maxLength={300} placeholder={t("comment")} aria-label={t("comment")} value={comment} onChange={(e) => setComment(e.target.value)} />
          {error && <Notice>{error}</Notice>}
          <Button className="w-full" busy={busy} onClick={async () => {
            setBusy(true);
            try {
              await api.rate(order.token, stars, comment.trim());
              onDone();
            } catch (e) {
              setError(errorText(e));
            }
            setBusy(false);
          }}>{t("send")}</Button>
        </div>
      )}
    </section>
  );
}
