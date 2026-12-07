// Bei jeder Veröffentlichung mit geänderten App-Dateien die Version erhöhen.
const CACHE_VERSION = "v5";
const CACHE_PREFIX = "pantilist-" + self.registration.scope + "-";
const CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;
const ASSETS = [
    "./index.html",
    "./manifest.json",
    "./assets/css/style.css",
    "./assets/css/themes/theme-default.css",
    "./assets/css/themes/theme-forest.css",
    "./assets/css/themes/theme-diablo.css",
    "./assets/css/themes/theme-blackfantasy.css",
    "./assets/css/themes/theme-unicorn.css",
    "./assets/css/themes/theme-coreblue.css",
    "./assets/js/main.js",
    "./assets/js/ui.js",
    "./assets/js/list.js",
    "./assets/js/settings.js",
    "./assets/js/storage.js",
    "./assets/js/state.js",
    "./assets/js/categories.js",
    "./assets/js/favorites.js",
    "./assets/js/dragdrop.js",
    "./assets/img/icon-192.png",
    "./assets/img/icon-512.png"
];
const assetURLs = new Set(ASSETS.map(path => new URL(path, self.registration.scope).href));
const root = new URL("./", self.registration.scope);
const index = new URL("index.html", root);

self.addEventListener("install", event => {
    event.waitUntil(caches.open(CACHE_NAME).then(cache =>
        cache.addAll([...assetURLs].map(url => new Request(url, {cache: "reload"})))
    ));
    // Nicht sofort übernehmen: offene Tabs sollen keine gemischten App-Versionen laden.
});

self.addEventListener("activate", event => {
    event.waitUntil(caches.keys().then(keys => Promise.all(keys
        .filter(key => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME)
        .map(key => caches.delete(key)))));
});

self.addEventListener("fetch", event => {
    const request = event.request;
    if (request.method !== "GET") return;
    const url = new URL(request.url);
    if (url.origin !== root.origin) return;
    const isAppNavigation = request.mode === "navigate" &&
        (url.pathname === root.pathname || url.pathname === index.pathname);
    if (!isAppNavigation && !assetURLs.has(url.href)) return;
    const cacheKey = isAppNavigation ? index.href : url.href;
    // Nur bekannte, versionierte App-Dateien; keine API-Antworten oder Nutzerdaten cachen.
    event.respondWith(caches.open(CACHE_NAME)
        .then(cache => cache.match(cacheKey))
        .then(response => response || fetch(request))
        .catch(() => new Response("Offline: Datei nicht verfügbar.", {status: 503})));
});
