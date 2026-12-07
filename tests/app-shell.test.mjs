import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const main = readFileSync("Pantilist/assets/js/main.js", "utf8").replace(/^import[\s\S]*?;\r?\n/gm, "");
const worker = readFileSync("Pantilist/service-worker.js", "utf8");
const html = readFileSync("Pantilist/index.html", "utf8");

function boot({loaded = true, name = " Einkauf ", lists = null} = {}) {
    const elements = new Map();
    const element = key => {
        if (!elements.has(key)) elements.set(key, {addEventListener(){},replaceChildren(...children){this.children=children;},setAttribute(){}});
        return elements.get(key);
    };
    const alerts = [];
    const registrations = [];
    const state = {lists:lists || {einkauf:{name:"Einkauf",categories:["essen"],items:[{text:"Brot"}]}},activeList:"einkauf",activeCategory:"essen"};
    let start, saves = 0;
    let adds = [];
    const noop = () => {};
    runInNewContext(main, {
        state, window:{addEventListener:(_,fn)=>{start=fn;}},
        navigator:{serviceWorker:{register: path=>{registrations.push(path);return Promise.resolve();}}},
        document:{getElementById:element,querySelector:element,querySelectorAll:()=>[element("button")],createElement:()=>({setAttribute(){}})},
        prompt:()=>name, alert:msg=>alerts.push(msg), console,
        loadData:()=>loaded, saveLists:()=>saves++, renderUI:noop, renderListSelector:noop,
        addItem:(...args)=>adds.push(args),clearDone:noop,filterList:noop,saveNewFavorite:noop,saveNewCategory:noop,
        openSettings:noop,closeSettings:noop,applySavedSettings:noop,changeTheme:noop,changeSize:noop
    });
    start();
    return {state,elements,alerts,registrations,adds,get saves(){return saves;}};
}

test("duplicate list name is rejected without replacing its articles", () => {
    const app = boot();
    app.elements.get("addListBtn").onclick();
    assert.equal(app.state.lists.einkauf.items[0].text,"Brot");
    assert.equal(app.saves,0);
    assert.equal(app.alerts.length,1);
});

test("blank and reserved list names are rejected", () => {
    for (const name of ["   ","__proto__","constructor"]) {
        const app = boot({name});
        app.elements.get("addListBtn").onclick();
        assert.equal(Object.keys(app.state.lists).length,1);
        assert.equal(app.saves,0);
    }
});

test("new name is trimmed and creates a separate list", () => {
    const app = boot({name:"  Wochen Einkauf  "});
    app.elements.get("addListBtn").onclick();
    assert.equal(app.state.lists.wochen_einkauf.name,"Wochen Einkauf");
    assert.equal(app.state.lists.einkauf.items[0].text,"Brot");
    assert.equal(app.saves,1);
});

test("startup stops on unsafe data and service worker is registered", () => {
    const app = boot({loaded:false});
    assert.equal(app.elements.get("main").children.length,1);
    assert.equal(app.elements.get("button").disabled,true);
    assert.equal(app.elements.has("addListBtn"),false);
    assert.equal(app.registrations[0],"./service-worker.js");
});

function workerHarness() {
    const scope = "https://example.test/Pantilist/";
    const handlers = {};
    const precached = [];
    const deleted = [];
    const requested = [];
    const cacheHits = new Map();
    const cache = {addAll:async requests=>precached.push(...requests.map(r=>r.url)),match:async key=>cacheHits.get(key)};
    runInNewContext(worker,{
        self:{registration:{scope},addEventListener:(type,fn)=>{handlers[type]=fn;}},
        caches:{open:async()=>cache,keys:async()=>["unrelated","pantilist-v4","pantilist-"+scope+"-v5","pantilist-"+scope+"-v6"],delete:async key=>deleted.push(key)},
        URL,Request,Response,fetch:async req=>{requested.push(req.url);throw Error("offline");}
    });
    return {scope,handlers,precached,deleted,requested,cacheHits};
}

test("offline precache includes HTML dependencies and all active JS modules", async () => {
    const w=workerHarness();
    let pending;
    w.handlers.install({waitUntil:p=>{pending=p;}});
    await pending;
    const links=[...html.matchAll(/(?:href|src)="([^"]+)"/g)].map(m=>m[1]);
    for (const path of [...links,"assets/js/state.js","assets/js/storage.js","assets/js/ui.js","assets/js/list.js","assets/js/settings.js","assets/js/categories.js","assets/js/favorites.js","assets/js/dragdrop.js","index.html"]) {
        assert.ok(w.precached.includes(w.scope+path),path);
    }
});

test("activation deletes only old caches belonging to this app scope", async () => {
    const w=workerHarness();
    let pending;
    w.handlers.activate({waitUntil:p=>{pending=p;}});
    await pending;
    assert.equal(w.deleted.length,1);
    assert.equal(w.deleted[0],"pantilist-"+w.scope+"-v5");
});

test("offline navigation returns cached HTML, other requests remain untouched", async () => {
    const w=workerHarness();
    const response={ok:true};
    w.cacheHits.set(w.scope+"index.html",response);
    let result;
    w.handlers.fetch({request:{method:"GET",mode:"navigate",url:w.scope},respondWith:p=>{result=p;}});
    assert.equal(await result,response);
    for(const request of [{method:"POST",url:w.scope},{method:"GET",url:w.scope+"api/private"},{method:"GET",url:"https://other.test/x"}]) {
        let intercepted=false;
        w.handlers.fetch({request,respondWith:()=>{intercepted=true;}});
        assert.equal(intercepted,false);
    }
    assert.equal(w.requested.length,0);
});

test("default list display name cannot be duplicated under a different ID", () => {
    const lists = {default:{name:"Standardliste",categories:["essen"],items:[{text:"Brot"}]}};
    for (const name of ["Standardliste", "  STANDARDLISTE  "]) {
        const app = boot({name,lists});
        app.elements.get("addListBtn").onclick();
        assert.equal(Object.keys(app.state.lists).length,1);
        assert.equal(app.state.lists.default.items[0].text,"Brot");
        assert.equal(app.saves,0);
        assert.equal(app.alerts.length,1);
    }
});

test("plus button invokes the same manual input path as Enter", () => {
    const app = boot();
    app.elements.get(".add-btn").onclick({target:{}});
    assert.equal(app.adds.length,1);
    assert.equal(app.adds[0].length,0);
});
