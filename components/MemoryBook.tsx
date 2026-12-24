"use client";

import { Flag } from "./Flag";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft, ArrowRight, CalendarDays, Download, ImagePlus, Images, Play, Image as ImageIcon, Loader2, Plus, Rocket, Star, Trash2, Upload, X,
} from "lucide-react";
import { DESTINATIONS } from "@/lib/data";
import { addPhoto, deletePhoto, usePhotoURL } from "@/lib/photos";
import { actions, selectMemories, selectSettings, selectTrips, uid, useStore, type Memory } from "@/lib/store";
import { useRates } from "@/lib/live";
import { money } from "@/lib/format";
import { buildTrip, DEFAULT_INTERESTS, MONTHS_LONG, tripDates } from "@/lib/planner";
import { journeyFromTrip } from "@/lib/journey";
import { exportBackup, readBackup, restoreBackup } from "@/lib/backup";
import { useSyncStatus } from "@/lib/sync/status";
import { CitySearch } from "./CitySearch";
import { PhotoImport } from "./PhotoImport";
import { Poster } from "./Poster";
import { Sheet } from "./Sheet";
import { Slideshow } from "./Slideshow";
import { WikiImage } from "./WikiImage";
import { AnimatedNumber, Button, Chip, EASE, Eyebrow, rise, stagger } from "./ui";
import type { MapStop } from "./TripMap";

const WorldMap = dynamic(() => import("./WorldMap"), { ssr: false, loading: () => <div className="skeleton aspect-[1000/460] rounded-[28px]" /> });
const TripMap = dynamic(() => import("./TripMap"), { ssr: false, loading: () => <div className="skeleton h-full w-full" /> });

const TILTS = [-2.5, 1.8, -1.2, 2.4, -1.8, 1.2];

