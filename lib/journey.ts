// A Journey is a trip you're actually taking: real dates, an editable day plan,
// bookings, spending and a to-do list. (SavedTrip is just a wishlist idea.)

import { DESTINATIONS, type Interest } from "./data";
import { CURRENCY_BY_COUNTRY, TZ_BY_AIRPORT } from "./countries";
import { addDays, diffDays, today } from "./dates";
import type { CostKey, Trip } from "./planner";
import { myShare, type Payback, type Person, type Shared } from "./split";

export type Stop = {
  id: string;
  title: string;
  time?: string; // HH:mm
  note?: string;
  lat?: number;
  lng?: number;
  wiki?: string;
  photo?: string;
  placeId?: string;
  tags?: Interest[];
  done?: boolean;
};

export type JourneyDay = { title: string; note?: string; stops: Stop[] };

export type BookingType = "flight" | "stay" | "car" | "train" | "activity" | "food" | "other";

export type Booking = {
  id: string;
  type: BookingType;
  title: string;
  date: string;
  time?: string;
  endDate?: string; // check-out / return
  endTime?: string;
  ref?: string; // confirmation number
  where?: string;
  note?: string;
  amount?: number; // the whole price, in `currency`
  currency?: string;
  usd?: number; // locked in at the rate when saved
} & Shared;

export type Expense = { id: string; date: string; cat: CostKey; note: string; amount: number; currency: string; usd: number } & Shared;


export type Journey = {
  id: string;
  title: string;
  destId?: string;
  country: string;
  countryCode: string;
  currency: string;
  tz?: string;
  base: { name: string; lat: number; lng: number };
  wiki: string;
  photo?: string;
  drive?: boolean;
  start: string;
  days: JourneyDay[]; // one per calendar day from `start`
  bookings: Booking[];
  expenses: Expense[];
  people?: Person[]; // everyone else on the trip
  paybacks?: Payback[];
  budget: Record<CostKey, number>; // USD, per person
  tasksDone: string[];
  tasks: { id: string; label: string }[]; // your own to-dos
  packed: string[];
  packing: { id: string; label: string }[]; // your own packing items
  notes: string;
  memoryIds?: string[]; // set once it's been added to the memory book
  createdAt: number;
};

export const COST_KEYS: CostKey[] = ["flights", "stay", "food", "local", "tickets"];
export const COST_LABEL: Record<CostKey, string> = {
  flights: "Flights & gas",
  stay: "Stay",
  food: "Food",
  local: "Getting around",
  tickets: "Tickets & fun",
};

export const BOOKING_COST: Record<BookingType, CostKey> = {
  flight: "flights",
  stay: "stay",
  car: "local",
  train: "local",
  activity: "tickets",
  food: "food",
  other: "tickets",
};

const newId = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const journeyEnd = (j: Pick<Journey, "start" | "days">) => addDays(j.start, j.days.length - 1);

export type Phase = "upcoming" | "now" | "past";
export function phaseOf(j: Journey, now = today()): Phase {
  if (now < j.start) return "upcoming";
  return now > journeyEnd(j) ? "past" : "now";
}

/** Trips you're on first, then the soonest, then the most recent past ones. */
export function sortJourneys(list: Journey[], now = today()) {
  const rank = { now: 0, upcoming: 1, past: 2 };
  return [...list].sort((a, b) => {
    const pa = phaseOf(a, now);
    const pb = phaseOf(b, now);
    if (pa !== pb) return rank[pa] - rank[pb];
    return pa === "past" ? b.start.localeCompare(a.start) : a.start.localeCompare(b.start);
  });
}

const blank = { bookings: [], expenses: [], tasksDone: [], tasks: [], packed: [], packing: [], notes: "" };

/** Turn a planner result into a trip you can edit. */
export function journeyFromTrip(trip: Trip): Journey {
  const { dest } = trip;
  const hero = dest.places[0];
  return {
    ...blank,
    id: newId(),
    title: dest.name,
    destId: dest.id,
    country: dest.country,
    countryCode: dest.countryCode,
    currency: dest.currency,
    tz: TZ_BY_AIRPORT[dest.airport],
    base: { name: dest.base.name, lat: dest.base.lat, lng: dest.base.lng },
    wiki: hero.wiki,
    photo: hero.photo,
    drive: trip.drive,
    start: trip.start,
    days: trip.plan.map((d) => ({
      title: d.title,
      note: d.note,
      stops: d.places.map((p) => ({
        id: newId(),
        title: p.name,
        note: p.blurb,
        lat: p.lat,
        lng: p.lng,
        wiki: p.wiki,
        photo: p.photo,
        placeId: p.id,
        tags: p.tags,
      })),
    })),
    budget: Object.fromEntries(trip.costs.map((c) => [c.key, Math.round(c.usd)])) as Journey["budget"],
    createdAt: Date.now(),
  };
}

export type CityHit = { name: string; country: string; countryCode: string; lat: number; lng: number; tz?: string; admin?: string };

