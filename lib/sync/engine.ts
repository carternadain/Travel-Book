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
import { actions, subscribe } from "../store";
import { EMULATED, SYNC_CONFIG } from "./config";
import { baseOf, flatten, oneTab, readMemo, saveMemo, settle, write, type Cloud, type Item, type Items } from "./core";
import { canon } from "./merge";
import { setStatus } from "./status";

const app = initializeApp(SYNC_CONFIG!);
const auth = initializeAuth(app, { persistence: [indexedDBLocalPersistence, browserLocalPersistence] });
const db = getFirestore(app);
if (EMULATED) {
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
}

// ---------- The loop ----------

const PHOTO_MAX = 950_000;
const RETRY = 20_000;

function run(user: User): () => void {
  const items = collection(db, "users", user.uid, "items");
  const photoDoc = (id: string) => doc(db, "users", user.uid, "photos", id);
  const cloud = new Map<string, Cloud>();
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

  async function push(path: string, start: Item | undefined) {
    const ref = doc(items, path);
    const agreed = await runTransaction(db, async (t) => {
      const snap = await t.get(ref);
      const now: Cloud | undefined = snap.exists() ? (snap.data().del ? {} : { value: JSON.parse(snap.data().v) }) : undefined;
      const value = settle(baseOf(base, path, start), start, now);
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
      const agreed = settle(baseOf(base, path, start), start, there);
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

let end: (() => void) | undefined;
onAuthStateChanged(auth, (user) => {
  end?.();
  end = undefined;
  if (!user) return setStatus({ phase: "signedout", email: undefined });
  setStatus({ phase: "connecting", email: user.email ?? "" });
  // Another tab may already be on it: say so rather than spin forever.
  end = oneTab(() => run(user), () => setStatus({ phase: "synced", at: Date.now(), waiting: 0 }));
});

export const signIn = (email: string, password: string) => signInWithEmailAndPassword(auth, email, password);
export const signUp = (email: string, password: string) => createUserWithEmailAndPassword(auth, email, password);
export const resetPassword = (email: string) => sendPasswordResetEmail(auth, email);
export const signOut = () => fbSignOut(auth);
