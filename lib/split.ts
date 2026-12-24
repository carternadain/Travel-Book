// Splitting costs between the people on a trip.

/** Who paid and who it was for. Without these, it was you, for you. */
export type Shared = { paidBy?: string; split?: string[] };
export const ME = "me";
export type Person = { id: string; name: string };
/** Money handed over to even things out. */
export type Payback = { id: string; from: string; to: string; usd: number; amount: number; currency: string; date: string };

type Cost = Shared & { usd?: number };
type Costs = { expenses: Cost[]; bookings: Cost[]; people?: Person[]; paybacks?: Payback[] };

/** The part of a cost that's yours, which is what counts against your budget. */
export const myShare = (x: Cost) => shareOf(x, ME);
function shareOf(x: Cost, who: string) {
  const split = x.split?.length ? x.split : [x.paidBy ?? ME];
  return split.includes(who) ? (x.usd ?? 0) / split.length : 0;
}

/** Each person's balance in USD: positive means they're owed, negative means they owe. */
export function balances(j: Costs): Map<string, number> {
  const net = new Map([ME, ...(j.people ?? []).map((p) => p.id)].map((id) => [id, 0]));
  const add = (id: string, usd: number) => net.set(id, (net.get(id) ?? 0) + usd);
  for (const x of [...j.expenses, ...j.bookings]) {
    if (!x.usd) continue;
    const split = x.split?.length ? x.split : [x.paidBy ?? ME];
    add(x.paidBy ?? ME, x.usd);
    split.forEach((id) => add(id, -x.usd! / split.length));
  }
  for (const p of j.paybacks ?? []) {
    add(p.from, p.usd);
    add(p.to, -p.usd);
  }
  return net;
}

/** The fewest hand-overs I can find that leave everyone even. */
export function settleUp(net: Map<string, number>): { from: string; to: string; usd: number }[] {
  const left = [...net].map(([id, usd]) => ({ id, usd }));
  const out: { from: string; to: string; usd: number }[] = [];
  for (let guard = left.length; guard > 0; guard--) {
    left.sort((a, b) => a.usd - b.usd);
    const [owes, owed] = [left[0], left[left.length - 1]];
    const usd = Math.min(-owes.usd, owed.usd);
    if (!(usd >= 0.005)) break;
    out.push({ from: owes.id, to: owed.id, usd });
    owes.usd += usd;
    owed.usd -= usd;
  }
  return out;
}

export const nameOf = (j: Costs, id: string | undefined) => (!id || id === ME ? "You" : (j.people?.find((p) => p.id === id)?.name ?? "Someone"));
export const isInvolved = (j: Costs, id: string) =>
  [...j.expenses, ...j.bookings].some((x) => x.paidBy === id || x.split?.includes(id)) || !!j.paybacks?.some((p) => p.from === id || p.to === id);
