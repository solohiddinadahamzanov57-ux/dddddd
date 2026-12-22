"use client";
import clsx from "clsx";
import { ChevronDown, Heart, List, LocateFixed, Map as MapIcon, MapPin, Search, X } from "lucide-react";
import { useTranslations } from "next-intl";
import dynamic from "next/dynamic";
import { useMemo, useState, useSyncExternalStore } from "react";
import useSWR from "swr";
import { Link } from "@/i18n/routing";
import { api } from "@/lib/api";
import { useFavourites } from "@/lib/device";
import { cityById, distanceKm } from "@/lib/cities";
import { isOpen } from "@/lib/time";
import { categories, type Category } from "@/lib/types";
import { BoxArt } from "./art";
import { BoxCard, CardSkeleton, useBoxName } from "./box-card";
import { InstallBar } from "./install";
import { CityPicker, useCity } from "./pickers";
import { btn, Button, Chip, Empty, Notice, Sheet, useSom } from "./ui";

const LeafletMap = dynamic(() => import("./map"), { ssr: false, loading: () => <div className="pulse size-full bg-sunken" /> });

export function Discover() {
  const t = useTranslations();
  const som = useSom();
  const city = useCity();
  const { data, error, mutate } = useSWR(city ? ["boxes", city] : null, ([, c]) => api.boxes(c), { refreshInterval: 30_000, keepPreviousData: false });
  const [cat, setCat] = useState<Category | null>(null);
  const [q, setQ] = useState("");
  const [openNow, setOpenNow] = useState(false);
  const [favOnly, setFavOnly] = useState(false);
  const favs = useFavourites();
  const favIds = favs.ids.join();
  const [view, setView] = useState<"list" | "map">("list");
  const [pick, setPick] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [geoFail, setGeoFail] = useState(false);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (data ?? [])
      .filter((b) => (!cat || b.category === cat) && (!favOnly || favIds.split(",").includes(b.venue.id)) && (!openNow || (isOpen(b) && b.left > 0)) && (!s || `${b.venue.name} ${b.venue.address} ${b.title}`.toLowerCase().includes(s)))
      .map((box) => ({ box, km: me ? distanceKm(me, box.venue) : undefined }))
      .sort((a, b) => Number(!a.box.left) - Number(!b.box.left) || (a.km ?? 0) - (b.km ?? 0) || a.box.end.localeCompare(b.box.end));
  }, [data, cat, q, openNow, me, favOnly, favIds]);
  const pins = useMemo(() => shown.map(({ box }) => ({ id: box.id, lat: box.venue.lat, lng: box.venue.lng, text: som(box.price), off: !box.left })), [shown]); // eslint-disable-line react-hooks/exhaustive-deps

  const filtered = !!(cat || q || openNow || favOnly);
  const soon = filtered ? [] : shown.filter(({ box }) => box.left > 0 && box.left <= 2);
  const selected = shown.find(({ box }) => box.id === active);
  const center = useMemo(() => me ?? cityById(city ?? "osh"), [me, city]);
  const reset = () => {
    setCat(null);
    setQ("");
    setOpenNow(false);
    setFavOnly(false);
  };
  const locate = () => {
    if (me) return setMe(null);
    setGeoFail(false);
    navigator.geolocation?.getCurrentPosition((p) => setMe({ lat: p.coords.latitude, lng: p.coords.longitude }), () => setGeoFail(true), { timeout: 10_000, maximumAge: 60_000 });
  };

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_26rem] lg:gap-6">
      <div className={clsx("min-w-0 pb-28 md:pb-12", view === "map" && "max-lg:pb-0")}>
        <header className="flex items-center justify-between gap-3 pt-3">
          <button type="button" onClick={() => setPick(true)} className="flex min-h-12 items-center gap-2 text-left">
            <MapPin className="size-6 text-brand" />
            <span className="text-xl font-bold">{city ? t(`city.${city}`) : "\u00a0"}</span>
            <ChevronDown className="size-5 text-muted" />
          </button>
          {(api.demo || data?.some((b) => b.venue.demo)) && <span className="max-w-40 text-right text-xs leading-tight text-muted">{t("app.demo")}</span>}
        </header>

        {view === "list" && <h1 className="mt-2 mb-4 text-[1.75rem] leading-tight font-extrabold text-balance md:text-4xl">{t("home.hello")}</h1>}
        {view === "list" && <InstallBar />}
        <div className="relative mt-2">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-5 -translate-y-1/2 text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} type="search" enterKeyHint="search" aria-label={t("home.search")} placeholder={t("home.search")} className="field pr-12 pl-12 [&::-webkit-search-cancel-button]:hidden" />
          {q && <button type="button" aria-label={t("home.reset")} onClick={() => setQ("")} className="absolute top-1/2 right-1 grid size-11 -translate-y-1/2 place-items-center text-muted"><X className="size-5" /></button>}
        </div>
        <div className="no-bar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1 md:-mx-6 md:px-6">
          <Chip on={openNow} onClick={() => setOpenNow(!openNow)}>{t("home.openNow")}</Chip>
          <Chip on={!!me} onClick={locate}><LocateFixed className="size-4" />{t("home.near")}</Chip>
          {(favs.ids.length > 0 || favOnly) && <Chip on={favOnly} onClick={() => setFavOnly(!favOnly)}><Heart className="size-4" />{t("home.favs")}</Chip>}
          <span className="my-2 w-px shrink-0 bg-line" />
          {categories.map((c) => <Chip key={c} on={cat === c} onClick={() => setCat(cat === c ? null : c)}>{t(`cat.${c}`)}</Chip>)}
        </div>
        {geoFail && <div className="mt-3"><Notice>{t("home.geoFail")}</Notice></div>}

        {view === "map" && (
          <div className="relative -mx-4 mt-3 h-[calc(100dvh-16.25rem)] lg:hidden">
            <LeafletMap label={t("home.map")} center={center} pins={pins} active={active} me={me} onPin={setActive} onPick={() => setActive(null)} className="size-full" />
            {selected && <div className="absolute inset-x-4 bottom-20 z-[500] shadow-float rounded-3xl"><MiniCard {...selected} /></div>}
          </div>
        )}

        <div className={clsx(view === "map" && "max-lg:hidden")}>
          {error && !data ? (
            <Empty title={t("home.loadFail")} text={t("error.unknown")}><Button onClick={() => mutate()}>{t("app.retry")}</Button></Empty>
          ) : !data ? (
            <div className="mt-5 grid gap-4 sm:grid-cols-2">{[1, 2, 3, 4].map((i) => <CardSkeleton key={i} />)}</div>
          ) : !shown.length ? (
            filtered && data.length ? (
              <Empty title={t("home.emptyFilter")} text={t("home.emptyFilterText")}><Button variant="soft" onClick={reset}>{t("home.reset")}</Button></Empty>
            ) : (
              <Empty art={<BoxArt category="bakery" />} title={t("home.emptyCity", { city: t(`city.${city}`) })} text={t("home.emptyCityText")}><Link href="/partner" className={btn("soft")}>{t("home.invite")}</Link></Empty>
            )
          ) : (
            <>
              {soon.length > 0 && (
                <section className="mt-6">
                  <h2 className="mb-3 text-xl font-bold">{t("home.soon")}</h2>
                  <div className="no-bar -mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 md:-mx-6 md:scroll-px-6 md:px-6">{soon.map((s) => <BoxCard key={s.box.id} {...s} compact />)}</div>
                </section>
              )}
              <section className="mt-7">
                <h2 className="mb-3 text-xl font-bold">{cat ? t(`cat.${cat}`) : t("home.all")}</h2>
                <div className="grid gap-4 sm:grid-cols-2">{shown.map((s) => <BoxCard key={s.box.id} {...s} />)}</div>
              </section>
            </>
          )}
        </div>
      </div>

      <aside className="sticky top-22 mt-4 hidden h-[calc(100dvh-7rem)] overflow-hidden rounded-3xl lg:block">
        <DesktopMap>
          <LeafletMap label={t("home.map")} center={center} pins={pins} active={active} me={me} onPin={setActive} onPick={() => setActive(null)} className="size-full" />
        </DesktopMap>
        {selected && <div className="absolute inset-x-4 bottom-4 z-[500] shadow-float rounded-3xl"><MiniCard {...selected} /></div>}
      </aside>

      <button type="button" onClick={() => setView(view === "map" ? "list" : "map")} className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] left-1/2 z-[900] flex min-h-12 -translate-x-1/2 items-center gap-2 rounded-full bg-ink px-6 font-semibold text-bg shadow-float active:scale-95 md:bottom-8 lg:hidden">
        {view === "map" ? <><List className="size-5" />{t("home.list")}</> : <><MapIcon className="size-5" />{t("home.map")}</>}
      </button>
      <Sheet open={pick} onClose={() => setPick(false)} title={t("start.city")}><CityPicker onPick={() => { setPick(false); setActive(null); setMe(null); }} /></Sheet>
    </div>
  );
}

