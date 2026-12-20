// Bei jeder Veröffentlichung mit geänderten App-Dateien die Version erhöhen.
const CACHE_VERSION = "v101";
const CACHE_PREFIX = "pantilist-" + self.registration.scope + "-";
const CACHE_NAME = CACHE_PREFIX + CACHE_VERSION;
const ASSETS = [
    "./assets/css/trip.css",
    "./assets/css/refinements.css",
    "./assets/js/trip.js",
    "./index.html",
    "./datenschutz.html",
    "./manifest.json",
    "./assets/css/style.css",
    "./assets/css/shopping.css",
    "./assets/css/themes/theme-default.css",
    "./assets/css/themes/theme-forest.css",
    "./assets/css/themes/theme-diablo.css",
    "./assets/css/themes/theme-blackfantasy.css",
    "./assets/css/themes/theme-unicorn.css",
    "./assets/css/themes/theme-coreblue.css",
    "./assets/js/main.js",
    "./assets/js/ui.js",
    "./assets/js/list.js",
    "./assets/js/history.js",
    "./assets/js/catalog.js",
    "./assets/js/dialogs.js",
    "./assets/js/backup.js",
    "./assets/js/recovery.js",
    "./assets/js/family-config.js",
    "./assets/js/family-api.js",
    "./assets/js/family-session.js",
    "./assets/js/family-ui.js",
    "./assets/js/feedback.js",
    "./assets/js/family-invite.js",
    "./assets/js/vendor/qrcode.js",
    "./assets/js/family-profile.js",
    "./assets/js/family-shopping.js",
    "./assets/js/family-outbox.js",
    "./assets/js/family-inbox.js",
    "./assets/js/family-push.js",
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
// A separate registration for device notices must never cache or control the app.
const noticesOnly = self.registration.scope.endsWith("/_device-notices/");
const root = new URL(noticesOnly?"../":"./", self.registration.scope);
const index = new URL("index.html", root);

if(!noticesOnly){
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

// Ein bewusst ausgelöstes Update darf keine anderen geöffneten App-Tabs unterbrechen.
self.addEventListener("message", event => {
    if (event.data?.type !== "ACTIVATE_UPDATE" || !event.source?.id) return;
    event.waitUntil((async () => {
        const clients = await self.clients.matchAll({type:"window", includeUncontrolled:true});
        const appClients = clients.filter(client => client.url.startsWith(self.registration.scope));
        if (appClients.some(client => client.id !== event.source.id)) {
            event.source.postMessage({type:"UPDATE_BLOCKED"});
            return;
        }
        await self.skipWaiting();
    })());
});

self.addEventListener("fetch", event => {
    const request = event.request;
    if (request.method !== "GET") return;
    const url = new URL(request.url);
    url.hash = "";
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

}

// Family 04b: receive only a fixed generic event, only on the development host.
// Never display user-provided text, household IDs, article names or payload URLs.
const pushPreview = root.protocol==="https:"&&root.hostname==="pantilist-git-feature-family-foundation-p4ntimus-projects.vercel.app";
const pushTag="pantilist-family-request";
self.addEventListener("push",event=>{
    if(!pushPreview)return;
    let payload;
    try{payload=event.data?.json();}catch{return;}
    if(payload?.kind==="app-update"||payload?.kind==="system-info"){
        const update=payload.kind==="app-update";
        event.waitUntil(self.registration.showNotification(update?"Pantilist · Neues Update":"Pantilist · Systemhinweis",{
            body:update?"Eine neue Version ist da! Öffne Pantilist und entdecke, was sich für dich verbessert hat. Danke fürs Testen!":"Du wechselst dein Gerät? So sicherst du deine privaten Listen vor dem Wechsel.",
            icon:new URL("assets/img/icon-192.png",root).href,tag:"pantilist-"+payload.kind
        }));
        return;
    }
    if(noticesOnly||payload?.kind!=="family-request")return;
    event.waitUntil(self.registration.showNotification("Pantilist",{
        body:"Neue Einkaufsanfrage. Öffne Pantilist, um deine Anfragen zu prüfen.",
        icon:new URL("assets/img/icon-192.png",root).href,
        tag:pushTag
    }));
});
self.addEventListener("notificationclick",event=>{
    const tag=event.notification.tag;
    if(!pushPreview||(noticesOnly&&tag===pushTag)||![pushTag,"pantilist-app-update","pantilist-system-info"].includes(tag))return;
    const target=tag===pushTag?"anfragen":tag==="pantilist-app-update"?"neu":"system";
    event.notification.close();
    event.waitUntil((async()=>{
        const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});
        const app=windows.find(c=>{
            try{const u=new URL(c.url);return u.origin===root.origin&&(u.pathname===root.pathname||u.pathname===index.pathname);}
            catch{return false;}
        });
        if(app&&typeof app.focus==="function"&&typeof app.postMessage==="function"){
            try{
                await app.focus();
                app.postMessage({type:target==="anfragen"?"OPEN_FAMILY_INBOX":target==="neu"?"OPEN_RELEASE":"OPEN_SYSTEM"});
                return;
            }catch{}
        }
        await self.clients.openWindow(new URL("#"+target,root).href);
    })());
});
