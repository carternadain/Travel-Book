"use client";

import { useEffect, useState } from "react";
import { Check, Copy, Share2 } from "lucide-react";
import type { Journey } from "@/lib/journey";
import { pack, shareable } from "@/lib/share";
import { publicURL } from "@/lib/site";
import { Button } from "../ui";

/** Make a link that opens a read-only copy of the plan. */
export function ShareTrip({ j }: { j: Journey }) {
  const [opts, setOpts] = useState({ notes: false, bookings: false });
  const [link, setLink] = useState("");
  const [state, setState] = useState<"" | "copied" | "failed">("");
  const canShare = typeof navigator !== "undefined" && !!navigator.share && window.matchMedia("(pointer: coarse)").matches;
  const ownNotes = j.days.some((d) => d.stops.some((s) => s.note && !s.placeId));

  // Made ahead of the tap: phones only allow copying and sharing right as you press.
  useEffect(() => {
    let live = true;
    setLink("");
    setState("");
    pack(shareable(j, opts)).then(
      (code) => live && setLink(`${publicURL("/shared/")}#${code}`),
      () => live && setState("failed"),
    );
    return () => {
      live = false;
    };
  }, [j, opts]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(link);
      setState("copied");
      setTimeout(() => setState(""), 2000);
    } catch {
      setState("failed");
    }
  };

  return (
    <div>
      <p className="text-dim">
        Anyone with the link can see your dates, days, stops and map, and save their own copy. Confirmation numbers, prices, spending and to-dos are never included.
      </p>
      <div className="mt-4 divide-y divide-edge">
        {j.bookings.length > 0 && (
          <Toggle label="Include flights, hotels and other bookings" hint="Names, times and addresses only" on={opts.bookings} onChange={(bookings) => setOpts({ ...opts, bookings })} />
        )}
        {ownNotes && <Toggle label="Include my notes on stops" hint="Check they don't say anything private" on={opts.notes} onChange={(notes) => setOpts({ ...opts, notes })} />}
      </div>
      <div className="mt-5 flex flex-wrap gap-2">
        {canShare && (
          <Button disabled={!link} onClick={() => navigator.share({ title: j.title, url: link }).catch(() => {})}>
            <Share2 size={16} aria-hidden /> Send link
          </Button>
        )}
        <Button variant={canShare ? "soft" : "primary"} disabled={!link} onClick={copy}>
          {state === "copied" ? <Check size={16} aria-hidden /> : <Copy size={16} aria-hidden />} {state === "copied" ? "Copied" : "Copy link"}
        </Button>
      </div>
      {state === "failed" && (
        <div className="mt-3">
          <p className="text-sm font-medium text-accent-ink" role="alert">
            {link ? "Couldn't copy it. Select the link below instead." : "This browser can't make trip links. Try updating it."}
          </p>
          {link && <p className="mt-2 max-h-28 select-all overflow-y-auto break-all rounded-xl bg-panel2 p-3 text-xs">{link}</p>}
        </div>
      )}
      <p className="mt-4 text-xs text-dim">The link holds the plan as it is now. If you change the trip later, send a new one. Links can&apos;t be taken back once sent.</p>
    </div>
  );
}

function Toggle({ label, hint, on, onChange }: { label: string; hint: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex min-h-14 cursor-pointer items-center gap-3 py-2">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="h-5 w-5 shrink-0 accent-[var(--accent)]" />
      <span>
        <span className="block font-medium text-txt">{label}</span>
        <span className="block text-[13px] text-dim">{hint}</span>
      </span>
    </label>
  );
}