const onResize = (cb: () => void) => {
  window.addEventListener("resize", cb);
  return () => window.removeEventListener("resize", cb);
};

/** Phones never pay for the desktop map's tiles. */
function DesktopMap({ children }: { children: React.ReactNode }) {
  const wide = useSyncExternalStore(onResize, () => matchMedia("(min-width: 1024px)").matches, () => false);
  return <div className="size-full bg-sunken">{wide && children}</div>;
}

function MiniCard({ box }: Parameters<typeof BoxCard>[0]) {
  const t = useTranslations();
  const som = useSom();
  const name = useBoxName();
  return (
    <Link href={`/box/${box.id}`} className="flex overflow-hidden rounded-3xl bg-surface">
      <BoxArt category={box.category} dim={!box.left} className="w-28 shrink-0" />
      <span className="min-w-0 flex-1 p-3.5">
        <span className="block truncate font-bold">{box.venue.name}</span>
        <span className="block truncate text-sm text-muted">{box.kind === "item" && `${name(box)} · `}{box.left ? t("home.left", { n: box.left }) : t("home.soldOut")}</span>
        <span className="mt-1.5 flex items-baseline gap-2"><b className="text-lg text-price">{som(box.price)}</b><s className="text-sm text-muted">{som(box.value)}</s></span>
      </span>
    </Link>
  );
}
