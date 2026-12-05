const SHELL_CACHE = "nightnook-shell-v5";
const AUDIO_CACHE = "nightnook-audio-v1";
const SHELL_ASSETS = [
  "./",
  "./index.html",
  "./styles.css",
  "./app.js",
  "./sounds.js",
  "./manifest.webmanifest",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/icon-maskable-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE)
      .then((cache) => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys
          .filter((key) => key !== SHELL_CACHE && key !== AUDIO_CACHE)
          .map((key) => caches.delete(key))
      ))
      .then(() => self.clients.matchAll({ type: "window", includeUncontrolled: true }))
      .then((clients) => {
        clients.forEach((client) => {
          client.postMessage({ type: "APP_UPDATED" });
        });
      })
      .then(() => self.clients.claim())
  );
});

async function normalizedAudioResponse(response) {
  const contentType = (response.headers.get("Content-Type") || "").toLowerCase();
  if (contentType === "audio/mpeg" || contentType === "audio/wav") return response;
  if (!response.ok) return response;
  const headers = new Headers(response.headers);
  const isWav = new URL(response.url || "https://local/").pathname.toLowerCase().endsWith(".wav");
  headers.set("Content-Type", isWav ? "audio/wav" : "audio/mpeg");
  headers.delete("Content-Encoding");
  headers.delete("Content-Length");
  return new Response(await response.clone().blob(), {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function cacheFirst(cacheName, request) {
  const cache = await caches.open(cacheName);
  const cached = await cache.match(request);
  if (cached) {
    const type = (cached.headers.get("Content-Type") || "").toLowerCase();
    if (type === "audio/mpeg" || type === "audio/wav") return cached;
    const fixed = await normalizedAudioResponse(cached);
    await cache.put(request, fixed.clone());
    return fixed;
  }
  const response = await fetch(request);
  if (response && response.ok) {
    const normalized = await normalizedAudioResponse(response.clone());
    await cache.put(request, normalized.clone());
  }
  return normalizedAudioResponse(response);
}

async function shellRequest(request) {
  const cache = await caches.open(SHELL_CACHE);
  if (request.mode === "navigate") {
    try {
      const response = await fetch(request);
      if (response && response.ok) await cache.put(request, response.clone());
      return response;
    } catch {
      return (await cache.match(request))
        || (await cache.match("./index.html"))
        || (await cache.match("./"))
        || new Response("夜隅暂时离线", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } });
    }
  }
  try {
    const response = await fetch(request);
    if (response && response.ok) await cache.put(request, response.clone());
    return response;
  } catch {
    const cached = await cache.match(request);
    if (cached) return cached;
    throw new Error("Offline and not cached");
  }
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (url.pathname.includes("/assets/sounds/")) {
    event.respondWith(cacheFirst(AUDIO_CACHE, request));
    return;
  }

  event.respondWith(shellRequest(request));
});

self.addEventListener("message", (event) => {
  if (event.data?.type === "SKIP_WAITING") self.skipWaiting();
  if (event.data?.type !== "CACHE_SOUNDS") return;

  const urls = Array.isArray(event.data.urls) ? event.data.urls : [];
  event.waitUntil((async () => {
    const cache = await caches.open(AUDIO_CACHE);
    let done = 0;
    let failed = 0;
    for (const url of urls) {
      try {
        const existing = await cache.match(url);
        if (!existing) {
          const response = await fetch(url);
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          await cache.put(url, response);
        }
        done += 1;
      } catch {
        failed += 1;
      }
      if (event.source) {
        event.source.postMessage({
          type: "CACHE_SOUNDS_PROGRESS",
          done,
          total: urls.length,
          failed
        });
      }
    }
  })());
});
