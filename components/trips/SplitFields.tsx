"use client";

import type { Journey } from "@/lib/journey";
import { ME, nameOf, type Person, type Shared } from "@/lib/split";
import { inputClass, Labeled } from "../Sheet";
import { Chip } from "../ui";

type Value = { paidBy: string; split: string[] };

/** Who paid, and who it's shared between. */
export function SplitFields({ people, value, onChange }: { people: Person[]; value: Value; onChange: (v: Value) => void }) {
  const all = [{ id: ME, name: "You" }, ...people];
  return (
    <div className="grid gap-3 rounded-2xl bg-panel2/60 p-3">
      <Labeled label="Who paid">
        <select value={value.paidBy} onChange={(e) => onChange({ ...value, paidBy: e.target.value })} className={inputClass}>
          {all.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
      </Labeled>
      <div role="group" aria-label="Split between">
        <p className="mb-1.5 text-xs font-semibold text-dim">Split evenly between</p>
        <div className="flex flex-wrap gap-1.5">
          {all.map((p) => {
            const on = value.split.includes(p.id);
            return (
              <Chip
                key={p.id}
                on={on}
                className="!px-3"
                // Somebody has to pay for it, so the last one stays on.
                onClick={() => (!on || value.split.length > 1) && onChange({ ...value, split: on ? value.split.filter((x) => x !== p.id) : [...value.split, p.id] })}
              >
                {p.name}
              </Chip>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** "Maya paid, split 3 ways" */
export function whoPaid(j: Journey, x: Shared) {
  const n = x.split?.length ?? 1;
  const payer = nameOf(j, x.paidBy);
  return `${payer === "You" ? "you" : payer} paid${n > 1 ? `, split ${n} ways` : x.split?.[0] && x.split[0] !== (x.paidBy ?? ME) ? ` for ${nameOf(j, x.split[0]).replace("You", "you")}` : ""}`;
}
