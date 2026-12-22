import { setRequestLocale } from "next-intl/server";
import { BoxDetail } from "@/components/box-detail";

export default async function Page({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { locale, id } = await params;
  setRequestLocale(locale);
  return <BoxDetail id={id} />;
}
