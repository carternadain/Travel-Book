// npm test — the rules that keep two devices from losing each other's edits.
import assert from "node:assert/strict";
import test from "node:test";
import { canon, merge } from "./merge.ts";

const trip = () => ({
  id: "j", title: "Kyoto", start: "2027-04-10", notes: "", tasksDone: ["visa"],
  days: [{ title: "Land", stops: [{ id: "a", title: "Castle" }] }, { title: "Home", stops: [] }],
  expenses: [{ id: "e1", usd: 5 }, { id: "e2", usd: 9 }],
});
const edit = (fn) => { const t = trip(); fn(t); return t; };

test("edits to different parts both survive", () => {
  const m = merge(trip(), edit((t) => { t.expenses.push({ id: "e3", usd: 1 }); t.tasksDone.push("bank"); }),
    edit((t) => { t.title = "Japan!"; t.expenses.push({ id: "e4", usd: 2 }); t.days[1].stops.push({ id: "b", title: "Ramen" }); }));
  assert.equal(m.title, "Japan!");
  assert.deepEqual(m.expenses.map((e) => e.id).sort(), ["e1", "e2", "e3", "e4"]);
  assert.deepEqual(m.tasksDone, ["visa", "bank"]);
  assert.equal(m.days[1].stops[0].title, "Ramen");
});
test("a deletion sticks, and doesn't come back from the other side", () => {
  const gone = edit((t) => { t.expenses.shift(); t.tasksDone = []; });
  for (const m of [merge(trip(), gone, edit((t) => { t.notes = "x"; })), merge(trip(), edit((t) => { t.notes = "x"; }), gone)]) {
    assert.deepEqual(m.expenses.map((e) => e.id), ["e2"]);
    assert.deepEqual(m.tasksDone, []);
    assert.equal(m.notes, "x");
  }
});
test("editing beats deleting", () => {
  const m = merge(trip(), edit((t) => { t.expenses.shift(); }), edit((t) => { t.expenses[0].usd = 50; }));
  assert.equal(m.expenses.find((e) => e.id === "e1").usd, 50);
});
test("reordering on either side is kept", () => {
  const re = edit((t) => { t.expenses.reverse(); });
  assert.deepEqual(merge(trip(), re, edit((t) => { t.notes = "x"; })).expenses.map((e) => e.id), ["e2", "e1"]);
  assert.deepEqual(merge(trip(), edit((t) => { t.notes = "x"; }), re).expenses.map((e) => e.id), ["e2", "e1"]);
});
test("shortening a trip still takes the other side's stops", () => {
  const m = merge(trip(), edit((t) => { t.days.pop(); }), edit((t) => { t.days[0].stops.push({ id: "c", title: "Tea" }); }));
  assert.equal(m.days.length, 1);
  assert.deepEqual(m.days[0].stops.map((s) => s.id), ["a", "c"]);
});
test("first list item on both sides, and clearing a field", () => {
  assert.deepEqual(merge({ l: [] }, { l: [{ id: "1" }] }, { l: [{ id: "2" }] }).l.map((x) => x.id).sort(), ["1", "2"]);
  assert.equal("time" in merge({ id: "s", time: "9:00", n: 1 }, { id: "s", n: 1 }, { id: "s", time: "9:00", n: 2 }), false);
});
test("merging is stable once both sides agree", () => {
  const a = edit((t) => { t.expenses.push({ id: "e3", usd: 1 }); }); const b = edit((t) => { t.expenses.push({ id: "e4", usd: 2 }); });
  const m = merge(trip(), a, b);
  assert.equal(canon(merge(a, a, m)), canon(m));
  assert.equal(canon(merge(m, m, m)), canon(m));
});
