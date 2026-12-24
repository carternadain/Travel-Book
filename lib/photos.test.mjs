import assert from "node:assert/strict";
import test from "node:test";
import { readExif } from "./exif.ts";
import { km, sortPhotos } from "./sortPhotos.ts";

/** A minimal Exif block, in either byte order. */
function block(le, { date, lat, lng }) {
  const b = new DataView(new ArrayBuffer(400));
  const put = (at, s) => [...s].forEach((c, i) => b.setUint8(at + i, c.charCodeAt(0)));
  put(0, "junkExif\0\0"); const t = 10; put(t, le ? "II" : "MM"); b.setUint16(t + 2, 42, le); b.setUint32(t + 4, 8, le);
  const ent = (at, tag, type, n, val, ascii) => { b.setUint16(t + at, tag, le); b.setUint16(t + at + 2, type, le); b.setUint32(t + at + 4, n, le); ascii ? put(t + at + 8, val) : b.setUint32(t + at + 8, val, le); };
  b.setUint16(t + 8, 2, le); ent(10, 0x8769, 4, 1, 40); ent(22, 0x8825, 4, 1, 60);
  b.setUint16(t + 40, 1, le); ent(42, 0x9003, 2, 20, 120); put(t + 120, date + "\0");
  b.setUint16(t + 60, 4, le); ent(62, 1, 2, 2, lat < 0 ? "S\0" : "N\0", 1); ent(74, 2, 5, 3, 150); ent(86, 3, 2, 2, lng < 0 ? "W\0" : "E\0", 1); ent(98, 4, 5, 3, 180);
  for (const [at, x] of [[150, Math.abs(lat)], [180, Math.abs(lng)]]) [[Math.floor(x), 1], [Math.round((x % 1) * 600000), 10000], [0, 1]].forEach(([n, d], i) => { b.setUint32(t + at + i * 8, n, le); b.setUint32(t + at + i * 8 + 4, d, le); });
  return b.buffer;
}

test("date and place from either byte order and hemisphere", () => {
  for (const le of [true, false]) {
    const r = readExif(block(le, { date: "2024:04:10 18:30:05", lat: -13.1631, lng: -72.545 }));
    assert.equal(new Date(r.at).toISOString(), "2024-04-10T18:30:05.000Z");
    assert.ok(Math.abs(r.lat + 13.1631) < 1e-4 && Math.abs(r.lng + 72.545) < 1e-4);
  }
});
test("no details, a zero fix, or a damaged file", () => {
  assert.deepEqual(readExif(new ArrayBuffer(50)), {});
  assert.deepEqual(readExif(new ArrayBuffer(0)), {});
  assert.equal(readExif(block(true, { date: "2024:04:10 18:30:05", lat: 0, lng: 0 })).lat, undefined);
  for (let n = 0; n < 400; n += 7) readExif(block(true, { date: "2024:04:10 18:30:05", lat: 1, lng: 1 }).slice(0, n));
});

const at = (s) => Date.parse(s + "Z");
const kyoto = { lat: 35.01, lng: 135.77 }, nara = { lat: 34.685, lng: 135.805 }, tokyo = { lat: 35.68, lng: 139.76 };
test("piles by place, keeping day trips together", () => {
  const r = sortPhotos([
    { at: at("2024-04-14T09:00"), ...tokyo }, { at: at("2024-04-10T09:00"), ...kyoto }, { at: at("2024-04-11T09:00"), ...nara },
    { at: at("2024-04-11T12:00") }, { at: at("2024-08-01T12:00") }, {},
  ], []);
  assert.deepEqual(r.piles.map((p) => [p.items, p.from, p.to]), [[[1, 2, 3], "2024-04-10", "2024-04-11"], [[0], "2024-04-14", "2024-04-14"]]);
  assert.deepEqual(r.loose, [4, 5]);
  assert.deepEqual([r.piles[0].lat, r.piles[0].lng], [kyoto.lat, kyoto.lng], "named after a real stop, not a point between");
});
test("a second visit is its own page; pages already in the book are reused", () => {
  assert.equal(sortPhotos([{ at: at("2023-04-10T09:00"), ...kyoto }, { at: at("2024-04-10T09:00"), ...kyoto }], []).piles.length, 2);
  const book = [{ id: "k", ...kyoto, dateFrom: "2024-04-09", dateTo: "2024-04-12" }, { id: "t", ...tokyo }];
  const r = sortPhotos([{ at: at("2024-04-10T09:00"), ...kyoto }, { at: at("2019-04-10T09:00"), ...kyoto }, { at: at("2019-05-10T09:00"), ...tokyo }, { at: at("2024-04-12T23:00") }], book);
  assert.deepEqual(r.piles.map((p) => [p.memoryId, p.items]), [[undefined, [1]], ["t", [2]], ["k", [0, 3]]]);
});
test("either side of the date line", () => {
  const r = sortPhotos([{ at: 1, lat: -16.8, lng: 179.95 }, { at: 2, lat: -16.8, lng: -179.95 }], []);
  assert.equal(r.piles.length, 1);
  assert.ok(km(r.piles[0], { lat: -16.8, lng: 180 }) < 8);
});
