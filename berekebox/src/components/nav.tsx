"use client";
import clsx from "clsx";
import { ShoppingBag, Ticket, UserRound } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/routing";
import { Wordmark } from "./art";

const tabs = [
  { href: "/", key: "discover", Icon: ShoppingBag },
  { href: "/orders", key: "orders", Icon: Ticket },
  { href: "/profile", key: "profile", Icon: UserRound },
] as const;

export function Nav() {
  const path = usePathname();
  const t = useTranslations("nav");
  // Detail screens have their own bottom action bar.
  const detail = path.startsWith("/box/") || path.startsWith("/orders/");
  return (
    <nav className={clsx("z-[1000] border-line bg-surface max-md:fixed max-md:inset-x-0 max-md:bottom-0 max-md:border-t max-md:pb-[env(safe-area-inset-bottom)] md:sticky md:top-0 md:border-b", detail && "max-md:hidden")}>
      <div className="mx-auto flex max-w-6xl items-center md:h-18 md:gap-2 md:px-6">
        <Link href="/" className="mr-auto hidden md:block"><Wordmark /></Link>
        {tabs.map(({ href, key, Icon }) => {
          const on = href === "/" ? path === "/" || path.startsWith("/box/") : path.startsWith(href);
          return (
            <Link key={href} href={href} aria-current={on ? "page" : undefined} className={clsx("flex items-center justify-center gap-0.5 text-xs font-medium max-md:min-h-16 max-md:flex-1 max-md:flex-col md:min-h-11 md:gap-2 md:rounded-full md:px-4 md:text-base", on ? "text-brand md:bg-brand-soft" : "text-muted")}>
              <Icon className="size-6 md:size-5" strokeWidth={on ? 2.5 : 2} />
              {t(key)}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
