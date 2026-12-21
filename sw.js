// Fodder offline support: app files cache-first, fonts cached as they load.
const CACHE = "fodder-v19";
const CORE = ["./", "./index.html", "./manifest.webmanifest", "./icon-180.png", "./icon-192.png", "./icon-512.png", "./splash/440x956.png"];
self.addEventListener("install", (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener("activate", (e) => { e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const isFont = url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (url.origin !== location.origin && !isFont) return;
  if (req.mode === "navigate") {
    // network first so updates arrive, cached copy when offline
    // the timestamp skips GitHub's 10-minute page cache, so a new version shows on the next open
    e.respondWith(fetch(new URL("./index.html?fresh=" + Date.now(), location.href), { cache: "no-store" }).then((res) => { if (!res.ok) throw new Error(res.status); const c = res.clone(); caches.open(CACHE).then((ca) => ca.put("./index.html", c)); return res; }).catch(() => caches.match("./index.html")));
    return;
  }
  e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((res) => { if (res.ok || res.type === "opaque") { const c = res.clone(); caches.open(CACHE).then((ca) => ca.put(req, c)); } return res; })));
});
