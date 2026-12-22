"use client";
import clsx from "clsx";
import { ChevronLeft, Minus, Plus, Star, X } from "lucide-react";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { ApiError } from "@/lib/types";
import { useRouter } from "@/i18n/routing";

type Variant = "primary" | "soft" | "ghost" | "danger";
const variants: Record<Variant, string> = {
  primary: "bg-brand text-on-brand",
  soft: "bg-brand-soft text-brand",
  ghost: "bg-surface text-ink border-[1.5px] border-line",
  danger: "bg-danger-soft text-danger",
};
export const btn = (variant: Variant = "primary", extra = "") =>
  clsx("inline-flex min-h-13 items-center justify-center gap-2 rounded-2xl px-5 text-base font-semibold transition active:scale-[.98] disabled:opacity-50 disabled:active:scale-100", variants[variant], extra);

export function Button({ variant = "primary", busy, className, children, ...p }: ComponentProps<"button"> & { variant?: Variant; busy?: boolean }) {
  return (
    <button type="button" {...p} disabled={p.disabled || busy} aria-busy={busy} className={btn(variant, className)}>
      {busy && <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />}
      {children}
    </button>
  );
}

export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const t = useTranslations("app");
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-label={title}
      className="mx-auto mt-auto mb-0 max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl bg-bg text-ink sm:my-auto sm:max-w-md sm:rounded-3xl"
    >
      {open && (
        <div className="safe-b px-5 pt-5">
          <div className="mb-4 flex items-start justify-between gap-4">
            <h2 className="pt-1.5 text-xl font-bold text-balance">{title}</h2>
            <button type="button" onClick={onClose} aria-label={t("close")} className="grid size-11 shrink-0 place-items-center rounded-full bg-sunken">
              <X className="size-5" />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}

/** Shows a freshly issued secret link once. */
export function LinkSheet({ link, onClose, title, text }: { link: string; onClose: () => void; title: string; text: string }) {
  const t = useTranslations("admin");
  const [copied, setCopied] = useState("");
  return (
    <Sheet open={!!link} onClose={onClose} title={title}>
      <p className="rounded-2xl bg-surface p-4 text-sm break-all">{link}</p>
      <p className="my-4 text-muted">{text}</p>
      <Button className="w-full" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(link))}>{t(copied === link ? "copied" : "copy")}</Button>
    </Sheet>
  );
}
export const partnerLink = (secret: string) => `${location.origin}/${document.documentElement.lang}/partner/app#${secret}`;

export function Stepper({ value, min = 1, max, onChange, label }: { value: number; min?: number; max: number; onChange: (n: number) => void; label: string }) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label={label}>
      <button type="button" aria-label="−1" disabled={value <= min} onClick={() => onChange(value - 1)} className="grid size-12 place-items-center rounded-full bg-brand-soft text-brand disabled:opacity-40">
        <Minus className="size-5" />
      </button>
      <output className="w-10 text-center text-xl font-bold">{value}</output>
      <button type="button" aria-label="+1" disabled={value >= max} onClick={() => onChange(value + 1)} className="grid size-12 place-items-center rounded-full bg-brand-soft text-brand disabled:opacity-40">
        <Plus className="size-5" />
      </button>
    </div>
  );
}

export function Chip({ on, className, ...p }: ComponentProps<"button"> & { on: boolean }) {
  return <button type="button" aria-pressed={on} {...p} className={clsx("inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-[15px] font-medium whitespace-nowrap transition", on ? "bg-ink text-bg" : "border-[1.5px] border-line bg-surface", className)} />;
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[15px] font-medium">{label}</span>
      {children}
      {(error || hint) && <span className={clsx("mt-1.5 block text-sm", error ? "font-medium text-danger" : "text-muted")}>{error ?? hint}</span>}
    </label>
  );
}

export function Empty({ art, title, text, children }: { art?: ReactNode; title: string; text?: string; children?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-sm flex-col items-center px-4 py-12 text-center">
      {art && <div className="mb-6 w-52 overflow-hidden rounded-3xl">{art}</div>}
      <h2 className="text-xl font-bold text-balance">{title}</h2>
      {text && <p className="mt-2 text-muted text-pretty">{text}</p>}
      {children && <div className="mt-6 flex flex-col gap-2">{children}</div>}
    </div>
  );
}

export function Notice({ children, tone = "danger" }: { children: ReactNode; tone?: "danger" | "brand" }) {
  return <p role={tone === "danger" ? "alert" : "status"} className={clsx("rounded-2xl px-4 py-3 text-[15px] font-medium", tone === "danger" ? "bg-danger-soft text-danger" : "bg-brand-soft text-brand")}>{children}</p>;
}

export function Rating({ value, count }: { value: number | null; count?: number }) {
  const t = useTranslations("detail");
  if (value == null) return <span className="text-brand">{t("new")}</span>;
  return (
    <span className="inline-flex items-center gap-1 font-medium">
      <Star className="size-4 fill-sun text-sun" />
      {value.toFixed(1)}
      {count != null && <span className="font-normal text-muted">({count})</span>}
    </span>
  );
}

export function PageHead({ title, back }: { title: string; back?: string }) {
  const router = useRouter();
  const t = useTranslations("app");
  return (
    <header className="flex min-h-16 items-center gap-3 pt-3 pb-2">
      {back && (
        <button type="button" aria-label={t("back")} onClick={() => router.push(back)} className="-ml-1 grid size-11 place-items-center rounded-full bg-surface">
          <ChevronLeft className="size-6" />
        </button>
      )}
      <h1 className="text-2xl font-bold text-balance">{title}</h1>
    </header>
  );
}

export function useSom() {
  const t = useTranslations("app");
  return (n: number) => `${n.toLocaleString("ru-RU")} ${t("som")}`;
}

const known = ["sold_out", "limit", "too_many", "closed", "too_late", "bad_code", "bad_input", "bad_phone", "bad_window", "no_last", "expired", "no_delivery", "too_far", "quote_expired", "changed"];
export function useErrorText() {
  const t = useTranslations("error");
  return (e: unknown) => t(e instanceof ApiError && known.includes(e.code) ? e.code : "unknown");
}
