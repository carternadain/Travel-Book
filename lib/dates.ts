// Calendar-day helpers. Days are plain "yyyy-mm-dd" strings in the traveller's
// own local time, so a trip never slips a day across time zones.

const pad = (n: number) => String(n).padStart(2, "0");

export const isoLocal = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => isoLocal(new Date());

const utc = (iso: string) => Date.parse(iso + "T00:00:00Z");

export function addDays(iso: string, n: number) {
  return new Date(utc(iso) + n * 86400000).toISOString().slice(0, 10);
}

/** Whole days from `a` to `b` (negative if b is earlier). */
export const diffDays = (a: string, b: string) => Math.round((utc(b) - utc(a)) / 86400000);

export const isDate = (s: string | undefined): s is string => !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(utc(s));

export function fmtDay(iso: string, opts: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" }) {
  return new Intl.DateTimeFormat("en-US", { ...opts, timeZone: "UTC" }).format(utc(iso));
}

export function fmtRange(start: string, end: string) {
  const y = end.slice(0, 4);
  if (start === end) return `${fmtDay(start, { month: "short", day: "numeric" })}, ${y}`;
  const sameMonth = start.slice(0, 7) === end.slice(0, 7);
  const from = fmtDay(start, { month: "short", day: "numeric", ...(start.slice(0, 4) !== y ? { year: "numeric" } : {}) });
  return `${from} – ${fmtDay(end, sameMonth ? { day: "numeric" } : { month: "short", day: "numeric" })}, ${y}`;
}

/** "14:05" → "2:05 PM" */
export function fmtTime(t: string | undefined) {
  if (!t) return "";
  const [h, m] = t.split(":").map(Number);
  return `${h % 12 || 12}:${pad(m)} ${h < 12 ? "AM" : "PM"}`;
}
