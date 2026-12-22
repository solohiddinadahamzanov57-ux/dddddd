import { setRequestLocale } from "next-intl/server";
import { Admin } from "@/components/admin";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale);
  return <Admin />;
}
