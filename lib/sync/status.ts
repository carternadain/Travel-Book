"use client";

import { useSyncExternalStore } from "react";
import { SYNC_CONFIG } from "./config";

export type SyncStatus = {
  phase: "off" | "signedout" | "connecting" | "waiting" | "syncing" | "synced" | "offline" | "error";
  mode?: "pair";
  peer?: string; // "iPhone", when a paired device is connected
  email?: string;
  at?: number;
  waiting?: number; // photos still on their way from another device
  error?: string;
};

let status: SyncStatus = { phase: "off" };
const listeners = new Set<() => void>();
export function setStatus(p: Partial<SyncStatus>) {
  status = { ...status, error: undefined, ...p };
  listeners.forEach((l) => l());
}
const OFF: SyncStatus = { phase: "off" };
export const useSyncStatus = () =>
  useSyncExternalStore(
    (cb) => (listeners.add(cb), () => void listeners.delete(cb)),
    () => status,
    () => OFF,
  );

/** With a Firebase project you sign in; without one, devices pair directly. */
export const hasAccounts = !!SYNC_CONFIG;
const ON = "tb-sync-on";
const PAIR = "tb-pair";

// Both are big downloads, so they're fetched only once you've chosen to sync.
export const loadSync = () => import("./engine");
const loadPair = () => import("./pair");

export function resumeSync() {
  try {
    const code = pairCode();
    if (code) loadPair().then((m) => m.startPair(code)).catch(() => setStatus({ phase: "offline", mode: "pair" }));
    else if (hasAccounts && localStorage.getItem(ON)) loadSync().catch(() => setStatus({ phase: "offline" }));
  } catch {
    /* storage blocked */
  }
}

// ---------- Pairing codes ----------

const LETTERS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // no 0/O or 1/I to mix up

/** 12 letters = 60 random bits. */
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(12))].map((b) => LETTERS[b % 32]).join("");
export const showCode = (c: string) => c.replace(/(.{4})(?=.)/g, "$1-");
/** What someone typed or scanned, tidied up; null if it isn't a code. */
export function readCode(text: string): string | null {
  const c = text.toUpperCase().replace(/[\s-]/g, "");
  return c.length === 12 && [...c].every((l) => LETTERS.includes(l)) ? c : null;
}
export const pairCode = () => {
  try {
    return readCode(localStorage.getItem(PAIR) ?? "");
  } catch {
    return null;
  }
};
export async function pair(code: string) {
  localStorage.setItem(PAIR, code);
  (await loadPair()).startPair(code);
}
export async function unpair() {
  localStorage.removeItem(PAIR);
  (await loadPair()).stopPair();
}
export const rememberSync = (on: boolean) => {
  try {
    if (on) localStorage.setItem(ON, "1");
    else localStorage.removeItem(ON);
  } catch {
    /* you'd sign in again next visit */
  }
};
