// Compile the public shell policy into service-worker lifecycle listeners.
use super::*;
unsafe fn add(out: i32, value: &str) {
    json_push(out, s(value));
}
unsafe fn contains(rows: i32, value: i32) -> bool {
    (0..val_len(rows)).any(|i| val_eq(json_at(rows, i), value) != 0)
}
#[inline(never)]
pub(super) unsafe fn worker_parts(ui: i32, fields: i32) -> R<i32> {
    let out=json_new_arr();
    let policy = g(ui, "serviceWorker");
    let shell = list(policy, "shell")?;
    let network = list(policy, "networkOnly")?;
    let fresh = list(policy, "networkFirst")?;
    let prefix = g(policy, "cacheName");
    if !utf8(prefix)?.starts_with(b"prism-console-")
        || !eq(g(policy, "default"), "networkOnly")
        || !eq(g(policy, "install"), "publicShell")
        || !eq(g(policy, "activate"), "retirePreviousShell")
        || !eq(g(policy, "offline"), "sameRequest")
    {
        return Err("INVALID_CACHE_POLICY");
    }
    for endpoint in [
        "/mcp",
        "/graphql",
        "/.well-known/",
        "/oauth/",
        "/proposals.json",
    ] {
        if !contains(network, s(endpoint)) {
            return Err("MISSING_CACHE_EXCLUSION");
        }
    }
    let seen = json_new_obj();
    for i in 0..val_len(shell) {
        let path = json_at(shell, i);
        if ![
            "/",
            "/index.html",
            "/manager-app.js",
            "/brand-theme.css",
            "/manifest.webmanifest",
            "/favicon.ico",
            "/catalog/uor-foundation.json",
        ]
        .iter()
        .any(|p| eq(path, p))
            || json_get(seen, path) != 0
        {
            return Err("INVALID_SHELL_RESOURCE");
        }
        for j in 0..val_len(network) {
            let excluded = json_at(network, j);
            if json_type(excluded) != 3
                || val_len(excluded) == 0
                || str_starts_with(path, excluded) != 0
            {
                return Err("CONFLICTING_CACHE_POLICY");
            }
        }
        json_set(seen, path, json_from_bool(1));
    }
    for i in 0..val_len(fresh) {
        if !contains(shell, json_at(fresh, i)) {
            return Err("NETWORK_FIRST_OUTSIDE_SHELL");
        }
    }
    for (name, key) in [
        ("CACHE_PREFIX", "cacheName"),
        ("SHELL_URLS", "shell"),
        ("DYNAMIC_PREFIXES", "networkOnly"),
        ("NETWORK_FIRST", "networkFirst"),
    ] {
        add(out, "const ");
        add(out, name);
        add(out, " = ");
        json_push(out, json_stringify(g(policy, key), 0));
        add(out, ";\n");
    }
    add(out, "const CACHE_NAME = CACHE_PREFIX + '-' + ");
    json_push(out, json_stringify(g(fields, "source"), 0));
    add(
        out,
        r#";
function publicResponse(r) {
  return r.status === 200 && !r.redirected &&
    !/(?:private|no-store|no-cache)/i.test(r.headers.get('cache-control') || '') &&
    !/(?:cookie|authorization|\*)/i.test(r.headers.get('vary') || '');
}
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const files = await Promise.all(SHELL_URLS.map(async path => {
      const response = await fetch(path, {credentials:'omit', cache:'reload', redirect:'error'});
      if (!publicResponse(response)) throw Error('Shell response cannot be cached');
      return [path,response];
    }));
    const cache = await caches.open(CACHE_NAME);
    await Promise.all(files.map(([p,r]) => cache.put(p,r)));
    await self.skipWaiting();
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith('prism-console-') && key !== CACHE_NAME) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});
self.addEventListener('fetch', event => {
  const req = event.request;
  const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== self.location.origin || url.search ||
      req.cache === 'no-store' || [...req.headers.keys()].some(h => /^(authorization|range|x-uor-)/i.test(h)) ||
      DYNAMIC_PREFIXES.some(p => url.pathname.startsWith(p)) || !SHELL_URLS.includes(url.pathname)) return;
  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    if (!NETWORK_FIRST.includes(url.pathname)) {
      const hit = await cache.match(req);
      if (hit) return hit;
    }
    let response;
    try { response = await fetch(req, {credentials:'omit',redirect:'error'}); }
    catch { return (await cache.match(req)) || Response.error(); }
    if (publicResponse(response)) {
      try { await cache.put(req, response.clone()); } catch {}
    }
    return response;
  })());
});
"#,
    );
    Ok(out)
}
