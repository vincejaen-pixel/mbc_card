/* Offline shell plus the scanner engine, cached when this worker installs. */
const CACHE = "mbc-card-v2";

const ASSETS = [
  "./",
  "./index.html",
  "./app.css",
  "./manifest.webmanifest",
  "./brands.json",
  "./js/app.js",
  "./js/vcard.js",
  "./js/parse.js",
  "./js/logo.js",
  "./js/qrtext.js",
  "./vendor/qrcode.js",
  "./vendor/jsQR.js",
  "./vendor/tesseract/tesseract.min.js",
  "./vendor/tesseract/worker.min.js",
  "./assets/mbc-logo-white.svg",
  "./assets/Inter-Regular.woff2",
  "./assets/Inter-Medium.woff2",
  "./assets/Inter-SemiBold.woff2",
  "./assets/logo-dzrh-white.png",
  "./assets/logo-dzrhtv-circle.png",
  "./assets/logo-loveradio-cut.png",
  "./assets/logo-yes-101-cut.png",
  "./assets/logo-easyrock-cut.png",
  "./assets/logo-radyonatin-cut.png",
  "./assets/logo-aksyon-cut.png",
  "./assets/favicon-32.png",
  "./assets/apple-touch-icon.png",
  "./assets/icon-192.png",
  "./assets/icon-512.png",
  "./assets/icon-maskable-192.png",
  "./assets/icon-maskable-512.png",
];

/* LSTM cores (SIMD and plain) and English traineddata. The worker picks one core. */
const OCR_URLS = [
  "https://cdn.jsdelivr.net/npm/tesseract.js-core@v5.1.1/tesseract-core-simd-lstm.wasm.js",
  "https://cdn.jsdelivr.net/npm/tesseract.js-core@v5.1.1/tesseract-core-lstm.wasm.js",
  "https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      await cache.addAll(ASSETS);
      await Promise.all(
        OCR_URLS.map(async (url) => {
          try {
            const response = await fetch(url, { mode: "cors" });
            if (response.ok) await cache.put(url, response);
          } catch (err) {
            /* The shell still installs. A later visit retries below. */
          }
        })
      );
      await self.skipWaiting();
    })()
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key)));
      const cache = await caches.open(CACHE);
      await Promise.all(
        OCR_URLS.map(async (url) => {
          if (await cache.match(url)) return;
          try {
            const response = await fetch(url, { mode: "cors" });
            if (response.ok) await cache.put(url, response);
          } catch (err) {
            /* still offline until a network install succeeds */
          }
        })
      );
      await self.clients.claim();
    })()
  );
});

function isAppShell(url) {
  return (
    url.pathname.endsWith("/") ||
    url.pathname.endsWith(".html") ||
    url.pathname.endsWith(".js") ||
    url.pathname.endsWith(".css") ||
    url.pathname.endsWith(".json") ||
    url.pathname.endsWith(".webmanifest")
  );
}

function isOcrRequest(url) {
  return OCR_URLS.includes(url.href);
}

async function networkFirst(request) {
  try {
    const fresh = await fetch(request);
    if (fresh && fresh.ok) {
      const cache = await caches.open(CACHE);
      cache.put(request, fresh.clone());
    }
    return fresh;
  } catch (err) {
    const cached = await caches.match(request);
    if (cached) return cached;
    if (request.mode === "navigate") {
      const shell = await caches.match("./index.html");
      if (shell) return shell;
    }
    throw err;
  }
}

async function cacheFirst(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const fresh = await fetch(request);
  if (fresh && fresh.ok) {
    const cache = await caches.open(CACHE);
    cache.put(request, fresh.clone());
  }
  return fresh;
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (isOcrRequest(url)) {
    event.respondWith(cacheFirst(request));
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (request.mode === "navigate" || isAppShell(url)) {
    event.respondWith(networkFirst(request));
    return;
  }
  event.respondWith(cacheFirst(request));
});