export function MemoryBook() {
  const memories = useStore(selectMemories);
  const trips = useStore(selectTrips);
  const [tab, setTab] = useState<"been" | "wish">("been");
  const [openId, setOpenId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [sheet, setSheet] = useState<"photos" | "poster" | null>(null);
  const [playing, setPlaying] = useState(false);
  const [map, setMap] = useState<"world" | "pins">("world");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const sync = useSyncStatus();
  const fileRef = useRef<HTMLInputElement>(null);

  const countries = new Set(memories.map((m) => m.countryCode)).size;
  const photos = memories.reduce((s, m) => s + m.photoIds.length, 0);
  const open = memories.find((m) => m.id === openId) ?? null;

  const stops = useMemo<MapStop[]>(
    () => memories.map((m) => ({ lat: m.lat, lng: m.lng, label: m.title, kind: "memory" as const, id: m.id })),
    [memories],
  );

  async function backUp() {
    setBusy(true);
    try {
      const n = await exportBackup();
      setMsg(`Backed up everything, including ${n} photo${n === 1 ? "" : "s"}. Keep the file somewhere safe.`);
    } catch {
      setMsg("The backup didn't finish. Nothing was changed; try again.");
    }
    setBusy(false);
  }

  async function restore(file: File) {
    let backup;
    try {
      backup = readBackup(await file.text());
    } catch {
      setMsg("That file isn't a Travel Book backup.");
      return;
    }
    const n = backup.memories!.length;
    if (!confirm(`Replace everything in this browser with this backup (${n} place${n === 1 ? "" : "s"}, ${backup.journeys?.length ?? 0} trips)?${sync.email || sync.mode ? " Your other synced devices will be replaced too." : ""}`)) return;
    setBusy(true);
    try {
      await restoreBackup(backup);
      setMsg("Restored.");
    } catch {
      setMsg("Couldn't restore that file. Your current book hasn't been changed.");
    }
    setBusy(false);
  }

  return (
    <div className="space-y-10">
      <header className="relative">
        <div className="aurora pointer-events-none absolute -inset-x-20 -top-24 h-72 -z-10" aria-hidden />
        <Eyebrow jp="思い出">Memory book</Eyebrow>
        <h1 className="font-display mt-2 text-[clamp(44px,8vw,84px)] leading-[0.92]">
          Everywhere <em className="text-accent-ink">you&apos;ve been.</em>
        </h1>
        <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-3">
          {[
            { k: "places", v: memories.length },
            { k: countries === 1 ? "country" : "countries", v: countries },
            { k: photos === 1 ? "photo" : "photos", v: photos },
          ].map((s) => (
            <div key={s.k} className="flex items-baseline gap-2">
              <dd className="font-display text-5xl leading-none">
                <AnimatedNumber value={s.v} format={(n) => String(Math.round(n))} />
              </dd>
              <dt className="text-sm text-dim">{s.k}</dt>
            </div>
          ))}
        </dl>
        <div className="mt-6 flex flex-wrap gap-2">
          <Button onClick={() => setSheet("photos")}>
            <Images size={16} aria-hidden /> Add photos
          </Button>
          <Button variant="soft" onClick={() => setAdding(true)}>
            <Plus size={16} aria-hidden /> Add a place
          </Button>
          {memories.length > 0 && (
            <>
              <Button variant="soft" onClick={() => setPlaying(true)}>
                <Play size={16} aria-hidden /> Play
              </Button>
              <Button variant="soft" onClick={() => setSheet("poster")}>
                <ImageIcon size={16} aria-hidden /> Make a poster
              </Button>
            </>
          )}
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button variant="ghost" onClick={backUp} disabled={busy}>
            {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Download size={16} aria-hidden />} Back up
          </Button>
          <Button variant="ghost" onClick={() => fileRef.current?.click()}>
            <Upload size={16} aria-hidden /> Restore
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) restore(f);
              e.target.value = "";
            }}
          />
        </div>
        <p className="mt-3 text-xs text-faint">
          {sync.email ? "Synced to your account." : sync.mode ? "Saved on this device and the ones you've paired." : "Saved on this device only."} A backup is one file with your trips, notes and photos.
        </p>
        <p className="mt-1 text-sm font-medium text-txt" role="status">
          {msg}
        </p>
      </header>

      <div className="inline-flex rounded-full bg-panel2 p-1" role="tablist" aria-label="Memory book sections">
        {(
          [
            ["been", `Been there · ${memories.length}`],
            ["wish", `Wishlist · ${trips.length}`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className="relative min-h-11 rounded-full px-5 text-sm font-semibold"
          >
            {tab === id && (
              <motion.span
                layoutId="mem-tab"
                className="absolute inset-0 rounded-full bg-panel shadow-card"
                transition={{ type: "spring", stiffness: 420, damping: 34 }}
              />
            )}
            <span className={`relative ${tab === id ? "text-txt" : "text-dim"}`}>{label}</span>
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        {tab === "been" ? (
          <motion.div
            key="been"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.35, ease: EASE }}
            className="space-y-10"
          >
            {memories.length > 0 && (
              <div>
                {map === "world" ? (
                  <WorldMap memories={memories} />
                ) : (
                  <div className="h-[300px] overflow-hidden rounded-[28px] border border-edge shadow-card sm:h-[440px]">
                    <TripMap stops={stops} route={false} onSelect={setOpenId} className="h-full w-full" />
                  </div>
                )}
                <div className="mt-3 flex gap-1.5" role="group" aria-label="Map style">
                  <Chip on={map === "world"} onClick={() => setMap("world")}>
                    Countries
                  </Chip>
                  <Chip on={map === "pins"} onClick={() => setMap("pins")}>
                    Pins
                  </Chip>
                </div>
              </div>
            )}

            {memories.length === 0 ? (
              <div className="rounded-[28px] border border-dashed border-edge2 p-10 text-center">
                <p className="font-display text-3xl">Your first page is blank.</p>
                <p className="mt-2 text-dim">Add a place you&apos;ve been, then drop in your favourite photos.</p>
                <Button className="mt-5" onClick={() => setAdding(true)}>
                  <Plus size={16} aria-hidden /> Add a place
                </Button>
              </div>
            ) : (
              <motion.ul
                variants={stagger}
                initial="hidden"
                animate="show"
                className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4"
              >
                {memories.map((m, i) => (
                  <motion.li key={m.id} variants={rise}>
                    <Polaroid m={m} tilt={TILTS[i % TILTS.length]} onOpen={() => setOpenId(m.id)} />
                  </motion.li>
                ))}
                <motion.li variants={rise}>
                  <button
                    type="button"
                    onClick={() => setAdding(true)}
                    className="grid aspect-[4/5] w-full place-items-center rounded-[6px] border-2 border-dashed border-edge2 text-dim transition-colors hover:border-accent hover:text-accent-ink"
                  >
                    <span className="flex flex-col items-center gap-2 text-sm font-semibold">
                      <Plus size={24} aria-hidden /> Add a place
                    </span>
                  </button>
                </motion.li>
              </motion.ul>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="wish"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.35, ease: EASE }}
          >
            <Wishlist />
          </motion.div>
        )}
      </AnimatePresence>

      <Portal>
        <AnimatePresence>
          {open && <MemorySheet key={open.id} m={open} onClose={() => setOpenId(null)} />}
        </AnimatePresence>
        <AnimatePresence>{playing && <Slideshow memories={memories} onClose={() => setPlaying(false)} />}</AnimatePresence>
      </Portal>
      <Sheet open={sheet === "photos"} title="Add photos" onClose={() => setSheet(null)}>
        <PhotoImport
          memories={memories}
          onDone={(n, places) => {
            setSheet(null);
            setTab("been");
            setMsg(`Added ${n} photo${n === 1 ? "" : "s"} to ${places} place${places === 1 ? "" : "s"}.`);
          }}
        />
      </Sheet>
      <Sheet open={sheet === "poster"} title="Your travel poster" onClose={() => setSheet(null)}>
        <Poster memories={memories} />
      </Sheet>
      <Sheet open={adding} title="Add a place you've been" onClose={() => setAdding(false)}>
        <AddPlace
          onAdded={(id) => {
            setAdding(false);
            setTab("been");
            setTimeout(() => setOpenId(id), 250);
          }}
        />
      </Sheet>
    </div>
  );
}

