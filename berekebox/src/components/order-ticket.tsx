"use client";
import clsx from "clsx";
import { Bike, Check, MapPinned, Navigation, Phone, Star } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Link } from "@/i18n/routing";
import { api } from "@/lib/api";
import { device } from "@/lib/device";
import { routeUrl } from "@/lib/cities";
import { dayMonth, isOpen, isOver, windowText } from "@/lib/time";
import type { Order } from "@/lib/types";
import { Ornament } from "./art";
import { Pay } from "./checkout";
import { LateClaim } from "./qr-pay";
import { useBoxName } from "./box-card";
import { orderLabel, useOrders } from "./orders";
import { btn, Button, Empty, Notice, PageHead, Sheet, useErrorText, useSom } from "./ui";

export function OrderTicket({ token: param }: { token: string }) {
  const t = useTranslations();
  const som = useSom();
  const errorText = useErrorText();
  const { data, mutate, offline } = useOrders();
  // The payment page sends the buyer back without the order's secret.
  const token = param === "back" && data ? (device.orderTokens()[0] ?? "") : param;
  const name = useBoxName();
  const [ask, setAsk] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const o = data?.find((x) => x.token === token);

  if (!data) return <div className="pulse mt-20 h-96 rounded-3xl bg-sunken" />;
  if (!o) return <Empty title={t("detail.gone")}><Link href="/orders" className={btn("soft")}>{t("order.title")}</Link></Empty>;
  const live = o.status === "reserved";
  const d = o.delivery;
  const total = o.amount + (d?.fee ?? 0);
  const canCancel = live && new Date(o.box.start) > new Date();

  const started = new Date(o.box.start) <= new Date();
  const canReport = o.problem === null && started && (d ? o.status === "picked_up" : live || o.status === "no_show") && Date.now() - +new Date(o.box.end) < 864e5;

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
      <PageHead title={o.status === "awaiting_payment" ? t("pay.title") : orderLabel(o, t)} back="/orders" />
      {offline && <div className="mb-3"><Notice tone="brand">{t("app.offline")}. {t("app.offlineText")}</Notice></div>}
      {o.status === "awaiting_payment" ? (
        <Pay order={o} />
      ) : (
        <div className={clsx("ticket relative overflow-hidden rounded-3xl", live ? "bg-[#14693f] text-white" : "bg-sunken text-ink")}>
          {live && <Ornament id="ticket" className="absolute inset-0 text-[#19754a]" />}
          <div className="relative flex h-64 flex-col items-center justify-center px-6 text-center">
            {d ? <DeliverySteps order={o} /> : <><p className={live ? "text-white/90" : "text-muted"}>{t("order.code")}</p>
            <p className={clsx("my-2 pl-[.12em] font-display text-[4rem] leading-none font-bold tracking-[.12em]", live ? "text-[#ffc94d]" : "text-muted line-through")}>{o.code}</p>
            {live && <p className="font-medium">{t("order.codeHint")}</p>}
            {live && <Countdown order={o} />}</>}
          </div>
          <div className="relative mx-6 border-t-2 border-dashed border-current/30" />
          <div className="relative space-y-3 px-6 py-6">
            <div className="flex items-baseline justify-between gap-3"><p className="text-lg font-bold">{o.box.venue.name}</p><p className="shrink-0">{t("order.boxes", { n: o.qty })}</p></div>
            <p>{name(o.box)}</p>
            <p>{d?.address ? t("order.dTo", { address: d.address }) : o.box.venue.address}</p>
            <p className="font-semibold">{dayMonth(o.box.start)}, {windowText(o.box)}</p>
            <p>{o.payment === "refund_due" || o.payment === "refunded" ? t(`status.${o.payment}`) : t(o.payment === "paid" ? "order.paid" : "order.payAt", { sum: som(total) })}</p>
            {d && <p>{t("order.dIncl", { sum: som(d.fee) })}</p>}
          </div>
        </div>
      )}
      <LateClaim order={o} />
      {live && !o.problemOpen && <p className="mt-3 flex items-center gap-2 px-2 text-[15px] font-medium text-muted">{o.seen && <Check className="size-5 shrink-0 text-brand" />}{t(o.seen ? "order.seen" : "order.unseen")}</p>}
      {o.problem !== null && <div className="mt-3"><Notice tone="brand">{t(o.problemOpen ? "order.problemOpen" : "order.problemDone")}</Notice></div>}
      {error && <div className="mt-4"><Notice>{error}</Notice></div>}
      {(live || (d && o.status === "picked_up" && d.track)) && (
        <div className="mt-4 flex flex-wrap gap-2 *:flex-1">
          {d?.track && <a href={d.track} target="_blank" rel="noopener" className={btn("primary", "px-3! text-[15px]!")}><MapPinned className="size-4 shrink-0" />{t("order.track")}</a>}
          {!d && <a href={routeUrl(o.box.venue)} target="_blank" rel="noopener" className={btn("primary", "px-3! text-[15px]!")}><Navigation className="size-4 shrink-0" />{t("detail.route")}</a>}
          {!o.box.venue.demo && <a href={`tel:${o.box.venue.phone}`} className={btn("ghost", "px-3! text-[15px]!")}><Phone className="size-4 shrink-0" />{t("detail.call")}</a>}
          {canCancel && <Button variant="danger" className="mt-2 basis-full" onClick={() => setAsk(true)}>{t("order.cancel")}</Button>}
        </div>
      )}
      {canReport && <Report token={token} delivery={!!d} onDone={mutate} />}
      {o.status === "picked_up" && (!d || d.state === "delivered") && <Rate order={o} onDone={mutate} />}
      <Sheet open={ask} onClose={() => setAsk(false)} title={t("order.cancelAsk")}>
        <p className="mb-5 text-muted">{t(o.payment === "paid" ? "order.cancelRefund" : "order.cancelText")}</p>
        <div className="grid gap-2"><Button variant="danger" busy={busy} onClick={cancel}>{t("order.cancel")}</Button><Button variant="ghost" onClick={() => setAsk(false)}>{t("order.keep")}</Button></div>
      </Sheet>
    </div>
  );
}

