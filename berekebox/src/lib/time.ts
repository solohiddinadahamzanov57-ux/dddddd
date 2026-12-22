/** All pickup windows are in Kyrgyzstan time (UTC+6, no DST), wherever the viewer is. */
const TZ = "Asia/Bishkek";

export const bishkekDay = (d: Date = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
export const hhmm = (iso: string) => new Intl.DateTimeFormat("ru-RU", { timeZone: TZ, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
export const dayMonth = (iso: string) => new Intl.DateTimeFormat("ru-RU", { timeZone: TZ, day: "2-digit", month: "2-digit" }).format(new Date(iso));
export const bishkekISO = (day: string, time: string) => new Date(`${day}T${time}:00+06:00`).toISOString();
export const windowText = (b: { start: string; end: string }) => `${hhmm(b.start)}–${hhmm(b.end)}`;
export const isOpen = (b: { start: string; end: string }, now = new Date()) => new Date(b.start) <= now && now < new Date(b.end);
export const isOver = (b: { end: string }, now = new Date()) => new Date(b.end) <= now;
export const isToday = (iso: string) => bishkekDay(new Date(iso)) === bishkekDay();
