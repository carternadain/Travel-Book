"use client";

// Shared by both ways of syncing (a direct link between devices, or your own
// Firebase project): what syncs, how versions are settled, and what was last agreed.

import { deletePhoto } from "../photos";
import { actions, seed, type State } from "../store";
import { canon, merge } from "./merge";

// ---------- One flat map of everything that syncs ----------

export type Item = { id: string; [k: string]: unknown };
export type Items = Map<string, Item>;
const LISTS = ["memories", "trips", "journeys"] as const;

export function flatten(s: State): Items {
  const m: Items = new Map([["settings_settings", { id: "settings", ...s.settings }]]);
  for (const k of LISTS) for (const x of s[k]) m.set(`${k}_${x.id}`, x as unknown as Item);
  return m;
}

/** Put merged items back into the store, leaving everything else untouched. */
export function write(changes: Map<string, Item | undefined>) {
  const photosOf = () => new Set(actions.snapshot().memories.flatMap((m) => m.photoIds));
  const before = photosOf();
  actions.applySync((s) => {
    const next = { ...s } as State;
    for (const [path, value] of changes) {
      const cut = path.indexOf("_");
      const kind = path.slice(0, cut) as (typeof LISTS)[number] | "settings";
      const id = path.slice(cut + 1);
      if (kind === "settings") {
        if (value) {
          const { id: _, ...settings } = value;
          next.settings = settings as unknown as State["settings"];
        }
        continue;
      }
      const list = next[kind] as unknown as Item[];
      const at = list.findIndex((x) => x.id === id);
      let out: Item[];
      if (!value) out = list.filter((x) => x.id !== id);
      else if (at >= 0) out = list.map((x, i) => (i === at ? value : x));
      else out = [...list, value].sort((a, b) => Number(b.createdAt ?? 0) - Number(a.createdAt ?? 0));
      (next as Record<string, unknown>)[kind] = out;
    }
    return next;
  });
  const after = photosOf();
  before.forEach((id) => after.has(id) || deletePhoto(id));
}

// ---------- What this device last agreed with the cloud ----------

type Memo = { mark: string; base: [string, Item][]; photos: string[] };

function memoDB<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("travel-book-sync", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("memo");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const r = fn(open.result.transaction("memo", mode).objectStore("memo"));
      r.onsuccess = () => (resolve(r.result), open.result.close());
      r.onerror = () => (reject(r.error), open.result.close());
    };
  });
}

export const newMark = () => Math.random().toString(36).slice(2) + Date.now().toString(36);

/**
 * What this device last agreed with `who`. It's only trusted if the matching mark is
 * still beside your data. If the browser cleared one but not the other, we start over
 * by combining both sides; otherwise an emptied browser would look like you'd deleted
 * everything.
 */
export async function readMemo(who: string): Promise<{ base: Items; photos: Set<string>; mark?: string }> {
  try {
    const m = await memoDB<Memo | undefined>("readonly", (s) => s.get(who));
    if (m && m.mark === localStorage.getItem(`tb-mark-${who}`)) return { base: new Map(m.base), photos: new Set(m.photos), mark: m.mark };
    if (m) return { base: new Map(), photos: new Set(m.photos) };
  } catch {
    /* no memo: combine both sides */
  }
  return { base: new Map(), photos: new Set() };
}

export async function saveMemo(who: string, base: Items, photos = new Set<string>(), mark = newMark()) {
  try {
    if (!actions.isStored()) return localStorage.removeItem(`tb-mark-${who}`);
    await memoDB("readwrite", (s) => s.put({ mark, base: [...base], photos: [...photos] } satisfies Memo, who));
    localStorage.setItem(`tb-mark-${who}`, mark);
  } catch {
    /* next start combines both sides instead */
  }
}

// ---------- Merging one item ----------

export type Cloud = { value?: Item }; // no value = deleted

/** The agreed version of one item; undefined means it's gone. */
export function settle(base: Item | undefined, local: Item | undefined, cloud: Cloud | undefined): Item | undefined {
  if (!cloud) return local;
  if (!cloud.value) return !local || (base && canon(base) === canon(local)) ? undefined : local;
  if (!local) return base && canon(base) === canon(cloud.value) ? undefined : cloud.value;
  // Never synced here before: combine, and let the cloud win where they disagree.
  if (!base) return merge(undefined, cloud.value as never, local as never) as Item;
  return merge(base as never, local as never, cloud.value as never) as Item;
}

const starters = flatten(seed());

/** Example places are in every new book, so an untouched one isn't an edit. */
export function baseOf(base: Items, path: string, local: Item | undefined): Item | undefined {
  const known = base.get(path);
  const starter = starters.get(path);
  if (known || !starter || !local) return known;
  return "createdAt" in starter ? { ...starter, createdAt: local.createdAt } : starter;
}

/** Run in one tab only; the others pick changes up from it through localStorage. */
export function oneTab(begin: () => () => void, elsewhere: () => void) {
  let stop: (() => void) | undefined;
  let release: (() => void) | undefined;
  let ended = false;
  const start = () => {
    if (!ended) stop = begin();
  };
  if (!navigator.locks) start();
  else {
    const waiting = new AbortController();
    release = () => waiting.abort();
    navigator.locks
      .request("tb-sync", { signal: waiting.signal }, () => {
        start();
        return new Promise<void>((done) => (release = done));
      })
      .catch(() => {});
    setTimeout(() => !stop && !ended && elsewhere(), 1500);
  }
  return () => {
    ended = true;
    stop?.();
    release?.();
  };
}
