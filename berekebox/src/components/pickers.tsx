"use client";
import { Check } from "lucide-react";
import clsx from "clsx";
import { useLocale, useTranslations } from "next-intl";
import { localeNames, locales, usePathname, useRouter } from "@/i18n/routing";
import { cities } from "@/lib/cities";
import { useDevice, write } from "@/lib/device";

export function useCity() {
  const saved = useDevice("city");
  return saved === undefined ? undefined : (saved ?? "osh");
}

export function LanguagePicker() {
  const locale = useLocale();
  const path = usePathname();
  const router = useRouter();
  return (
    <div className="grid grid-cols-2 gap-2">
      {locales.map((l) => (
        <button key={l} type="button" lang={l} aria-pressed={l === locale} onClick={() => router.replace(path, { locale: l, scroll: false })} className={clsx("flex min-h-13 items-center justify-between rounded-2xl border-[1.5px] px-4 text-left font-medium", l === locale ? "border-brand bg-brand-soft text-brand" : "border-line bg-surface")}>
          {localeNames[l]}
          {l === locale && <Check className="size-5" />}
        </button>
      ))}
    </div>
  );
}

export function CityPicker({ onPick }: { onPick?: () => void }) {
  const t = useTranslations("city");
  const city = useCity();
  return (
    <div className="grid grid-cols-2 gap-2">
      {cities.map((c) => (
        <button
          key={c.id}
          type="button"
          aria-pressed={c.id === city}
          onClick={() => {
            write("city", c.id);
            onPick?.();
          }}
          className={clsx("flex min-h-12 items-center justify-between rounded-2xl border-[1.5px] px-4 text-left font-medium", c.id === city ? "border-brand bg-brand-soft text-brand" : "border-line bg-surface")}
        >
          {t(c.id)}
          {c.id === city && <Check className="size-5" />}
        </button>
      ))}
    </div>
  );
}
