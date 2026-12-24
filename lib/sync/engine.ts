"use client";

// Keeps this device and your Firebase project in step. Each memory, trip and
// wishlist idea is one cloud document; every change is a three-way merge done in a
// transaction, so two devices can't overwrite each other. Loaded only when sync is on.

import { initializeApp } from "firebase/app";
import {
  browserLocalPersistence, connectAuthEmulator, createUserWithEmailAndPassword, indexedDBLocalPersistence, initializeAuth,
  onAuthStateChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signOut as fbSignOut, type User,
} from "firebase/auth";
import {
  Bytes, collection, connectFirestoreEmulator, deleteDoc, doc, getDoc, getFirestore, onSnapshot, runTransaction, serverTimestamp, setDoc,
} from "firebase/firestore";
import { deletePhoto, getPhoto, putPhoto, shrink } from "../photos";
import { actions, seed, subscribe, type State } from "../store";
import { EMULATED, SYNC_CONFIG } from "./config";
import { canon, merge } from "./merge";
import { setStatus } from "./status";

const app = initializeApp(SYNC_CONFIG!);
const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
const db = getFirestore(app);
if (EMULATED) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}

// ---------- One flat map of everything that syncs ----------

type Item = { id: string; [k: string]: unknown };
type Items = Map<string, Item>;
const LISTS = ["memories", "trips", "journeys"] as const;

function flatten(s: State): Items {
  const m: Items = new Map([["settings_settings", { id: "settings", ...s.settings }]]);
  for (const k of LISTS) for (const x of s[k]) m.set(`${k}_${x.id}`, x as unknown as Item);
  return m;
}

/** Put merged items back into the store, leaving everything else untouched. */
function write(changes: Map<string, Item | undefined>) {
  actions.applySync((s) => {
    const next = { ...s } as State;
    for (const [path, value] of changes) {
      const cut = path.indexOf("_");
      const kind = path.slice(0, cut) as (typeof LISTS)[number] | "settings";
      const id = path.slice(cut + 1);
      if (kind === "settings") {
        if (value) {
          const { id: _, ...settings } = value;
          next.settings = settings as unknown as State["settings"];
        }
        continue;
      }
      const list = next[kind] as unknown as Item[];
      const at = list.findIndex((x) => x.id === id);
      let out: Item[];
      if (!value) out = list.filter((x) => x.id !== id);
      else if (at >= 0) out = list.map((x, i) => (i === at ? value : x));
      else out = [...list, value].sort((a, b) => Number(b.createdAt ?? 0) - Number(a.createdAt ?? 0));
      (next as Record<string, unknown>)[kind] = out;
    }
    return next;
  });
}

// ---------- What this device last agreed with the cloud ----------

type Memo = { mark: string; base: [string, Item][]; photos: string[] };
const MARK = "tb-sync-mark";

function memoDB<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open("travel-book-sync", 1);
    open.onupgradeneeded = () => open.result.createObjectStore("memo");
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const r = fn(open.result.transaction("memo", mode).objectStore("memo"));
      r.onsuccess = () => (resolve(r.result), open.result.close());
      r.onerror = () => (reject(r.error), open.result.close());
    };
  });
}

/**
 * The memo is only trusted if the matching mark is still beside your data. If the
 * browser cleared one but not the other, we start over by combining both sides;
 * otherwise an emptied browser would look like you'd deleted everything.
 */
async function readMemo(uid: string): Promise<{ base: Items; photos: Set<string> }> {
  try {
    const m = await memoDB<Memo | undefined>("readonly", (s) => s.get(uid));
    if (m && m.mark === localStorage.getItem(MARK)) return { base: new Map(m.base), photos: new Set(m.photos) };
    if (m) return { base: new Map(), photos: new Set(m.photos) };
  } catch {
    /* no memo: combine both sides */
  }
  return { base: new Map(), photos: new Set() };
}

async function saveMemo(uid: string, base: Items, photos: Set<string>) {
  try {
    if (!actions.isStored()) return localStorage.removeItem(MARK);
    const mark = `${uid}:${Math.random().toString(36).slice(2)}`;
    await memoDB("readwrite", (s) => s.put({ mark, base: [...base], photos: [...photos] } satisfies Memo, uid));
    localStorage.setItem(MARK, mark);
  } catch {
    /* next start combines both sides instead */
  }
}

// ---------- Merging one item ----------

type Cloud = { value?: Item }; // no value = deleted

