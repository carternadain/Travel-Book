"use client";

import { useSyncStatus } from "@/lib/sync/status";
import { PairPanel } from "./PairPanel";
import { Eyebrow } from "./ui";

/** Where the QR code lands. */
export function PairPage() {
  const s = useSyncStatus();
  return (
    <div className="mx-auto max-w-lg">
      <Eyebrow>Sync</Eyebrow>
      <h1 className="font-display mb-6 mt-2 text-5xl leading-none">Pair this device</h1>
      <div className="rounded-[24px] border border-edge bg-panel p-5 shadow-card sm:p-6">
        <PairPanel s={s} />
      </div>
    </div>
  );
}
