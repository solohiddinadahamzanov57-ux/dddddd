"use client";
import { ChevronRight, Store } from "lucide-react";
import { useTranslations } from "next-intl";
import useSWR from "swr";
import { Link } from "@/i18n/routing";
import { api } from "@/lib/api";
import { useDevice, write } from "@/lib/device";
import { InstallCard } from "./install";
import { CityPicker, LanguagePicker } from "./pickers";
import { Chip, PageHead } from "./ui";

export function Profile() {
  const t = useTranslations();
  const { data: config } = useSWR("config", api.config);
  const theme = useDevice("theme");
  const partner = useDevice("partner");
  const row = "flex min-h-14 items-center justify-between py-2 font-medium";
  return (
    <div className="mx-auto max-w-2xl space-y-8 pb-28">
      <PageHead title={t("nav.profile")} />
      <Link href={partner ? "/partner/app" : "/partner"} className="mt-2! flex items-center gap-4 rounded-3xl bg-[#ffc94d] p-5 text-[#14261c]">
        <Store className="size-9 shrink-0" />
        <span className="flex-1"><b className="block text-lg leading-snug">{t(partner ? "profile.partnerApp" : "profile.partner")}</b>{!partner && <span className="mt-1 block text-[15px]">{t("profile.partnerText")}</span>}</span>
        <ChevronRight className="size-6" />
      </Link>
      <InstallCard />
      <section><h2 className="mb-3 text-lg font-bold">{t("start.language")}</h2><LanguagePicker /></section>
      <section>
        <h2 className="mb-3 text-lg font-bold">{t("profile.theme")}</h2>
        <div className="flex flex-wrap gap-2">
          <Chip on={theme === null} onClick={() => write("theme", null)}>{t("profile.auto")}</Chip>
          <Chip on={theme === "light"} onClick={() => write("theme", "light")}>{t("profile.light")}</Chip>
          <Chip on={theme === "dark"} onClick={() => write("theme", "dark")}>{t("profile.dark")}</Chip>
        </div>
      </section>
      <section>
        <h2 className="mb-3 text-lg font-bold">{t("profile.how")}</h2>
        <ol className="space-y-3">{([1, 2, 3] as const).map((n) => <li key={n} className="flex items-center gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft font-bold text-brand">{n}</span>{t(`profile.how${n}`)}</li>)}</ol>
      </section>
      <section><h2 className="mb-3 text-lg font-bold">{t("start.city")}</h2><CityPicker /></section>
      <nav className="divide-y divide-line border-y border-line">
        {config?.support && <a href={`https://wa.me/${config.support.slice(1)}`} target="_blank" rel="noopener" className={row}>{t("profile.support")}<ChevronRight className="size-5 text-muted" /></a>}
        <Link href="/terms" className={row}>{t("profile.terms")}<ChevronRight className="size-5 text-muted" /></Link>
        <Link href="/privacy" className={row}>{t("profile.privacy")}<ChevronRight className="size-5 text-muted" /></Link>
      </nav>
    </div>
  );
}
