/* Shift Closing - OCR-aware offline cache */
"use strict";

var CACHE_VERSION = "shift-closing-v2";

/*
 * These files are optional until the tesseract/ directory is uploaded.
 * Once present, install caches them for offline use.
 * Tesseract.js v5 corePath must point to a directory containing all 4 builds.
 */
var PRECACHE = [
  "./",
  "index.html",
  "sw.js",
  "tesseract/tesseract.min.js",
  "tesseract/worker.min.js",
  "tesseract/core/tesseract-core.wasm.js",
  "tesseract/core/tesseract-core-simd.wasm.js",
  "tesseract/core/tesseract-core-lstm.wasm.js",
  "tesseract/core/tesseract-core-simd-lstm.wasm.js",
  "tesseract/core/tesseract-core.wasm",
  "tesseract/core/tesseract-core-simd.wasm",
  "tesseract/core/tesseract-core-lstm.wasm",
  "tesseract/core/tesseract-core-simd-lstm.wasm",
  "tesseract/lang/eng.traineddata.gz"
];

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(async function (cache) {
      /* Do not fail the whole SW install if optional OCR files are not uploaded yet. */
      await Promise.all(PRECACHE.map(async function (path) {
        try {
          var response = await fetch(path, { cache: "reload" });
          if (response.ok) await cache.put(path, response);
        } catch (error) {
          /* Missing assets are fetched normally until they are added to the repository. */
        }
      }));
      await self.skipWaiting();
    })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (key) {
        return key !== CACHE_VERSION;
      }).map(function (key) {
        return caches.delete(key);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

async function cacheResponse(request, response) {
  if (response && response.ok && response.type !== "opaque") {
    try {
      var cache = await caches.open(CACHE_VERSION);
      await cache.put(request, response.clone());
    } catch (error) {}
  }
  return response;
}

self.addEventListener("fetch", function (event) {
  var request = event.request;
  if (request.method !== "GET") return;

  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  var isPage = request.mode === "navigate" ||
    /(^|\/)(index\.html)?$/.test(url.pathname);

  if (isPage) {
    event.respondWith((async function () {
      var cached = await caches.match(request, { ignoreSearch: true });
      var network = fetch(request).then(function (response) {
        return cacheResponse(request, response);
      }).catch(function () { return cached; });
      return cached || network;
    })());
    return;
  }

  /* Local OCR assets: cache-first, then save successful network response. */
  event.respondWith((async function () {
    var cached = await caches.match(request);
    if (cached) return cached;
    var response = await fetch(request);
    return cacheResponse(request, response);
  })());
});
