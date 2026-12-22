/* Source Model Kappa: blake3:e601a589d358fafa1f125dca2c4010fdc25da1cec5c32811d3e02f31387fbb26 — Prism Console Service Worker v1.52.0 — W3C Service Worker */
const CACHE_NAME = 'prism-console-v1520-netfirst';
const SHELL_URLS = ['/', '/index.html', '/brand-theme.css', '/manager-app.js', '/manifest.webmanifest', '/favicon.ico', '/catalog/uor-foundation.json'];
const DYNAMIC_PREFIXES = ['/mcp', '/mcp-snapshot.json', '/proposals.json', '/.well-known/', '/oauth/', '/artifacts/otel-'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE_NAME).then((c) => c.addAll(SHELL_URLS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin !== self.location.origin) return;
  if (DYNAMIC_PREFIXES.some((p) => u.pathname.startsWith(p))) return;

  if (req.mode === 'navigate' || u.pathname === '/' || u.pathname === '/index.html' || u.pathname === '/manager-app.js' || u.pathname === '/brand-theme.css') {
    event.respondWith(
      fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => caches.match(req).then((c) => c || (u.pathname === '/' || u.pathname === '/index.html' ? caches.match('/index.html') : Response.error()))),
    );
    return;
  }

  event.respondWith(
    caches.match(req).then((cached) => {
      const net = fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((c) => c.put(req, copy)).catch(() => {});
        }
        return res;
      }).catch(() => cached || Response.error());
      return cached || net;
    }),
  );
});
