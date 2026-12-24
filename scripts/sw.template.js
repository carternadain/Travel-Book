// Offline support. scripts/postbuild.mjs fills in the file list on every build,
// so a new deploy is a new version and old files are cleaned up.
const VERSION = "__VERSION__";
const FILES = __FILES__;
const APP = `app-${VERSION}`;
const MEDIA = "media-v1"; // photos, flags and map tiles you've already seen
const MEDIA_MAX = 400;
const MEDIA_HOSTS = /(^|\.)(wikimedia\.org|flagcdn\.com|tile\.openstreetmap\.org)$/;

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(APP).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: "reload" })))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("app-") && k !== APP).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function saved(req) {
  // Query strings (?id=…) don't change the file, and neither does a missing trailing slash.
  const opts = { ignoreSearch: true, ignoreVary: true };
  return caches.match(req, opts).then((hit) => hit || (req.mode === "navigate" ? caches.match(req.url.split(/[?#]/)[0] + "/", opts) : undefined));
}

async function fresh(req) {
  // Newest version when online, the saved one when not.
  try {
    const res = await fetch(req);
    return res.ok || res.type === "opaqueredirect" ? res : (await saved(req)) || res;
  } catch (err) {
    const hit = await saved(req);
    if (hit) return hit;
    throw err;
  }
}

async function once(req, name) {
  const cache = await caches.open(name);
  const hit = await cache.match(req, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) cache.put(req, res.clone()).catch(() => {});
  return res;
}

async function media(req) {
  const cache = await caches.open(MEDIA);
  const hit = await cache.match(req, { ignoreVary: true });
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok || res.type === "opaque") {
    cache.put(req, res.clone()).then(async () => {
      const keys = await cache.keys();
      await Promise.all(keys.slice(0, Math.max(0, keys.length - MEDIA_MAX)).map((k) => cache.delete(k)));
    }).catch(() => {});
  }
  return res;
}

self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin === location.origin) {
    // Hashed build files never change; everything else prefers the network.
    if (url.pathname.includes("/_next/static/")) e.respondWith(once(request, APP));
    else e.respondWith(fresh(request));
  } else if (request.destination === "image" && MEDIA_HOSTS.test(url.hostname)) {
    e.respondWith(media(request));
  }
});
