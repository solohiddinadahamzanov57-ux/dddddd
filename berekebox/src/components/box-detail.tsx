"use client";
import { CalendarClock, ChevronLeft, Clock, Heart, MapPin, Navigation, PackageOpen, Phone, Share2, ShieldCheck, Star } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import useSWR from "swr";
import { Link, useRouter } from "@/i18n/routing";
import { api } from "@/lib/api";
import { useFavourites } from "@/lib/device";
import { routeUrl } from "@/lib/cities";
import { seedOf } from "@/lib/hash";
import { discount } from "@/lib/money";
import { dayMonth, isOver } from "@/lib/time";
import { BoxArt } from "./art";
import { Stock, useBoxName, usePickupText, Verified } from "./box-card";
import { Checkout } from "./checkout";
import { btn, Button, Empty, Rating, useSom } from "./ui";

export function BoxDetail({ id }: { id: string }) {
  const t = useTranslations();
  const som = useSom();
  const router = useRouter();
  const pickup = usePickupText();
  const name = useBoxName();
  const favs = useFavourites();
  const { data: box, error, mutate } = useSWR(["box", id], () => api.box(id), { refreshInterval: 20_000 });
  const { data: reviews } = useSWR(box ? ["reviews", box.venue.id] : null, ([, v]) => api.reviews(v));
  const [checkout, setCheckout] = useState(false);

  if (error && !box) return <Empty title={t("home.loadFail")} text={t("error.unknown")}><Button onClick={() => mutate()}>{t("app.retry")}</Button></Empty>;
  if (box === undefined) return <div className="pulse -mx-4 h-72 bg-sunken md:mx-0 md:mt-6 md:rounded-3xl" />;
  if (box === null) return <Empty art={<BoxArt category="samsa" dim />} title={t("detail.gone")} text={t("detail.goneText")}><Link href="/" className={btn("soft")}>{t("detail.toList")}</Link></Empty>;

  const v = box.venue;
  const item = box.kind === "item";
  const fav = favs.ids.includes(v.id);
  const off = !box.left || isOver(box);
  const share = () => {
    const data = { title: `${v.name}: ${som(box.price)}`, url: location.href };
    if (navigator.share) navigator.share(data).catch(() => {});
    else navigator.clipboard?.writeText(data.url);
  };
  const round = "grid size-11 place-items-center rounded-full bg-white text-[#14261c] shadow-float";

  return (
    <article className="mx-auto max-w-2xl pb-36">
      <div className="relative -mx-4 md:mx-0 md:mt-6">
        <BoxArt category={box.category} seed={seedOf(v.id)} dim={off} className="h-72 w-full md:rounded-3xl" />
        <div className="absolute inset-x-4 top-[max(1rem,env(safe-area-inset-top))] flex justify-between">
          <button type="button" aria-label={t("app.back")} onClick={() => router.push("/")} className={round}><ChevronLeft className="size-6" /></button>
          <span className="flex gap-2">
            <button type="button" aria-label={t(fav ? "detail.unfav" : "detail.fav")} aria-pressed={fav} onClick={() => favs.toggle(v.id)} className={round}><Heart className={fav ? "size-5 fill-[#c2410c] text-[#c2410c]" : "size-5"} /></button>
            <button type="button" aria-label={t("detail.share")} onClick={share} className={round}><Share2 className="size-5" /></button>
          </span>
        </div>
        <div className="absolute bottom-10 left-4 md:bottom-4"><Stock left={box.left} /></div>
      </div>

      <div className="relative -mx-4 -mt-6 rounded-t-3xl bg-bg px-4 pt-6 md:mx-0 md:mt-0 md:px-0">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-2xl font-extrabold text-balance">{v.name}</h1>
            <p className="mt-1 flex flex-wrap items-center gap-x-2 text-muted">{name(box)} <Rating value={v.rating} count={v.reviews} /></p>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-2xl font-extrabold text-price">{som(box.price)}</p>
            <p className="text-sm text-muted"><s>{som(box.value)}</s> <b className="text-ink">−{discount(box.price, box.value)}%</b></p>
          </div>
        </div>

        <dl className="mt-6 divide-y divide-line rounded-3xl bg-surface px-4">
          <div className="flex gap-3 py-4"><Clock className="mt-0.5 size-5 shrink-0 text-brand" /><div><dt className="text-sm text-muted">{t("detail.pickup")}</dt><dd className="font-semibold">{pickup(box)}</dd></div></div>
          <div className="flex gap-3 py-4"><MapPin className="mt-0.5 size-5 shrink-0 text-brand" /><div><dt className="text-sm text-muted">{t(`city.${v.city}`)}</dt><dd className="font-semibold">{v.address}</dd></div></div>
          {v.verified && <div className="flex gap-3 py-4"><Verified className="mt-0.5 size-5" /><div><dt className="font-semibold">{t("detail.verified")}</dt><dd className="text-[15px] text-muted">{t("detail.verifiedText")}</dd></div></div>}
          <div className="flex gap-3 py-4"><ShieldCheck className="mt-0.5 size-5 shrink-0 text-brand" /><p className="font-semibold">{t("detail.guarantee")}</p></div>
          <div className="flex gap-2 py-4 *:flex-1">
            <a href={routeUrl(v)} target="_blank" rel="noopener" className={btn("soft", "px-3! text-[15px]!")}><Navigation className="size-4 shrink-0" />{t("detail.route")}</a>
            {!v.demo && <a href={`tel:${v.phone}`} className={btn("ghost", "px-3! text-[15px]!")}><Phone className="size-4 shrink-0" />{t("detail.call")}</a>}
          </div>
        </dl>

        <section className="mt-7">
          <h2 className="mb-2 flex items-center gap-2 text-xl font-bold"><PackageOpen className="size-6 text-brand" />{t(item ? "detail.product" : "detail.inside")}</h2>
          {item ? <p className="flex items-center gap-2 text-lg font-bold"><CalendarClock className="size-5 text-price" />{t("detail.bestBefore", { date: dayMonth(`${box.bestBefore}T06:00:00Z`) })}</p> : <p className="text-pretty">{t(`inside.${box.category}`)}</p>}
          {box.note && <p className="mt-2 font-semibold">{box.note}</p>}
          <p className="mt-3 text-[15px] text-pretty text-muted">{t(item ? "detail.exact" : "detail.surprise")}</p>
          <p className="mt-3 rounded-2xl bg-sunken px-4 py-3 text-[15px]">{t("detail.allergy")}</p>
        </section>

        <section className="mt-8">
          <h2 className="mb-3 text-xl font-bold">{t("detail.reviews")}</h2>
          {reviews?.length === 0 && <p className="text-muted">{t("detail.noReviews")}</p>}
          <ul className="space-y-5">
            {reviews?.map((r, i) => (
              <li key={i}>
                <p className="flex items-center gap-2"><b>{r.name}</b><span className="flex items-center gap-0.5 text-sm"><Star className="size-4 fill-sun text-sun" />{r.stars}</span><span className="ml-auto text-sm text-muted">{dayMonth(r.createdAt)}</span></p>
                {r.comment && <p className="mt-1">{r.comment}</p>}
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="safe-b fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface px-4 pt-3">
        <div className="mx-auto max-w-2xl">
          <Button className="w-full" disabled={off} onClick={() => setCheckout(true)}>{off ? t(box.left ? "error.closed" : "home.soldOut") : `${t("detail.reserve")} · ${som(box.price)}`}</Button>
        </div>
      </div>
      <Checkout box={box} open={checkout} onClose={() => { setCheckout(false); mutate(); }} />
    </article>
  );
}
