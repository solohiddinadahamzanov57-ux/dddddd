import { setRequestLocale } from "next-intl/server";
import { Orders } from "@/components/orders";

export default async function Page({ params }: { params: Promise<{ locale: string }> }) {
  setRequestLocale((await params).locale);
  return <Orders />;
}
