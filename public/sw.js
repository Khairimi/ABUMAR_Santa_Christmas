/* ABUMAR service worker. Deliberately tiny and safe:
   - caches ONLY versioned, public static files (/_next/static/* are content-hashed, /icons/*), cache-first;
   - never touches HTML pages, /api/* (game state, PINs, sessions, results) or anything with cookies/authorization;
   - no skipWaiting / clients.claim, so an update never reloads or changes a page in the middle of a game. */
const CACHE = "abumar-static-v1";
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith("abumar-static-") && k !== CACHE).map((k) => caches.delete(k))))); });
self.addEventListener("fetch", (e) => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== "GET" || u.origin !== self.location.origin) return;
  if (!(u.pathname.startsWith("/_next/static/") || u.pathname.startsWith("/icons/"))) return; // everything else: straight to the network
  e.respondWith(caches.open(CACHE).then(async (c) => { const hit = await c.match(r); if (hit) return hit; const res = await fetch(r); if (res.ok && res.type === "basic") c.put(r, res.clone()); return res; }));
});
