"use client";

// One file with everything in it: trips, notes, bookings and photos.

import { getPhoto, putPhoto } from "./photos";
import { actions, type State } from "./store";
import { today } from "./dates";

type Backup = Partial<State> & { photos?: Record<string, string> };

const toDataURL = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result as string);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });

function fromDataURL(url: string) {
  const [head, body] = url.split(",");
  const bytes = Uint8Array.from(atob(body), (c) => c.charCodeAt(0));
  return new Blob([bytes], { type: head.match(/^data:([^;]+)/)?.[1] ?? "image/jpeg" });
}

export function download(name: string, body: BlobPart | BlobPart[], type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(Array.isArray(body) ? body : [body], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

export async function exportBackup() {
  const state = actions.snapshot();
  // Written in pieces, so a few hundred photos don't become one giant string.
  const parts: string[] = [JSON.stringify(state).slice(0, -1), ',"photos":{'];
  let n = 0;
  for (const id of state.memories.flatMap((m) => m.photoIds)) {
    const blob = await getPhoto(id);
    if (blob) parts.push(`${n++ ? "," : ""}${JSON.stringify(id)}:${JSON.stringify(await toDataURL(blob))}`);
  }
  parts.push("}}");
  download(`travel-book-${today()}.json`, parts, "application/json");
  return n;
}

/** Parse and check a backup before anything is replaced. Throws if it isn't one. */
export function readBackup(json: string): Backup {
  const b = JSON.parse(json) as Backup;
  if (!b || !Array.isArray(b.memories)) throw new Error("Not a Travel Book backup");
  return b;
}

export async function restoreBackup({ photos, ...state }: Backup) {
  // Photos first: if one fails, your current book is still intact.
  for (const [id, url] of Object.entries(photos ?? {})) await putPhoto(id, fromDataURL(url));
  actions.restore(state);
}
