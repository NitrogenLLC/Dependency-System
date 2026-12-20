// Fireside service worker: app shell works offline; live data (Supabase) is never cached.
const V = "fireside-v1", SHELL = ["./", "manifest.webmanifest", "icon-192.png", "icon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(V).then(c => Promise.all(SHELL.map(u => c.add(u).catch(() => {})))).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const r = e.request; if (r.method !== "GET") return; const u = new URL(r.url);
  if (/supabase\.(co|in)$/.test(u.hostname)) return;                       // never cache API / realtime
  const same = u.origin === location.origin;
  if (!same && !["script", "style", "font", "image"].includes(r.destination)) return; // e.g. YouTube iframes: leave alone
  if (same && r.mode === "navigate") {                                       // pages: network first, offline fallback
    e.respondWith(fetch(r).then(res => { const cp = res.clone(); caches.open(V).then(c => c.put("./", cp)); return res; }).catch(() => caches.match("./").then(x => x || caches.match(r)))); return; }
  e.respondWith(caches.match(r).then(hit => {                                // assets: stale-while-revalidate
    const net = fetch(r).then(res => { if (res && (res.ok || res.type === "opaque")) { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; }).catch(() => hit);
    return hit || net; }));
});
