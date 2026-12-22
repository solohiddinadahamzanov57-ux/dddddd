"use client";
import clsx from "clsx";
import { BadgeCheck, Clock } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/routing";
import { seedOf } from "@/lib/hash";
import { discount } from "@/lib/money";
import { hhmm, isOpen, isToday, windowText } from "@/lib/time";
import type { Box } from "@/lib/types";
import { BoxArt } from "./art";
import { Rating, useSom } from "./ui";

export function usePickupText() {
  const t = useTranslations("home");
  return (b: Box) => (isOpen(b) ? `${t("now")}, ${t("until", { time: hhmm(b.end) })}` : `${isToday(b.start) ? t("today") : t("tomorrow")}, ${windowText(b)}`);
}
export function useDistanceText() {
  const t = useTranslations("home");
  return (km: number) => (km < 1 ? t("m", { n: Math.max(50, Math.round(km * 20) * 50) }) : t("km", { n: km.toFixed(1) }));
}

/** What is on offer: the product's own name, or the kind of surprise box. */
export function useBoxName() {
  const t = useTranslations("box");
  return (b: Box) => (b.kind === "item" ? b.title : t(b.category));
}
export function Verified({ className }: { className?: string }) {
  const t = useTranslations("detail");
  return <BadgeCheck role="img" aria-label={t("verified")} className={clsx("shrink-0 text-brand", className)} />;
}

export function Stock({ left }: { left: number }) {
  const t = useTranslations("home");
  return <span className={clsx("rounded-full px-3 py-1 text-sm font-bold", left === 0 ? "bg-[#14261c] text-white" : left <= 2 ? "bg-[#c2410c] text-white" : "bg-white text-[#14261c]")}>{left ? t("left", { n: left }) : t("soldOut")}</span>;
}

export function BoxCard({ box, km, compact }: { box: Box; km?: number; compact?: boolean }) {
  const name = useBoxName();
  const som = useSom();
  const pickup = usePickupText();
  const dist = useDistanceText();
  return (
    <Link href={`/box/${box.id}`} className={clsx("group block overflow-hidden rounded-3xl bg-surface", compact && "w-[17rem] shrink-0 snap-start")}>
      <div className="relative">
        <BoxArt category={box.category} seed={seedOf(box.venue.id)} dim={!box.left} className={clsx("w-full transition duration-300 group-hover:scale-[1.03]", compact ? "h-36" : "h-44")} />
        <div className="absolute top-3 left-3"><Stock left={box.left} /></div>
      </div>
      <div className="relative bg-surface p-4">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="flex min-w-0 items-center gap-1.5 text-lg font-bold"><span className="truncate">{box.venue.name}</span>{box.venue.verified && <Verified className="size-4.5" />}</h3>
          <span className="shrink-0 text-[15px]"><Rating value={box.venue.rating} /></span>
        </div>
        <p className="mt-0.5 truncate text-[15px] text-muted">{name(box)}{km != null && ` · ${dist(km)}`}</p>
        <div className="mt-3 flex items-end justify-between gap-2">
          <p className="flex items-center gap-1.5 text-[15px] font-medium"><Clock className="size-4 shrink-0 text-muted" />{pickup(box)}</p>
          <p className="shrink-0 text-right leading-tight">
            <s className="block text-sm text-muted">{som(box.value)}</s>
            <span className="text-xl font-extrabold text-price">{som(box.price)}</span>
          </p>
        </div>
        <span className="sr-only">−{discount(box.price, box.value)}%</span>
      </div>
    </Link>
  );
}

export function CardSkeleton() {
  return (
    <div className="pulse overflow-hidden rounded-3xl bg-surface" aria-hidden>
      <div className="h-44 bg-sunken" />
      <div className="space-y-3 p-4"><div className="h-5 w-2/3 rounded bg-sunken" /><div className="h-4 w-1/3 rounded bg-sunken" /><div className="h-6 w-full rounded bg-sunken" /></div>
    </div>
  );
}
