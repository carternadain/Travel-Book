"use client";

import { useState } from "react";
import { ArrowRight, Undo2, UserPlus, X } from "lucide-react";
import { fmtDay, today } from "@/lib/dates";
import { cash } from "@/lib/format";
import type { Journey } from "@/lib/journey";
import { fromUSD, type Rates } from "@/lib/live";
import { balances, isInvolved, ME, nameOf, settleUp } from "@/lib/split";
import { uid } from "@/lib/store";
import { inputClass } from "../Sheet";
import { Button } from "../ui";
import type { Update } from "./JourneyView";

/** Who's on the trip, and who owes whom. */
export function Together({ j, rates, currency, update }: { j: Journey; rates: Rates | null; currency: string; update: Update }) {
  const [name, setName] = useState("");
  const people = j.people ?? [];
  const show = (usd: number) => cash(Math.round(fromUSD(usd, currency, rates) * 100) / 100, currency);
  const net = balances(j);
  const mine = net.get(ME) ?? 0;
  const moves = settleUp(net);
  const anything = [...j.expenses, ...j.bookings].some((x) => x.usd && x.split);

  return (
    <section className="rounded-[24px] border border-edge bg-panel p-5 shadow-card sm:p-6">
      <h2 className="font-display text-2xl">{people.length ? "Who owes whom" : "Travelling with others?"}</h2>

      {people.length === 0 ? (
        <p className="mt-1 text-sm text-dim">Add their names and you can split costs. Only their names are kept, on your devices.</p>
      ) : (
        <>
          <p className="mt-1 text-dim" role="status">
            {!anything ? "Nothing shared yet." : !moves.length ? "Everyone's even." : Math.abs(mine) < 0.005 ? "You're even. The others still have some settling to do." : mine > 0 ? `You're owed ${show(mine)}.` : `You owe ${show(-mine)}.`}
          </p>
          {moves.length > 0 && (
            <ul className="mt-3 divide-y divide-edge">
              {moves.map((m) => {
                const [from, to] = [nameOf(j, m.from), nameOf(j, m.to)];
                const amount = Math.round(fromUSD(m.usd, currency, rates) * 100) / 100;
                return (
                  <li key={m.from + m.to} className="flex min-h-14 items-center gap-3 py-2">
                    <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                      <span className="font-semibold text-txt">{from}</span>
                      <ArrowRight size={14} aria-label={from === "You" ? "pay" : "pays"} className="mx-1.5 inline text-faint" />
                      <span className="font-semibold text-txt">{to === "You" ? "you" : to}</span>
                    </span>
                    <span className="font-semibold tabular-nums text-txt">{show(m.usd)}</span>
                    <Button
                      variant="soft"
                      className="!min-h-10 !px-4"
                      aria-label={`Mark ${from} to ${to} as paid`}
                      onClick={() => update((x) => ({ ...x, paybacks: [...(x.paybacks ?? []), { id: uid(), from: m.from, to: m.to, usd: m.usd, amount, currency, date: today() }] }))}
                    >
                      Paid
                    </Button>
                  </li>
                );
              })}
            </ul>
          )}
          {!!j.paybacks?.length && (
            <details className="mt-3 text-sm">
              <summary className="flex min-h-10 cursor-pointer items-center font-semibold text-dim">Paid back · {j.paybacks.length}</summary>
              <ul>
                {j.paybacks.map((p) => (
                  <li key={p.id} className="flex min-h-11 items-center gap-2 text-dim">
                    <span className="min-w-0 flex-1 tabular-nums [overflow-wrap:anywhere]">
                      {nameOf(j, p.from)} to {nameOf(j, p.to).replace(/^You$/, "you")}, {cash(p.amount, p.currency)}, {fmtDay(p.date, { month: "short", day: "numeric" })}
                    </span>
                    <button
                      type="button"
                      aria-label={`Undo: ${nameOf(j, p.from)} to ${nameOf(j, p.to)}`}
                      onClick={() => update((x) => ({ ...x, paybacks: x.paybacks?.filter((y) => y.id !== p.id) }))}
                      className="grid h-10 w-10 shrink-0 place-items-center rounded-full hover:bg-panel2 hover:text-txt"
                    >
                      <Undo2 size={15} />
                    </button>
                  </li>
                ))}
              </ul>
            </details>
          )}
          <ul className="mt-4 flex flex-wrap gap-1.5" aria-label="People on this trip">
            {people.map((p) => {
              const tied = isInvolved(j, p.id);
              return (
                <li key={p.id} className="inline-flex min-h-10 items-center rounded-full bg-panel2 pl-3.5 text-sm font-medium">
                  {p.name}
                  {tied ? (
                    <span className="w-3.5" />
                  ) : (
                    <button
                      type="button"
                      aria-label={`Remove ${p.name}`}
                      onClick={() => update((x) => ({ ...x, people: x.people?.filter((y) => y.id !== p.id) }))}
                      className="grid h-10 w-9 place-items-center text-faint hover:text-txt"
                    >
                      <X size={14} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}

      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const n = name.trim();
          if (!n) return;
          update((x) => ({ ...x, people: [...(x.people ?? []), { id: uid(), name: n }] }));
          setName("");
        }}
      >
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Name" aria-label="Add someone" autoComplete="off" className={inputClass} />
        <Button type="submit" variant="soft" aria-label="Add person" className="!px-4">
          <UserPlus size={16} aria-hidden />
        </Button>
      </form>
    </section>
  );
}
