"use client";

// Tiny localStorage-backed store. Everything stays on your device — no account,
// no server, no cost. Photos live in IndexedDB (see photos.ts).

import { useSyncExternalStore } from "react";
import { SEED_MEMORIES, type Style } from "./data";
import type { Journey } from "./journey";

export type Memory = {
  id: string;
  title: string;
  country: string;
  countryCode: string;
  lat: number;
  lng: number;
  wiki?: string;
  photo?: string; // Wikimedia Commons file used until you add your own photos
  placeId?: string; // links to a wonder / gem in data.ts
  dateFrom?: string; // yyyy-mm-dd
  dateTo?: string;
  notes: string;
  rating: number; // 0-5
  photoIds: string[];
  coverId?: string;
  createdAt: number;
};

export type SavedTrip = {
  id: string;
  destId: string;
  days: number;
  style: Style;
  month: number;
  seed: number;
  totalUSD: number;
  createdAt: number;
};

export type Settings = {
  home: string; // IATA
  style: Style;
  currency: string;
};

export type State = {
  settings: Settings;
  memories: Memory[];
  trips: SavedTrip[]; // wishlist ideas
  journeys: Journey[]; // trips with real dates
};

const KEY = "tb-state-v1";

/** A brand-new book. */
export function seed(): State {
  return {
    settings: { home: "PHX", style: "mid", currency: "USD" },
    memories: SEED_MEMORIES.map((m, i) => ({
      ...m,
      notes: "",
      rating: 0,
      photoIds: [],
      createdAt: Date.now() - (SEED_MEMORIES.length - i) * 1000,
    })),
    trips: [],
    journeys: [],
  };
}

let state: State | null = null;
let stored = true; // did the last save reach the disk?
const listeners = new Set<() => void>();

function load(): State {
  if (state) return state;
  try {
    const raw = localStorage.getItem(KEY);
    state = raw ? { ...seed(), ...JSON.parse(raw) } : seed();
    // One-time: the first version defaulted to LAX; home is Phoenix.
    if (state!.settings.home === "LAX" && !localStorage.getItem("tb-home-phx")) {
      state = { ...state!, settings: { ...state!.settings, home: "PHX" } };
      localStorage.setItem("tb-home-phx", "1");
    }
  } catch {
    state = seed();
  }
  return state!;
}

function save(next: State) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
    stored = true;
  } catch {
    stored = false; // over quota: state still lives in memory
  }
  listeners.forEach((l) => l());
}

const SERVER: State = seed();

export function subscribe(cb: () => void) {
  listeners.add(cb);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      state = null;
      cb();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", onStorage);
  };
}

export function useStore<T>(select: (s: State) => T): T {
  return useSyncExternalStore(
    subscribe,
    () => select(load()),
    () => select(SERVER),
  );
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);

export const actions = {
  setSettings(p: Partial<Settings>) {
    const s = load();
    save({ ...s, settings: { ...s.settings, ...p } });
  },
  upsertMemory(m: Memory) {
    const s = load();
    const exists = s.memories.some((x) => x.id === m.id);
    save({ ...s, memories: exists ? s.memories.map((x) => (x.id === m.id ? m : x)) : [m, ...s.memories] });
  },
  deleteMemory(id: string) {
    const s = load();
    save({ ...s, memories: s.memories.filter((x) => x.id !== id) });
  },
  saveTrip(t: SavedTrip) {
    const s = load();
    save({ ...s, trips: [t, ...s.trips.filter((x) => x.id !== t.id)] });
  },
  deleteTrip(id: string) {
    const s = load();
    save({ ...s, trips: s.trips.filter((x) => x.id !== id) });
  },
  addJourney(j: Journey) {
    const s = load();
    save({ ...s, journeys: [j, ...s.journeys] });
  },
  updateJourney(id: string, fn: (j: Journey) => Journey) {
    const s = load();
    save({ ...s, journeys: s.journeys.map((j) => (j.id === id ? fn(j) : j)) });
  },
  deleteJourney(id: string) {
    const s = load();
    save({ ...s, journeys: s.journeys.filter((j) => j.id !== id) });
  },
  snapshot: (): State => load(),
  isStored: () => stored,
  /** Changes that came from another device. */
  applySync(fn: (s: State) => State) {
    save(fn(load()));
  },
  /** Replace everything with a backup. Older backups without trips still load. */
  restore(parsed: Partial<State>) {
    save({
      ...seed(),
      settings: { ...seed().settings, ...parsed.settings },
      memories: parsed.memories ?? [],
      trips: parsed.trips ?? [],
      journeys: parsed.journeys ?? [],
    });
  },
};

// Stable empty-array selectors avoid re-render loops with useSyncExternalStore.
export const selectMemories = (s: State) => s.memories;
export const selectTrips = (s: State) => s.trips;
export const selectJourneys = (s: State) => s.journeys;
export const selectSettings = (s: State) => s.settings;
