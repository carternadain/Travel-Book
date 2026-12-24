"use client";

import { useMemo, useState } from "react";
import { motion, useReducedMotion } from "motion/react";
import type { Memory } from "@/lib/store";
import { project, WORLD } from "@/lib/world";
import { EASE } from "./ui";

/** The world, with the countries you've been to filled in. */
export default function WorldMap({ memories }: { memories: Memory[] }) {
  const still = useReducedMotion();
  const [over, setOver] = useState("");
  const been = useMemo(() => {
    const out = new Map<string, string>();
    [...memories].sort((a, b) => (a.dateFrom ?? "9").localeCompare(b.dateFrom ?? "9")).forEach((m) => out.set(m.countryCode, m.country));
    return out;
  }, [memories]);
  const order = [...been.keys()];
  const names = [...been.values()];

  return (
    <figure className="rounded-[28px] border border-edge bg-panel p-4 shadow-card sm:p-6">
      <svg viewBox={`0 0 ${WORLD.w} ${WORLD.h}`} role="img" aria-label={`World map with ${names.join(", ")} filled in`} className="h-auto w-full" onPointerLeave={() => setOver("")}>
        {Object.entries(WORLD.shapes).map(([cc, [name, d]]) => (
          <path key={cc} d={d} fill="var(--edge)" stroke="var(--panel)" strokeWidth={0.7} onPointerEnter={() => setOver(been.has(cc) ? `${been.get(cc)}: been there` : name)} />
        ))}
        {order.map((cc, i) => {
          const shape = WORLD.shapes[cc];
          return (
            shape && (
              <motion.path
                key={cc}
                d={shape[1]}
                fill="var(--accent)"
                stroke="var(--panel)"
                strokeWidth={0.7}
                pointerEvents="none"
                initial={still ? false : { opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.8, delay: 0.3 + Math.min(i, 12) * 0.12, ease: EASE }}
              />
            )
          );
        })}
        {memories.map((m) => {
          const [x, y] = project(m.lat, m.lng);
          return <circle key={m.id} cx={x} cy={y} r={3.5} fill="var(--txt)" stroke="var(--panel)" strokeWidth={1.2} pointerEvents="none" />;
        })}
      </svg>
      <figcaption className="mt-3 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <span className="font-display text-2xl">
          {been.size} down, <span className="text-dim">{Math.max(0, 195 - been.size)} to go</span>
        </span>
        <span className="text-sm text-dim">{over || names.join(" · ")}</span>
      </figcaption>
    </figure>
  );
}
