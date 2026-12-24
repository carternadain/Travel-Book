"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Share2 } from "lucide-react";
import { getPhoto } from "@/lib/photos";
import type { Memory } from "@/lib/store";
import { project, WORLD } from "@/lib/world";
import { inputClass, Labeled } from "./Sheet";
import { Button, Chip } from "./ui";

const [W, H] = [1200, 1600];
const LOOKS = {
  Paper: { bg: "#f6f0e4", land: "#ddd2be", ink: "#1d1a16", soft: "#6b6255", pop: "#c73e2a" },
  Ink: { bg: "#14171f", land: "#2b3140", ink: "#f4efe6", soft: "#a9a698", pop: "#e2563f" },
} as const;

/** A picture of your travels, drawn on this device. */
export function Poster({ memories }: { memories: Memory[] }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [title, setTitle] = useState("Everywhere I've been");
  const [look, setLook] = useState<keyof typeof LOOKS>("Paper");
  const [blob, setBlob] = useState<Blob | null>(null);
  const [preview, setPreview] = useState("");
  const canShare = typeof navigator !== "undefined" && !!navigator.canShare && window.matchMedia("(pointer: coarse)").matches;

  useEffect(() => {
    let live = true;
    const t = setTimeout(async () => {
      await draw(canvas.current!, memories, title.trim(), LOOKS[look], () => live);
      if (live) canvas.current?.toBlob((b) => live && setBlob(b), "image/png");
    }, 200);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [memories, title, look]);

  useEffect(() => {
    if (!blob) return;
    const u = URL.createObjectURL(blob);
    setPreview(u);
    return () => URL.revokeObjectURL(u);
  }, [blob]);

  const share = () => {
    const files = [new File([blob!], "my-travels.png", { type: "image/png" })];
    if (navigator.canShare({ files })) navigator.share({ files }).catch(() => {});
  };

  return (
    <div>
      <canvas ref={canvas} width={W} height={H} className="mx-auto h-auto w-full max-w-sm rounded-lg shadow-lift" role="img" aria-label={`Poster titled ${title}, with ${memories.length} places`} />
      <div className="mt-5 grid gap-3">
        <Labeled label="Title">
          <input value={title} maxLength={40} onChange={(e) => setTitle(e.target.value)} className={inputClass} />
        </Labeled>
        <div className="flex gap-1.5" role="group" aria-label="Colours">
          {(Object.keys(LOOKS) as (keyof typeof LOOKS)[]).map((k) => (
            <Chip key={k} on={k === look} onClick={() => setLook(k)}>
              {k}
            </Chip>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          {canShare && (
            <Button disabled={!blob} onClick={share}>
              <Share2 size={16} aria-hidden /> Send
            </Button>
          )}
          {preview && (
            <a href={preview} download="my-travels.png" className="inline-flex min-h-11 items-center gap-2 rounded-full bg-panel2 px-5 text-sm font-semibold hover:bg-edge">
              <Download size={16} aria-hidden /> Save picture
            </a>
          )}
        </div>
      </div>
    </div>
  );
}

async function draw(c: HTMLCanvasElement, memories: Memory[], title: string, look: (typeof LOOKS)[keyof typeof LOOKS], live: () => boolean) {
  const styles = getComputedStyle(document.querySelector(".font-display") ?? document.body);
  const display = styles.fontFamily;
  const body = getComputedStyle(document.body).fontFamily;
  await Promise.all([document.fonts.load(`500 80px ${display}`, title || "A"), document.fonts.load(`600 30px ${body}`)]).catch(() => {});
  const withPhotos = memories.filter((m) => m.photoIds.length).sort((a, b) => b.rating - a.rating || (b.dateFrom ?? "").localeCompare(a.dateFrom ?? ""));
  // One from each place first, then fill up from the rest.
  const picks = [...withPhotos.map((m) => ({ m, id: m.coverId ?? m.photoIds[0] })), ...withPhotos.flatMap((m) => m.photoIds.filter((x) => x !== (m.coverId ?? m.photoIds[0])).map((id) => ({ m, id })))].slice(0, 3);
  const pics = (
    await Promise.all(
      picks.map(async ({ m, id }) => {
        const b = await getPhoto(id).catch(() => undefined);
        const bmp = b && (await createImageBitmap(b).catch(() => null));
        return bmp ? { m, bmp } : null;
      }),
    )
  ).filter((x) => x !== null);
  if (!live()) return;

  const g = c.getContext("2d")!;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = look.bg;
  g.fillRect(0, 0, W, H);
  const pad = 80;
  const fit = (text: string, font: (px: number) => string, px: number, max: number) => {
    do g.font = font(px);
    while (g.measureText(text).width > max && (px -= 2) > 20);
    return px;
  };

  g.fillStyle = look.ink;
  g.textAlign = "center";
  const size = fit(title, (px) => `500 ${px}px ${display}`, 104, W - pad * 2);
  g.fillText(title, W / 2, 190);

  // The map
  const k = (W - 80) / WORLD.w;
  const top = 190 + size * 0.55;
  g.save();
  g.translate(40, top);
  g.scale(k, k);
  const been = new Set(memories.map((m) => m.countryCode));
  g.lineWidth = 0.8;
  g.strokeStyle = look.bg;
  for (const [cc, [, d]] of Object.entries(WORLD.shapes)) {
    const p = new Path2D(d);
    g.fillStyle = been.has(cc) ? look.pop : look.land;
    g.fill(p);
    g.stroke(p);
  }
  for (const m of memories) {
    const [x, y] = project(m.lat, m.lng);
    g.beginPath();
    g.arc(x, y, 3, 0, 7);
    g.fillStyle = look.ink;
    g.fill();
    g.lineWidth = 1;
    g.strokeStyle = look.bg;
    g.stroke();
  }
  g.restore();

  // Numbers
  let y = top + WORLD.h * k + 110;
  const photos = memories.reduce((n, m) => n + m.photoIds.length, 0);
  const facts = [
    [been.size, been.size === 1 ? "country" : "countries"],
    [memories.length, memories.length === 1 ? "place" : "places"],
    ...(photos ? [[photos, photos === 1 ? "photo" : "photos"]] : []),
  ];
  facts.forEach(([n, label], i) => {
    const x = W / 2 + (i - (facts.length - 1) / 2) * 300;
    g.fillStyle = look.ink;
    g.font = `500 96px ${display}`;
    g.fillText(String(n), x, y);
    g.fillStyle = look.soft;
    g.font = `600 28px ${body}`;
    g.fillText(String(label), x, y + 46);
  });
  y += 100;

  // Prints
  const room = H - y - 130;
  if (pics.length) {
    const w = 300;
    const h = 352;
    pics.forEach(({ m, bmp }, i) => {
      g.save();
      g.translate(W / 2 + (i - (pics.length - 1) / 2) * 340, y + room / 2);
      g.rotate(([-3, 2, -1.5][i] * Math.PI) / 180);
      g.shadowColor = "rgba(0,0,0,.35)";
      g.shadowBlur = 28;
      g.shadowOffsetY = 10;
      g.fillStyle = "#fff";
      g.fillRect(-w / 2, -h / 2, w, h);
      g.shadowColor = "transparent";
      const s = Math.min(bmp.width, bmp.height);
      g.drawImage(bmp, (bmp.width - s) / 2, (bmp.height - s) / 2, s, s, -w / 2 + 14, -h / 2 + 14, w - 28, w - 28);
      g.fillStyle = "#1d1a16";
      fit(m.title, (px) => `500 ${px}px ${display}`, 30, w - 28);
      g.fillText(m.title, 0, h / 2 - 20);
      g.restore();
      bmp.close();
    });
  }

  // Names along the bottom, as many as fit on one line; all of them if there are no photos.
  g.fillStyle = look.soft;
  const names = [...new Set(memories.map((m) => m.title))];
  g.font = `600 28px ${body}`;
  const lines: string[] = [];
  for (const n of names) {
    const cur = lines[lines.length - 1];
    if (cur !== undefined && g.measureText(`${cur} · ${n}`).width < W - pad * 2) lines[lines.length - 1] = `${cur} · ${n}`;
    else lines.push(n);
  }
  const max = pics.length ? 1 : 8;
  if (lines.length > max) lines[max - 1] += " …";
  lines.slice(0, max).forEach((l, i) => g.fillText(l, W / 2, (pics.length ? H - 70 : y + 60) + i * 46));
}
