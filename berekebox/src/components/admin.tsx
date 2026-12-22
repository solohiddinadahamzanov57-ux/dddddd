"use client";
import { useTranslations } from "next-intl";
import { useEffect, useState, type ReactNode } from "react";
import useSWR from "swr";
import { api } from "@/lib/api";
import { takeTokenFromHash, useDevice } from "@/lib/device";
import { dayMonth, hhmm, windowText } from "@/lib/time";
import type { AdminVenue } from "@/lib/types";
import { Wordmark } from "./art";
import { Launch } from "./launch";
import { btn, Button, Empty, LinkSheet, Notice, partnerLink, Rating, useErrorText, useSom } from "./ui";

export function Admin() {
  const t = useTranslations();
  const som = useSom();
  const errorText = useErrorText();
  const saved = useDevice("admin");
  const token = saved ?? "";
  useEffect(() => takeTokenFromHash("admin"), []);
  const { data: s, mutate, error: loadError } = useSWR(saved === undefined ? null : ["admin", token], () => (api.demo || token ? api.admin(token) : null), { refreshInterval: 30_000 });
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  if (loadError && !s) return <Empty title={t("app.offline")} text={t("error.unknown")}><Button onClick={() => mutate()}>{t("app.retry")}</Button></Empty>;
  if (s === undefined) return <div className="pulse mx-auto mt-20 h-80 max-w-5xl bg-sunken sm:rounded-3xl" />;
  if (s === null) return <Empty title={t("admin.noAccess")} />;

  const run = async (key: string, fn: () => Promise<unknown>) => {
    setBusy(key);
    setError("");
    try {
      await fn();
      await mutate();
    } catch (e) {
      setError(errorText(e));
    }
    setBusy("");
  };
  const showLink = async (v: AdminVenue) => {
    setLink(partnerLink(await api.newVenueLink(token, v.id)));
  };
  const small = "min-h-11! px-4! text-[15px]!";
  const act = (key: string, label: string, fn: () => Promise<unknown>, variant: "soft" | "ghost" | "danger" | "primary" = "ghost") => <Button key={key} variant={variant} className={small} busy={busy === key} onClick={() => run(key, fn)}>{label}</Button>;
  const pending = s.venues.filter((v) => v.status === "pending");
  const stats: [string, string][] = [
    [t("admin.sFee"), som(s.stats.commission)], [t("admin.sOwed"), som(s.owed)], [t("admin.sRevenue"), som(s.stats.revenue)], [t("admin.sPicked"), String(s.stats.pickedUp)], [t("admin.sListed"), String(s.stats.listed)], [t("admin.sNoShow"), String(s.stats.noShow)], [t("admin.sKept"), som(s.stats.kept)], [t("admin.sActive"), String(s.stats.activeVenues)], [t("admin.sRating"), s.stats.avgRating?.toFixed(1) ?? "–"],
  ];

  return (
    <main className="mx-auto max-w-5xl px-4 pb-16 md:px-6">
      <header className="flex items-center justify-between py-4"><Wordmark /><h1 className="font-semibold text-muted">{t("admin.title")}</h1></header>
      {error && <Notice>{error}</Notice>}
      {(s.config.payment === "qr" || s.checks.length > 0) && <div className="mt-3 rounded-3xl bg-surface p-5">
        <Group title={t("admin.checks")} n={s.checks.length} empty={t("admin.checksNone")}>
          {s.checks.map((o) => <Row key={o.id} title={`${som(o.amount + (o.delivery?.fee ?? 0))} · ${o.payer}`} sub={`${t("admin.claimedAt", { time: hhmm(o.claimedAt) })} · ${o.box.venue.name} · ${windowText(o.box)}`} sub2={<a className="underline" href={`tel:${o.phone}`}>{o.name}, {o.phone}</a>}>
            {act(`ok${o.id}`, t("admin.checkOk"), () => api.checkPayment(token, o.id, true), "primary")}
            {act(`no${o.id}`, t("admin.checkNo"), () => api.checkPayment(token, o.id, false), "danger")}
          </Row>)}
        </Group>
        <p className="text-[15px] text-pretty text-muted">{t("admin.checksText")}</p>
        {s.telegramCode && <a href={s.telegramCode} target="_blank" rel="noopener" className={btn("soft", "mt-3")}>{t("admin.telegram")}</a>}
      </div>}
      <h2 className="mt-6 mb-3 text-lg font-bold">{t("admin.week")}</h2>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-3xl bg-line sm:grid-cols-4">
        {stats.map(([k, v], i) => <div key={k} className={`bg-surface p-4 ${i === 0 ? "col-span-2 sm:col-span-4" : ""}`}><dt className="text-sm text-muted">{k}</dt><dd className={`mt-1 font-extrabold ${i === 0 ? "text-4xl text-brand" : "text-2xl"}`}>{v}</dd></div>)}
      </dl>
      <div className="mt-8 grid gap-x-8 gap-y-8 lg:grid-cols-2">
        <Group title={t("admin.attention")} n={s.attention.length} empty={t("admin.nothing")}>
          {s.attention.map((o) => <Row key={o.id} title={`${o.box.venue.name} · ${windowText(o.box)}`} sub={`${o.name} · ${o.phone} · ${som(o.amount)}`} sub2={<b className="text-danger">{o.problemOpen ? o.problem || t(o.delivery ? "order.dProblem" : "order.problem") : t(o.delivery?.state === "failed" ? "admin.dFailed" : o.delivery?.state === "waiting" && o.seen ? "admin.dWaiting" : "admin.unseen")}</b>}>
            <a href={`tel:${o.box.venue.phone}`} className={btn("primary", small)}>{t("admin.callVenue")}</a>
            {o.problemOpen && act(`r${o.id}`, t("admin.refund"), () => api.resolveProblem(token, o.id, true), "soft")}
            {o.problemOpen && act(`d${o.id}`, t("admin.dismiss"), () => api.resolveProblem(token, o.id, false))}
          </Row>)}
        </Group>
        <Group title={t("admin.pending")} n={pending.length} empty={t("admin.nothing")}>
          {pending.map((v) => <Row key={v.id} title={v.name} sub={`${t(`city.${v.city}`)}, ${v.address}`} sub2={<>{v.contact} · <a className="underline" href={`https://wa.me/${v.phone.slice(1)}`} target="_blank" rel="noopener">{v.phone}</a></>}>
            {act(`ok${v.id}`, t("admin.approve"), async () => { await api.setVenueStatus(token, v.id, "active"); await showLink(v); }, "primary")}
            {act(`no${v.id}`, t("admin.block"), () => api.setVenueStatus(token, v.id, "blocked"), "danger")}
          </Row>)}
        </Group>
        <Group title={t("admin.payouts")} n={s.payouts.filter((p) => p.status === "pending").length} empty={t("admin.nothing")}>
          {s.payouts.map((p) => <Row key={p.id} title={`${som(p.net)} · ${p.venueName}`} sub={`${dayMonth(`${p.day}T06:00:00Z`)} · ${t("order.boxes", { n: p.boxes })} · ${t("desk.fee", { sum: som(p.commission) })}`} sub2={p.status === "pending" && p.payoutTo ? t("admin.payTo", { to: p.payoutTo }) : t(`desk.${p.status}`)}>{p.status === "pending" && act(p.id, t("admin.markSent"), () => api.markPayoutSent(token, p.id), "soft")}</Row>)}
        </Group>
        <Group title={t("admin.refunds")} n={s.refunds.length + s.extra.length} empty={t("admin.nothing")}>
          {[...s.extra.map((x) => <Row key={x.txn} title={`${som(x.amount)} · ${x.name}`} sub={`${x.phone} · ${t("admin.extra")}`} sub2={x.txn}>{act(x.txn, t("admin.markRefunded"), () => api.markExtraReturned(token, x.txn), "soft")}</Row>), ...s.refunds.map((o) => <Row key={o.id} title={`${som(o.amount + (o.delivery?.fee ?? 0))} · ${o.name}`} sub={`${o.phone} · ${o.box.venue.name}`}>{act(o.id, t("admin.markRefunded"), () => api.markRefunded(token, o.id), "soft")}</Row>)]}
        </Group>
        {s.dues.length > 0 && <Group title={t("admin.dues")} n={s.dues.length} empty={t("admin.nothing")}>
          {s.dues.map((d) => <Row key={d.venueId} title={`${som(d.sum)} · ${d.name}`} sub={d.phone}>{act(`due${d.venueId}`, t("admin.duesPaid"), () => api.markDuesPaid(token, d.venueId, d.sum), "soft")}</Row>)}
        </Group>}
        <Group title={t("admin.boxes")} n={s.boxes.length} empty={t("admin.nothing")}>
          {s.boxes.map((b) => <Row key={b.id} title={b.venue.name} sub={`${t(`city.${b.venue.city}`)} · ${som(b.price)} · ${windowText(b)} · ${b.left}/${b.total}`}>{act(b.id, t(b.hidden ? "admin.show" : "admin.hide"), () => api.hideBox(token, b.id, !b.hidden), b.hidden ? "soft" : "ghost")}</Row>)}
        </Group>
        <Group title={t("admin.venues")} n={s.venues.length - pending.length} empty={t("admin.nothing")}>
          {s.venues.filter((v) => v.status !== "pending").map((v) => <Row key={v.id} title={v.name} sub={`${t(`city.${v.city}`)}, ${v.address}`} sub2={<Rating value={v.rating} count={v.reviews} />}>
            {v.status === "active" ? <>{act(`l${v.id}`, t("admin.link"), () => showLink(v), "soft")}{act(`v${v.id}`, t(v.verified ? "admin.unverify" : "admin.verify"), () => api.setVerified(token, v.id, !v.verified))}{act(`b${v.id}`, t("admin.block"), () => api.setVenueStatus(token, v.id, "blocked"), "danger")}</> : act(`u${v.id}`, t("admin.unblock"), () => api.setVenueStatus(token, v.id, "active"), "soft")}
          </Row>)}
        </Group>
      </div>
      <Launch s={s} token={token} onDone={mutate} />
      <LinkSheet link={link} onClose={() => setLink("")} title={t("admin.linkTitle")} text={t("admin.linkText")} />
    </main>
  );
}

function Group({ title, n, empty, children }: { title: string; n: number; empty: string; children: ReactNode }) {
  const none = Array.isArray(children) && !children.length;
  return <section className="min-w-0"><h2 className="mb-1 text-lg font-bold">{title} <span className="font-medium text-muted">{n}</span></h2><ul className="divide-y divide-line">{none ? <li className="py-4 text-muted">{empty}</li> : children}</ul></section>;
}
function Row({ title, sub, sub2, children }: { title: string; sub: string; sub2?: ReactNode; children?: ReactNode }) {
  return <li className="py-4"><p className="font-bold">{title}</p><p className="text-[15px] text-muted">{sub}</p>{sub2 && <p className="text-[15px]">{sub2}</p>}{children && <div className="mt-2.5 flex flex-wrap gap-2">{children}</div>}</li>;
}
