const CACHE = "jp-garderobe-pwa-v4";
const PREFIX = "jp-garderobe-pwa-";
const SCOPE = new URL(self.registration.scope);
const local = (path) => new URL(path, SCOPE).href;

const CORE = [
  "./",
  "./manifest.webmanifest",
  "./pwa-install.js",
  "./favicon.svg",
  "./catalog.json",
  "./assets/index-v2-editorial.js?v=4",
  "./assets/index-v2-editorial.css?v=4",
  "./icons/apple-touch-icon.png",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-512-maskable.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(CORE.map((path) => new Request(local(path), { cache: "reload" })));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) => key.startsWith(PREFIX) && key !== CACHE)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

function cacheable(response) {
  return response && response.ok && response.status === 200 &&
    (response.type === "basic" || response.type === "default");
}

async function save(key, response) {
  if (!cacheable(response)) return;
  try {
    const cache = await caches.open(CACHE);
    await cache.put(key, response);
  } catch (_) {
    // The network response is still usable if storage is full.
  }
}

async function networkFirst(event, key) {
  try {
    const response = await fetch(event.request, { cache: "no-cache" });
    event.waitUntil(save(key, response.clone()));
    return response;
  } catch (error) {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(key);
    if (cached) return cached;
    if (event.request.mode === "navigate") {
      const shell = await cache.match(local("./"));
      if (shell) return shell;
    }
    throw error;
  }
}

async function cacheFirst(event) {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(event.request);
  if (cached) return cached;
  const response = await fetch(event.request);
  event.waitUntil(save(event.request, response.clone()));
  return response;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET" || request.headers.has("range")) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(SCOPE.pathname)) return;
  if (url.pathname === new URL(local("./sw.js")).pathname) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirst(event, local("./")));
    return;
  }

  const accept = request.headers.get("accept") || "";
  if (/\.(html|json|webmanifest)$/i.test(url.pathname) ||
      accept.includes("application/json") || accept.includes("text/html")) {
    event.respondWith(networkFirst(event, request));
    return;
  }

  const relative = url.pathname.slice(SCOPE.pathname.length);
  if (relative === "pwa-install.js") {
    event.respondWith(networkFirst(event, request));
    return;
  }
  if (/^(icons|cutouts|assets|demo|models)\//.test(relative) ||
      relative === "favicon.svg") {
    event.respondWith(cacheFirst(event));
  }
});