function Portal({ children }: { children: React.ReactNode }) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  return mounted ? createPortal(children, document.body) : null;
}

function Polaroid({ m, tilt, onOpen }: { m: Memory; tilt: number; onOpen: () => void }) {
  const cover = usePhotoURL(m.coverId ?? m.photoIds[0]);
  return (
    <motion.button
      type="button"
      layoutId={`mem-${m.id}`}
      onClick={onOpen}
      style={{ rotate: tilt }}
      whileHover={{ rotate: 0, y: -8, scale: 1.03 }}
      whileTap={{ scale: 0.97 }}
      transition={{ type: "spring", stiffness: 300, damping: 22 }}
      className="block w-full rounded-[6px] bg-white p-2.5 pb-3 text-left shadow-lift"
    >
      <div className="relative aspect-square overflow-hidden rounded-[2px] bg-neutral-200">
        {cover ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} alt={m.title} className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <WikiImage title={m.wiki ?? m.title} photo={m.photo} alt={m.title} className="h-full w-full" imgClassName="sepia-[.15]" />
        )}
        {m.photoIds.length > 0 && (
          <span className="absolute bottom-1.5 right-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white tabular-nums">
            {m.photoIds.length} photo{m.photoIds.length > 1 ? "s" : ""}
          </span>
        )}
      </div>
      <p className="font-display mt-2.5 truncate text-[22px] leading-none text-neutral-900">{m.title}</p>
      <p className="mt-1 truncate text-[11px] text-neutral-600">
        <Flag cc={m.countryCode} /> {m.country}
        {m.dateFrom ? ` · ${new Date(m.dateFrom + "T00:00").toLocaleDateString(undefined, { month: "short", year: "numeric" })}` : ""}
      </p>
    </motion.button>
  );
}

