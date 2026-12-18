/* Offline support: keeps a copy of every page and file the student has opened.
   Bump VERSION after publishing big changes so everyone gets the new files. */
const VERSION = "rq-v1";
const CORE = ["./", "index.html", "app/style.css", "app/app.js", "app/check.js", "content/catalog.js", "content/parent.js", "manifest.webmanifest", "app/icon-192.png", "app/icon-512.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async c => {
    const hit = await c.match(e.request);
    const net = fetch(e.request).then(r => { if (r.ok) c.put(e.request, r.clone()); return r; }).catch(() => hit);
    return hit || net;
  }));
});
