"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { motion } from "motion/react";
import { ArrowRight, Plus, Shuffle } from "lucide-react";
import { selectJourneys, selectTrips, actions, useStore } from "@/lib/store";
import { addDays, diffDays, fmtRange, isDate, today } from "@/lib/dates";
import { journeyEnd, journeyToCity, phaseOf, sortJourneys, type Journey } from "@/lib/journey";
import type { City } from "@/lib/live";
import { CitySearch } from "../CitySearch";
import { Flag } from "../Flag";
import { Wishlist } from "../MemoryBook";
import { inputClass, Labeled, Sheet } from "../Sheet";
import { WikiImage } from "../WikiImage";
import { Button, Eyebrow, rise, stagger } from "../ui";
import { JourneyView } from "./JourneyView";

export function Trips() {
  const id = useSearchParams().get("id");
  const journeys = useStore(selectJourneys);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);

  const open = journeys.find((j) => j.id === id);
  if (ready && open) return <JourneyView key={open.id} j={open} />;
  return <TripList journeys={journeys} missing={ready && !!id} />;
}

/** "In 12 days", "Day 3 of 9", "Aug 2026" */
export function phaseLabel(j: Journey) {
  const now = today();
  const phase = phaseOf(j, now);
  if (phase === "now") return `Day ${diffDays(j.start, now) + 1} of ${j.days.length}`;
  if (phase === "past") return "Been and back";
  const n = diffDays(now, j.start);
  return n === 1 ? "Tomorrow" : `In ${n} days`;
}

function TripList({ journeys, missing }: { journeys: Journey[]; missing: boolean }) {
  const ideas = useStore(selectTrips);
  const [adding, setAdding] = useState(false);
  const sorted = sortJourneys(journeys);
  const live = sorted.filter((j) => phaseOf(j) !== "past");
  const past = sorted.filter((j) => phaseOf(j) === "past");

  return (
    <div className="space-y-14">
      <header className="relative">
        <div className="aurora pointer-events-none absolute -inset-x-20 -top-24 -z-10 h-72" aria-hidden />
        <Eyebrow jp="旅程">My trips</Eyebrow>
        <h1 className="font-display mt-2 text-[clamp(40px,7vw,72px)] leading-[0.95]">
          Trips you&apos;re <em className="text-accent-ink">actually taking.</em>
        </h1>
        <p className="mt-3 max-w-lg text-[16px] text-dim">
          Your day plan, bookings, budget, to-dos and phrasebook, in one place that works without signal.
        </p>
        {missing && <p className="mt-4 text-sm font-medium text-accent-ink">That trip isn&apos;t in this browser. Trips are saved on the device you made them on.</p>}
        <Button className="mt-6" onClick={() => setAdding(true)}>
          <Plus size={16} aria-hidden /> New trip
        </Button>
      </header>

      {live.length > 0 ? (
        <motion.ul variants={stagger} initial="hidden" animate="show" className="grid gap-4 sm:grid-cols-2">
          {live.map((j, i) => (
            <motion.li key={j.id} variants={rise} className={i === 0 ? "sm:col-span-2" : ""}>
              <TripCard j={j} big={i === 0} />
            </motion.li>
          ))}
        </motion.ul>
      ) : (
        <div className="rounded-[28px] border border-dashed border-edge2 p-8 text-center sm:p-12">
          <p className="font-display text-3xl">No trips on the calendar.</p>
          <p className="mx-auto mt-2 max-w-md text-dim">
            Pick one in the planner and tap <strong className="font-semibold text-txt">Make it a trip</strong>, or start a blank one to anywhere.
          </p>
          <Link
            href="/plan?surprise=1"
            className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full border border-edge bg-panel px-5 text-sm font-semibold text-txt hover:border-edge2"
          >
            <Shuffle size={16} aria-hidden /> Surprise me
          </Link>
        </div>
      )}

      {ideas.length > 0 && (
        <section>
          <h2 className="font-display mb-5 text-3xl">On your wishlist</h2>
          <Wishlist />
        </section>
      )}

      {past.length > 0 && (
        <section>
          <h2 className="font-display mb-5 text-3xl">Been and back</h2>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {past.map((j) => (
              <li key={j.id}>
                <TripCard j={j} />
              </li>
            ))}
          </ul>
        </section>
      )}

      <Sheet open={adding} title="New trip" onClose={() => setAdding(false)}>
        <NewTrip />
      </Sheet>
    </div>
  );
}

export function TripCard({ j, big = false }: { j: Journey; big?: boolean }) {
  return (
    <Link
      href={`/trips?id=${j.id}`}
      className={`group relative block overflow-hidden rounded-[24px] shadow-card transition-shadow hover:shadow-lift ${big ? "aspect-[4/3] sm:aspect-[21/9]" : "aspect-[4/3]"}`}
    >
      <WikiImage title={j.wiki} photo={j.photo} alt="" large={big} className="h-full w-full transition-transform duration-1000 group-hover:scale-105" />
      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/25 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 p-5 text-white">
        <div className="min-w-0">
          <p className="text-[13px] text-white/85">
            <Flag cc={j.countryCode} /> {fmtRange(j.start, journeyEnd(j))}
          </p>
          <p className={`font-display mt-1 leading-none ${big ? "text-[clamp(34px,6vw,60px)]" : "text-3xl"}`}>{j.title}</p>
        </div>
        <span className="flex shrink-0 items-center gap-1.5 rounded-full bg-white/90 px-3 py-1.5 text-[13px] font-semibold tabular-nums text-black">
          {phaseLabel(j)} <ArrowRight size={14} aria-hidden />
        </span>
      </div>
    </Link>
  );
}

function NewTrip() {
  const router = useRouter();
  const [city, setCity] = useState<City | null>(null);
  const [start, setStart] = useState(() => addDays(today(), 30));
  const [end, setEnd] = useState(() => addDays(today(), 36));

  if (!city) return <CitySearch onPick={setCity} />;
  const length = isDate(start) && isDate(end) ? diffDays(start, end) + 1 : 0;
  const problem = length < 1 ? "The trip has to end on or after the day it starts." : length > 60 ? "Trips can be up to 60 days." : "";
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (problem) return;
        const j = journeyToCity(city, start, length);
        actions.addJourney(j);
        router.push(`/trips?id=${j.id}`);
      }}
    >
      <div className="flex items-center justify-between gap-3">
        <p className="font-display min-w-0 truncate text-2xl">
          <Flag cc={city.countryCode} /> {city.name}
        </p>
        <button type="button" onClick={() => setCity(null)} className="min-h-11 shrink-0 px-2 text-sm font-semibold text-accent-ink">
          Change
        </button>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Labeled label="Leave">
          <input
            type="date"
            required
            value={start}
            onChange={(e) => {
              // Keep the trip the same length when the start moves.
              if (isDate(e.target.value) && length >= 1) setEnd(addDays(e.target.value, length - 1));
              setStart(e.target.value);
            }}
            className={inputClass}
          />
        </Labeled>
        <Labeled label="Come home">
          <input type="date" required min={start} value={end} onChange={(e) => setEnd(e.target.value)} className={inputClass} />
        </Labeled>
      </div>
      <p className="mt-2 min-h-5 text-sm text-dim" role="status">
        {problem || `${length} day${length === 1 ? "" : "s"}`}
      </p>
      <Button type="submit" className="mt-3 w-full" disabled={!!problem}>
        Start this trip
      </Button>
    </form>
  );
}
