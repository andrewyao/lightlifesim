// Makes LifeSim open offline and load fast the second time.
//
// The page itself is network-first, so a deploy shows up on the next visit.
// Everything else it loads (the hashed wasm and js, the `?v=<hash>` assets,
// the icons) never changes at a URL, so it is cache-first. The room list
// and the room sockets are live and pass straight through.
//
// scripts/deploy-web.sh stamps VERSION; a new one installs, takes over, and
// drops every older cache, the TS app's workbox caches included.

const VERSION = "dev";
const CACHE = `lifesim-${VERSION}`;

self.addEventListener("install", () => self.skipWaiting());

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      // A page still running the TS app would keep running it until a reload.
      const fromWorkbox = names.some((n) => n.startsWith("workbox-"));
      await Promise.all(names.filter((n) => n !== CACHE).map((n) => caches.delete(n)));
      await self.clients.claim();
      if (fromWorkbox) {
        const windows = await self.clients.matchAll({ type: "window" });
        windows.forEach((w) => w.navigate(w.url));
      }
    })(),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  const scope = new URL(self.registration.scope);
  if (req.method !== "GET" || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname)) {
    return;
  }
  const rest = url.pathname.slice(scope.pathname.length);
  if (rest === "rooms" || rest.startsWith("ws/")) {
    return;
  }
  event.respondWith(req.mode === "navigate" ? networkFirst(req) : cacheFirst(req));
});

async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  try {
    const res = await fetch(req);
    if (res.ok) {
      await cache.put(req, res.clone());
    }
    return res;
  } catch (err) {
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) {
      return hit;
    }
    throw err;
  }
}

async function cacheFirst(req) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(req);
  if (hit) {
    return hit;
  }
  const res = await fetch(req);
  if (res.ok) {
    await cache.put(req, res.clone());
  }
  return res;
}
