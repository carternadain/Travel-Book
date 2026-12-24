"use client";

import { useState } from "react";
import { ClipboardPaste } from "lucide-react";
import { BedDouble, Car, Check, Copy, ExternalLink, Plane, Plus, Tag, Ticket, TrainFront, Trash2, UtensilsCrossed } from "lucide-react";
import { HOME_AIRPORTS, DESTINATIONS } from "@/lib/data";
import { diffDays, fmtDay, fmtTime, isDate } from "@/lib/dates";
import { cash } from "@/lib/format";
import { bookingsSorted, journeyEnd, type Booking, type BookingType, type Journey } from "@/lib/journey";
import { readConfirmation, type Draft } from "@/lib/import";
import { toUSD, useRates } from "@/lib/live";
import { ME, type Person } from "@/lib/split";
import { selectSettings, uid, useStore } from "@/lib/store";
import { inputClass, Labeled, Sheet } from "../Sheet";
import { Button, Chip } from "../ui";
import { SplitFields, whoPaid } from "./SplitFields";
import type { Update } from "./JourneyView";

const TYPES: Record<BookingType, { label: string; Icon: typeof Plane; title: string; start: string; end?: string }> = {
  flight: { label: "Flight", Icon: Plane, title: "e.g. AA 175 PHX → DFW", start: "Departs", end: "Arrives" },
  stay: { label: "Stay", Icon: BedDouble, title: "Hotel or host name", start: "Check in", end: "Check out" },
  car: { label: "Car", Icon: Car, title: "Rental company", start: "Pick up", end: "Drop off" },
  train: { label: "Train or bus", Icon: TrainFront, title: "e.g. Shinkansen to Kyoto", start: "Departs", end: "Arrives" },
  activity: { label: "Ticket or tour", Icon: Ticket, title: "What it's for", start: "Starts" },
  food: { label: "Table", Icon: UtensilsCrossed, title: "Restaurant", start: "Reserved for" },
  other: { label: "Other", Icon: Tag, title: "What it is", start: "Date" },
};

/** One-line booking, as shown inside a day. */
export function BookingLine({ b, on }: { b: Booking; on: string }) {
  const { Icon, label, end } = TYPES[b.type];
  const leaving = b.date !== on && b.endDate === on;
  const time = leaving ? b.endTime : b.time;
  return (
    <li className="flex items-center gap-2.5 rounded-xl bg-panel2 px-3 py-2 text-sm">
      <Icon size={16} className="shrink-0 text-ai" aria-label={label} />
      <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
        <span className="font-semibold text-txt">{b.title}</span>
        <span className="text-dim">
          {leaving ? `, ${end?.toLowerCase()}` : b.type === "stay" ? ", check in" : ""}
          {time ? ` ${fmtTime(time)}` : ""}
        </span>
      </span>
      {b.ref && <CopyRef code={b.ref} />}
    </li>
  );
}

function CopyRef({ code }: { code: string }) {
  const [ok, setOk] = useState(false);
  return (
    <button
      type="button"
      aria-label={ok ? "Copied" : `Copy confirmation number ${code}`}
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(code);
          setOk(true);
          setTimeout(() => setOk(false), 1500);
        } catch {
          /* clipboard blocked — the code is on screen to read or select */
        }
      }}
      className="inline-flex min-h-10 max-w-[45%] shrink-0 items-center gap-1.5 rounded-lg px-2 text-[13px] font-bold tabular-nums tracking-wide text-txt hover:bg-edge"
    >
      <span className="select-text truncate">{code}</span>
      {ok ? <Check size={14} className="shrink-0 text-sea" aria-hidden /> : <Copy size={14} className="shrink-0 text-faint" aria-hidden />}
    </button>
  );
}