/** The agreed version of one item; undefined means it's gone. */
function settle(base: Item | undefined, local: Item | undefined, cloud: Cloud | undefined): Item | undefined {
  if (!cloud) return local;
  if (!cloud.value) return !local || (base && canon(base) === canon(local)) ? undefined : local;
  if (!local) return base && canon(base) === canon(cloud.value) ? undefined : cloud.value;
  // Never synced here before: combine, and let the cloud win where they disagree.
  if (!base) return merge(undefined, cloud.value as never, local as never) as Item;
  return merge(base as never, local as never, cloud.value as never) as Item;
}

// ---------- The loop ----------

const PHOTO_MAX = 950_000;
const RETRY = 20_000;

function run(user: User): () => void {
  const items = collection(db, "users", user.uid, "items");
  const photoDoc = (id: string) => doc(db, "users", user.uid, "photos", id);
  const cloud = new Map<string, Cloud>();
  const starters = flatten(seed());
  let base: Items = new Map();
  let photos = new Set<string>(); // photos known to be in the cloud
  let ready = false; // heard from the server, not just an empty offline cache
  let busy = false;
  let again = false;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const soon = (ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(cycle, ms);
  };

  /** Example places are in every new book, so an untouched one isn't an edit. */
  const baseOf = (path: string, local: Item | undefined) => {
    const known = base.get(path);
    const starter = starters.get(path);
    if (known || !starter || !local) return known;
    return "createdAt" in starter ? { ...starter, createdAt: local.createdAt } : starter;
  };

  async function push(path: string, start: Item | undefined) {
    const ref = doc(items, path);
    const agreed = await runTransaction(db, async (t) => {
      const snap = await t.get(ref);
      const now: Cloud | undefined = snap.exists() ? (snap.data().del ? {} : { value: JSON.parse(snap.data().v) }) : undefined;
      const value = settle(baseOf(path, start), start, now);
      if (value ? canon(value) !== canon(now?.value ?? null) : now?.value)
        t.set(ref, value ? { v: JSON.stringify(value), del: false, at: serverTimestamp() } : { v: "", del: true, at: serverTimestamp() });
      return value;
    });
    if (stopped) return;
    cloud.set(path, { value: agreed });
    accept(new Map([[path, { start, agreed }]]));
  }

  /** Save agreed versions, folding in anything you typed while we were talking to the cloud. */
  function accept(done: Map<string, { start: Item | undefined; agreed: Item | undefined }>) {
    const here = flatten(actions.snapshot());
    const changes = new Map<string, Item | undefined>();
    for (const [path, { start, agreed }] of done) {
      const cur = here.get(path);
      const next = canon(cur ?? null) === canon(start ?? null) ? agreed : settle(start, cur, { value: agreed });
      if (canon(next ?? null) !== canon(cur ?? null)) changes.set(path, next);
      if (agreed) base.set(path, agreed);
      else base.delete(path);
    }
    if (changes.size) write(changes);
  }

  async function syncItems() {
    const here = flatten(actions.snapshot());
    const settled = new Map<string, { start: Item | undefined; agreed: Item | undefined }>();
    const outgoing: string[] = [];
    for (const path of new Set([...here.keys(), ...base.keys(), ...cloud.keys()])) {
      const start = here.get(path);
      const there = cloud.get(path);
      const agreed = settle(baseOf(path, start), start, there);
      if (canon(agreed ?? null) === canon(there?.value ?? null)) settled.set(path, { start, agreed });
      else outgoing.push(path);
    }
    accept(settled);
    const next = async (): Promise<void> => {
      const path = outgoing.shift();
      if (!path || stopped) return;
      await push(path, flatten(actions.snapshot()).get(path));
      return next();
    };
    await Promise.all([1, 2, 3, 4, 5].map(next));
  }

  /** Returns how many photos other devices haven't finished uploading. */
  async function syncPhotos() {
    const wanted = new Set(actions.snapshot().memories.flatMap((m) => m.photoIds));
    let waiting = 0;
    for (const id of wanted) {
      if (stopped) return 0;
      const mine = await getPhoto(id);
      if (mine && !photos.has(id)) {
        const small = await shrink(mine, PHOTO_MAX);
        if (!small) continue; // can't be opened or shrunk in this browser; stays on this device
        await setDoc(photoDoc(id), { b: Bytes.fromUint8Array(new Uint8Array(await small.arrayBuffer())), type: small.type });
        photos.add(id);
      } else if (!mine) {
        const snap = await getDoc(photoDoc(id));
        if (!snap.exists()) {
          waiting++;
          continue;
        }
        await putPhoto(id, new Blob([(snap.data().b as Bytes).toUint8Array() as BlobPart], { type: snap.data().type }));
        photos.add(id);
      }
    }
    for (const id of [...photos]) {
      if (wanted.has(id) || stopped) continue;
      await deleteDoc(photoDoc(id));
      await deletePhoto(id);
      photos.delete(id);
    }
    return waiting;
  }

  async function cycle() {
    if (!ready || stopped) return;
    if (busy) return void (again = true);
    // The "online" event starts the next cycle; asking now would only hang.
    if (!navigator.onLine) return setStatus({ phase: "offline" });
    busy = true;
    setStatus({ phase: "syncing" });
    try {
      await syncItems();
      await saveMemo(user.uid, base, photos);
      const waiting = await syncPhotos();
      await saveMemo(user.uid, base, photos);
      if (stopped) return;
      setStatus({ phase: "synced", at: Date.now(), waiting });
      if (waiting) soon(RETRY);
    } catch (e) {
      if (stopped) return;
      report(e);
      soon(RETRY);
    } finally {
      busy = false;
      if (again && !stopped) {
        again = false;
        soon(200);
      }
    }
  }

  const report = (e: unknown) => {
    const code = (e as { code?: string }).code ?? "";
    if (code === "permission-denied") setStatus({ phase: "error", error: "The database refused access. Check that its rules match firestore.rules." });
    else if (code === "resource-exhausted") setStatus({ phase: "error", error: "Today's free quota is used up. Sync picks up again tomorrow." });
    else if (!navigator.onLine || code === "unavailable") setStatus({ phase: "offline" });
    else setStatus({ phase: "error", error: "Sync hit a problem and will keep trying." });
  };

  let offCloud = () => {};
  readMemo(user.uid).then((m) => {
    if (stopped) return;
    base = m.base;
    photos = m.photos;
    offCloud = onSnapshot(
      items,
      { includeMetadataChanges: true },
      (snap) => {
        snap.docChanges().forEach((c) => c.type !== "removed" && cloud.set(c.doc.id, c.doc.data().del ? {} : { value: JSON.parse(c.doc.data().v) }));
        if (snap.metadata.fromCache) return void (navigator.onLine || setStatus({ phase: "offline" }));
        ready = true;
        soon(50);
      },
      report,
    );
  });

  const offStore = subscribe(() => !busy && soon(1200));
  // Edits made mid-sync are caught by a second pass.
  const offBusy = subscribe(() => busy && (again = true));
  const online = () => soon(300);
  const offline = () => setStatus({ phase: "offline" });
  const hidden = () => document.visibilityState === "hidden" && cycle();
  window.addEventListener("online", online);
  window.addEventListener("offline", offline);
  document.addEventListener("visibilitychange", hidden);
  return () => {
    stopped = true;
    clearTimeout(timer);
    offCloud();
    offStore();
    offBusy();
    window.removeEventListener("online", online);
    window.removeEventListener("offline", offline);
    document.removeEventListener("visibilitychange", hidden);
  };
}

