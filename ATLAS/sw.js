// ATLAS service worker: network-first so a new deployment is picked up on the next load,
// with a cache fallback so the site still opens offline. Supabase API calls are never intercepted.
const CACHE = "atlas-runtime-v1";
const SHELL = ["./", "index.html", "library.html", "intelligence.html", "workspace.html", "moments.html", "css/style.css", "css/theme.css", "js/theme.js"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => {}).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("message", e => { if (e.data === "skipWaiting") self.skipWaiting(); });
self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET") return;
  const sameOrigin = url.origin === location.origin, cdn = url.hostname === "cdn.jsdelivr.net";
  if (!sameOrigin && !cdn) return;                                   // Supabase, fonts, etc. go straight to the network
  if (sameOrigin && url.pathname.endsWith("/version.json")) return; // always fresh
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(req, sameOrigin ? { cache: "no-cache" } : undefined);
      if (res && res.ok) cache.put(req, res.clone());
      return res;
    } catch {
      const hit = await cache.match(req, { ignoreSearch: false });
      if (hit) return hit;
      if (req.mode === "navigate") { const home = await cache.match("index.html"); if (home) return home; }
      throw new Error("offline");
    }
  })());
});
