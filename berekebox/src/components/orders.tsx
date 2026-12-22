"use client";
import clsx from "clsx";
import { ChevronRight } from "lucide-react";
import { useTranslations } from "next-intl";
import useSWR from "swr";
import { Link } from "@/i18n/routing";
import { api } from "@/lib/api";
import { useDevice } from "@/lib/device";
import { seedOf } from "@/lib/hash";
import { dayMonth, windowText } from "@/lib/time";
import type { Order } from "@/lib/types";
import { BoxArt } from "./art";
import { btn, Button, Empty, PageHead, useSom } from "./ui";

export const isActive = (o: Order) => o.status === "reserved" || o.status === "awaiting_payment";

const RUNNING = ["searching", "to_venue", "on_way"];
export const courierRunning = (o: Order) => !!o.delivery && RUNNING.includes(o.delivery.state);

/** Last successful answer is kept on the phone, so the code is readable without a connection. */
export function useOrders() {
  const raw = useDevice("orders");
  const cached = useDevice("orders-cache");
  const tokens: string[] = raw ? JSON.parse(raw) : [];
  const swr = useSWR(
    raw === undefined ? null : ["orders", raw],
    async () => {
      if (!tokens.length) return [];
      if (cached && (JSON.parse(cached) as Order[]).some(courierRunning)) await api.syncDeliveries();
      const list = await api.orders(tokens);
      localStorage.setItem("bb:orders-cache", JSON.stringify(list));
      return list;
    },
    { refreshInterval: (list?: Order[]) => (list?.some((o) => o.status === "awaiting_payment") ? 4_000 : list?.some(courierRunning) ? 10_000 : 20_000) },
  );
  const fallback: Order[] | undefined = swr.error && cached ? JSON.parse(cached) : undefined;
  return { ...swr, data: swr.data ?? fallback, offline: !!swr.error };
}

export function Orders() {
  const t = useTranslations();
  const { data, error, mutate } = useOrders();
  const active = data?.filter(isActive) ?? [];
  const got = data?.filter((o) => o.status === "picked_up") ?? [];
  const saved = got.reduce((a, o) => a + o.box.value * o.qty - o.amount, 0);
  const som = useSom();
  const past = data?.filter((o) => !isActive(o)) ?? [];
  return (
    <div className="mx-auto max-w-2xl pb-28">
      <PageHead title={t("order.title")} />
      {!data ? (
        error ? <Empty title={t("app.offline")} text={t("error.unknown")}><Button onClick={() => mutate()}>{t("app.retry")}</Button></Empty> : <div className="pulse mt-4 h-28 rounded-3xl bg-sunken" />
      ) : !data.length ? (
        <Empty art={<BoxArt category="sweets" />} title={t("order.empty")} text={t("order.emptyText")}><Link href="/" className={btn()}>{t("order.find")}</Link></Empty>
      ) : (
        <>
          {saved > 0 && <p className="mt-3 rounded-3xl bg-brand-soft p-5 text-brand"><b className="block text-2xl font-extrabold">{t("order.saved", { sum: som(saved) })}</b>{t("order.savedBoxes", { n: got.reduce((a, o) => a + o.qty, 0) })}</p>}
          {active.length > 0 && <Group title={t("order.active")} list={active} />}
          {past.length > 0 && <Group title={t("order.past")} list={past} />}
        </>
      )}
    </div>
  );
}

/** A delivery has its own steps; "collected" would be wrong while it is still on the road. */
export const orderLabel = (o: Order, t: ReturnType<typeof useTranslations>) => t(o.delivery && (o.status === "reserved" || o.status === "picked_up") ? `dlv.${o.delivery.state}` : `status.${o.status}`);

function Group({ title, list }: { title: string; list: Order[] }) {
  const t = useTranslations();
  const som = useSom();
  return (
    <section className="mt-5">
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      <ul className="space-y-3">
        {list.map((o) => (
          <li key={o.id}>
            <Link href={`/orders/${o.token}`} className="flex items-center overflow-hidden rounded-3xl bg-surface">
              <BoxArt category={o.box.category} seed={seedOf(o.box.venue.id)} dim={!isActive(o) && o.status !== "picked_up"} className="h-26 w-26 shrink-0" />
              <span className="min-w-0 flex-1 p-3.5">
                <span className="block truncate font-bold">{o.box.venue.name}</span>
                <span className="block text-[15px] text-muted">{dayMonth(o.box.start)}, {windowText(o.box)}</span>
                <span className="mt-1 flex flex-wrap items-center gap-x-2 text-[15px]"><b>{som(o.amount + (o.delivery?.fee ?? 0))}</b><span className={clsx("font-medium", isActive(o) ? "text-brand" : "text-muted")}>{orderLabel(o, t)}</span></span>
              </span>
              <ChevronRight className="mr-3 size-5 shrink-0 text-muted" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
