"use client";

// Photos are resized in the browser and stored in IndexedDB on this device.

import { useEffect, useState } from "react";

const DB = "travel-book";
const STORE = "photos";

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function toJpeg(blob: Blob, max = 1800): Promise<Blob> {
  const bmp = await createImageBitmap(blob, { imageOrientation: "from-image" });
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("too big"))), "image/jpeg", 0.86));
}

const isHeic = async (b: Blob) => /^ftyp(hei|hev|mif1|msf1)/.test(new TextDecoder("latin1").decode(await b.slice(4, 12).arrayBuffer()));

/** A JPEG ready to store. Throws if this browser can't read the picture at all. */
export async function preparePhoto(file: Blob): Promise<Blob> {
  try {
    return await toJpeg(file);
  } catch (err) {
    // iPhone photos: only Safari opens them by itself, so everyone else gets a converter.
    if (!(await isHeic(file))) throw err;
    const { heicTo } = await import("heic-to/next");
    return toJpeg(await heicTo({ blob: file, type: "image/jpeg", quality: 0.92 }));
  }
}

/** The same file always gets the same id, which is how repeats are spotted. */
export async function photoId(file: Blob): Promise<string> {
  const head = new Uint8Array(await file.slice(0, 262_144).arrayBuffer());
  const all = new Uint8Array(head.length + 8);
  all.set(head);
  new DataView(all.buffer).setFloat64(head.length, file.size);
  const sum = new Uint8Array(await crypto.subtle.digest("SHA-256", all));
  return "p_" + [...sum.slice(0, 12)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export async function storePhoto(id: string, jpeg: Blob) {
  await tx("readwrite", (s) => s.put(jpeg, id));
}

export async function addPhoto(file: File): Promise<string> {
  const id = "p_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
  await storePhoto(id, await preparePhoto(file));
  return id;
}

export async function getPhoto(id: string): Promise<Blob | undefined> {
  return tx("readonly", (s) => s.get(id) as IDBRequest<Blob | undefined>);
}

export async function deletePhoto(id: string) {
  await tx("readwrite", (s) => s.delete(id));
}

const arrivals = new Set<(id: string) => void>();

/** Store a photo that came from a backup or another device. */
export async function putPhoto(id: string, blob: Blob) {
  await tx("readwrite", (s) => s.put(blob, id));
  arrivals.forEach((cb) => cb(id));
}

/** Smaller copy for upload: the free database takes at most 1 MB per item. */
export async function shrink(blob: Blob, maxBytes: number): Promise<Blob | null> {
  let out = blob;
  for (const [size, quality] of [[1800, 0.8], [1500, 0.75], [1200, 0.7], [900, 0.6]]) {
    if (out.size <= maxBytes) return out;
    try {
      const bmp = await createImageBitmap(blob);
      const k = Math.min(1, size / Math.max(bmp.width, bmp.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bmp.width * k);
      canvas.height = Math.round(bmp.height * k);
      canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      out = (await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", quality))) ?? out;
    } catch {
      return null; // a format this browser can't open
    }
  }
  return out.size <= maxBytes ? out : null;
}

const urls = new Map<string, string>();

export function usePhotoURL(id: string | undefined) {
  const [url, setUrl] = useState<string | undefined>(id ? urls.get(id) : undefined);
  useEffect(() => {
    if (!id) return setUrl(undefined);
    if (urls.has(id)) return setUrl(urls.get(id));
    let live = true;
    const show = () =>
      getPhoto(id).then(async (b) => {
        // iPhone photos saved before the app could convert them: fix them for good.
        if (b && b.type !== "image/jpeg" && (await isHeic(b))) {
          b = await preparePhoto(b).catch(() => b);
          if (b?.type === "image/jpeg") await storePhoto(id, b);
        }
        if (!b || !live) return;
        const u = urls.get(id) ?? URL.createObjectURL(b);
        urls.set(id, u);
        setUrl(u);
      });
    // Photos from another device can turn up after the page is already open.
    const arrived = (x: string) => void (x === id && show());
    arrivals.add(arrived);
    show();
    return () => {
      live = false;
      arrivals.delete(arrived);
    };
  }, [id]);
  return url;
}
