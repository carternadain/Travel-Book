// Three-way merge. `base` is what this device last agreed with the cloud, so we can
// tell "added here" from "deleted there" and keep edits made on two devices at once.

type Json = null | boolean | number | string | Json[] | { [k: string]: Json | undefined };
type Obj = { [k: string]: Json | undefined };

/** JSON with sorted keys, so equal things compare equal. */
export function canon(v: unknown): string {
  return JSON.stringify(v, (_, x) =>
    x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, x[k]])) : x,
  ) ?? "null";
}
const same = (a: unknown, b: unknown) => canon(a) === canon(b);

const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const hasIds = (v: Json | undefined): v is (Obj & { id: string })[] =>
  Array.isArray(v) && v.length > 0 && v.every((x) => isObj(x) && typeof x.id === "string");
const isText = (v: Json | undefined): v is string[] => Array.isArray(v) && v.every((x) => typeof x === "string");

/** Lists of things with ids: keep every addition, drop what either side deleted, unless the other side edited it. */
function mergeById(base: Obj[], local: Obj[], cloud: Obj[]): Obj[] {
  const index = (l: Obj[]) => new Map(l.map((x) => [x.id as string, x]));
  const [b, l, c] = [index(base), index(local), index(cloud)];
  // Order comes from whichever side rearranged; anything new from the other side goes last.
  const ids = (x: Obj[]) => x.map((y) => y.id as string);
  const kept = ids(base).filter((id) => l.has(id));
  const moved = !same(ids(local).filter((id) => b.has(id)), kept);
  const order = [...new Set(moved ? [...ids(local), ...ids(cloud)] : [...ids(cloud), ...ids(local)])];
  return order.flatMap((id) => {
    const [was, here, there] = [b.get(id), l.get(id), c.get(id)];
    if (here && there) return [merge(was, here, there) as Obj];
    const only = (here ?? there)!;
    return was && same(was, only) ? [] : [only];
  });
}

function mergeText(base: string[], local: string[], cloud: string[]): string[] {
  const gone = new Set(base.filter((x) => !local.includes(x) || !cloud.includes(x)));
  return [...new Set([...cloud, ...local])].filter((x) => !gone.has(x));
}

/** When both sides changed the same single value, this device's edit wins. */
export function merge(base: Json | undefined, local: Json | undefined, cloud: Json | undefined): Json | undefined {
  if (same(local, cloud)) return local;
  if (same(base, local)) return cloud;
  if (same(base, cloud)) return local;
  if (isObj(local) && isObj(cloud)) {
    const b = isObj(base) ? base : {};
    const out: Obj = {};
    for (const k of new Set([...Object.keys(cloud), ...Object.keys(local)])) {
      const v = merge(b[k], local[k], cloud[k]);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  if (Array.isArray(local) && Array.isArray(cloud)) {
    const b = Array.isArray(base) ? base : [];
    if ((hasIds(local) || !local.length) && (hasIds(cloud) || !cloud.length) && (hasIds(local) || hasIds(cloud)))
      return mergeById(b as Obj[], local as Obj[], cloud as Obj[]);
    if (isText(local) && isText(cloud)) return mergeText(b as string[], local, cloud);
    // Trip days have no ids: day 3 is day 3. If one side changed the length, use that length
    // and still merge the days they have in common.
    const shape = b.length === local.length ? cloud : local;
    const n = Math.min(local.length, cloud.length);
    return shape.map((x, i) => (i < n ? (merge(b[i], local[i], cloud[i]) as Json) : x));
  }
  return local;
}
