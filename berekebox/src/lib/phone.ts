/** Returns E.164, or null. Local Kyrgyz numbers (0555 123 456) get +996; foreign SIMs need the leading +. */
export function normalizePhone(raw: string): string | null {
  const s = raw.replace(/[\s()\-.]/g, "");
  if (/^0\d{9}$/.test(s)) return `+996${s.slice(1)}`;
  if (/^\+?996\d{9}$/.test(s)) return `+${s.replace("+", "")}`;
  if (/^\d{9}$/.test(s)) return `+996${s}`;
  if (/^\+(?!996)\d{10,15}$/.test(s)) return s;
  return null;
}
