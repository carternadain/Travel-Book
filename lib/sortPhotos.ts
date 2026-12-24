// Sorts photos into places by where and when they were taken.

import type { Taken } from "./exif";

const DAY = 86_400_000;
const NEAR = 50; // km: a city and its day trips
const GAP = 10 * DAY; // away longer than this and it's another visit

type Place = { id: string; lat: number; lng: number; dateFrom?: string; dateTo?: string };
export type Pile = {
  memoryId?: string; // already in the book
  lat: number;
  lng: number;
  from?: string;
  to?: string;
  items: number[]; // positions in the list passed in, oldest first
};

export function km(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const r = Math.PI / 180;
  const h = Math.sin(((b.lat - a.lat) * r) / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(((b.lng - a.lng) * r) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, h)));
}

const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/** The spot most of the photos are around, so a day trip doesn't drag the pin to a town in between. */
function heart(photos: Taken[], items: number[]) {
  const spots = items.map((i) => photos[i]).filter((p): p is Taken & { lat: number; lng: number } => p.lat !== undefined && p.lng !== undefined);
  const some = spots.filter((_, i) => i % Math.ceil(spots.length / 150) === 0); // plenty to go by, and quick for big rolls
  let best = some[0];
  let most = -1;
  for (const a of some) {
    const near = some.filter((b) => km(a, b) < 8).length;
    if (near > most) [best, most] = [a, near];
  }
  return { lat: best.lat, lng: best.lng };
}

export function sortPhotos(photos: Taken[], book: Place[]): { piles: Pile[]; loose: number[] } {
  const order = photos.map((_, i) => i).sort((a, b) => (photos[a].at ?? Infinity) - (photos[b].at ?? Infinity) || a - b);
  const piles: (Pile & { first?: number; last?: number })[] = [];
  const put = (p: (typeof piles)[number], i: number) => {
    const { at, lat, lng } = photos[i];
    p.items.push(i);
    if (at !== undefined) {
      p.first = Math.min(p.first ?? at, at);
      p.last = Math.max(p.last ?? at, at);
    }
    if (!p.memoryId && lat !== undefined && lng !== undefined) {
      // Centre on the photos, without averaging across the date line.
      const n = p.items.length;
      p.lat += (lat - p.lat) / n;
      p.lng += (((lng - p.lng + 540) % 360) - 180) / n;
    }
  };
  const during = (m: Place, at?: number) =>
    at === undefined || !m.dateFrom || (at >= Date.parse(m.dateFrom) - 3 * DAY && at <= Date.parse(m.dateTo ?? m.dateFrom) + 4 * DAY);
  const pileFor = (m: Place) => {
    let p = piles.find((x) => x.memoryId === m.id);
    if (!p) piles.push((p = { memoryId: m.id, lat: m.lat, lng: m.lng, items: [] }));
    return p;
  };

  const nowhere: number[] = [];
  for (const i of order) {
    const { at, lat, lng } = photos[i];
    if (lat === undefined || lng === undefined) {
      nowhere.push(i);
      continue;
    }
    const here = { lat, lng };
    const known = book.filter((m) => km(m, here) <= NEAR && during(m, at)).sort((a, b) => km(a, here) - km(b, here))[0];
    if (known) {
      put(pileFor(known), i);
      continue;
    }
    const mine = piles
      .filter((p) => !p.memoryId && km(p, here) <= NEAR && (at === undefined || p.last === undefined || at - p.last <= GAP))
      .sort((a, b) => km(a, here) - km(b, here))[0];
    if (mine) put(mine, i);
    else {
      const p = { lat, lng, items: [] };
      piles.push(p);
      put(p, i);
    }
  }

  // No location, but taken within half a day of one that has it: same place.
  const anchors = piles.flatMap((p) => p.items.map((i) => ({ p, at: photos[i].at }))).filter((x) => x.at !== undefined);
  const loose: number[] = [];
  for (const i of nowhere) {
    const at = photos[i].at;
    const close = at === undefined ? undefined : anchors.reduce<(typeof anchors)[number] | undefined>((best, x) => (!best || Math.abs(x.at! - at) < Math.abs(best.at! - at) ? x : best), undefined);
    const dated = at === undefined ? undefined : book.find((m) => m.dateFrom && at >= Date.parse(m.dateFrom) && at < Date.parse(m.dateTo ?? m.dateFrom) + DAY);
    if (close && Math.abs(close.at! - at!) <= DAY / 2) put(close.p, i);
    else if (dated) put(pileFor(dated), i);
    else loose.push(i);
  }

  return {
    piles: piles
      .sort((a, b) => (a.first ?? Infinity) - (b.first ?? Infinity))
      .map(({ first, last, ...p }) => ({
        ...p,
        ...(p.memoryId ? {} : heart(photos, p.items)),
        from: first === undefined ? undefined : iso(first),
        to: last === undefined ? undefined : iso(last),
        items: p.items.sort((a, b) => (photos[a].at ?? Infinity) - (photos[b].at ?? Infinity) || a - b),
      })),
    loose,
  };
}