/** Only one tab talks to the cloud; the others pick changes up from it. */
function runInOneTab(user: User) {
  let stop: (() => void) | undefined;
  let release: (() => void) | undefined;
  let ended = false;
  const begin = () => {
    if (!ended) stop = run(user);
  };
  if (!navigator.locks) begin();
  else {
    const waiting = new AbortController();
    release = () => waiting.abort();
    navigator.locks
      .request("tb-sync", { signal: waiting.signal }, () => {
        begin();
        return new Promise<void>((done) => (release = done));
      })
      .catch(() => {});
    // Another tab has it: say so rather than spin forever.
    setTimeout(() => !stop && !ended && setStatus({ phase: "synced", at: Date.now(), waiting: 0 }), 1500);
  }
  return () => {
    ended = true;
    stop?.();
    release?.();
  };
}

let end: (() => void) | undefined;
onAuthStateChanged(auth, (user) => {
  end?.();
  end = undefined;
  if (!user) return setStatus({ phase: "signedout", email: undefined });
  setStatus({ phase: "connecting", email: user.email ?? "" });
  end = runInOneTab(user);
});

export const signIn = (email: string, password: string) => signInWithEmailAndPassword(auth, email, password);
export const signUp = (email: string, password: string) => createUserWithEmailAndPassword(auth, email, password);
export const resetPassword = (email: string) => sendPasswordResetEmail(auth, email);
export const signOut = () => fbSignOut(auth);