function MemorySheet({ m, onClose }: { m: Memory; onClose: () => void }) {
  const [draft, setDraftState] = useState(m);
  // Edits are saved a moment after you stop, and right away if you close first.
  const latest = useRef(m);
  const dirty = useRef(false);
  const deleted = useRef(false);
  const closed = useRef(false);
  const save = () => {
    if (dirty.current && !deleted.current) actions.upsertMemory(latest.current);
    dirty.current = false;
  };
  const setDraft = (next: Memory | ((d: Memory) => Memory)) => {
    latest.current = typeof next === "function" ? next(latest.current) : next;
    dirty.current = true;
    if (closed.current) save();
    else setDraftState(latest.current);
  };
  const [failed, setFailed] = useState(0);
  const [busy, setBusy] = useState(0);
  const [viewer, setViewer] = useState<number | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const cover = usePhotoURL(draft.coverId ?? draft.photoIds[0]);

  useEffect(() => {
    const t = setTimeout(save, 300);
    return () => clearTimeout(t);
  }, [draft]);
  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
      save();
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && viewer === null && onClose();
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [onClose, viewer]);

  async function onFiles(files: FileList | null) {
    if (!files?.length) return;
    const list = Array.from(files).filter((f) => f.type.startsWith("image/") || /\.(heic|heif)$/i.test(f.name));
    setBusy(list.length);
    setFailed(0);
    for (const f of list) {
      try {
        const id = await addPhoto(f);
        if (deleted.current) return void deletePhoto(id);
        setDraft((d) => ({ ...d, photoIds: [...d.photoIds, id] }));
      } catch {
        setFailed((n) => n + 1);
      }
      setBusy((b) => b - 1);
    }
  }

  async function removePhoto(id: string) {
    await deletePhoto(id);
    setDraft((d) => ({
      ...d,
      photoIds: d.photoIds.filter((p) => p !== id),
      coverId: d.coverId === id ? undefined : d.coverId,
    }));
  }

  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center sm:p-6">
      <motion.div
        className="absolute inset-0 bg-black/60 backdrop-blur-sm"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      />
      <motion.div
        layoutId={`mem-${m.id}`}
        role="dialog"
        aria-modal="true"
        aria-label={draft.title}
        className="relative flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-t-[28px] bg-panel shadow-lift sm:rounded-[28px]"
        transition={{ type: "spring", stiffness: 260, damping: 30 }}
      >
        <div className="relative h-56 shrink-0 sm:h-72">
          {cover ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cover} alt="" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <WikiImage title={draft.wiki ?? draft.title} photo={draft.photo} alt="" large className="absolute inset-0 h-full w-full" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-black/30" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="absolute right-3 top-3 grid h-11 w-11 place-items-center rounded-full bg-black/40 text-white backdrop-blur transition-colors hover:bg-black/60"
          >
            <X size={20} />
          </button>
          <div className="absolute inset-x-0 bottom-0 p-5 text-white">
            <p className="text-sm text-white/85">
              <Flag cc={draft.countryCode} /> {draft.country}
            </p>
            <input
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              aria-label="Place name"
              className="font-display mt-1 w-full bg-transparent text-5xl leading-none text-white outline-none placeholder:text-white/50 focus-visible:outline-none"
            />
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-6 overflow-y-auto overscroll-contain p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:p-6">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2 text-sm">
              <CalendarDays size={16} className="text-faint" aria-hidden />
              <input
                type="date"
                value={draft.dateFrom ?? ""}
                onChange={(e) => setDraft({ ...draft, dateFrom: e.target.value || undefined })}
                aria-label="From"
                className="min-h-10 rounded-lg border border-edge bg-panel2 px-2 text-txt"
              />
              <span className="text-faint">–</span>
              <input
                type="date"
                value={draft.dateTo ?? ""}
                onChange={(e) => setDraft({ ...draft, dateTo: e.target.value || undefined })}
                aria-label="To"
                className="min-h-10 rounded-lg border border-edge bg-panel2 px-2 text-txt"
              />
            </div>
            <div className="flex items-center" role="radiogroup" aria-label="Rating">
              {[1, 2, 3, 4, 5].map((n) => (
                <motion.button
                  key={n}
                  type="button"
                  role="radio"
                  aria-checked={draft.rating === n}
                  aria-label={`${n} star${n > 1 ? "s" : ""}`}
                  whileTap={{ scale: 1.4, rotate: 15 }}
                  onClick={() => setDraft({ ...draft, rating: draft.rating === n ? 0 : n })}
                  className="grid h-10 w-9 place-items-center"
                >
                  <Star size={22} className={n <= draft.rating ? "fill-gold text-gold" : "text-edge2"} />
                </motion.button>
              ))}
            </div>
          </div>

          <label className="block">
            <span className="text-xs font-semibold uppercase tracking-[0.14em] text-faint">Notes</span>
            <textarea
              value={draft.notes}
              onChange={(e) => setDraft({ ...draft, notes: e.target.value })}
              rows={4}
              placeholder="Best meal, funniest moment, the thing you'd tell a friend…"
              className="mt-2 w-full resize-y rounded-2xl border border-edge bg-panel2 p-3 text-[15px] leading-relaxed text-txt placeholder:text-faint"
            />
          </label>

          <div>
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-[0.14em] text-faint">
                Photos · {draft.photoIds.length}
              </span>
              <Button variant="soft" onClick={() => inputRef.current?.click()} className="!min-h-10">
                {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <ImagePlus size={16} aria-hidden />}
                {busy ? `Adding ${busy}…` : "Add photos"}
              </Button>
              <input
                ref={inputRef}
                type="file"
                accept="image/*,.heic,.heif"
                multiple
                className="hidden"
                onChange={(e) => {
                  onFiles(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>
            {failed > 0 && (
              <p className="mt-2 text-sm font-medium text-accent-ink" role="alert">
                {failed === 1 ? "One photo" : `${failed} photos`} couldn&apos;t be opened, so {failed === 1 ? "it wasn't" : "they weren't"} added.
              </p>
            )}
            {draft.photoIds.length === 0 ? (
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="mt-3 grid h-32 w-full place-items-center rounded-2xl border-2 border-dashed border-edge2 text-sm font-medium text-dim transition-colors hover:border-accent hover:text-accent-ink"
              >
                <span className="flex flex-col items-center gap-1.5">
                  <ImagePlus size={22} aria-hidden /> Drop in your favourite shots
                </span>
              </button>
            ) : (
              <motion.ul layout className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
                <AnimatePresence>
                  {draft.photoIds.map((id, i) => (
                    <motion.li
                      key={id}
                      layout
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.6 }}
                      transition={{ type: "spring", stiffness: 400, damping: 28 }}
                    >
                      <Thumb
                        id={id}
                        isCover={(draft.coverId ?? draft.photoIds[0]) === id}
                        onOpen={() => setViewer(i)}
                        onCover={() => setDraft({ ...draft, coverId: id })}
                        onDelete={() => removePhoto(id)}
                      />
                    </motion.li>
                  ))}
                </AnimatePresence>
              </motion.ul>
            )}
          </div>

          <div className="flex justify-between border-t border-edge pt-4">
            <Button
              variant="ghost"
              onClick={async () => {
                if (!confirm(`Delete ${draft.title} and its photos?`)) return;
                deleted.current = true;
                await Promise.all(latest.current.photoIds.map(deletePhoto));
                actions.deleteMemory(draft.id);
                onClose();
              }}
              className="!text-accent-ink"
            >
              <Trash2 size={16} aria-hidden /> Delete
            </Button>
            <Button onClick={onClose}>Done</Button>
          </div>
        </div>
      </motion.div>

      <AnimatePresence>
        {viewer !== null && (
          <Lightbox ids={draft.photoIds} index={viewer} onIndex={setViewer} onClose={() => setViewer(null)} />
        )}
      </AnimatePresence>
    </div>
  );
}

