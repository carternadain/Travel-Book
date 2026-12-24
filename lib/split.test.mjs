import assert from "node:assert/strict";
import test from "node:test";
import { balances, isInvolved, myShare, settleUp } from "./split.ts";

const people = [{ id: "m", name: "Maya" }, { id: "s", name: "Sam" }];
const all = ["me", "m", "s"];
const round = (m) => Object.fromEntries([...m].map(([k, v]) => [k, Math.round(v * 100) / 100]));

test("splitting, for some and for all", () => {
  const j = { people, bookings: [{ usd: 300, paidBy: "me", split: all }], expenses: [{ usd: 60, paidBy: "m", split: ["me", "m"] }, { usd: 20, paidBy: "s", split: ["s"] }, { usd: 9 }] };
  assert.deepEqual(round(balances(j)), { me: 170, m: -70, s: -100 });
  assert.equal(myShare(j.bookings[0]), 100);
  assert.equal(myShare(j.expenses[1]), 0);
  assert.equal(myShare(j.expenses[2]), 9, "a cost from before anyone was added is all yours");
  const moves = settleUp(balances(j));
  assert.deepEqual(moves.map((m) => [m.from, m.to, m.usd]), [["s", "me", 100], ["m", "me", 70]]);
  j.paybacks = moves;
  assert.deepEqual(settleUp(balances(j)), []);
});
test("thirds don't leave a phantom cent", () => {
  const j = { people, bookings: [], expenses: [{ usd: 10, paidBy: "m", split: all }, { usd: 10, paidBy: "s", split: all }, { usd: 10, paidBy: "me", split: all }] };
  assert.deepEqual(settleUp(balances(j)), []);
});
test("any tangle settles to zero in fewer moves than people", () => {
  const ids = ["me", "a", "b", "c", "d"];
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < 200; k++) {
    const j = { people: ids.slice(1).map((id) => ({ id })), bookings: [], expenses: Array.from({ length: 12 }, () => ({ usd: rnd() * 500, paidBy: ids[Math.floor(rnd() * 5)], split: ids.filter(() => rnd() > 0.4) })) };
    const moves = settleUp(balances(j));
    assert.ok(moves.length < ids.length);
    for (const v of balances({ ...j, paybacks: moves }).values()) assert.ok(Math.abs(v) < 0.02);
  }
});
test("someone in the numbers can't be removed", () => {
  const j = { people, bookings: [], expenses: [{ usd: 5, paidBy: "me", split: ["me", "m"] }] };
  assert.equal(isInvolved(j, "m"), true);
  assert.equal(isInvolved(j, "s"), false);
});