export function Bookings({ j, update }: { j: Journey; update: Update }) {
  const [editing, setEditing] = useState<Booking | null>(null);
  const [pasting, setPasting] = useState(false);
  // Bookings read from an email, waiting to be checked one by one.
  const [queue, setQueue] = useState<{ list: Booking[]; total: number } | null>(null);
  const settings = useStore(selectSettings);
  const list = bookingsSorted(j);
  const isNew = !!editing && !j.bookings.some((b) => b.id === editing.id);

  const start = (type: BookingType) =>
    setEditing({
      id: uid(),
      type,
      title: "",
      date: j.start,
      endDate: type === "stay" || type === "car" ? journeyEnd(j) : undefined,
      currency: settings.currency,
    });

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
      <section className="rounded-[24px] border border-edge bg-panel p-5 shadow-card sm:p-6">
        <h2 className="font-display text-2xl">Bookings</h2>
        <p className="mt-1 text-sm text-dim">Keep confirmation numbers here. They open without signal.</p>
        <Button className="mt-4 w-full sm:w-auto" onClick={() => setPasting(true)}>
          <ClipboardPaste size={16} aria-hidden /> Paste a confirmation email
        </Button>
        <p className="mt-4 text-xs font-semibold text-dim">Or add one yourself</p>
        <div className="mt-1.5 flex flex-wrap gap-1.5" role="group" aria-label="Add a booking">
          {(Object.keys(TYPES) as BookingType[]).map((t) => {
            const { Icon, label } = TYPES[t];
            return (
              <button
                key={t}
                type="button"
                onClick={() => start(t)}
                aria-label={`Add: ${label}`}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-edge bg-panel px-3.5 text-sm font-medium text-txt hover:border-edge2"
              >
                <Icon size={15} aria-hidden className="text-ai" /> {label} <Plus size={13} aria-hidden className="text-faint" />
              </button>
            );
          })}
        </div>

        {list.length === 0 ? (
          <p className="mt-6 rounded-2xl border border-dashed border-edge2 p-6 text-center text-sm text-dim">Nothing booked yet. Start with your flight or first night.</p>
        ) : (
          <ul className="mt-5 divide-y divide-edge">
            {list.map((b) => {
              const { Icon, label } = TYPES[b.type];
              const nights = b.type === "stay" && b.endDate ? diffDays(b.date, b.endDate) : 0;
              return (
                <li key={b.id} className="flex items-start gap-3 py-3">
                  <span className="mt-1 grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-panel2 text-ai">
                    <Icon size={18} aria-label={label} />
                  </span>
                  <button type="button" onClick={() => setEditing(b)} className="group min-h-11 min-w-0 flex-1 text-left" aria-label={`Edit ${b.title}`}>
                    <span className="block font-semibold text-txt [overflow-wrap:anywhere] group-hover:underline">{b.title}</span>
                    <span className="block text-[13px] tabular-nums text-dim">
                      {fmtDay(b.date)}
                      {b.time && `, ${fmtTime(b.time)}`}
                      {nights > 0 && ` · ${nights} night${nights === 1 ? "" : "s"}`}
                      {b.amount ? ` · ${cash(b.amount, b.currency!)}${b.split ? `, ${whoPaid(j, b)}` : ""}` : ""}
                    </span>
                    {b.where && <span className="block text-[13px] text-dim [overflow-wrap:anywhere]">{b.where}</span>}
                    {b.note && <span className="block text-[13px] text-dim [overflow-wrap:anywhere]">{b.note}</span>}
                  </button>
                  {b.ref && <CopyRef code={b.ref} />}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <SearchLinks j={j} home={settings.home} />

      <Sheet open={pasting} title="Paste a confirmation email" onClose={() => setPasting(false)}>
        <PasteEmail
          j={j}
          homeCurrency={settings.currency}
          onRead={(list) => {
            setPasting(false);
            setQueue({ list, total: list.length });
          }}
        />
      </Sheet>
      <Sheet
        open={!!queue}
        title={queue && queue.total > 1 ? `Check booking ${queue.total - queue.list.length + 1} of ${queue.total}` : "Check this booking"}
        onClose={() => setQueue(null)}
      >
        {queue && (
          <BookingForm
            key={queue.list[0].id}
            initial={queue.list[0]}
            tripCurrency={j.currency}
            homeCurrency={settings.currency}
            people={j.people}
            fromEmail={{ outside: queue.list[0].date < j.start || queue.list[0].date > journeyEnd(j), replaces: j.bookings.some((b) => b.id === queue.list[0].id) }}
            onSave={(b) => {
              update((x) => ({ ...x, bookings: [...x.bookings.filter((y) => y.id !== b.id), b] }));
              setQueue(queue.list.length > 1 ? { ...queue, list: queue.list.slice(1) } : null);
            }}
            onSkip={() => setQueue(queue.list.length > 1 ? { ...queue, list: queue.list.slice(1) } : null)}
          />
        )}
      </Sheet>
      <Sheet open={!!editing} title={editing ? `${isNew ? "Add" : "Edit"} ${TYPES[editing.type].label.toLowerCase()}` : ""} onClose={() => setEditing(null)}>
        {editing && (
          <BookingForm
            initial={editing}
            tripCurrency={j.currency}
            homeCurrency={settings.currency}
            people={j.people}
            onSave={(b) => {
              update((x) => ({ ...x, bookings: [...x.bookings.filter((y) => y.id !== b.id), b] }));
              setEditing(null);
            }}
            onDelete={
              isNew
                ? undefined
                : () => {
                    update((x) => ({ ...x, bookings: x.bookings.filter((y) => y.id !== editing.id) }));
                    setEditing(null);
                  }
            }
          />
        )}
      </Sheet>
    </div>
  );
}

function BookingForm({
  initial,
  tripCurrency,
  homeCurrency,
  people = [],
  fromEmail,
  onSave,
  onDelete,
  onSkip,
}: {
  initial: Booking;
  tripCurrency: string;
  homeCurrency: string;
  people?: Person[];
  fromEmail?: { outside: boolean; replaces: boolean };
  onSave: (b: Booking) => void;
  onDelete?: () => void;
  onSkip?: () => void;
}) {
  const [b, setB] = useState(initial);
  const [amount, setAmount] = useState(initial.amount?.toString() ?? "");
  const rates = useRates();
  const t = TYPES[b.type];
  const set = (p: Partial<Booking>) => setB((x) => ({ ...x, ...p }));
  const currencies = [...new Set([homeCurrency, tripCurrency, "USD", b.currency ?? homeCurrency])];
  // Something priced before anyone was added stays yours until you say otherwise.
  const [shared, setShared] = useState({ paidBy: initial.paidBy ?? ME, split: initial.split ?? (initial.usd ? [ME] : [ME, ...people.map((p) => p.id)]) });
  const backwards = isDate(b.endDate) && b.endDate < b.date;

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (backwards) return;
        const n = Number(amount);
        const paid = amount !== "" && n > 0;
        const currency = b.currency ?? homeCurrency;
        // Keep the original exchange rate unless the price itself changed.
        const same = initial.usd != null && initial.amount === n && initial.currency === currency;
        onSave({
          ...b,
          title: b.title.trim(),
          ref: b.ref?.trim() || undefined,
          where: b.where?.trim() || undefined,
          note: b.note?.trim() || undefined,
          time: b.time || undefined,
          endTime: b.endTime || undefined,
          endDate: b.endDate || undefined,
          currency,
          amount: paid ? n : undefined,
          usd: paid ? (same ? initial.usd : toUSD(n, currency, rates)) : undefined,
          ...(people.length && paid ? shared : { paidBy: undefined, split: undefined }),
        });
      }}
    >
      {fromEmail && (
        <p className="rounded-xl bg-panel2 p-3 text-sm text-dim">
          Filled in from your email. Check it before saving
          {b.type === "flight" && ", especially the times"}.
          {!people.length && !!initial.amount && " The price is for the whole booking; change it if part of it isn't yours."}
          {fromEmail.replaces && " You've already added this one, so saving updates it."}
          {fromEmail.outside && <span className="font-semibold text-accent-ink"> The date is outside your trip.</span>}
        </p>
      )}
      <div className="flex flex-wrap gap-1.5">
        {(Object.keys(TYPES) as BookingType[]).map((k) => (
          <Chip key={k} on={b.type === k} onClick={() => set({ type: k })} className="!px-3">
            {TYPES[k].label}
          </Chip>
        ))}
      </div>
      <Labeled label="Name">
        <input data-autofocus required value={b.title} onChange={(e) => set({ title: e.target.value })} placeholder={t.title} className={inputClass} />
      </Labeled>
      <Labeled label="Confirmation number">
        <input value={b.ref ?? ""} onChange={(e) => set({ ref: e.target.value })} autoComplete="off" autoCapitalize="characters" spellCheck={false} className={inputClass} />
      </Labeled>
      <div className="grid grid-cols-2 gap-3">
        <Labeled label={t.start}>
          <input type="date" required value={b.date} onChange={(e) => set({ date: e.target.value })} className={inputClass} />
        </Labeled>
        <Labeled label="Time">
          <input type="time" value={b.time ?? ""} onChange={(e) => set({ time: e.target.value })} className={inputClass} />
        </Labeled>
        {t.end && (
          <>
            <Labeled label={t.end}>
              <input type="date" min={b.date} value={b.endDate ?? ""} onChange={(e) => set({ endDate: e.target.value })} className={inputClass} />
            </Labeled>
            <Labeled label="Time">
              <input type="time" value={b.endTime ?? ""} onChange={(e) => set({ endTime: e.target.value })} className={inputClass} />
            </Labeled>
          </>
        )}
      </div>
      {backwards && (
        <p className="text-sm font-medium text-accent-ink" role="alert">
          {t.end} can&apos;t be before {t.start.toLowerCase()}.
        </p>
      )}
      <Labeled label="Address">
        <input value={b.where ?? ""} onChange={(e) => set({ where: e.target.value })} className={inputClass} />
      </Labeled>
      <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-3">
        <Labeled label={people.length ? "Total price" : "Your share of the cost"}>
          <input type="number" inputMode="decimal" min="0" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} />
        </Labeled>
        <Labeled label="Currency">
          <select value={b.currency ?? homeCurrency} onChange={(e) => set({ currency: e.target.value })} className={inputClass}>
            {currencies.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Labeled>
      </div>
      {people.length > 0 && Number(amount) > 0 && <SplitFields people={people} value={shared} onChange={setShared} />}
      <Labeled label="Notes">
        <textarea rows={2} value={b.note ?? ""} onChange={(e) => set({ note: e.target.value })} placeholder="Seat, gate code, cancellation deadline…" className={`${inputClass} py-2.5`} />
      </Labeled>
      <div className="flex flex-wrap justify-between gap-2">
        {onDelete ? (
          <Button type="button" variant="ghost" onClick={onDelete} className="!text-accent-ink">
            <Trash2 size={16} aria-hidden /> Remove
          </Button>
        ) : onSkip ? (
          <Button type="button" variant="ghost" onClick={onSkip}>
            Skip this one
          </Button>
        ) : (
          <span />
        )}
        <Button type="submit">Save</Button>
      </div>
    </form>
  );
}

function PasteEmail({ j, homeCurrency, onRead }: { j: Journey; homeCurrency: string; onRead: (l: Booking[]) => void }) {
  const [text, setText] = useState("");
  const [none, setNone] = useState(false);

  const read = (raw: string) => {
    const found = readConfirmation(raw, { start: j.start, end: journeyEnd(j), currency: homeCurrency, tripCurrency: j.currency });
    if (!found.length) return setNone(true);
    // Pasting the same email again updates what's there instead of doubling it.
    const old = (d: Draft) => j.bookings.find((b) => b.ref && b.ref === d.ref && b.type === d.type && (d.type !== "flight" || b.title.split(" ").slice(0, 2).join() === d.title.split(" ").slice(0, 2).join()));
    onRead(found.map((d) => ({ currency: homeCurrency, ...old(d), ...d, usd: undefined, id: old(d)?.id ?? uid() })));
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        read(text);
      }}
    >
      <p className="text-sm text-dim">Open the email from your airline, hotel or rental company, select everything, copy it, and paste it here. It&apos;s read on this device and never sent anywhere.</p>
      <textarea
        data-autofocus
        aria-label="Confirmation email"
        value={text}
        onChange={(e) => (setText(e.target.value), setNone(false))}
        rows={9}
        placeholder="Paste the whole email"
        className={`${inputClass} mt-4 py-3 text-[15px] leading-relaxed`}
      />
      <p className="mt-2 min-h-5 text-sm font-medium text-accent-ink" role="alert">
        {none && "Couldn't find a booking in that. Try copying the part with the dates and confirmation number, or add it yourself."}
      </p>
      <Button type="submit" className="mt-2 w-full" disabled={!text.trim()}>
        Read it
      </Button>
    </form>
  );
}

