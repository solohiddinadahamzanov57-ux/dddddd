// Pages: network first, last good copy when offline. Hashed build files: cache first. API calls are never touched.
const CACHE = "bb-v1";
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const { request: r } = e;
  const url = new URL(r.url);
  if (r.method !== "GET" || url.origin !== location.origin || url.pathname.startsWith("/api/")) return;
  const store = (res) => {
    if (res.ok && !res.redirected) {
      const copy = res.clone();
      e.waitUntil(caches.open(CACHE).then((c) => c.put(r, copy)));
    }
    return res;
  };
  if (url.pathname.startsWith("/_next/static/")) e.respondWith(caches.match(r).then((hit) => hit || fetch(r).then(store)));
  else if (r.mode === "navigate") e.respondWith(fetch(r).then(store).catch(async () => (await caches.match(r)) || (await caches.match(`/${url.pathname.split("/")[1]}/orders`)) || Response.error()));
});
