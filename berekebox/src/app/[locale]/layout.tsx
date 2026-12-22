import type { Metadata, Viewport } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Onest, Unbounded } from "next/font/google";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { Boot } from "@/components/boot";
import "../globals.css";

// cyrillic-ext carries the Kyrgyz letters ң ө ү.
const onest = Onest({ subsets: ["latin", "latin-ext", "cyrillic", "cyrillic-ext"], variable: "--font-onest" });
const unbounded = Unbounded({ subsets: ["latin", "cyrillic"], variable: "--font-unbounded", weight: ["700"], preload: false });

export const generateStaticParams = () => routing.locales.map((locale) => ({ locale }));
export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f2f5ef" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1711" },
  ],
};
export async function generateMetadata({ params }: { params: Promise<{ locale: string }> }): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale: hasLocale(routing.locales, locale) ? locale : "ru", namespace: "app" });
  return {
    title: { default: `BerekeBox: ${t("tagline")}`, template: "%s · BerekeBox" },
    description: t("description"),
    applicationName: "BerekeBox",
    appleWebApp: { capable: true, title: "BerekeBox", statusBarStyle: "default" },
    formatDetection: { telephone: false },
    robots: { index: false }, // remove at public launch
  };
}

// Runs before paint so a dark-theme phone never flashes white.
const themeScript = `(function(){try{var t=localStorage.getItem("bb:theme")}catch(e){}var d=t?t==="dark":matchMedia("(prefers-color-scheme: dark)").matches;document.documentElement.dataset.theme=d?"dark":"light"})()`;

export default async function Layout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  setRequestLocale(locale);
  return (
    <html lang={locale} className={`${onest.variable} ${unbounded.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh antialiased">
        <NextIntlClientProvider>
          {children}
          <Boot />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