/** An empty trip to anywhere on Earth. */
export function journeyToCity(c: CityHit, start: string, days: number): Journey {
  return {
    ...blank,
    id: newId(),
    title: c.name,
    country: c.country,
    countryCode: c.countryCode,
    currency: CURRENCY_BY_COUNTRY[c.countryCode] ?? "USD",
    tz: c.tz,
    base: { name: c.name, lat: c.lat, lng: c.lng },
    wiki: c.name,
    start,
    days: Array.from({ length: days }, (_, i) => ({
      title: days > 1 && i === 0 ? `Arrive in ${c.name}` : days > 1 && i === days - 1 ? "Head home" : `Day ${i + 1} in ${c.name}`,
      stops: [],
    })),
    budget: { flights: 0, stay: 0, food: 0, local: 0, tickets: 0 },
    createdAt: Date.now(),
  };
}

/** Change dates. Shortening a trip moves stops from the dropped days onto the new last day. */
export function withDates(j: Journey, start: string, length: number): Journey {
  const n = Math.min(60, Math.max(1, length));
  const days = j.days.slice(0, n).map((d) => ({ ...d }));
  const dropped = j.days.slice(n).flatMap((d) => d.stops);
  if (dropped.length) days[n - 1] = { ...days[n - 1], stops: [...days[n - 1].stops, ...dropped] };
  while (days.length < n) days.push({ title: `Free day in ${j.base.name}`, stops: [] });
  return { ...j, start, days };
}

/** Timed stops run in clock order; untimed ones keep the place you gave them. */
export function orderStops(stops: Stop[]): Stop[] {
  const timed = stops.filter((s) => s.time).sort((a, b) => a.time!.localeCompare(b.time!));
  return stops.map((s) => (s.time ? timed.shift()! : s));
}

export function saveStop(j: Journey, stop: Stop, dayIndex: number): Journey {
  const from = j.days.findIndex((d) => d.stops.some((s) => s.id === stop.id));
  return {
    ...j,
    days: j.days.map((d, i) => {
      if (i === dayIndex) {
        const stops = from === i ? d.stops.map((s) => (s.id === stop.id ? stop : s)) : [...d.stops, stop];
        return { ...d, stops: orderStops(stops) };
      }
      return i === from ? { ...d, stops: d.stops.filter((s) => s.id !== stop.id) } : d;
    }),
  };
}

export const bookingsSorted = (j: Journey) =>
  [...j.bookings].sort((a, b) => (a.date + (a.time ?? "")).localeCompare(b.date + (b.time ?? "")));

/** Bookings that touch a given day (a hotel counts on check-in and check-out). */
export const bookingsOn = (j: Journey, date: string) => bookingsSorted(j).filter((b) => b.date === date || b.endDate === date);

export function spendByCat(j: Journey): Record<CostKey, number> {
  const out: Record<CostKey, number> = { flights: 0, stay: 0, food: 0, local: 0, tickets: 0 };
  j.bookings.forEach((b) => (out[BOOKING_COST[b.type]] += myShare(b)));
  j.expenses.forEach((e) => (out[e.cat] += myShare(e)));
  return out;
}
export const sumCats = (r: Record<CostKey, number>) => COST_KEYS.reduce((s, k) => s + r[k], 0);

// ---------- Before-you-go list ----------

export type Task = { id: string; label: string; why?: string; before: number; href?: string; done: boolean; auto?: boolean; own?: boolean };

/** What to sort out and how many days ahead. Bookings you've added tick theirs off. */
export function tasksFor(j: Journey, homeCountry: string): Task[] {
  const abroad = j.countryCode !== homeCountry;
  const has = (t: BookingType) => j.bookings.some((b) => b.type === t);
  const dest = DESTINATIONS.find((d) => d.id === j.destId);
  const nights = j.days.length - 1;
  const list: (Omit<Task, "done"> & { met?: boolean })[] = [];
  if (abroad) {
    list.push(
      { id: "passport", label: "Check your passport's expiry date", why: "Many countries want 6 months left on it", before: 120, href: "https://travel.state.gov/content/travel/en/passports.html" },
      { id: "visa", label: `Check entry rules for ${j.country}`, why: "Visa, e-visa or arrival form", before: 60 },
      { id: "health", label: "Check recommended vaccines", why: "Some need a few weeks to work", before: 45, href: "https://wwwnc.cdc.gov/travel/destinations/list" },
      { id: "insurance", label: "Get travel insurance", why: "Your home health plan may not cover you abroad", before: 30 },
    );
  }
  if (!j.drive) list.push({ id: "flights", label: "Book flights", before: 60, met: has("flight") });
  if (nights > 0) list.push({ id: "stay", label: `Book ${nights} night${nights === 1 ? "" : "s"} somewhere to sleep`, before: 45, met: has("stay") });
  const ticketed = new Set(dest?.places.filter((p) => p.tickets?.length).map((p) => p.id));
  j.days
    .flatMap((d) => d.stops)
    .filter((s) => s.placeId && ticketed.has(s.placeId))
    .forEach((s) => list.push({ id: `ticket-${s.placeId}`, label: `Book ${s.title}`, why: "Popular slots sell out", before: 30 }));
  if (abroad) {
    list.push(
      { id: "bank", label: "Tell your bank you're travelling", before: 7 },
      { id: "esim", label: "Set up an eSIM or roaming plan", before: 5 },
    );
  }
  list.push({ id: "maps", label: `Download offline maps of ${j.base.name}`, before: 3 });
  if (j.drive) list.push({ id: "car", label: "Check tyres, oil and washer fluid", before: 3 });
  else list.push({ id: "checkin", label: "Check in online", before: 1 });
  list.push({ id: "home", label: "Sort out mail, plants and pets", before: 2 });
  return [
    ...list.sort((a, b) => b.before - a.before).map(({ met, ...t }) => ({ ...t, done: !!met || j.tasksDone.includes(t.id), auto: met })),
    ...j.tasks.map((t) => ({ ...t, before: 0, own: true, done: j.tasksDone.includes(t.id) })),
  ];
}

