"use client";
import { useTranslations } from "next-intl";
import { useDevice, write } from "@/lib/device";
import { Logo, Ornament } from "./art";
import { CityPicker, LanguagePicker } from "./pickers";
import { Button } from "./ui";

/** First visit: language and city before anything else. */
export function Welcome() {
  const seen = useDevice("welcomed");
  const t = useTranslations();
  if (seen !== null) return null;
  return (
    <div role="dialog" aria-modal="true" aria-label={t("start.title")} className="fixed inset-0 z-[1100] overflow-y-auto bg-bg">
      <div className="mx-auto flex min-h-full max-w-md flex-col">
        <div className="relative overflow-hidden rounded-b-[2.5rem] bg-[#14693f] px-6 pt-12 pb-9 text-white">
          <Ornament id="welcome" className="absolute inset-0 text-[#1b7a4b]" />
          <div className="relative">
            <Logo className="size-14 text-[#ffc94d]" />
            <p className="mt-4 font-display text-3xl font-bold">berekebox</p>
            <p className="mt-2 text-lg text-white/90">{t("app.tagline")}</p>
          </div>
        </div>
        <div className="flex-1 space-y-6 px-5 pt-6">
          <section>
            <h2 className="mb-2.5 text-lg font-bold">{t("start.language")}</h2>
            <LanguagePicker />
          </section>
          <section>
            <h2 className="mb-2.5 text-lg font-bold">{t("start.city")}</h2>
            <CityPicker />
          </section>
        </div>
        <div className="safe-b sticky bottom-0 bg-bg px-5 pt-3">
          <Button className="w-full" onClick={() => write("welcomed", "1")}>{t("start.go")}</Button>
        </div>
      </div>
    </div>
  );
}
