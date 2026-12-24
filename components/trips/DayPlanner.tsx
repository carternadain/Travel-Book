"use client";

import dynamic from "next/dynamic";
import { useEffect, useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Check, ExternalLink, Loader2, Navigation, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { addDays, diffDays, fmtDay, fmtTime, today } from "@/lib/dates";
import { bookingsOn, dayRoute, orderStops, saveStop, type Journey, type Stop } from "@/lib/journey";
import { fetchSights, searchSights, useForecast, weatherLabel, type Sight } from "@/lib/live";
import { uid } from "@/lib/store";
import { inputClass, Labeled, Sheet } from "../Sheet";
import type { MapStop } from "../TripMap";
import { WikiImage } from "../WikiImage";
import { Button } from "../ui";
import { BookingLine } from "./Bookings";
import type { Update } from "./JourneyView";

const TripMap = dynamic(() => import("../TripMap"), { ssr: false, loading: () => <div className="skeleton h-full w-full" /> });

export function DayPlanner({ j, update }: { j: Journey; update: Update }) {
  const now = today();
  const [adding, setAdding] = useState<number | null>(null);
  const [editing, setEditing] = useState<{ stop: Stop; day: number } | null>(null);
  const forecast = useForecast(j.base.lat, j.base.lng, diffDays(now, j.start) < 16 && diffDays(now, j.start) > -j.days.length);

  const stops = useMemo<MapStop[]>(
    () => [
      { lat: j.base.lat, lng: j.base.lng, label: `Base: ${j.base.name}`, kind: "base", n: "⌂" },
      ...j.days.flatMap((d, i) =>
        d.stops.filter((s) => s.lat != null).map((s) => ({ lat: s.lat!, lng: s.lng!, label: `Day ${i + 1} · ${s.title}`, kind: "gem" as const, n: i + 1 })),
      ),
    ],
    [j.base, j.days],
  );

  const move = (day: number, at: number, by: -1 | 1) =>
    update((x) => ({
      ...x,
      days: x.days.map((d, i) => {
        if (i !== day) return d;
        const s = [...d.stops];
        [s[at], s[at + by]] = [s[at + by], s[at]];
        return { ...d, stops: orderStops(s) };
      }),
    }));

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-start">
      <div className="h-[260px] overflow-hidden rounded-[24px] border border-edge shadow-card sm:h-[340px] lg:sticky lg:top-24 lg:order-2 lg:h-[calc(100dvh-9rem)] lg:max-h-[720px]">
        <TripMap stops={stops} className="h-full w-full" />
      </div>

      <ol className="space-y-4">
        {j.days.map((d, i) => {
          const date = addDays(j.start, i);
          const w = forecast?.[date];
          const route = dayRoute(d.stops);
          const booked = bookingsOn(j, date);
          return (
            <li
              key={i}
              id={`day-${i + 1}`}
              className={`scroll-mt-28 rounded-[24px] border bg-panel p-4 shadow-card sm:p-5 ${date === now ? "border-accent" : "border-edge"}`}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <p className="text-xs font-semibold tabular-nums text-dim">
                  Day {i + 1} · {fmtDay(date)}
                  {date === now && <span className="ml-2 rounded-full bg-accent px-2 py-0.5 text-on-accent">Today</span>}
                </p>
                {w && (
                  <p className="text-xs tabular-nums text-dim">
                    {weatherLabel(w.code)}, {Math.round(w.high)}°/{Math.round(w.low)}°F{w.rain >= 30 ? `, ${w.rain}% rain` : ""}
                  </p>
                )}
              </div>
              <DayTitle
                value={d.title}
                label={`Title for day ${i + 1}`}
                onSave={(title) => update((x) => ({ ...x, days: x.days.map((y, k) => (k === i ? { ...y, title } : y)) }))}
              />
              {d.note && <p className="mt-0.5 text-sm text-dim">{d.note}</p>}

              {booked.length > 0 && (
                <ul className="mt-3 space-y-1.5">
                  {booked.map((b) => (
                    <BookingLine key={b.id} b={b} on={date} />
                  ))}
                </ul>
              )}

              {d.stops.length > 0 && (
                <ul className="mt-3 divide-y divide-edge">
                  {d.stops.map((s, k) => (
                    <li key={s.id} className="flex items-center gap-2 py-2.5">
                      <DoneBox
                        done={!!s.done}
                        label={s.title}
                        onToggle={() => update((x) => saveStop(x, { ...s, done: !s.done }, i))}
                      />
                      <button
                        type="button"
                        onClick={() => setEditing({ stop: s, day: i })}
                        className="group flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-xl text-left"
                        aria-label={`Edit ${s.title}`}
                      >
                        {s.wiki && <WikiImage title={s.wiki} photo={s.photo} alt="" className="h-12 w-12 shrink-0 rounded-xl" />}
                        <span className="min-w-0 flex-1">
                          <span className={`block font-semibold leading-snug [overflow-wrap:anywhere] group-hover:underline ${s.done ? "text-faint line-through" : "text-txt"}`}>
                            {s.title}
                          </span>
                          {(s.time || s.note) && (
                            <span className="line-clamp-2 text-[13px] text-dim">
                              {s.time && <span className="font-semibold tabular-nums text-accent-ink">{fmtTime(s.time)} </span>}
                              {s.note}
                            </span>
                          )}
                        </span>
                      </button>
                      {d.stops.length > 1 && (
                        <span className="flex shrink-0 flex-col sm:flex-row">
                          <IconBtn label={`Move ${s.title} earlier`} disabled={k === 0} onClick={() => move(i, k, -1)}>
                            <ArrowUp size={15} />
                          </IconBtn>
                          <IconBtn label={`Move ${s.title} later`} disabled={k === d.stops.length - 1} onClick={() => move(i, k, 1)}>
                            <ArrowDown size={15} />
                          </IconBtn>
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}

              <div className="mt-3 flex flex-wrap gap-2">
                <Button variant="soft" onClick={() => setAdding(i)}>
                  <Plus size={16} aria-hidden /> Add a stop
                </Button>
                {route && (
                  <a
                    href={route}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-h-11 items-center gap-2 rounded-full border border-edge px-4 text-sm font-semibold text-txt hover:border-edge2"
                  >
                    <Navigation size={15} aria-hidden /> Directions
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      <Sheet open={adding !== null} title={adding === null ? "" : `Add to day ${adding + 1}`} onClose={() => setAdding(null)}>
        <AddStop
          j={j}
          onAdd={(s) => {
            update((x) => saveStop(x, s, adding!));
            setAdding(null);
          }}
        />
      </Sheet>
      <Sheet open={!!editing} title="Edit stop" onClose={() => setEditing(null)}>
        {editing && (
          <EditStop
            j={j}
            stop={editing.stop}
            day={editing.day}
            onSave={(s, day) => {
              update((x) => saveStop(x, s, day));
              setEditing(null);
            }}
            onDelete={() => {
              update((x) => ({ ...x, days: x.days.map((d) => ({ ...d, stops: d.stops.filter((s) => s.id !== editing.stop.id) })) }));
              setEditing(null);
            }}
          />
        )}
      </Sheet>
    </div>
  );
}

export function DoneBox({ done, label, onToggle }: { done: boolean; label: string; onToggle: () => void }) {
  return (
    <button type="button" role="checkbox" aria-checked={done} aria-label={label} onClick={onToggle} className="grid h-11 w-9 shrink-0 place-items-center">
      <span className={`grid h-6 w-6 place-items-center rounded-full border-2 transition-colors ${done ? "border-sea bg-sea text-on-mark" : "border-edge2"}`}>
        {done && <Check size={14} strokeWidth={3.5} aria-hidden />}
      </span>
    </button>
  );
}

function IconBtn({ label, children, ...rest }: { label: string } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type="button" aria-label={label} className="grid h-8 w-10 place-items-center rounded-lg text-dim hover:bg-panel2 disabled:opacity-25 sm:h-10" {...rest}>
      {children}
    </button>
  );
}

/** Looks like a heading, edits like a text box. */
function DayTitle({ value, label, onSave }: { value: string; label: string; onSave: (v: string) => void }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <span className="group relative mt-1 block">
      <input
        value={v}
        aria-label={label}
        onChange={(e) => setV(e.target.value)}
        onBlur={() => (v.trim() ? v !== value && onSave(v.trim()) : setV(value))}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        className="font-display -mx-2 min-h-10 w-[calc(100%+1rem)] rounded-lg bg-transparent px-2 pr-8 text-[20px] text-txt text-ellipsis hover:bg-panel2 focus:bg-panel2"
      />
      <Pencil size={13} aria-hidden className="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 text-faint group-focus-within:hidden" />
    </span>
  );
}

function AddStop({ j, onAdd }: { j: Journey; onAdd: (s: Stop) => void }) {
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Sight[] | null>(null);
  const [near, setNear] = useState<Sight[] | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const planned = new Set(j.days.flatMap((d) => d.stops.map((s) => s.title.toLowerCase())));

  useEffect(() => {
    let live = true;
    fetchSights(j.base.lat, j.base.lng).then((v) => live && setNear(v));
    return () => {
      live = false;
    };
  }, [j.base]);

  useEffect(() => {
    if (q.trim().length < 3) {
      setBusy(false);
      return setHits(null);
    }
    const ctl = new AbortController();
    setBusy(true);
    const t = setTimeout(async () => {
      try {
        setHits(await searchSights(q.trim(), j.base, ctl.signal));
      } catch {
        if (!ctl.signal.aborted) setHits([]);
      }
      if (!ctl.signal.aborted) setBusy(false);
    }, 350);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q, j.base]);

  const pick = (s: Sight) => onAdd({ id: uid(), title: s.title, note: s.description, lat: s.lat, lng: s.lng, wiki: s.title });
  const suggestions = near?.filter((s) => !planned.has(s.title.toLowerCase())).slice(0, 18);

  return (
    <div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (q.trim()) onAdd({ id: uid(), title: q.trim() });
        }}
      >
        <div className="relative">
          <span className="pointer-events-none absolute inset-y-0 left-3 grid place-items-center text-faint" aria-hidden>
            {busy ? <Loader2 size={17} className="animate-spin" /> : <Search size={17} />}
          </span>
          <input
            data-autofocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="A sight, dinner spot, anything"
            aria-label="What do you want to add?"
            autoComplete="off"
            className={`${inputClass} pl-10`}
          />
        </div>
        {q.trim() && (
          <Button type="submit" variant="soft" className="mt-2 w-full !justify-start text-left">
            <Plus size={16} className="shrink-0" aria-hidden /> <span className="min-w-0 truncate">Add “{q.trim()}”</span>
          </Button>
        )}
      </form>

      {hits && hits.length > 0 && <SightList sights={hits} onPick={pick} />}

      {!q.trim() && (
        <section className="mt-5">
          <h3 className="text-sm font-semibold text-txt">Well known around {j.base.name}</h3>
          {near === undefined && (
            <div className="mt-3 space-y-2" aria-label="Loading">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="skeleton h-14 rounded-xl" />
              ))}
            </div>
          )}
          {near === null && <p className="mt-2 text-sm text-dim">Couldn't load suggestions right now. You can still type your own.</p>}
          {suggestions?.length === 0 && <p className="mt-2 text-sm text-dim">Nothing new to suggest here. Type your own above.</p>}
          {suggestions && <SightList sights={suggestions} onPick={pick} />}
          <a
            href={`https://www.google.com/maps/search/restaurants/@${j.base.lat},${j.base.lng},15z`}
            target="_blank"
            rel="noreferrer"
            className="mt-3 inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent-ink hover:underline"
          >
            Find somewhere to eat on Google Maps <ExternalLink size={13} aria-hidden />
          </a>
        </section>
      )}
    </div>
  );
}

function SightList({ sights, onPick }: { sights: Sight[]; onPick: (s: Sight) => void }) {
  return (
    <ul className="mt-2">
      {sights.map((s) => (
        <li key={s.title}>
          <button type="button" onClick={() => onPick(s)} className="flex min-h-16 w-full items-center gap-3 rounded-xl px-2 py-1.5 text-left hover:bg-panel2">
            <span className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-panel2">
              {s.thumb && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={s.thumb} alt="" loading="lazy" className="h-full w-full object-cover" />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-semibold text-txt">{s.title}</span>
              <span className="block truncate text-[13px] text-dim">{s.description}</span>
            </span>
            <Plus size={17} className="shrink-0 text-accent-ink" aria-hidden />
          </button>
        </li>
      ))}
    </ul>
  );
}

function EditStop({ j, stop, day, onSave, onDelete }: { j: Journey; stop: Stop; day: number; onSave: (s: Stop, day: number) => void; onDelete: () => void }) {
  const [s, setS] = useState(stop);
  const [to, setTo] = useState(day);
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ ...s, title: s.title.trim() || stop.title, time: s.time || undefined }, to);
      }}
    >
      <Labeled label="What">
        <input value={s.title} onChange={(e) => setS({ ...s, title: e.target.value })} className={inputClass} />
      </Labeled>
      <div className="grid grid-cols-2 gap-3">
        <Labeled label="Day">
          <select value={to} onChange={(e) => setTo(+e.target.value)} className={inputClass}>
            {j.days.map((_, i) => (
              <option key={i} value={i}>
                Day {i + 1} · {fmtDay(addDays(j.start, i), { month: "short", day: "numeric" })}
              </option>
            ))}
          </select>
        </Labeled>
        <Labeled label="Time (optional)">
          <input type="time" value={s.time ?? ""} onChange={(e) => setS({ ...s, time: e.target.value })} className={inputClass} />
        </Labeled>
      </div>
      <Labeled label="Notes">
        <textarea value={s.note ?? ""} onChange={(e) => setS({ ...s, note: e.target.value })} rows={3} className={`${inputClass} py-2.5`} />
      </Labeled>
      {s.lat != null && (
        <a
          href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${s.title}, ${j.country}`)}`}
          target="_blank"
          rel="noreferrer"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-accent-ink hover:underline"
        >
          Hours, reviews and map <ExternalLink size={13} aria-hidden />
        </a>
      )}
      <div className="flex flex-wrap justify-between gap-2">
        <Button type="button" variant="ghost" onClick={onDelete} className="!text-accent-ink">
          <Trash2 size={16} aria-hidden /> Remove
        </Button>
        <Button type="submit">Save</Button>
      </div>
    </form>
  );
}
