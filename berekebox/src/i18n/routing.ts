import { defineRouting } from "next-intl/routing";
import { createNavigation } from "next-intl/navigation";

export const locales = ["ru", "ky", "uz", "en"] as const;
export type Locale = (typeof locales)[number];
export const localeNames: Record<Locale, string> = {
  ru: "Русский",
  ky: "Кыргызча",
  uz: "Oʻzbekcha",
  en: "English",
};

export const routing = defineRouting({ locales, defaultLocale: "ru", localePrefix: "always" });
export const { Link, useRouter, usePathname, redirect } = createNavigation(routing);
