"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { Check, Copy, Link2Off, QrCode } from "lucide-react";
import { renderSVG } from "uqr";
import { asset } from "@/lib/format";
import { newCode, pair, pairCode, readCode, showCode, unpair, type SyncStatus } from "@/lib/sync/status";
import { inputClass, Labeled } from "./Sheet";
import { Button } from "./ui";

const LOCALHOST = /^(localhost|127\.|\[::1\])/;

/** Pair two devices with a code: no account, no database. */
export function PairPanel({ s }: { s: SyncStatus }) {
  const path = usePathname();
  const [typed, setTyped] = useState("");
  const [bad, setBad] = useState(false);
  const [scanned, setScanned] = useState(false);
  const [adding, setAdding] = useState(false);
  const code = s.mode ? pairCode() : null;

  // Arrived by scanning the QR: the code is after the #, which is never sent to the website's server.
  useEffect(() => {
    if (path?.startsWith("/pair")) {
      const c = readCode(location.hash.slice(1));
      if (!c) return;
      setTyped(showCode(c));
      setScanned(true);
    }
  }, [path]);

  if (code) {
    const connected = !!s.peer;
    return (
      <div>
        <p className="font-display text-2xl" role="status">
          {connected ? (s.phase === "syncing" ? `Syncing with your ${s.peer}` : `In step with your ${s.peer}`) : s.phase === "offline" ? "You're offline" : s.phase === "synced" ? "Syncing in another tab" : "Waiting for your other device"}
        </p>
        <p className="mt-1 text-dim">
          {s.error ??
            (connected
            ? s.waiting
              ? `${s.waiting} photo${s.waiting === 1 ? "" : "s"} to go. Keep both devices open.`
              : "Changes cross over within a couple of seconds while both are open."
            : "They sync whenever Travel Book is open on both at the same time. Until then, keep using either one.")}
        </p>
        {(!connected || adding) && <ShareCode code={code} />}
        <div className="mt-5 flex flex-wrap gap-2">
          {connected && !adding && (
            <Button variant="soft" onClick={() => setAdding(true)}>
              <QrCode size={16} aria-hidden /> Add another device
            </Button>
          )}
          <Button
            variant="ghost"
            onClick={() => confirm("Stop syncing this device? Everything already here stays.") && unpair()}
          >
            <Link2Off size={16} aria-hidden /> Unpair
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div>
      <p className="text-dim">
        No account needed. Your devices talk directly to each other, encrypted, whenever Travel Book is open on both. The first time, what&apos;s on each is combined; nothing is thrown away.
      </p>
      {!scanned && (
        <Button className="mt-5 w-full" onClick={() => pair(newCode())}>
          <QrCode size={16} aria-hidden /> Start on this device
        </Button>
      )}
      <form
        className={scanned ? "mt-5" : "mt-6 border-t border-edge pt-5"}
        onSubmit={(e) => {
          e.preventDefault();
          const c = readCode(typed);
          if (!c) return setBad(true);
          if (location.hash) history.replaceState(null, "", location.pathname);
          pair(c);
        }}
      >
        <Labeled label={scanned ? "Code from your other device" : "Already started on the other one? Enter its code"}>
          <input
            value={typed}
            onChange={(e) => (setTyped(e.target.value), setBad(false))}
            placeholder="ABCD-EFGH-JKLM"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
            className={`${inputClass} text-center font-semibold uppercase tracking-[0.15em]`}
          />
        </Labeled>
        <p className="mt-1.5 min-h-5 text-sm font-medium text-accent-ink" role="alert">
          {bad && "Codes are 12 letters and numbers, like ABCD-EFGH-JKLM."}
        </p>
        <Button type="submit" variant={scanned ? "primary" : "soft"} className="w-full" disabled={!typed.trim()}>
          Connect
        </Button>
      </form>
    </div>
  );
}

function ShareCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const local = LOCALHOST.test(location.hostname);
  const svg = useMemo(() => renderSVG(`${location.origin}${asset("/pair/")}#${code}`, { border: 2 }), [code]);
  return (
    <div className="mt-5 rounded-2xl bg-panel2 p-4 text-center">
      {local ? (
        <p className="text-sm text-dim">Open Travel Book&apos;s web address on your phone, tap the cloud, and enter this code:</p>
      ) : (
        <>
          <p className="text-sm text-dim">Point your phone&apos;s camera here. If you use the app from an iPhone home-screen icon, open that and enter the code instead.</p>
          <div className="mx-auto mt-3 w-48 overflow-hidden rounded-xl bg-white [&_svg]:block" role="img" aria-label="QR code to pair another device" dangerouslySetInnerHTML={{ __html: svg }} />
        </>
      )}
      <button
        type="button"
        aria-label={copied ? "Copied" : "Copy the code"}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(showCode(code));
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          } catch {
            /* clipboard blocked: the code is on screen */
          }
        }}
        className="mt-3 inline-flex min-h-11 items-center gap-2 rounded-xl px-3 text-xl font-bold tabular-nums tracking-[0.08em] text-txt hover:bg-edge"
      >
        <span className="select-text">{showCode(code)}</span>
        {copied ? <Check size={16} className="text-sea" aria-hidden /> : <Copy size={16} className="text-faint" aria-hidden />}
      </button>
      <p className="text-xs text-dim">Anyone with this code can sync with your book, so share it only with yourself.</p>
    </div>
  );
}
