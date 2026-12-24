"use client";

// Direct sync between two of your own devices: no account and no database. A shared
// code gives them a meeting place (the free PeerJS service, which only introduces
// them) and an encryption key it never sees. Then they talk straight to each other
// whenever both have the app open. Loaded only once you've paired something.

import Peer, { type DataConnection } from "peerjs";
import { getPhoto, putPhoto } from "../photos";
import { actions, subscribe } from "../store";
import { baseOf, flatten, newMark, oneTab, readMemo, saveMemo, settle, write, type Item, type Items } from "./core";
import { canon } from "./merge";
import { setStatus } from "./status";

type Msg =
  | { t: "hello"; v: 1; device: string; name: string }
  | { t: "items"; mark?: string; items: [string, Item][] } // guest → host: everything I have
  | { t: "agreed"; mark: string; items: [string, Item][] } // host → guest: the merged result
  | { t: "changed" } // host → guest: please send yours again
  | { t: "want"; id: string }
  | { t: "photo"; id: string; type: string } // followed by the bytes
  | { t: "nophoto"; id: string }
  | { t: "ping" };

// ---------- Turning the code into a meeting place and a key ----------

async function secrets(code: string) {
  const enc = new TextEncoder();
  const raw = await crypto.subtle.importKey("raw", enc.encode(code), "PBKDF2", false, ["deriveBits", "deriveKey"]);
  const how = (salt: string) => ({ name: "PBKDF2", hash: "SHA-256", iterations: 200_000, salt: enc.encode(salt) });
  const room = new Uint8Array(await crypto.subtle.deriveBits(how("travel-book room"), raw, 128));
  const key = await crypto.subtle.deriveKey(how("travel-book key"), raw, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
  return { room: "travelbook-" + [...room].map((b) => b.toString(16).padStart(2, "0")).join(""), key };
}

async function seal(key: CryptoKey, msg: Msg, bytes: Uint8Array = new Uint8Array()) {
  const head = new TextEncoder().encode(JSON.stringify(msg));
  const plain = new Uint8Array(4 + head.length + bytes.length);
  new DataView(plain.buffer).setUint32(0, head.length);
  plain.set(head, 4);
  plain.set(bytes, 4 + head.length);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const body = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain));
  const out = new Uint8Array(12 + body.length);
  out.set(iv);
  out.set(body, 12);
  return out;
}

async function unseal(key: CryptoKey, data: ArrayBuffer | Uint8Array): Promise<{ msg: Msg; bytes: Uint8Array }> {
  const all = data instanceof Uint8Array ? data : new Uint8Array(data);
  const plain = new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: all.slice(0, 12) }, key, all.slice(12)));
  const n = new DataView(plain.buffer).getUint32(0);
  return { msg: JSON.parse(new TextDecoder().decode(plain.subarray(4, 4 + n))), bytes: plain.slice(4 + n) };
}

function deviceId() {
  let id = localStorage.getItem("tb-device");
  if (!id) localStorage.setItem("tb-device", (id = newMark()));
  return id;
}
function deviceName() {
  const ua = navigator.userAgent;
  return /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android phone" : /Windows/.test(ua) ? "Windows PC" : /Mac/.test(ua) ? "Mac" : "other device";
}

// ---------- One conversation ----------

const fingerprint = () => canon([...flatten(actions.snapshot())].sort(([a], [b]) => (a < b ? -1 : 1)));