function Report({ token, delivery, onDone }: { token: string; delivery: boolean; onDone: () => Promise<unknown> }) {
  const t = useTranslations("order");
  const errorText = useErrorText();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function send() {
    setBusy(true);
    setError("");
    try {
      await api.report(token, text.trim());
      await onDone();
      setOpen(false);
    } catch (e) {
      setError(errorText(e));
    }
    setBusy(false);
  }
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="mt-3 min-h-12 w-full font-medium text-muted underline">{t(delivery ? "dProblem" : "problem")}</button>
      <Sheet open={open} onClose={() => setOpen(false)} title={t(delivery ? "dProblem" : "problem")}>
        <p className="mb-4 text-muted">{t("problemText")}</p>
        <textarea className="field h-28 py-3" maxLength={300} placeholder={t("problemPh")} aria-label={t("problemPh")} value={text} onChange={(e) => setText(e.target.value)} />
        {error && <div className="mt-3"><Notice>{error}</Notice></div>}
        <Button className="mt-4 w-full" busy={busy} onClick={send}>{t("problemSend")}</Button>
      </Sheet>
    </>
  );
}

function DeliverySteps({ order: o }: { order: Order }) {
  const t = useTranslations();
  const d = o.delivery!;
  const at = ["waiting", "searching", "to_venue", "on_way", "delivered"].indexOf(d.state === "failed" ? "waiting" : d.state);
  if (o.status !== "reserved" && o.status !== "picked_up") return <Bike className="size-14 text-muted" />;
  return (
    <div role="status" className="w-full">
      <Bike className="mx-auto size-14" />
      <p className="mt-3 text-xl font-bold text-balance">{t(`dlv.${d.state}`)}</p>
      {at >= 0 && <div aria-hidden className="mt-5 flex gap-1.5">{[0, 1, 2, 3, 4].map((i) => <span key={i} className={clsx("h-1.5 flex-1 rounded-full", i <= at ? (o.status === "reserved" ? "bg-[#ffc94d]" : "bg-brand") : "bg-current/25")} />)}</div>}
      {d.state === "on_way" && d.track && <p className="mt-4 text-[15px]">{t("order.dCode")}</p>}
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
