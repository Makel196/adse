const CACHE_NAME = "adse-cache-2.14.0-20261213143723224";
const STATIC_ASSETS = [
  "./",
  "./index.html",
  "./assets/app.js?v=2.14.0-20261213143723224",
  "./assets/app.css?v=2.14.0-20261213143723224",
  "./manifest.webmanifest",
  "./icons/icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png",
  "./icons/apple-touch-icon.png",
  "./fonts/Manrope_400Regular.ttf",
  "./fonts/Manrope_500Medium.ttf",
  "./fonts/Manrope_600SemiBold.ttf",
  "./fonts/Manrope_700Bold.ttf",
  "./fonts/Manrope_800ExtraBold.ttf",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(STATIC_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter(
              (key) => key.startsWith("adse-cache-") && key !== CACHE_NAME,
            )
            .map((key) => caches.delete(key)),
        ),
      ),
  );
  self.clients.claim();
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // version.json asla cache'lenmez — her zaman canlı sürümü kontrol eder
  if (
    url.pathname.endsWith("/version.json") ||
    url.pathname === "/version.json"
  ) {
    event.respondWith(fetch(request, { cache: "no-store" }));
    return;
  }

  const isPageRequest =
    request.mode === "navigate" ||
    url.pathname.endsWith(".html");
  const isAppShell =
    isPageRequest ||
    url.pathname.endsWith("/assets/app.js") ||
    url.pathname.endsWith("/assets/app.css");

  if (isAppShell) {
    event.respondWith(
      fetch(request, { cache: "no-store" })
        .then((response) => {
          if (response.ok) {
            const clone = response.clone();
            caches
              .open(CACHE_NAME)
              .then((cache) => cache.put(request, clone))
              .catch(() => undefined);
          }
          return response;
        })
        .catch(() =>
          caches
            .match(request)
            .then((cached) => {
              if (cached) return cached;
              if (!isPageRequest) return Response.error();
              return caches
                .match("./index.html")
                .then((page) => page ?? Response.error());
            }),
        ),
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) return cached;
      return fetch(request).then((response) => {
        if (response.ok) {
          const clone = response.clone();
          caches
            .open(CACHE_NAME)
            .then((cache) => cache.put(request, clone))
            .catch(() => undefined);
        }
        return response;
      });
    }),
  );
});
