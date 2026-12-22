import { setRequestLocale } from "next-intl/server";
import { Profile } from "@/components/profile";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale);
  return <Profile />;
}