/** `host` does the merging, so both ends always finish with the same result. */
function talk(conn: DataConnection, key: CryptoKey, host: boolean, onEnd: () => void, onName: (n: string) => void) {
  let who = "";
  let ended = false;
  let heard = Date.now();
  let sent: Items | undefined; // guest: what I had when I asked; set until the answer comes
  let askAgain = false;
  let agreed = ""; // fingerprint of the last result, to stay quiet when nothing changed
  let timer: ReturnType<typeof setTimeout> | undefined;
  let queue: Promise<unknown> = Promise.resolve();
  const missing = new Set<string>();

  const say = async (m: Msg, bytes?: Uint8Array) => {
    const box = await seal(key, m, bytes);
    if (!ended && conn.open) conn.send(box);
  };
  const end = () => {
    if (ended) return;
    ended = true;
    clearTimeout(timer);
    clearInterval(beat);
    offStore();
    conn.close();
    onEnd();
  };
  const beat = setInterval(() => (Date.now() - heard > 25_000 ? end() : say({ t: "ping" })), 8_000);

  async function ask() {
    // One question at a time, or an old answer could undo a newer edit.
    if (sent) return void (askAgain = true);
    sent = new Map();
    setStatus({ phase: "syncing" });
    const { mark } = await readMemo(`pair-${who}`);
    sent = flatten(actions.snapshot());
    await say({ t: "items", mark, items: [...sent] });
  }

  async function photos() {
    missing.clear();
    for (const id of new Set(actions.snapshot().memories.flatMap((m) => m.photoIds))) if (!(await getPhoto(id))) missing.add(id);
    next();
  }
  /** One at a time, so a big album doesn't flood a phone connection. */
  function next() {
    setStatus({ phase: missing.size ? "syncing" : "synced", at: Date.now(), waiting: missing.size });
    const [id] = missing;
    if (id) say({ t: "want", id });
  }

  const handle: { [K in Msg["t"]]?: (m: Extract<Msg, { t: K }>, bytes: Uint8Array) => Promise<void> | void } = {
    hello(m) {
      who = m.device;
      onName(m.name);
      if (!host) return ask();
    },
    async items(m) {
      if (!host || !who) return;
      setStatus({ phase: "syncing" });
      const memo = await readMemo(`pair-${who}`);
      const base: Items = memo.mark && memo.mark === m.mark ? memo.base : new Map();
      const there = new Map(m.items);
      const here = flatten(actions.snapshot());
      const result: Items = new Map();
      const changes = new Map<string, Item | undefined>();
      for (const path of new Set([...here.keys(), ...there.keys(), ...base.keys()])) {
        const mine = here.get(path);
        const theirs = there.get(path);
        // Missing over there: deleted if we'd agreed on it before, otherwise just new here.
        const value = settle(baseOf(base, path, mine), mine, theirs ? { value: theirs } : base.has(path) ? {} : undefined);
        if (value) result.set(path, value);
        if (canon(value ?? null) !== canon(mine ?? null)) changes.set(path, value);
      }
      if (changes.size) write(changes);
      agreed = fingerprint();
      const mark = newMark();
      await saveMemo(`pair-${who}`, result, undefined, mark);
      await say({ t: "agreed", mark, items: [...result] });
      await photos();
    },
    async agreed(m) {
      if (host || !sent) return;
      const before = sent;
      sent = undefined;
      const result: Items = new Map(m.items);
      const here = flatten(actions.snapshot());
      const changes = new Map<string, Item | undefined>();
      for (const path of new Set([...result.keys(), ...here.keys()])) {
        const [was, cur, value] = [before.get(path), here.get(path), result.get(path)];
        // Keep anything typed while the other device was working it out.
        const final = canon(was ?? null) === canon(cur ?? null) ? value : settle(was, cur, { value });
        if (canon(final ?? null) !== canon(cur ?? null)) changes.set(path, final);
      }
      if (changes.size) write(changes);
      await saveMemo(`pair-${who}`, result, undefined, m.mark);
      agreed = canon([...result].sort(([a], [b]) => (a < b ? -1 : 1)));
      if (askAgain || fingerprint() !== agreed) {
        askAgain = false;
        nudge();
      }
      await photos();
    },
    changed() {
      if (!host) return ask();
    },
    async want(m) {
      const blob = await getPhoto(m.id);
      if (blob) await say({ t: "photo", id: m.id, type: blob.type }, new Uint8Array(await blob.arrayBuffer()));
      else await say({ t: "nophoto", id: m.id });
    },
    async photo(m, bytes) {
      await putPhoto(m.id, new Blob([bytes as BlobPart], { type: m.type }));
      missing.delete(m.id);
      next();
    },
    nophoto(m) {
      missing.delete(m.id);
      next();
    },
  };

  function nudge() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (ended || !who || fingerprint() === agreed) return;
      if (host) say({ t: "changed" });
      else ask();
    }, 900);
  }
  const offStore = subscribe(nudge);

  conn.on("data", (data) => {
    heard = Date.now();
    queue = queue
      .then(async () => {
        if (ended) return;
        const { msg, bytes } = await unseal(key, data as ArrayBuffer);
        await (handle[msg.t] as ((m: Msg, b: Uint8Array) => unknown) | undefined)?.(msg, bytes);
      })
      .catch(end); // wrong key or garbled: hang up
  });
  conn.on("close", end);
  conn.on("error", end);
  say({ t: "hello", v: 1, device: deviceId(), name: deviceName() });
  return end;
}