function Thumb({
  id,
  isCover,
  onOpen,
  onCover,
  onDelete,
}: {
  id: string;
  isCover: boolean;
  onOpen: () => void;
  onCover: () => void;
  onDelete: () => void;
}) {
  const url = usePhotoURL(id);
  return (
    <div className="group relative aspect-square overflow-hidden rounded-xl bg-panel2">
      {url && (
        <button type="button" onClick={onOpen} className="absolute inset-0" aria-label="View photo">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={url} alt="" className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" />
        </button>
      )}
      {isCover ? (
        <span className="pointer-events-none absolute left-1.5 top-1.5 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-semibold text-white">
          Cover
        </span>
      ) : (
        <button
          type="button"
          onClick={onCover}
          className="absolute left-1 top-1 min-h-8 rounded-full bg-black/60 px-2 text-[10px] font-semibold text-white opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
        >
          Set cover
        </button>
      )}
      <button
        type="button"
        onClick={onDelete}
        aria-label="Delete photo"
        className="absolute right-1 top-1 grid h-8 w-8 place-items-center rounded-full bg-black/60 text-white opacity-100 transition-opacity sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100"
      >
        <X size={14} />
      </button>
    </div>
  );
}

function Lightbox({
  ids,
  index,
  onIndex,
  onClose,
}: {
  ids: string[];
  index: number;
  onIndex: (i: number) => void;
  onClose: () => void;
}) {
  const url = usePhotoURL(ids[index]);
  const [dir, setDir] = useState(0);
  const go = (d: number) => {
    const n = index + d;
    if (n < 0 || n >= ids.length) return;
    setDir(d);
    onIndex(n);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <motion.div
      className="fixed inset-0 z-[80] grid place-items-center bg-black/95"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      role="dialog"
      aria-modal="true"
      aria-label={`Photo ${index + 1} of ${ids.length}`}
    >
      <AnimatePresence custom={dir} mode="popLayout" initial={false}>
        {url && (
          // eslint-disable-next-line @next/next/no-img-element
          <motion.img
            key={ids[index]}
            src={url}
            alt=""
            custom={dir}
            initial={{ opacity: 0, x: dir * 120, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: dir * -120, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 300, damping: 32 }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.6}
            onDragEnd={(_, info) => {
              if (info.offset.x < -80) go(1);
              else if (info.offset.x > 80) go(-1);
            }}
            className="max-h-[86dvh] max-w-[94vw] touch-pan-y select-none rounded-lg object-contain"
          />
        )}
      </AnimatePresence>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20"
      >
        <X size={20} />
      </button>
      {index > 0 && (
        <button
          type="button"
          onClick={() => go(-1)}
          aria-label="Previous photo"
          className="absolute left-3 top-1/2 hidden h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 sm:grid"
        >
          <ArrowLeft size={20} />
        </button>
      )}
      {index < ids.length - 1 && (
        <button
          type="button"
          onClick={() => go(1)}
          aria-label="Next photo"
          className="absolute right-3 top-1/2 hidden h-12 w-12 -translate-y-1/2 place-items-center rounded-full bg-white/10 text-white hover:bg-white/20 sm:grid"
        >
          <ArrowRight size={20} />
        </button>
      )}
      <p className="absolute bottom-6 text-sm text-white/70 tabular-nums">
        {index + 1} / {ids.length}
      </p>
    </motion.div>
  );
}

