"use client";

import { useMemo, useState } from "react";
import { ExternalLink, Plus, Trash2 } from "lucide-react";
import { stateDeptURL } from "@/lib/countries";
import { addDays, diffDays, fmtDay, today } from "@/lib/dates";
import { tasksDue, tasksFor, type Journey, type Task } from "@/lib/journey";
import { useClimate } from "@/lib/live";
import { packingFor } from "@/lib/packing";
import { uid } from "@/lib/store";
import { inputClass } from "../Sheet";
import { Button } from "../ui";
import { DoneBox } from "./DayPlanner";
import type { Update } from "./JourneyView";

// Home airports are nearly all in the US; the advice assumes a US passport.
export const HOME_COUNTRY = "US";

const flip = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

export function Prep({ j, update }: { j: Journey; update: Update }) {
  const tasks = tasksFor(j, HOME_COUNTRY);
  const due = new Set(tasksDue(tasks, j).map((t) => t.id));
  const now = today();
  const climate = useClimate(j.base.lat, j.base.lng, Number(j.start.slice(5, 7)));
  const packing = useMemo(
    () =>
      packingFor(
        {
          id: j.destId,
          country: j.country,
          countryCode: j.countryCode,
          currency: j.currency,
          drive: j.drive,
          stops: j.days.flatMap((d) => d.stops).map((s) => ({ name: `${s.title} ${s.wiki ?? ""}`, tags: s.tags ?? [] })),
        },
        climate,
      ),
    [j, climate],
  );
  const allPacking = [...packing, ...j.packing.map((p) => ({ ...p, own: true, why: undefined }))];
  const packed = allPacking.filter((p) => j.packed.includes(p.id)).length;

  const when = (t: Task) => {
    if (t.own) return "";
    const by = addDays(j.start, -t.before);
    return due.has(t.id) ? "Do this now" : diffDays(now, by) > 0 ? `By ${fmtDay(by, { month: "short", day: "numeric" })}` : "";
  };

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2 lg:items-start">
      <section className="rounded-[24px] border border-edge bg-panel p-5 shadow-card sm:p-6">
        <Head title="Before you go" done={tasks.filter((t) => t.done).length} total={tasks.length} />
        <ul className="mt-2">
          {tasks.map((t) => {
            const href = t.id === "visa" ? stateDeptURL(j.countryCode, j.country) : t.href;
            return (
              <Row
                key={t.id}
                label={t.label}
                why={t.auto ? "In your bookings" : t.why}
                done={t.done}
                onToggle={() => !t.auto && update((x) => ({ ...x, tasksDone: flip(x.tasksDone, t.id) }))}
                onDelete={t.own ? () => update((x) => ({ ...x, tasks: x.tasks.filter((y) => y.id !== t.id) })) : undefined}
              >
                {!t.done && when(t) && (
                  <span className={`shrink-0 text-xs font-semibold tabular-nums ${due.has(t.id) ? "text-accent-ink" : "text-faint"}`}>{when(t)}</span>
                )}
                {href && !t.done && (
                  <a href={href} target="_blank" rel="noreferrer" aria-label={`${t.label}: open the official page`} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-accent-ink hover:bg-panel2">
                    <ExternalLink size={15} />
                  </a>
                )}
              </Row>
            );
          })}
        </ul>
        <AddLine label="Add your own to-do" onAdd={(label) => update((x) => ({ ...x, tasks: [...x.tasks, { id: uid(), label }] }))} />
      </section>

      <section className="rounded-[24px] border border-edge bg-panel p-5 shadow-card sm:p-6">
        <Head title="Packing" done={packed} total={allPacking.length} />
        <p className="mt-1 text-sm text-dim">Based on your stops and last year&apos;s weather for the month.</p>
        <ul className="mt-2">
          {allPacking.map((p) => (
            <Row
              key={p.id}
              label={p.label}
              why={p.why}
              done={j.packed.includes(p.id)}
              onToggle={() => update((x) => ({ ...x, packed: flip(x.packed, p.id) }))}
              onDelete={"own" in p ? () => update((x) => ({ ...x, packing: x.packing.filter((y) => y.id !== p.id) })) : undefined}
            />
          ))}
        </ul>
        <AddLine label="Add something to pack" onAdd={(label) => update((x) => ({ ...x, packing: [...x.packing, { id: uid(), label }] }))} />
      </section>
    </div>
  );
}

function Head({ title, done, total }: { title: string; done: number; total: number }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <h2 className="font-display text-2xl">{title}</h2>
      <p className="text-sm tabular-nums text-dim">
        {done} of {total}
      </p>
    </div>
  );
}

function Row({
  label,
  why,
  done,
  onToggle,
  onDelete,
  children,
}: {
  label: string;
  why?: string;
  done: boolean;
  onToggle: () => void;
  onDelete?: () => void;
  children?: React.ReactNode;
}) {
  return (
    <li className="flex min-h-12 items-center gap-2">
      <DoneBox done={done} label={label} onToggle={onToggle} />
      <span className="min-w-0 flex-1 py-1.5">
        <span className={`block text-[15px] leading-snug [overflow-wrap:anywhere] ${done ? "text-faint line-through" : "text-txt"}`}>{label}</span>
        {why && <span className="block text-xs text-dim">{why}</span>}
      </span>
      {children}
      {onDelete && (
        <button type="button" onClick={onDelete} aria-label={`Delete ${label}`} className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-faint hover:bg-panel2 hover:text-txt">
          <Trash2 size={15} />
        </button>
      )}
    </li>
  );
}

function AddLine({ label, onAdd }: { label: string; onAdd: (v: string) => void }) {
  const [v, setV] = useState("");
  return (
    <form
      className="mt-3 flex gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!v.trim()) return;
        onAdd(v.trim());
        setV("");
      }}
    >
      <input value={v} onChange={(e) => setV(e.target.value)} placeholder={label} aria-label={label} className={inputClass} />
      <Button type="submit" variant="soft" aria-label={label} className="!px-4">
        <Plus size={16} aria-hidden />
      </Button>
    </form>
  );
}
