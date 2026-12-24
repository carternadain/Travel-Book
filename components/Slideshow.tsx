"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ChevronLeft, ChevronRight, Pause, Play, X } from "lucide-react";
import { usePhotoURL } from "@/lib/photos";
import type { Memory } from "@/lib/store";
import { WikiImage } from "./WikiImage";

const HOLD = 4500;
type Frame = { m: Memory; photo?: string; first: boolean };

/** Your whole book, full screen, in the order you travelled. */
export function Slideshow({ memories, onClose }: { memories: Memory[]; onClose: () => void }) {
  const frames = useMemo<Frame[]>(
    () =>
      [...memories]
        .sort((a, b) => (a.dateFrom ?? "9999").localeCompare(b.dateFrom ?? "9999") || a.createdAt - b.createdAt)
        .flatMap((m): Frame[] => {
          const ids = m.coverId && m.photoIds.includes(m.coverId) ? [m.coverId, ...m.photoIds.filter((x) => x !== m.coverId)] : m.photoIds;
          return ids.length ? ids.map((photo, i) => ({ m, photo, first: i === 0 })) : [{ m, first: true }];
        }),
    // The book is open; it shouldn't reshuffle while it plays.
    [], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(true);
  const still = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const f = frames[i];
  const url = usePhotoURL(f.photo);
  usePhotoURL(frames[i + 1]?.photo); // have the next one ready
  const last = i === frames.length - 1;
  const go = (d: number) => setI((x) => Math.max(0, Math.min(frames.length - 1, x + d)));

  useEffect(() => {
    if (!playing) return;
    const t = setTimeout(() => (last ? setPlaying(false) : go(1)), HOLD);
    return () => clearTimeout(t);
  }, [i, playing, last]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
      before?.focus();
    };
  }, []);

  const toggle = () => {
    if (last && !playing) setI(0);
    setPlaying(!playing);
  };

  return (
    <motion.div
      ref={box}
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-label="Slideshow"
      className="fixed inset-0 z-[80] overflow-hidden bg-black text-white outline-none focus-visible:outline-none"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
        else if (e.key === "ArrowRight") go(1);
        else if (e.key === "ArrowLeft") go(-1);
        else if (e.key === " " && e.target === box.current) (e.preventDefault(), toggle());
        else if (e.key === "Tab") {
          const all = [...box.current!.querySelectorAll<HTMLElement>("button:not([disabled])")];
          const at = all.indexOf(document.activeElement as HTMLElement);
          e.preventDefault();
          all[(at + (e.shiftKey ? -1 : 1) + all.length) % all.length]?.focus();
        }
      }}
    >
      <AnimatePresence initial={false}>
        <motion.div key={i} className="absolute inset-0" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.9 }}>
          {f.photo ? (
            url && (
              <>
                {/* Blurred copy behind, so tall photos aren't cropped on wide screens. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt="" className="absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-2xl" />
                <motion.img
                  src={url}
                  alt={`${f.m.title}, photo`}
                  className="absolute inset-0 h-full w-full object-contain"
                  initial={{ scale: 1 }}
                  animate={{ scale: still ? 1 : 1.06 }}
                  transition={{ duration: 6, ease: "linear" }}
                />
              </>
            )
          ) : (
            <WikiImage title={f.m.wiki ?? f.m.title} photo={f.m.photo} alt={f.m.title} large className="!absolute inset-0 h-full w-full" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-black/40" />
        </motion.div>
      </AnimatePresence>

      <div className="absolute inset-x-0 top-0 h-1 bg-white/20">
        <div className="h-full bg-white transition-[width] duration-500" style={{ width: `${((i + 1) / frames.length) * 100}%` }} />
      </div>
      <button type="button" onClick={onClose} aria-label="Close" className="absolute right-4 top-[max(1rem,env(safe-area-inset-top))] grid h-11 w-11 place-items-center rounded-full bg-black/50 hover:bg-black/70">
        <X size={20} />
      </button>

      <div className="absolute inset-x-0 bottom-0 p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-10">
        <AnimatePresence mode="wait">
          <motion.div key={f.m.id} initial={{ opacity: 0, y: still ? 0 : 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }}>
            <p className="text-sm text-white/85">
              {f.m.country}
              {f.m.dateFrom ? ` · ${new Date(f.m.dateFrom + "T00:00").toLocaleDateString(undefined, { month: "long", year: "numeric" })}` : ""}
            </p>
            <h2 className="font-display mt-1 text-[clamp(40px,8vw,88px)] leading-[0.95] [overflow-wrap:anywhere]">{f.m.title}</h2>
          </motion.div>
        </AnimatePresence>
        {f.first && f.m.notes.trim() && <p className="mt-3 line-clamp-3 max-w-xl text-white/90">{f.m.notes}</p>}
        <div className="mt-5 flex items-center gap-2">
          <Control label="Previous" onClick={() => go(-1)} disabled={i === 0}>
            <ChevronLeft size={20} />
          </Control>
          <Control label={playing ? "Pause" : last ? "Play again" : "Play"} onClick={toggle}>
            {playing ? <Pause size={18} /> : <Play size={18} />}
          </Control>
          <Control label="Next" onClick={() => go(1)} disabled={last}>
            <ChevronRight size={20} />
          </Control>
          <span className="ml-2 text-sm tabular-nums text-white/85">
            {i + 1} of {frames.length}
          </span>
        </div>
      </div>
    </motion.div>
  );
}

function Control({ label, children, ...rest }: { label: string; onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button type="button" aria-label={label} className="grid h-11 w-11 place-items-center rounded-full bg-black/50 hover:bg-black/70 disabled:opacity-40" {...rest}>
      {children}
    </button>
  );
}
