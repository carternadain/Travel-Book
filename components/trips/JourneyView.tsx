"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { motion } from "motion/react";
import {
  ArrowLeft, BookHeart, CalendarPlus, CalendarRange, Compass, ListTodo, Share2, Map as MapIcon, Ticket, Trash2, Wallet,
} from "lucide-react";
import { BUCKET } from "@/lib/data";
import { download } from "@/lib/backup";
import { addDays, diffDays, fmtRange, isDate } from "@/lib/dates";
import { journeyEnd, journeyICS, phaseOf, withDates, type Journey } from "@/lib/journey";
import { actions, selectMemories, uid, useStore } from "@/lib/store";
import { Flag } from "../Flag";
import { inputClass, Labeled, Sheet } from "../Sheet";
import { WikiImage } from "../WikiImage";
import { Button } from "../ui";
import { Bookings } from "./Bookings";
import { DayPlanner } from "./DayPlanner";
import { Guide } from "./Guide";
import { Money } from "./Money";
import { Prep } from "./Prep";
import { ShareTrip } from "./ShareTrip";
import { TodayPanel } from "./TodayPanel";
import { phaseLabel } from "./Trips";

const TABS = [
  { id: "plan", label: "Days", Icon: MapIcon },
  { id: "bookings", label: "Bookings", Icon: Ticket },
  { id: "money", label: "Money", Icon: Wallet },
  { id: "prep", label: "To do", Icon: ListTodo },
  { id: "guide", label: "Guide", Icon: Compass },
] as const;
export type TabId = (typeof TABS)[number]["id"];

export type Update = (fn: (j: Journey) => Journey) => void;

