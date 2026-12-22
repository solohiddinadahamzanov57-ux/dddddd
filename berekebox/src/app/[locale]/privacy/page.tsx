import { getTranslations, setRequestLocale } from "next-intl/server";
import { PageHead } from "@/components/ui";
import { LegalNote } from "@/components/launch";
import type { Locale } from "@/i18n/routing";
import { privacy } from "@/lib/legal";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  const locale = (await params).locale as Locale;
  setRequestLocale(locale);
  const t = await getTranslations("profile");
  const doc = privacy[locale];
  return (
    <main className="mx-auto max-w-2xl px-4 pb-16">
      <PageHead title={t("privacy")} back="/profile" />
      <LegalNote draft={doc.draft} />
      {doc.items.map(([h, p]) => (
        <section key={h} className="mt-6"><h2 className="text-lg font-bold">{h}</h2><p className="mt-1 text-pretty">{p}</p></section>
      ))}
    </main>
  );
}
