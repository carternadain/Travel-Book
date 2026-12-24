"use client";

import { useEffect, useState } from "react";
import { Loader2, MapPin, Search } from "lucide-react";
import { searchCities, type City } from "@/lib/live";
import { Flag } from "./Flag";
import { inputClass } from "./Sheet";

/** Type-ahead for any city, town or region on Earth. */
export function CitySearch({ onPick }: { onPick: (c: City) => void }) {
  const [q, setQ] = useState("");
  const [state, setState] = useState<{ hits: City[] | null; busy: boolean; failed: boolean }>({ hits: null, busy: false, failed: false });

  useEffect(() => {
    if (q.trim().length < 2) return setState({ hits: null, busy: false, failed: false });
    const ctl = new AbortController();
    setState((s) => ({ ...s, busy: true }));
    const t = setTimeout(async () => {
      try {
        const hits = await searchCities(q.trim(), ctl.signal);
        setState({ hits, busy: false, failed: false });
      } catch {
        if (!ctl.signal.aborted) setState({ hits: null, busy: false, failed: true });
      }
    }, 250);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q]);

  return (
    <div>
      <div className="relative">
        <span className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-faint" aria-hidden>
          {state.busy ? <Loader2 size={17} className="animate-spin" /> : <Search size={17} />}
        </span>
        <input
          data-autofocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Lisbon, Busan, Banff…"
          aria-label="Search for a city or place"
          autoComplete="off"
          className={`${inputClass} pl-10`}
        />
      </div>
      <div aria-live="polite">
        {state.failed && <p className="px-1 py-5 text-center text-sm text-dim">Couldn&apos;t search. Check your connection and try again.</p>}
        {!state.failed && state.hits === null && <p className="px-1 py-5 text-center text-sm text-dim">Search any city, town or region.</p>}
        {state.hits?.length === 0 && <p className="px-1 py-5 text-center text-sm text-dim">No matches. Try a nearby city.</p>}
      </div>
      <ul className="mt-2">
        {state.hits?.map((h) => (
          <li key={h.id}>
            <button
              type="button"
              onClick={() => onPick(h)}
              className="flex min-h-14 w-full items-center gap-3 rounded-xl px-2 text-left transition-colors hover:bg-panel2"
            >
              <span className="text-2xl" aria-hidden>
                <Flag cc={h.countryCode} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-txt">{h.name}</span>
                <span className="block truncate text-xs text-dim">{[h.admin, h.country].filter(Boolean).join(", ")}</span>
              </span>
              <MapPin size={16} className="shrink-0 text-faint" aria-hidden />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
