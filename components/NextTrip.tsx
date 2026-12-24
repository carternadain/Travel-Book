"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import { diffDays, fmtDay, today } from "@/lib/dates";
import { phaseOf, sortJourneys, tasksDue, tasksFor } from "@/lib/journey";
import { selectJourneys, useStore } from "@/lib/store";
import { Flag } from "./Flag";
import { WikiImage } from "./WikiImage";
import { phaseLabel } from "./trips/Trips";
import { HOME_COUNTRY } from "./trips/Prep";

/** The trip you're on, or the next one up. Nothing at all if there isn't one. */
export function NextTrip() {
  const journeys = useStore(selectJourneys);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  const j = ready ? sortJourneys(journeys)[0] : undefined;
  if (!j || phaseOf(j) === "past") return null;

  const now = today();
  const on = phaseOf(j, now) === "now";
  const due = tasksDue(tasksFor(j, HOME_COUNTRY), j).length;
  const line = on
    ? `Today: ${j.days[diffDays(j.start, now)].title}`
    : due
      ? `${due} thing${due === 1 ? "" : "s"} to sort out now`
      : `Leaving ${fmtDay(j.start, { weekday: "long", month: "long", day: "numeric" })}`;
  return (
    <Link
      href={`/trips?id=${j.id}`}
      className="group flex items-center gap-4 rounded-[24px] border border-edge bg-panel p-3 pr-5 shadow-card transition-shadow hover:shadow-lift"
    >
      <WikiImage title={j.wiki} photo={j.photo} alt="" className="h-20 w-20 shrink-0 rounded-2xl sm:h-24 sm:w-32" />
      <span className="min-w-0 flex-1">
        <span className="block text-[13px] font-semibold tabular-nums text-accent-ink">
          <Flag cc={j.countryCode} /> {phaseLabel(j)}
        </span>
        <span className="font-display block truncate text-2xl leading-tight sm:text-3xl">{j.title}</span>
        <span className="block truncate text-sm text-dim">{line}</span>
      </span>
      <ArrowRight size={18} className="shrink-0 text-faint transition-transform group-hover:translate-x-1" aria-hidden />
    </Link>
  );
}