/** Undone tasks whose moment has come. */
export const tasksDue = (tasks: Task[], j: Journey, now = today()) =>
  tasks.filter((t) => !t.done && !t.own && diffDays(now, j.start) <= t.before);

// ---------- Calendar export (.ics) ----------

const icsText = (s: string) => s.replace(/\\/g, "\\\\").replace(/\r?\n/g, "\\n").replace(/([,;])/g, "\\$1");

/** RFC 5545 lines are at most 75 bytes; longer ones continue after CRLF + space. */
function fold(line: string) {
  const enc = new TextEncoder();
  const out: string[] = [];
  let cur = "";
  let size = 0;
  for (const ch of line) {
    const n = enc.encode(ch).length;
    if (size + n > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = "";
      size = 0;
    }
    cur += ch;
    size += n;
  }
  return [...out, cur].join("\r\n ");
}

export function journeyICS(j: Journey): string {
  const stamp = new Date().toISOString().replace(/[-:]|\.\d{3}/g, "");
  const d = (iso: string) => iso.replace(/-/g, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Travel Book//EN", "CALSCALE:GREGORIAN", `X-WR-CALNAME:${icsText(j.title)}`];
  const event = (uid: string, when: string[], summary: string, description: string, location = "") => {
    lines.push("BEGIN:VEVENT", `UID:${uid}@travel-book`, `DTSTAMP:${stamp}`, ...when, `SUMMARY:${icsText(summary)}`);
    if (description) lines.push(`DESCRIPTION:${icsText(description)}`);
    if (location) lines.push(`LOCATION:${icsText(location)}`);
    lines.push("END:VEVENT");
  };
  j.days.forEach((day, i) => {
    const date = addDays(j.start, i);
    const stops = day.stops.map((s) => `${s.time ? s.time + " " : ""}${s.title}`).join("\n");
    event(`${j.id}-day${i}`, [`DTSTART;VALUE=DATE:${d(date)}`, `DTEND;VALUE=DATE:${d(addDays(date, 1))}`], `${j.title}: ${day.title}`, stops);
  });
  bookingsSorted(j).forEach((b) => {
    const detail = [b.ref && `Confirmation: ${b.ref}`, b.note].filter(Boolean).join("\n");
    // Times are "floating": they show as the local clock wherever you are.
    if (b.time) {
      const when = [`DTSTART:${d(b.date)}T${b.time.replace(":", "")}00`];
      if (b.type !== "stay" && b.endTime && (b.endDate ?? b.date) + b.endTime > b.date + b.time)
        when.push(`DTEND:${d(b.endDate ?? b.date)}T${b.endTime.replace(":", "")}00`);
      else when.push("DURATION:PT1H");
      event(b.id, when, b.type === "stay" ? `Check in: ${b.title}` : b.title, detail, b.where);
    } else {
      // All-day end dates are exclusive: a hotel's block ends on check-out morning.
      const next = addDays(b.date, 1);
      const end = b.type === "stay" && b.endDate && b.endDate > next ? b.endDate : next;
      event(b.id, [`DTSTART;VALUE=DATE:${d(b.date)}`, `DTEND;VALUE=DATE:${d(end)}`], b.title, detail, b.where);
    }
  });
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}

/** Google Maps directions through a day's stops, starting from wherever you are. */
export function dayRoute(stops: Stop[]) {
  const pts = stops.filter((s) => s.lat != null && s.lng != null).map((s) => `${s.lat},${s.lng}`);
  if (!pts.length) return undefined;
  const way = pts.slice(0, -1).slice(0, 9);
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(pts[pts.length - 1])}${way.length ? `&waypoints=${encodeURIComponent(way.join("|"))}` : ""}`;
}
