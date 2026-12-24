"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Navigation, Plus } from "lucide-react";
import { addDays, diffDays, fmtDay, fmtRange, fmtTime, today } from "@/lib/dates";
import { bookingsOn, dayRoute, type Journey } from "@/lib/journey";
import { journeyFromShared, sharedEnd, unpack, type SharedTrip } from "@/lib/share";
import { actions } from "@/lib/store";
import { Flag } from "./Flag";
import type { MapStop } from "./TripMap";
import { WikiImage } from "./WikiImage";
import { BookingLine } from "./trips/Bookings";
import { Button } from "./ui";

const TripMap = dynamic(() => import("./TripMap"), { ssr: false, loading: () => <div className="skeleton h-full w-full" /> });

/** What someone sees when they open a trip link. */
export function SharedTripPage() {
  const [trip, setTrip] = useState<SharedTrip | null | undefined>(undefined);
  useEffect(() => {
    const read = () => unpack(location.hash.slice(1)).then(setTrip);
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);

  if (trip === undefined) return <div className="skeleton h-80 rounded-[28px]" aria-label="Opening the trip" />;
  if (!trip)
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <h1 className="font-display text-4xl">This link is incomplete</h1>
        <p className="mt-3 text-dim">Trip links are long, and some apps cut them short. Ask for it again, sent on its own line.</p>
        <Link href="/" className="mt-6 inline-flex min-h-11 items-center rounded-full border border-edge bg-panel px-5 text-sm font-semibold hover:border-edge2">
          Look around Travel Book
        </Link>
      </div>
    );
  return <View t={trip} />;
}

function View({ t }: { t: SharedTrip }) {
  const router = useRouter();
  const now = today();
  const away = diffDays(now, t.start);
  const stops = useMemo<MapStop[]>(
    () => [
      { lat: t.base.lat, lng: t.base.lng, label: `Base: ${t.base.name}`, kind: "base", n: "⌂" },
      ...t.days.flatMap((d, i) => d.stops.filter((s) => s.lat != null).map((s) => ({ lat: s.lat!, lng: s.lng!, label: `Day ${i + 1} · ${s.title}`, kind: "gem" as const, n: i + 1 }))),
    ],
    [t],
  );
  const save = () => {
    const j = journeyFromShared(t);
    actions.addJourney(j);
    router.push(`/trips?id=${j.id}`);
  };

  return (
    <div className="space-y-6">
      <header className="relative overflow-hidden rounded-[28px] shadow-lift">
        <WikiImage title={t.wiki} photo={t.photo} alt="" large className="!absolute inset-0 h-full w-full" />
        <div className="absolute inset-0 bg-gradient-to-t from-black/90 via-black/45 to-black/20" />
        <div className="relative flex min-h-[320px] flex-col justify-end p-5 text-white sm:p-8">
          <span className="w-fit rounded-full bg-white/90 px-3 py-1 text-[13px] font-semibold tabular-nums text-black">
            {away > 0 ? `In ${away} day${away === 1 ? "" : "s"}` : now <= sharedEnd(t) ? "Happening now" : "A past trip"}
          </span>
          <h1 className="font-display mt-3 text-[clamp(38px,7vw,76px)] leading-[0.95] [overflow-wrap:anywhere]">{t.title}</h1>
          <p className="mt-2 text-[15px] text-white/90">
            <Flag cc={t.countryCode} /> {[t.base.name, t.country].filter(Boolean).join(", ")} · {fmtRange(t.start, sharedEnd(t))}
          </p>
          <div className="mt-5">
            <Button onClick={save}>
              <Plus size={16} aria-hidden /> Save to my trips
            </Button>
          </div>
        </div>
      </header>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)] lg:items-start">
        <div className="h-[260px] overflow-hidden rounded-[24px] border border-edge shadow-card sm:h-[340px] lg:sticky lg:top-24 lg:order-2 lg:h-[calc(100dvh-9rem)] lg:max-h-[720px]">
          <TripMap stops={stops} className="h-full w-full" />
        </div>
        <ol className="space-y-4">
          {t.days.map((d, i) => {
            const date = addDays(t.start, i);
            const booked = bookingsOn(t as unknown as Journey, date);
            const route = dayRoute(d.stops);
            return (
              <li key={i} className="rounded-[24px] border border-edge bg-panel p-4 shadow-card sm:p-5">
                <p className="text-xs font-semibold tabular-nums text-dim">
                  Day {i + 1} · {fmtDay(date)}
                </p>
                <h2 className="font-display mt-1 text-[20px] leading-snug [overflow-wrap:anywhere]">{d.title}</h2>
                {booked.length > 0 && (
                  <ul className="mt-3 space-y-1.5">
                    {booked.map((b) => (
                      <BookingLine key={b.id} b={b} on={date} />
                    ))}
                  </ul>
                )}
                {d.stops.length > 0 && (
                  <ul className="mt-2 divide-y divide-edge">
                    {d.stops.map((s) => (
                      <li key={s.id} className="flex items-center gap-3 py-2.5">
                        {s.wiki && <WikiImage title={s.wiki} photo={s.photo} alt="" className="h-12 w-12 shrink-0 rounded-xl" />}
                        <span className="min-w-0 flex-1">
                          <span className="block font-semibold leading-snug [overflow-wrap:anywhere]">{s.title}</span>
                          {(s.time || s.note) && (
                            <span className="block text-[13px] text-dim [overflow-wrap:anywhere]">
                              {s.time && <span className="font-semibold tabular-nums text-accent-ink">{fmtTime(s.time)} </span>}
                              {s.note}
                            </span>
                          )}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
                {route && (
                  <a href={route} target="_blank" rel="noreferrer" className="mt-2 inline-flex min-h-11 items-center gap-2 rounded-full border border-edge px-4 text-sm font-semibold hover:border-edge2">
                    <Navigation size={15} aria-hidden /> Directions
                  </a>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
