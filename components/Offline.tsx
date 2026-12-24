"use client";

import { useEffect } from "react";
import { asset } from "@/lib/format";

/** Keeps the app (and your trips) working with no signal, and asks the browser not to clear them. */
export function Offline() {
  useEffect(() => {
    navigator.storage?.persist?.().catch(() => {});
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register(asset("/sw.js"), { scope: asset("/") }).catch(() => {});
  }, []);
  return null;
}
