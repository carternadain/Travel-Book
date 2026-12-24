"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "motion/react";
import { Backpack, Check } from "lucide-react";
import { packingFor } from "@/lib/packing";
import { useClimate } from "@/lib/live";
import type { Trip } from "@/lib/planner";

export function PackingList({ trip }: { trip: Trip }) {
  const { dest } = trip;
  const climate = useClimate(dest.base.lat, dest.base.lng, trip.month);
  const items = useMemo(
    () => packingFor({ ...dest, drive: trip.drive, stops: trip.plan.flatMap((d) => d.places).map((p) => ({ name: `${p.name} ${p.wiki}`, tags: p.tags })) }, climate),
    [dest, trip, climate],
  );
  const key = `tb-pack:${dest.id}`;
  const [done, setDone] = useState<Set<string>>(new Set());

  useEffect(() => {
    try {
      setDone(new Set(JSON.parse(localStorage.getItem(key) ?? "[]")));
    } catch {
      setDone(new Set());
    }
  }, [key]);

  const toggle = (id: string) => {
    setDone((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        localStorage.setItem(key, JSON.stringify([...next]));
      } catch {
        /* storage blocked — the list still works for this visit */
      }
      return next;
    });
  };

  const packed = items.filter((i) => done.has(i.id)).length;

  return (
    <div className="rounded-[28px] border border-edge bg-panel p-5 shadow-card sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-txt">
          <Backpack size={16} aria-hidden /> Pack for this trip
        </h3>
        <span className="text-xs text-dim tabular-nums">
          {packed}/{items.length} packed
        </span>
      </div>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-panel2" aria-hidden>
        <motion.div
          className="h-full rounded-full bg-sea"
          animate={{ width: `${items.length ? (packed / items.length) * 100 : 0}%` }}
          transition={{ type: "spring", stiffness: 200, damping: 30 }}
        />
      </div>
      <ul className="mt-3 space-y-0.5">
        {items.map((it) => {
          const on = done.has(it.id);
          return (
            <li key={it.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => toggle(it.id)}
                className="flex min-h-11 w-full items-center gap-3 rounded-xl px-2 text-left transition-colors hover:bg-panel2"
              >
                <motion.span
                  animate={{ scale: on ? [1, 1.25, 1] : 1 }}
                  transition={{ duration: 0.3 }}
                  className={`grid h-5 w-5 shrink-0 place-items-center rounded-md border-2 ${
                    on ? "border-sea bg-sea text-bg" : "border-edge2"
                  }`}
                >
                  {on && <Check size={13} strokeWidth={3.5} aria-hidden />}
                </motion.span>
                <span className="min-w-0">
                  <span className={`block text-sm transition-colors ${on ? "text-faint line-through" : "text-txt"}`}>{it.label}</span>
                  {it.why && <span className="block text-[11px] text-dim">{it.why}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
