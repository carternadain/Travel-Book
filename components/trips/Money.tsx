"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import type { CostKey } from "@/lib/planner";
import { diffDays, fmtDay, today } from "@/lib/dates";
import { cash, money } from "@/lib/format";
import { BOOKING_COST, COST_KEYS, COST_LABEL, journeyEnd, phaseOf, spendByCat, sumCats, type Expense, type Journey } from "@/lib/journey";
import { ME, myShare } from "@/lib/split";
import { fromUSD, toUSD, useRates, type Rates } from "@/lib/live";
import { selectSettings, uid, useStore } from "@/lib/store";
import { inputClass, Labeled } from "../Sheet";
import { Button, Chip } from "../ui";
import { SplitFields, whoPaid } from "./SplitFields";
import { Together } from "./Together";
import type { Update } from "./JourneyView";

// Same colours as the planner's cost bar, so a category always looks the same.
const COLOR: Record<CostKey, string> = {
  flights: "var(--series-1)",
  stay: "var(--series-2)",
  food: "var(--series-3)",
  local: "var(--series-4)",
  tickets: "var(--series-5)",
};

export function Money({ j, update }: { j: Journey; update: Update }) {
  const settings = useStore(selectSettings);
  const rates = useRates();
  const [editing, setEditing] = useState(false);
  const show = (usd: number) => money(usd, settings.currency, rates);

  const spent = spendByCat(j);
  const total = sumCats(spent);
  const budget = sumCats(j.budget);
  const left = budget - total;
  const now = today();
  const phase = phaseOf(j, now);
  // What's left for the days themselves: flights and hotels aren't daily money.
  const daily = (["food", "local", "tickets"] as const).reduce((s, k) => s + j.budget[k] - spent[k], 0);
  const daysLeft = phase === "past" ? 0 : diffDays(phase === "now" ? now : j.start, journeyEnd(j)) + 1;

  const log = [
    ...j.expenses.map((e) => ({ id: e.id, date: e.date, title: e.note || COST_LABEL[e.cat], cat: e.cat, amount: e.amount, currency: e.currency, usd: e.usd, own: true, who: e.split ? whoPaid(j, e) : "", mine: myShare(e) })),
    ...j.bookings
      .filter((b) => b.usd)
      .map((b) => ({ id: b.id, date: b.date, title: b.title, cat: BOOKING_COST[b.type], amount: b.amount!, currency: b.currency!, usd: b.usd!, own: false, who: b.split ? whoPaid(j, b) : "", mine: myShare(b) })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-2 lg:items-start">
      <section className="rounded-[24px] border border-edge bg-panel p-5 shadow-card sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm text-dim">{budget ? (left >= 0 ? "Left to spend" : "Over budget by") : "Spent so far"}</p>
            <p className={`font-display mt-1 text-5xl leading-none ${budget && left < 0 ? "text-accent-ink" : ""}`}>{show(budget ? Math.abs(left) : total)}</p>
          </div>
          <Button variant="soft" onClick={() => setEditing((e) => !e)}>
            {editing ? "Done" : budget ? "Edit budget" : "Set a budget"}
          </Button>
        </div>
        {budget > 0 && (
          <p className="mt-2 text-sm tabular-nums text-dim">
            {show(total)} of {show(budget)} spent
            {daily > 0 && daysLeft > 0 && ` · ${show(daily / daysLeft)} a day for food, getting around and fun`}
          </p>
        )}

        <ul className="mt-5 space-y-4">
          {COST_KEYS.map((k) => {
            const over = j.budget[k] > 0 && spent[k] > j.budget[k];
            return (
              <li key={k}>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="font-medium text-txt">{COST_LABEL[k]}</span>
                  {editing ? (
                    <BudgetInput
                      key={settings.currency + (rates?.updated ?? "")}
                      usd={j.budget[k]}
                      label={`Budget for ${COST_LABEL[k]} in ${settings.currency}`}
                      currency={settings.currency}
                      rates={rates}
                      onSave={(usd) => update((x) => ({ ...x, budget: { ...x.budget, [k]: usd } }))}
                    />
                  ) : (
                    <span className="tabular-nums text-dim">
                      <span className="font-semibold text-txt">{show(spent[k])}</span>
                      {j.budget[k] > 0 && ` of ${show(j.budget[k])}`}
                      {over && <span className="font-semibold text-accent-ink"> · over</span>}
                    </span>
                  )}
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-panel2" aria-hidden>
                  <div
                    className="h-full rounded-full transition-[width] duration-500"
                    style={{ width: `${Math.min(100, (spent[k] / (j.budget[k] || total || 1)) * 100)}%`, background: COLOR[k] }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
        <p className="mt-5 text-xs text-dim">{j.people?.length ? "Only your share counts here." : "Per person."} Booking costs count automatically. Each amount keeps the exchange rate from the day you added it.</p>
      </section>

      <div className="space-y-6">
        <Together j={j} rates={rates} currency={settings.currency} update={update} />

        <section className="rounded-[24px] border border-edge bg-panel p-5 shadow-card sm:p-6">
          <h2 className="font-display text-2xl">Add spending</h2>
          <ExpenseForm j={j} rates={rates} homeCurrency={settings.currency} onAdd={(e) => update((x) => ({ ...x, expenses: [...x.expenses, e] }))} />
        </section>

        <section className="rounded-[24px] border border-edge bg-panel p-5 shadow-card sm:p-6">
          <h2 className="font-display text-2xl">Spending</h2>
          {log.length === 0 ? (
            <p className="mt-2 text-sm text-dim">Nothing yet. Coffee counts.</p>
          ) : (
            <ul className="mt-2 divide-y divide-edge">
              {log.map((e) => (
                <li key={e.id} className="flex min-h-14 items-center gap-3 py-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: COLOR[e.cat] }} aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium text-txt [overflow-wrap:anywhere]">{e.title}</span>
                    <span className="block text-xs text-dim">
                      {fmtDay(e.date, { month: "short", day: "numeric" })} · {e.own ? COST_LABEL[e.cat] : "from Bookings"}
                      {e.who && ` · ${e.who}`}
                    </span>
                  </span>
                  <span className="shrink-0 text-right tabular-nums">
                    <span className="block font-semibold text-txt">{cash(e.amount, e.currency)}</span>
                    {e.who ? (
                      <span className="block text-xs text-dim">your share {show(e.mine)}</span>
                    ) : (
                      e.currency !== settings.currency && <span className="block text-xs text-dim">{show(e.usd)}</span>
                    )}
                  </span>
                  {e.own ? (
                    <button
                      type="button"
                      aria-label={`Delete ${e.title}`}
                      onClick={() => update((x) => ({ ...x, expenses: x.expenses.filter((y) => y.id !== e.id) }))}
                      className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-faint hover:bg-panel2 hover:text-txt"
                    >
                      <Trash2 size={15} />
                    </button>
                  ) : (
                    <span className="w-10 shrink-0" />
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

function BudgetInput({ usd, label, currency, rates, onSave }: { usd: number; label: string; currency: string; rates: Rates | null; onSave: (usd: number) => void }) {
  const start = usd ? String(Math.round(fromUSD(usd, currency, rates))) : "";
  const [v, setV] = useState(start);
  return (
    <input
      type="number"
      inputMode="numeric"
      min="0"
      aria-label={label}
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v !== start && onSave(Math.max(0, toUSD(Number(v) || 0, currency, rates)))}
      className={`${inputClass} !w-32 text-right tabular-nums`}
    />
  );
}

export function ExpenseForm({ j, rates, homeCurrency, onAdd }: { j: Journey; rates: Rates | null; homeCurrency: string; onAdd: (e: Expense) => void }) {
  const [amount, setAmount] = useState("");
  // On the trip you pay in local money; beforehand it's usually your own.
  const [currency, setCurrency] = useState(phaseOf(j) === "now" ? j.currency : homeCurrency);
  const [cat, setCat] = useState<CostKey>("food");
  const [note, setNote] = useState("");
  const [date, setDate] = useState(today);
  const people = j.people ?? [];
  const everyone = [ME, ...people.map((p) => p.id)];
  const [shared, setShared] = useState<{ paidBy: string; split: string[] } | null>(null);
  // Until you change it: you paid, for everyone, including anyone added since.
  const who = shared ?? { paidBy: ME, split: everyone };
  const n = Number(amount);
  const usd = n > 0 ? toUSD(n, currency, rates) : 0;
  const currencies = [...new Set([j.currency, homeCurrency, "USD"])];

  return (
    <form
      className="mt-3 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!(n > 0)) return;
        onAdd({ id: uid(), date, cat, note: note.trim(), amount: n, currency, usd, ...(people.length ? who : {}) });
        setAmount("");
        setNote("");
        setShared(null);
      }}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_6.5rem] gap-3">
        <Labeled label="Amount">
          <input type="number" inputMode="decimal" min="0" step="any" required value={amount} onChange={(e) => setAmount(e.target.value)} className={`${inputClass} text-xl font-semibold tabular-nums`} />
        </Labeled>
        <Labeled label="Currency">
          <select value={currency} onChange={(e) => setCurrency(e.target.value)} className={inputClass}>
            {currencies.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Labeled>
      </div>
      {usd > 0 && currency !== homeCurrency && (
        <p className="text-sm tabular-nums text-dim">
          About {money(usd, homeCurrency, rates)} {rates?.live ? "at today's rate" : "(approximate rate, offline)"}
        </p>
      )}
      <div className="flex flex-wrap gap-1.5">
        {COST_KEYS.map((k) => (
          <Chip key={k} on={cat === k} onClick={() => setCat(k)} className="!px-3">
            {COST_LABEL[k]}
          </Chip>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Labeled label="What for (optional)">
          <input value={note} onChange={(e) => setNote(e.target.value)} className={inputClass} />
        </Labeled>
        <Labeled label="When">
          <input type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={inputClass} />
        </Labeled>
      </div>
      {people.length > 0 && <SplitFields people={people} value={who} onChange={setShared} />}
      <Button type="submit" className="w-full">
        <Plus size={16} aria-hidden /> Add spending
      </Button>
    </form>
  );
}
