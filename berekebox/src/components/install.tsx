"use client";
import { Download, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState, useSyncExternalStore } from "react";
import { useDevice, write } from "@/lib/device";
import { Button, Sheet } from "./ui";

/** Chrome's own install dialog. The layout's inline script keeps the event, which can fire before React starts. */
type Prompt = Event & { prompt(): Promise<unknown>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
declare global {
  interface Window {
    bbInstall?: Prompt | null;
  }
}
const subscribe = (cb: () => void) => {
  const mq = matchMedia("(display-mode: standalone)");
  window.addEventListener("bb:install", cb);
  mq.addEventListener("change", cb);
  return () => {
    window.removeEventListener("bb:install", cb);
    mq.removeEventListener("change", cb);
  };
};
type Way = "installed" | "prompt" | "ios" | "inapp" | "menu";
function way(): Way {
  if (matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone) return "installed";
  if (window.bbInstall) return "prompt";
  const ua = navigator.userAgent;
  // Browsers built into chat apps cannot install anything.
  if (/Instagram|FBAN|FBAV|Telegram|; wv\)/.test(ua) || "TelegramWebviewProxy" in window) return "inapp";
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return "ios";
  return "menu";
}

function useInstall() {
  const how = useSyncExternalStore(subscribe, way, () => "installed" as Way);
  const [help, setHelp] = useState(false);
  async function install() {
    const p = window.bbInstall;
    if (!p) return setHelp(true);
    await p.prompt();
    await p.userChoice;
    window.bbInstall = null; // the event works once
    window.dispatchEvent(new Event("bb:install"));
  }
  return { how, install, sheet: <Help how={how} open={help} onClose={() => setHelp(false)} /> };
}

function Help({ how, open, onClose }: { how: Way; open: boolean; onClose: () => void }) {
  const t = useTranslations("install");
  const steps = how === "ios" ? (["ios1", "ios2", "ios3"] as const) : how === "inapp" ? (["app1", "app2"] as const) : (["menu1", "menu2"] as const);
  return (
    <Sheet open={open} onClose={onClose} title={t("title")}>
      <ol className="space-y-4 pb-2">{steps.map((s, i) => <li key={s} className="flex items-center gap-3"><span className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-soft font-bold text-brand">{i + 1}</span>{t(s)}</li>)}</ol>
    </Sheet>
  );
}

/** In the profile, always there until the app is installed. */
export function InstallCard() {
  const t = useTranslations("install");
  const { how, install, sheet } = useInstall();
  if (how === "installed") return null;
  return (
    <section className="rounded-3xl bg-surface p-5">
      <h2 className="text-lg font-bold">{t("title")}</h2>
      <p className="mt-1 mb-4 text-[15px] text-pretty text-muted">{t("text")}</p>
      <Button className="w-full" onClick={install}><Download className="size-5" />{t("btn")}</Button>
      {sheet}
    </section>
  );
}

/** On the home screen, until installed or closed. */
export function InstallBar() {
  const t = useTranslations();
  const hidden = useDevice("install-hidden");
  const { how, install, sheet } = useInstall();
  if (how === "installed" || hidden !== null) return null;
  return (
    <div className="mb-4 flex items-center gap-1 rounded-2xl bg-brand-soft pl-4 text-brand">
      <button type="button" onClick={install} className="flex min-h-13 flex-1 items-center gap-3 text-left font-semibold"><Download className="size-5 shrink-0" />{t("install.btn")}</button>
      <button type="button" aria-label={t("app.close")} onClick={() => write("install-hidden", "1")} className="grid size-12 shrink-0 place-items-center"><X className="size-5" /></button>
      {sheet}
    </div>
  );
}
