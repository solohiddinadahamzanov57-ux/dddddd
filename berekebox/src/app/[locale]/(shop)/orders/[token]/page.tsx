import { setRequestLocale } from "next-intl/server";
import { OrderTicket } from "@/components/order-ticket";

export default async function Page({ params }: { params: Promise<{ locale: string; token: string }> }) {
  const { locale, token } = await params;
  setRequestLocale(locale);
  return <OrderTicket token={token} />;
}