export function JourneyView({ j }: { j: Journey }) {
  const router = useRouter();
  const [tab, setTab] = useState<TabId>("plan");
  const [sheet, setSheet] = useState<"edit" | "memory" | "share" | null>(null);
  const tabsRef = useRef<HTMLDivElement>(null);
  const phase = phaseOf(j);
  const update: Update = (fn) => actions.updateJourney(j.id, fn);

  const go = (t: TabId) => {
    setTab(t);
    tabsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="space-y-6">
      <Link href="/trips" className="inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-dim hover:text-txt">
        <ArrowLeft size={16} aria-hidden /> All trips
      </Link>

      <header className="relative overflow-hidden rounded-[28px] shadow-lift">
        <WikiImage title={j.wiki} photo={j.photo} alt="" large className="!absolute inset-0 h-full w-full" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/20" />
        <div className="relative flex min-h-[300px] flex-col justify-end p-5 text-white sm:min-h-[340px] sm:p-8">
          <span className="w-fit rounded-full bg-white/90 px-3 py-1 text-[13px] font-semibold tabular-nums text-black">{phaseLabel(j)}</span>
          <h1 className="font-display mt-3 text-[clamp(38px,7vw,76px)] leading-[0.95] [overflow-wrap:anywhere]">{j.title}</h1>
          <p className="mt-2 text-[15px] text-white/90">
            <Flag cc={j.countryCode} /> {j.base.name}, {j.country} · {fmtRange(j.start, journeyEnd(j))}
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            {phase === "past" && !j.memoryIds && (
              <Button onClick={() => setSheet("memory")}>
                <BookHeart size={16} aria-hidden /> Add to memory book
              </Button>
            )}
            <Button variant="soft" onClick={() => setSheet("share")} className="!bg-white/15 !text-white backdrop-blur hover:!bg-white/25">
              <Share2 size={16} aria-hidden /> Share
            </Button>
            <Button variant="soft" onClick={() => setSheet("edit")} className="!bg-white/15 !text-white backdrop-blur hover:!bg-white/25">
              <CalendarRange size={16} aria-hidden /> Dates &amp; name
            </Button>
            <Button
              variant="soft"
              onClick={() => download(`${j.title.replace(/[^\p{L}\p{N}]+/gu, "-").toLowerCase()}.ics`, journeyICS(j), "text/calendar")}
              className="!bg-white/15 !text-white backdrop-blur hover:!bg-white/25"
            >
              <CalendarPlus size={16} aria-hidden /> Add to calendar
            </Button>
          </div>
        </div>
      </header>

      {(phase === "now" || (phase === "upcoming" && tab !== "prep")) && <TodayPanel j={j} phase={phase} update={update} go={go} />}

      <div ref={tabsRef} className="scroll-mt-4 md:scroll-mt-24">
        <div role="tablist" aria-label="Trip sections" className="grid grid-cols-5 gap-1 rounded-[20px] bg-panel2 p-1">
          {TABS.map(({ id, label, Icon }, i) => {
            const on = tab === id;
            return (
              <button
                key={id}
                id={`tab-${id}`}
                role="tab"
                aria-selected={on}
                aria-controls="trip-panel"
                tabIndex={on ? 0 : -1}
                onClick={() => setTab(id)}
                onKeyDown={(e) => {
                  const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
                  if (!step) return;
                  const next = TABS[(i + step + TABS.length) % TABS.length].id;
                  setTab(next);
                  document.getElementById(`tab-${next}`)?.focus();
                }}
                className="relative flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 text-[11px] font-semibold sm:flex-row sm:gap-2 sm:text-sm"
              >
                {on && (
                  <motion.span
                    layoutId="trip-tab"
                    className="absolute inset-0 rounded-2xl bg-panel shadow-card"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                  />
                )}
                <Icon size={17} aria-hidden className={`relative ${on ? "text-accent-ink" : "text-faint"}`} />
                <span className={`relative ${on ? "text-txt" : "text-dim"}`}>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div id="trip-panel" role="tabpanel" aria-labelledby={`tab-${tab}`}>
        {tab === "plan" && <DayPlanner j={j} update={update} />}
        {tab === "bookings" && <Bookings j={j} update={update} />}
        {tab === "money" && <Money j={j} update={update} />}
        {tab === "prep" && <Prep j={j} update={update} />}
        {tab === "guide" && <Guide j={j} />}
      </div>

      <Sheet open={sheet === "edit"} title="Dates & name" onClose={() => setSheet(null)}>
        <EditTrip
          j={j}
          onSave={(next) => {
            update(() => next);
            setSheet(null);
          }}
          onDelete={() => {
            if (!confirm(`Delete ${j.title} with its plan, bookings and spending? This can't be undone.`)) return;
            router.push("/trips");
            actions.deleteJourney(j.id);
          }}
        />
      </Sheet>
      <Sheet open={sheet === "share"} title="Share this trip" onClose={() => setSheet(null)}>
        <ShareTrip j={j} />
      </Sheet>
      <Sheet open={sheet === "memory"} title="Add to memory book" onClose={() => setSheet(null)}>
        <MakeMemories j={j} />
      </Sheet>
    </div>
  );
}

function EditTrip({ j, onSave, onDelete }: { j: Journey; onSave: (j: Journey) => void; onDelete: () => void }) {
  const [title, setTitle] = useState(j.title);
  const [start, setStart] = useState(j.start);
  const [end, setEnd] = useState(journeyEnd(j));
  const length = isDate(start) && isDate(end) ? diffDays(start, end) + 1 : 0;
  const problem = length < 1 ? "The trip has to end on or after the day it starts." : length > 60 ? "Trips can be up to 60 days." : "";
  const lost = j.days.slice(length).flatMap((d) => d.stops).length;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!problem) onSave({ ...withDates(j, start, length), title: title.trim() || j.title });
      }}
    >
      <Labeled label="Trip name">
        <input value={title} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
      </Labeled>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <Labeled label="Leave">
          <input
            type="date"
            required
            value={start}
            onChange={(e) => {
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
        {problem ||
          `${length} day${length === 1 ? "" : "s"}${lost ? `. ${lost} stop${lost === 1 ? "" : "s"} from the dropped days will move to your last day.` : ""}${
            start !== j.start && j.bookings.length ? " Bookings keep their own dates." : ""
          }`}
      </p>
      <div className="mt-4 flex flex-wrap justify-between gap-2">
        <Button type="button" variant="ghost" onClick={onDelete} className="!text-accent-ink">
          <Trash2 size={16} aria-hidden /> Delete trip
        </Button>
        <Button type="submit" disabled={!!problem}>
          Save
        </Button>
      </div>
    </form>
  );
}

/** After the trip: tick what you really saw, and each becomes a page in the memory book. */
function MakeMemories({ j }: { j: Journey }) {
  const router = useRouter();
  const memories = useStore(selectMemories);
  const seen = new Set(memories.map((m) => m.placeId));
  const icons = j.days
    .flatMap((d) => d.stops)
    .filter((s) => s.placeId && !seen.has(s.placeId) && BUCKET.some((b) => b.id === s.placeId));
  const options = [
    { id: "base", title: j.title, lat: j.base.lat, lng: j.base.lng, wiki: j.wiki, photo: j.photo, placeId: undefined as string | undefined },
    // The trip is often named after its headline sight; don't list that twice.
    ...icons.map((s) => ({ id: s.id, title: s.title, lat: s.lat!, lng: s.lng!, wiki: s.wiki ?? s.title, photo: s.photo, placeId: s.placeId })),
  ].filter((o, _, all) => o.id !== "base" || !all.some((x) => x.id !== "base" && x.title === o.title));
  const [off, setOff] = useState<Set<string>>(new Set(icons.length ? ["base"] : []));
  const chosen = options.filter((o) => !off.has(o.id));

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const ids = chosen.map((o) => {
          const id = uid();
          actions.upsertMemory({
            id,
            title: o.title,
            country: j.country,
            countryCode: j.countryCode,
            lat: o.lat,
            lng: o.lng,
            wiki: o.wiki,
            photo: o.photo,
            placeId: o.placeId,
            dateFrom: j.start,
            dateTo: journeyEnd(j),
            notes: j.notes,
            rating: 0,
            photoIds: [],
            createdAt: Date.now(),
          });
          return id;
        });
        actions.updateJourney(j.id, (x) => ({ ...x, memoryIds: ids }));
        router.push("/memories");
      }}
    >
      <p className="text-sm text-dim">Which of these made it? Each one becomes a page where you can add photos, and bucket-list sights get ticked off.</p>
      <ul className="mt-3 space-y-1">
        {options.map((o) => (
          <li key={o.id}>
            <label className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl px-2 hover:bg-panel2">
              <input
                type="checkbox"
                checked={!off.has(o.id)}
                onChange={() =>
                  setOff((cur) => {
                    const n = new Set(cur);
                    if (!n.delete(o.id)) n.add(o.id);
                    return n;
                  })
                }
                className="h-5 w-5 accent-[var(--accent)]"
              />
              <span className="font-medium">{o.title}</span>
              {o.placeId && <span className="ml-auto text-xs text-gold">Bucket list</span>}
            </label>
          </li>
        ))}
      </ul>
      <Button type="submit" className="mt-4 w-full" disabled={!chosen.length}>
        Add {chosen.length || ""} to memory book
      </Button>
    </form>
  );
}