function SearchLinks({ j, home }: { j: Journey; home: string }) {
  const from = HOME_AIRPORTS.find((a) => a.code === home) ?? HOME_AIRPORTS[0];
  const to = DESTINATIONS.find((d) => d.id === j.destId)?.airport ?? j.base.name;
  const end = journeyEnd(j);
  const place = encodeURIComponent(`${j.base.name}, ${j.country}`);
  const links = [
    ...(j.drive
      ? []
      : [{ label: "Flights", hint: `${from.code} to ${to} on Google Flights`, href: `https://www.google.com/travel/flights?q=${encodeURIComponent(`Flights from ${from.code} to ${to} on ${j.start} through ${end}`)}` }]),
    { label: "Hotels", hint: "Booking.com", href: `https://www.booking.com/searchresults.html?ss=${place}&checkin=${j.start}&checkout=${end}` },
    { label: "Homes", hint: "Airbnb", href: `https://www.airbnb.com/s/${place}/homes?checkin=${j.start}&checkout=${end}` },
    { label: "Trains and buses", hint: "Every route there, on Rome2Rio", href: `https://www.rome2rio.com/s/${encodeURIComponent(j.base.name)}` },
    { label: "Tours", hint: "GetYourGuide", href: `https://www.getyourguide.com/s/?q=${place}&date_from=${j.start}&date_to=${end}` },
  ];
  return (
    <section className="rounded-[24px] border border-edge bg-panel p-5 shadow-card sm:p-6">
      <h2 className="font-display text-2xl">Still to book?</h2>
      <p className="mt-1 text-sm text-dim">Each search opens with your dates filled in where the site allows it.</p>
      <ul className="mt-3 divide-y divide-edge">
        {links.map((l) => (
          <li key={l.label}>
            <a href={l.href} target="_blank" rel="noreferrer" className="group flex min-h-14 items-center justify-between gap-3">
              <span className="min-w-0">
                <span className="block font-semibold text-txt group-hover:underline">{l.label}</span>
                <span className="block truncate text-[13px] text-dim">{l.hint}</span>
              </span>
              <ExternalLink size={15} className="shrink-0 text-faint" aria-hidden />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
