import { setRequestLocale } from "next-intl/server";
import { Join } from "@/components/join";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale);
  return <Join />;
}
