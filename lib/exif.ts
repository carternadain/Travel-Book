// When and where a photo was taken, from the details cameras tuck inside the file.
// Works for JPEG and for iPhone HEIC, which both carry the same "Exif" block.

export type Taken = { at?: number; lat?: number; lng?: number }; // `at` is the camera's own clock, as if UTC

export function readExif(buf: ArrayBuffer): Taken {
  const b = new Uint8Array(buf);
  const v = new DataView(buf);
  // "Exif\0\0" and then a TIFF header
  for (let i = 0; i + 14 < b.length; i++) {
    if (b[i] !== 0x45 || b[i + 1] !== 0x78 || b[i + 2] !== 0x69 || b[i + 3] !== 0x66 || b[i + 4] || b[i + 5]) continue;
    const t = i + 6;
    const little = b[t] === 0x49 && b[t + 1] === 0x49;
    if (!little && !(b[t] === 0x4d && b[t + 1] === 0x4d)) continue;
    if (v.getUint16(t + 2, little) !== 42) continue;
    try {
      return parse(v, t, little);
    } catch {
      return {}; // cut short or damaged
    }
  }
  return {};
}

function parse(v: DataView, t: number, le: boolean): Taken {
  const entries = (at: number) => {
    const out = new Map<number, { type: number; count: number; pos: number }>();
    const n = v.getUint16(at, le);
    for (let k = 0; k < Math.min(n, 200); k++) {
      const e = at + 2 + k * 12;
      const type = v.getUint16(e + 2, le);
      const count = v.getUint32(e + 4, le);
      const size = count * ([0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8][type] ?? 1);
      out.set(v.getUint16(e, le), { type, count, pos: size > 4 ? t + v.getUint32(e + 8, le) : e + 8 });
    }
    return out;
  };
  const text = (e?: { count: number; pos: number }) => (e ? Array.from({ length: Math.min(e.count, 40) }, (_, k) => String.fromCharCode(v.getUint8(e.pos + k))).join("") : "");
  const main = entries(t + v.getUint32(t + 4, le));
  const out: Taken = {};

  const sub = main.get(0x8769);
  const detail = sub && entries(t + v.getUint32(sub.pos, le));
  const m = (text(detail?.get(0x9003)) || text(detail?.get(0x9004))).match(/^(\d{4})[:-](\d\d)[:-](\d\d)[ T](\d\d):(\d\d):(\d\d)/);
  if (m && +m[1] > 1980) out.at = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);

  const gps = main.get(0x8825);
  if (gps) {
    const g = entries(t + v.getUint32(gps.pos, le));
    const degrees = (e?: { count: number; pos: number }) => {
      if (!e || e.count < 3) return NaN;
      const part = (k: number) => {
        const [n, d] = [v.getUint32(e.pos + k * 8, le), v.getUint32(e.pos + k * 8 + 4, le)];
        return d ? n / d : k ? 0 : NaN;
      };
      return part(0) + part(1) / 60 + part(2) / 3600;
    };
    const lat = degrees(g.get(2)) * (text(g.get(1))[0] === "S" ? -1 : 1);
    const lng = degrees(g.get(4)) * (text(g.get(3))[0] === "W" ? -1 : 1);
    // Exactly 0,0 means "no fix yet", not the Gulf of Guinea.
    if (Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat || lng)) Object.assign(out, { lat, lng });
  }
  return out;
}