function AddPlace({ onAdded }: { onAdded: (id: string) => void }) {
  return (
    <CitySearch
      onPick={(c) => {
        const id = uid();
        actions.upsertMemory({
          id,
          title: c.name,
          country: c.country,
          countryCode: c.countryCode,
          lat: c.lat,
          lng: c.lng,
          wiki: c.name,
          notes: "",
          rating: 0,
          photoIds: [],
          createdAt: Date.now(),
        });
        onAdded(id);
      }}
    />
  );
}

/** Saved ideas, each one tap away from becoming a real trip. */
export function Wishlist() {
  const router = useRouter();
  const trips = useStore(selectTrips);
  const settings = useStore(selectSettings);
  const rates = useRates();
  if (!trips.length)
    return (
      <div className="rounded-[28px] border border-dashed border-edge2 p-10 text-center">
        <p className="font-display text-3xl">No saved trips yet.</p>
        <p className="mt-2 text-dim">Plan something, then tap the heart to keep it here.</p>
        <Link
          href="/plan?surprise=1"
          className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-accent px-5 text-sm font-semibold text-on-accent"
        >
          Surprise me with a trip
        </Link>
      </div>
    );
  return (
    <motion.ul variants={stagger} initial="hidden" animate="show" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      <AnimatePresence>
        {trips.map((t) => {
          const d = DESTINATIONS.find((x) => x.id === t.destId);
          if (!d) return null;
          const hero = d.places[0];
          const start = new Date(tripDates(t.month, t.days).start + "T00:00");
          const daysAway = Math.max(0, Math.ceil((start.getTime() - Date.now()) / 86400000));
          const monthsAway = Math.max(1, Math.floor(daysAway / 30.4));
          return (
            <motion.li key={t.id} variants={rise} exit={{ opacity: 0, scale: 0.9 }} layout className="group relative">
              <Link
                href={`/plan?dest=${t.destId}&days=${t.days}&month=${t.month}&seed=${t.seed}`}
                className="relative block aspect-[4/3] overflow-hidden rounded-[22px] shadow-card transition-shadow hover:shadow-lift"
              >
                <WikiImage title={hero.wiki} photo={hero.photo} alt={d.name} className="h-full w-full transition-transform duration-1000 group-hover:scale-105" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/85 to-transparent" />
                <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                  <p className="text-xs text-white/80">
                    <Flag cc={d.countryCode} /> {MONTHS_LONG[t.month - 1]} · {t.days} days
                  </p>
                  <p className="font-display text-3xl leading-none">{d.name}</p>
                  <p className="mt-1 text-sm font-semibold tabular-nums">~{money(t.totalUSD, settings.currency, rates)}</p>
                  <p className="mt-2 flex flex-wrap gap-1.5 text-[11px] font-semibold tabular-nums">
                    <span className="rounded-full bg-white/20 px-2 py-0.5 backdrop-blur">{daysAway} days away</span>
                    <span className="rounded-full bg-white/20 px-2 py-0.5 backdrop-blur">
                      Save {money(t.totalUSD / monthsAway, settings.currency, rates)}/mo
                    </span>
                  </p>
                </div>
              </Link>
              <Button
                variant="soft"
                className="mt-2 w-full"
                onClick={() => {
                  const j = journeyFromTrip(
                    buildTrip({ dest: d, days: t.days, style: t.style, month: t.month, interests: DEFAULT_INTERESTS, home: settings.home, seed: t.seed, rates }),
                  );
                  actions.addJourney(j);
                  actions.deleteTrip(t.id);
                  router.push(`/trips?id=${j.id}`);
                }}
              >
                <Rocket size={16} aria-hidden /> Make it a trip
              </Button>
              <button
                type="button"
                onClick={() => actions.deleteTrip(t.id)}
                aria-label={`Remove ${d.name} from wishlist`}
                className="absolute right-3 top-3 grid h-10 w-10 place-items-center rounded-full bg-black/40 text-white backdrop-blur transition-colors hover:bg-black/60"
              >
                <Trash2 size={16} />
              </button>
            </motion.li>
          );
        })}
      </AnimatePresence>
    </motion.ul>
  );
}
