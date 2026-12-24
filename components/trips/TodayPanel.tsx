"use client";

import { ArrowRight, Navigation, Wallet } from "lucide-react";
import { addDays, diffDays, fmtDay, fmtTime, today } from "@/lib/dates";
import { bookingsOn, dayRoute, saveStop, tasksDue, tasksFor, type Journey, type Phase } from "@/lib/journey";
import { useForecast, weatherLabel } from "@/lib/live";
import { BookingLine } from "./Bookings";
import { DoneBox } from "./DayPlanner";
import { HOME_COUNTRY } from "./Prep";
import type { TabId, Update } from "./JourneyView";

/** The one thing you need right now: today's plan on the trip, or what's due before it. */
export function TodayPanel({ j, phase, update, go }: { j: Journey; phase: Phase; update: Update; go: (t: TabId) => void }) {
  const now = today();
  const forecast = useForecast(j.base.lat, j.base.lng, phase === "now");

  if (phase === "upcoming") {
    const due = tasksDue(tasksFor(j, HOME_COUNTRY), j);
    if (!due.length) return null;
    return (
      <section className="rounded-[24px] border border-accent/40 bg-panel p-5 shadow-card sm:p-6">
        <h2 className="font-display text-2xl">Do these now</h2>
        <ul className="mt-1">
          {due.slice(0, 3).map((t) => (
            <li key={t.id} className="flex min-h-12 items-center gap-2">
              <DoneBox done={false} label={t.label} onToggle={() => update((x) => ({ ...x, tasksDone: [...x.tasksDone, t.id] }))} />
              <span className="min-w-0 flex-1">
                <span className="block text-[15px] text-txt">{t.label}</span>
                {t.why && <span className="block text-xs text-dim">{t.why}</span>}
              </span>
            </li>
          ))}
        </ul>
        <button type="button" onClick={() => go("prep")} className="group mt-1 inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-accent-ink">
          {due.length > 3 ? `See ${due.length - 3} more` : "Full to-do list"}
          <ArrowRight size={15} className="transition-transform group-hover:translate-x-1" aria-hidden />
        </button>
      </section>
    );
  }

  const i = diffDays(j.start, now);
  const day = j.days[i];
  const w = forecast?.[now];
  const booked = bookingsOn(j, now);
  const next = day.stops.find((s) => !s.done);
  const route = dayRoute(day.stops.filter((s) => !s.done));
  const tomorrow = j.days[i + 1];
  return (
    <section className="rounded-[24px] border border-accent/40 bg-panel p-5 shadow-card sm:p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 className="font-display text-2xl">Today: {day.title}</h2>
        <p className="text-sm tabular-nums text-dim">
          {fmtDay(now)}
          {w && ` · ${weatherLabel(w.code)}, ${Math.round(w.high)}°/${Math.round(w.low)}°F${w.rain >= 30 ? `, ${w.rain}% rain` : ""}`}
        </p>
      </div>
      {booked.length > 0 && (
        <ul className="mt-3 space-y-1.5">
          {booked.map((b) => (
            <BookingLine key={b.id} b={b} on={now} />
          ))}
        </ul>
      )}
      {day.stops.length > 0 && (
        <ul className="mt-2">
          {day.stops.map((s) => (
            <li key={s.id} className="flex min-h-12 items-center gap-2">
              <DoneBox done={!!s.done} label={s.title} onToggle={() => update((x) => saveStop(x, { ...s, done: !s.done }, i))} />
              <span className={`min-w-0 flex-1 ${s.done ? "text-faint line-through" : s === next ? "font-semibold text-txt" : "text-txt"}`}>
                {s.time && <span className="mr-1.5 tabular-nums text-accent-ink">{fmtTime(s.time)}</span>}
                {s.title}
              </span>
            </li>
          ))}
        </ul>
      )}
      {!day.stops.length && !booked.length && <p className="mt-2 text-dim">{day.note ?? "Nothing planned. Enjoy it."}</p>}
      <div className="mt-3 flex flex-wrap gap-2">
        {route && (
          <a href={route} target="_blank" rel="noreferrer" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-on-accent">
            <Navigation size={15} aria-hidden /> Take me there
          </a>
        )}
        <button type="button" onClick={() => go("money")} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-panel2 px-5 text-sm font-semibold text-txt hover:bg-edge">
          <Wallet size={15} aria-hidden /> Add spending
        </button>
      </div>
      {tomorrow && (
        <p className="mt-3 text-sm text-dim">
          Tomorrow, {fmtDay(addDays(now, 1), { weekday: "long" })}: {tomorrow.title}
        </p>
      )}
    </section>
  );
}
