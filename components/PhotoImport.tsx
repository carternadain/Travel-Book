"use client";

import { useEffect, useRef, useState } from "react";
import { Images, MapPin } from "lucide-react";
import { fmtRange } from "@/lib/dates";
import { readExif, type Taken } from "@/lib/exif";
import { placeName } from "@/lib/geocode";
import { photoId, preparePhoto, storePhoto } from "@/lib/photos";
import { sortPhotos } from "@/lib/sortPhotos";
import { actions, uid, type Memory } from "@/lib/store";
import { CitySearch } from "./CitySearch";
import { inputClass } from "./Sheet";
import { Button } from "./ui";

type Ready = Taken & { id: string; jpeg: Blob; url: string };
type Spot = { title: string; country: string; countryCode: string; lat: number; lng: number };
type Pile = { key: string; memoryId?: string; spot?: Spot; from?: string; to?: string; items: Ready[]; skip?: boolean };

/** Pick a camera roll; get it back sorted into places to check before saving. */
export function PhotoImport({ memories, onDone }: { memories: Memory[]; onDone: (photos: number, places: number) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<{ text: string; done: number; of: number } | null>(null);
  const [piles, setPiles] = useState<Pile[] | null>(null);
  const [note, setNote] = useState("");
  const alive = useRef(true);
  const urls = useRef<string[]>([]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      urls.current.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  async function read(files: File[]) {
    setNote("");
    const have = new Set(memories.flatMap((m) => m.photoIds));
    const ready: Ready[] = [];
    let [again, broken] = [0, 0];
    for (const [i, f] of files.entries()) {
      if (!alive.current) return;
      setStep({ text: "Reading photos", done: i, of: files.length });
      try {
        const id = await photoId(f);
        if (have.has(id)) {
          again++;
          continue;
        }
        const taken = readExif(await f.arrayBuffer());
        const jpeg = await preparePhoto(f);
        if (!alive.current) return;
        have.add(id);
        const url = URL.createObjectURL(jpeg);
        urls.current.push(url);
        ready.push({ ...taken, id, jpeg, url });
      } catch {
        broken++;
      }
    }
    setNote(
      [again && `${again} already in your book, so skipped.`, broken && `${broken} couldn't be opened, so skipped.`].filter(Boolean).join(" "),
    );
    if (!ready.length) return setStep(null);

    const sorted = sortPhotos(ready, memories);
    const out: Pile[] = [];
    for (const [i, p] of sorted.piles.entries()) {
      const pile: Pile = { key: String(i), memoryId: p.memoryId, from: p.from, to: p.to, items: p.items.map((k) => ready[k]) };
      if (!p.memoryId) {
        setStep({ text: "Finding place names", done: i, of: sorted.piles.length });
        const n = await placeName(p.lat, p.lng);
        if (!alive.current) return;
        if (n.found) pile.spot = { title: n.title, country: n.country, countryCode: n.countryCode, lat: p.lat, lng: p.lng };
      }
      out.push(pile);
    }
    if (sorted.loose.length) out.push({ key: "loose", items: sorted.loose.map((k) => ready[k]) });
    setPiles(out);
    setStep(null);
  }

  const set = (key: string, change: Partial<Pile>) => setPiles((l) => l!.map((p) => (p.key === key ? { ...p, ...change } : p)));
  const going = piles?.filter((p) => !p.skip && (p.memoryId || p.spot)) ?? [];
  const count = going.reduce((n, p) => n + p.items.length, 0);

  async function save() {
    let saved = 0;
    try {
      for (const p of going) {
        for (const x of p.items) {
          setStep({ text: "Saving", done: saved, of: count });
          await storePhoto(x.id, x.jpeg);
          saved++;
        }
        const ids = p.items.map((x) => x.id);
        const old = p.memoryId ? actions.snapshot().memories.find((m) => m.id === p.memoryId) : undefined;
        if (old)
          actions.upsertMemory({
            ...old,
            dateFrom: old.dateFrom ?? p.from,
            dateTo: old.dateFrom ? old.dateTo : (old.dateTo ?? p.to),
            photoIds: [...old.photoIds, ...ids],
          });
        else if (p.spot)
          actions.upsertMemory({ id: uid(), ...p.spot, title: p.spot.title.trim() || "Somewhere", wiki: p.spot.title, dateFrom: p.from, dateTo: p.to, notes: "", rating: 0, photoIds: ids, createdAt: Date.now() });
        // Saved piles leave the list, so trying again after a full disk doesn't repeat them.
        setPiles((l) => l!.filter((y) => y.key !== p.key));
      }
      onDone(count, going.length);
    } catch {
      setStep(null);
      setNote("This device ran out of room partway. What's listed here still isn't saved.");
    }
  }

  if (step)
    return (
      <div className="py-10 text-center" role="status">
        <p className="font-display text-2xl">{step.text}</p>
        <p className="mt-1 text-sm tabular-nums text-dim">
          {step.done + 1} of {step.of}
        </p>
        <div className="mx-auto mt-5 h-2 max-w-xs overflow-hidden rounded-full bg-panel2">
          <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${((step.done + 1) / step.of) * 100}%` }} />
        </div>
      </div>
    );

  if (!piles)
    return (
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const l = pictures(e.dataTransfer.files);
          if (l.length) read(l);
        }}
      >
        <button
          type="button"
          data-autofocus
          onClick={() => input.current?.click()}
          className="grid h-44 w-full place-items-center rounded-2xl border-2 border-dashed border-edge2 text-dim transition-colors hover:border-accent hover:text-accent-ink"
        >
          <span className="flex flex-col items-center gap-2 font-semibold">
            <Images size={28} aria-hidden /> Choose photos
          </span>
        </button>
        <input
          ref={input}
          type="file"
          multiple
          accept="image/*,.heic,.heif"
          className="hidden"
          onChange={(e) => {
            const l = pictures(e.target.files);
            e.target.value = "";
            if (l.length) read(l);
          }}
        />
        <p className="mt-2 text-sm font-medium text-accent-ink" role="alert">
          {note}
        </p>
        <p className="mt-3 text-sm text-dim">Pick as many as you like, from any trip. They&apos;re sorted into places by where and when each one was taken, and you check it before anything is saved.</p>
        <p className="mt-3 text-xs text-dim">
          Photos stay on your devices. To find a place&apos;s name, its rough position (to about 1 km) is looked up on OpenStreetMap. Android phones often remove the location when sharing photos with a website; those you place yourself.
        </p>
      </div>
    );

  return (
    <div>
      {note && <p className="mb-3 rounded-xl bg-panel2 p-3 text-sm text-dim">{note}</p>}
      <ul className="space-y-4">
        {piles.map((p) => (
          <PileCard key={p.key} p={p} memories={memories} onChange={(c) => set(p.key, c)} />
        ))}
      </ul>
      <Button className="mt-5 w-full" disabled={!count} onClick={save}>
        {count ? `Save ${count} photo${count === 1 ? "" : "s"}` : "Nothing to save yet"}
      </Button>
      <p className="mt-3 text-xs text-dim">Place names © OpenStreetMap contributors</p>
    </div>
  );
}

const pictures = (l: FileList | null) => Array.from(l ?? []).filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name));

function PileCard({ p, memories, onChange }: { p: Pile; memories: Memory[]; onChange: (c: Partial<Pile>) => void }) {
  const [searching, setSearching] = useState(false);
  const placed = !!(p.memoryId || p.spot);
  const value = p.skip ? "skip" : searching ? "search" : (p.memoryId ?? (p.spot ? "new" : ""));
  return (
    <li className="rounded-2xl border border-edge p-3">
      <div className="flex gap-1.5 overflow-hidden" aria-hidden>
        {p.items.slice(0, 5).map((x, i) => (
          <span key={x.id} className="relative aspect-square min-w-0 max-w-20 flex-1 overflow-hidden rounded-lg bg-panel2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={x.url} alt="" className={`h-full w-full object-cover ${p.skip ? "opacity-40 grayscale" : ""}`} />
            {i === 4 && p.items.length > 5 && <span className="absolute inset-0 grid place-items-center bg-black/55 text-sm font-semibold text-white">+{p.items.length - 5}</span>}
          </span>
        ))}
      </div>
      <p className="mt-2 text-[13px] tabular-nums text-dim">
        {p.items.length} photo{p.items.length === 1 ? "" : "s"}
        {p.from ? `, ${fmtRange(p.from, p.to ?? p.from)}` : ""}
      </p>
      {!placed && !p.skip && (
        <p className="mt-1 flex items-start gap-1.5 text-sm font-medium text-accent-ink">
          <MapPin size={15} className="mt-0.5 shrink-0" aria-hidden /> No place found in {p.items.length === 1 ? "this photo" : "these"}. Choose one, or they won&apos;t be added.
        </p>
      )}
      <select
        aria-label="Where these go"
        value={value}
        onChange={(e) => {
          const v = e.target.value;
          setSearching(v === "search");
          if (v === "skip") onChange({ skip: true });
          else if (v === "new") onChange({ skip: false, memoryId: undefined });
          else if (v && v !== "search") onChange({ skip: false, memoryId: v });
          else onChange({ skip: false });
        }}
        className={`${inputClass} mt-2`}
      >
        {!placed && <option value="">Choose a place</option>}
        {p.spot && <option value="new">New page: {p.spot.title || "Somewhere"}</option>}
        {memories.map((m) => (
          <option key={m.id} value={m.id}>
            Add to {m.title}
            {m.dateFrom ? ` (${m.dateFrom.slice(0, 4)})` : ""}
          </option>
        ))}
        <option value="search">Somewhere else…</option>
        <option value="skip">Don&apos;t add these</option>
      </select>
      {searching && (
        <div className="mt-2">
          <CitySearch
            onPick={(c) => {
              onChange({ skip: false, memoryId: undefined, spot: { title: c.name, country: c.country, countryCode: c.countryCode, lat: c.lat, lng: c.lng } });
              setSearching(false);
            }}
          />
        </div>
      )}
      {value === "new" && p.spot && (
        <input aria-label="Name of this page" value={p.spot.title} maxLength={80} onChange={(e) => onChange({ spot: { ...p.spot!, title: e.target.value } })} className={`${inputClass} mt-2`} />
      )}
    </li>
  );
}
