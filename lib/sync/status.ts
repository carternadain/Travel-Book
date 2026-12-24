"use client";

import { useSyncExternalStore } from "react";
import { SYNC_CONFIG } from "./config";

export type SyncStatus = {
  phase: "off" | "signedout" | "connecting" | "syncing" | "synced" | "offline" | "error";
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

export const syncAvailable = !!SYNC_CONFIG;
const ON = "tb-sync-on";

/** Firebase is a big download, so it's fetched only once you've chosen to sync. */
export const loadSync = () => import("./engine");
export function resumeSync() {
  try {
    if (syncAvailable && localStorage.getItem(ON)) loadSync().catch(() => setStatus({ phase: "offline" }));
  } catch {
    /* storage blocked */
  }
}
export const rememberSync = (on: boolean) => {
  try {
    if (on) localStorage.setItem(ON, "1");
    else localStorage.removeItem(ON);
  } catch {
    /* you'd sign in again next visit */
  }
};