// ---------- Finding each other, and again after every nap or network change ----------

function meet(code: string): () => void {
  let stopped = false;
  let peer: Peer | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const calls = new Set<() => void>();
  const names = new Map<object, string>();
  let secret: Awaited<ReturnType<typeof secrets>>;

  const waiting = () => setStatus({ phase: navigator.onLine ? "waiting" : "offline", peer: undefined });
  const retry = (ms: number) => {
    clearTimeout(timer);
    if (!stopped) timer = setTimeout(attempt, ms);
  };
  const drop = () => {
    const p = peer;
    peer = undefined;
    [...calls].forEach((end) => end());
    p?.destroy();
  };
  const begin = (conn: DataConnection, host: boolean, onEnd: () => void) => {
    const id = {};
    const end = talk(
      conn,
      secret.key,
      host,
      () => {
        calls.delete(end);
        names.delete(id);
        if (!calls.size && !stopped) waiting();
        onEnd();
      },
      (n) => {
        names.set(id, n);
        setStatus({ peer: [...names.values()].join(" and ") });
      },
    );
    calls.add(end);
  };

  /** First one here waits at the meeting place; anyone after that calls them. */
  function attempt() {
    if (stopped || calls.size) return;
    drop();
    if (!navigator.onLine) return waiting();
    waiting();
    const p = (peer = new Peer(secret.room));
    p.on("connection", (conn) => conn.on("open", () => begin(conn, true, () => {})));
    p.on("disconnected", () => p === peer && !calls.size && retry(3000));
    p.on("error", (e) => {
      if (p !== peer) return;
      if (e.type === "unavailable-id") return join();
      if (!calls.size) retry(10_000);
    });
  }

  function join() {
    drop();
    const p = (peer = new Peer());
    p.on("open", () => {
      const conn = p.connect(secret.room, { reliable: true });
      conn.on("open", () => {
        clearTimeout(timer);
        begin(conn, false, () => p === peer && retry(1000 + Math.random() * 1500));
      });
    });
    p.on("error", () => p === peer && !calls.size && retry(1500 + Math.random() * 2000));
    retry(12_000); // nobody picked up
  }

  const wake = () => document.visibilityState === "visible" && !calls.size && retry(100);
  const online = () => retry(300);
  const offline = () => (drop(), waiting());
  secrets(code).then((s) => {
    secret = s;
    if (stopped) return;
    attempt();
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", online);
    window.addEventListener("offline", offline);
  }).catch(() => setStatus({ phase: "error", error: "Pairing needs a secure (https) page." }));
  return () => {
    stopped = true;
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", wake);
    window.removeEventListener("online", online);
    window.removeEventListener("offline", offline);
    drop();
  };
}

let stop: (() => void) | undefined;
export function startPair(code: string) {
  stop?.();
  setStatus({ phase: "waiting", mode: "pair", peer: undefined });
  stop = oneTab(() => meet(code), () => setStatus({ phase: "synced", at: Date.now(), waiting: 0 }));
}
export function stopPair() {
  stop?.();
  stop = undefined;
  setStatus({ phase: "off", mode: undefined, peer: undefined });
}
