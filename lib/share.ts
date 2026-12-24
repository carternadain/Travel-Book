// A trip packed into a link. The whole plan travels in the part of the address after
// the #, which browsers never send to the website, so nothing is stored anywhere.

import { DESTINATIONS } from "./data";
import { addDays, isDate } from "./dates";
import type { Booking, BookingType, Journey, Stop } from "./journey";

export type SharedTrip = Pick<Journey, "title" | "country" | "countryCode" | "currency" | "tz" | "base" | "wiki" | "photo" | "destId" | "drive" | "start" | "days"> & {
  bookings: Booking[];
};
export type ShareOptions = { notes: boolean; bookings: boolean };

const places = new Map(DESTINATIONS.flatMap((d) => d.places.map((p) => [p.id, p] as const)));

/** What gets sent. Confirmation numbers, prices, spending and to-dos never do. */
export function shareable(j: Journey, o: ShareOptions): SharedTrip {
  return {
    title: j.title,
    country: j.country,
    countryCode: j.countryCode,
    currency: j.currency,
    tz: j.tz,
    base: j.base,
    wiki: j.wiki,
    photo: j.photo,
    destId: j.destId,
    drive: j.drive,
    start: j.start,
    days: j.days.map((d) => ({
      title: d.title,
      stops: d.stops.map((s) => {
        const p = s.placeId ? places.get(s.placeId) : undefined;
        const note = o.notes || s.note === p?.blurb ? s.note : undefined; // the built-in blurbs aren't private
        return { id: "", title: s.title, time: s.time, note, lat: s.lat, lng: s.lng, wiki: s.wiki, photo: s.photo, placeId: s.placeId };
      }),
    })),
    bookings: o.bookings
      ? j.bookings.map((b) => ({ id: "", type: b.type, title: b.title, date: b.date, time: b.time, endDate: b.endDate, endTime: b.endTime, where: b.where }))
      : [],
  };
}

// ---------- Packing ----------

const VERSION = "1";
const MAX = 400_000; // unpacked characters; stops a hostile link from ballooning

async function through(bytes: Uint8Array, stream: CompressionStream | DecompressionStream) {
  const reader = new Blob([bytes as BlobPart]).stream().pipeThrough(stream as ReadableWritablePair<Uint8Array, BufferSource>).getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > MAX) throw new Error("too big");
    parts.push(value);
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

export async function pack(t: SharedTrip): Promise<string> {
  const bytes = await through(new TextEncoder().encode(JSON.stringify(t, (_, v) => (v === "" ? undefined : v))), new CompressionStream("deflate-raw"));
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return VERSION + btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

// ---------- Unpacking: a link can come from anyone, so trust nothing in it ----------

const text = (v: unknown, max: number) => (typeof v === "string" ? v.slice(0, max) : undefined);
const num = (v: unknown, limit: number) => (typeof v === "number" && Math.abs(v) <= limit ? v : undefined);
const clock = (v: unknown) => (typeof v === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : undefined);
const day = (v: unknown) => (typeof v === "string" && isDate(v) ? v : undefined);
const list = (v: unknown, max: number): Record<string, unknown>[] => (Array.isArray(v) ? v.filter((x) => x && typeof x === "object").slice(0, max) : []);
const TYPES: BookingType[] = ["flight", "stay", "car", "train", "activity", "food", "other"];
const id = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

/** The trip in a link, or null if it isn't a good one. */
export async function unpack(code: string): Promise<SharedTrip | null> {
  try {
    if (code[0] !== VERSION) return null;
    const raw = atob(code.slice(1).replace(/-/g, "+").replace(/_/g, "/"));
    const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
    const t = JSON.parse(new TextDecoder().decode(await through(bytes, new DecompressionStream("deflate-raw"))));
    const base = t.base ?? {};
    const [lat, lng, start] = [num(base.lat, 90), num(base.lng, 180), day(t.start)];
    const days = list(t.days, 60);
    if (lat === undefined || lng === undefined || !start || !days.length || !/^[A-Z]{2}$/.test(t.countryCode)) return null;
    const title = text(t.title, 120) || "A trip";
    let tz = text(t.tz, 60);
    try {
      new Intl.DateTimeFormat("en-US", { timeZone: tz });
    } catch {
      tz = undefined;
    }
    return {
      title,
      country: text(t.country, 60) ?? "",
      countryCode: t.countryCode,
      currency: /^[A-Z]{3}$/.test(t.currency) ? t.currency : "USD",
      tz,
      base: { name: text(base.name, 80) || title, lat, lng },
      wiki: text(t.wiki, 120) || title,
      photo: text(t.photo, 200),
      destId: DESTINATIONS.some((d) => d.id === t.destId) ? t.destId : undefined,
      drive: t.drive === true || undefined,
      start,
      days: days.map((d, i) => ({
        title: text(d.title, 160) || `Day ${i + 1}`,
        stops: list(d.stops, 40).map((s): Stop => {
          const p = typeof s.placeId === "string" ? places.get(s.placeId) : undefined;
          const [slat, slng] = [num(s.lat, 90), num(s.lng, 180)];
          const located = slat !== undefined && slng !== undefined;
          return {
            id: id(),
            title: text(s.title, 160) || "Stop",
            time: clock(s.time),
            note: text(s.note, 1000),
            lat: located ? slat : undefined,
            lng: located ? slng : undefined,
            wiki: text(s.wiki, 120),
            photo: text(s.photo, 200),
            placeId: p?.id,
            tags: p?.tags,
          };
        }),
      })),
      bookings: list(t.bookings, 60).flatMap((b): Booking[] =>
        TYPES.includes(b.type as BookingType) && day(b.date)
          ? [{ id: id(), type: b.type as BookingType, title: text(b.title, 160) || "Booking", date: day(b.date)!, time: clock(b.time), endDate: day(b.endDate), endTime: clock(b.endTime), where: text(b.where, 200) }]
          : [],
      ),
    };
  } catch {
    return null;
  }
}

/** Your own editable copy of someone's trip. */
export function journeyFromShared(t: SharedTrip): Journey {
  return {
    ...t,
    id: id(),
    expenses: [],
    budget: { flights: 0, stay: 0, food: 0, local: 0, tickets: 0 },
    tasksDone: [],
    tasks: [],
    packed: [],
    packing: [],
    notes: "",
    createdAt: Date.now(),
  };
}

export const sharedEnd = (t: SharedTrip) => addDays(t.start, t.days.length - 1);
