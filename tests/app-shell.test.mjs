import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const main = readFileSync("Pantilist/assets/js/main.js", "utf8").replace(/^import[\s\S]*?;\r?\n/gm, "");
const worker = readFileSync("Pantilist/service-worker.js", "utf8");
const html = readFileSync("Pantilist/index.html", "utf8");
const cacheVersion = worker.match(/const CACHE_VERSION = "([^"]+)";/)[1];
const oldCacheVersion = "browser-test-old";

function boot({loaded = true, name = " Einkauf ", lists = null, activeList = "einkauf", confirmed = true, saveError = false} = {}) {
    const elements = new Map();
    const element = key => {
        if (!elements.has(key)) elements.set(key, {dataset:{},before(){},querySelector:element,querySelectorAll:()=>[],focus(){},addEventListener(){},replaceChildren(...children){this.children=children;},setAttribute(){}});
        return elements.get(key);
    };
    const alerts = [];
    const registrations = [];
    const state = {lists:lists || {einkauf:{name:"Einkauf",categories:["essen"],items:[{text:"Brot"}]}},activeList,activeCategory:"essen"};
    let start, saves = 0;
    let adds = [];
    const noop = () => {};
    runInNewContext(main, {
        state, window:{addEventListener:(_,fn)=>{start=fn;}},
        navigator:{serviceWorker:{register: path=>{registrations.push(path);return Promise.resolve({addEventListener(){},update:async()=>{}});},addEventListener(){}}},
        MutationObserver:class {observe(){}},
        document:{createComment:()=>({}),getElementById:element,querySelector:element,querySelectorAll:()=>[element("button")],createElement:()=>({setAttribute(){}})},
        askName:async()=>name,askConfirm:async()=>confirmed,notify:msg=>alerts.push(msg),bindBackup:noop,bindRecovery:noop,watchStorage:noop,bindFamily:noop,console,
        loadData:()=>loaded, saveLists:()=>{if(saveError)throw Error("quota");saves++;}, renderUI:noop, renderListSelector:noop,
        addItem:(...args)=>adds.push(args),clearDone:noop,filterList:noop,saveNewFavorite:noop,saveNewCategory:noop,
        openSettings:noop,closeSettings:noop,applySavedSettings:noop,changeTheme:noop,changeSize:noop
    });
    start();
    return {state,elements,alerts,registrations,adds,get saves(){return saves;}};
}

test("duplicate list name is rejected without replacing its articles", async () => {
    const app = boot();
    await app.elements.get("addListBtn").onclick();
    assert.equal(app.state.lists.einkauf.items[0].text,"Brot");
    assert.equal(app.saves,0);
    assert.equal(app.alerts.length,1);
});

test("blank and reserved list names are rejected", async () => {
    for (const name of ["   ","__proto__","constructor"]) {
        const app = boot({name});
        await app.elements.get("addListBtn").onclick();
        assert.equal(Object.keys(app.state.lists).length,1);
        assert.equal(app.saves,0);
    }
});

test("new name is trimmed and creates a separate list", async () => {
    const app = boot({name:"  Wochen Einkauf  "});
    await app.elements.get("addListBtn").onclick();
    assert.equal(app.state.lists.wochen_einkauf.name,"Wochen Einkauf");
    assert.equal(app.state.lists.einkauf.items[0].text,"Brot");
    assert.equal(app.saves,1);
});

test("startup stops on unsafe data and service worker is registered", async () => {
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
        caches:{open:async()=>cache,keys:async()=>["unrelated","pantilist-v4","pantilist-"+scope+"-"+oldCacheVersion,"pantilist-"+scope+"-"+cacheVersion],delete:async key=>deleted.push(key)},
        URL,Request,Response,fetch:async req=>{requested.push(req.url);throw Error("offline");}
    });
    return {scope,handlers,precached,deleted,requested,cacheHits};
}

test("offline precache includes HTML dependencies and all active JS modules", async () => {
    const w=workerHarness();
    let pending;
    w.handlers.install({waitUntil:p=>{pending=p;}});
    await pending;
    const links=[...html.matchAll(/(?:href|src)="([^"]+)"/g)].map(m=>m[1].split("#")[0]);
    for (const path of [...links,"assets/js/state.js","assets/js/storage.js","assets/js/ui.js","assets/js/list.js","assets/js/settings.js","assets/js/categories.js","assets/js/favorites.js","assets/js/dragdrop.js","assets/js/history.js","assets/js/catalog.js","assets/js/dialogs.js","assets/js/backup.js","assets/js/recovery.js","assets/js/family-config.js","assets/js/family-api.js","assets/js/family-ui.js","assets/js/feedback.js","index.html"]) {
        assert.ok(w.precached.includes(w.scope+path),path);
    }
});

test("activation deletes only old caches belonging to this app scope", async () => {
    const w=workerHarness();
    let pending;
    w.handlers.activate({waitUntil:p=>{pending=p;}});
    await pending;
    assert.equal(w.deleted.length,1);
    assert.equal(w.deleted[0],"pantilist-"+w.scope+"-"+oldCacheVersion);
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

test("default list display name cannot be duplicated under a different ID", async () => {
    const lists = {default:{name:"Standardliste",categories:["essen"],items:[{text:"Brot"}]}};
    for (const name of ["Standardliste", "  STANDARDLISTE  "]) {
        const app = boot({name,lists});
        await app.elements.get("addListBtn").onclick();
        assert.equal(Object.keys(app.state.lists).length,1);
        assert.equal(app.state.lists.default.items[0].text,"Brot");
        assert.equal(app.saves,0);
        assert.equal(app.alerts.length,1);
    }
});

test("plus button invokes the same manual input path as Enter", async () => {
    const app = boot();
    app.elements.get(".add-btn").onclick({target:{}});
    assert.equal(app.adds.length,1);
    assert.equal(app.adds[0].length,0);
});

test("renaming a list preserves its ID and articles", async () => {
    const app = boot({name:"  Wocheneinkauf  "});
    await app.elements.get("renameListBtn").onclick();
    assert.equal(app.state.lists.einkauf.name,"Wocheneinkauf");
    assert.equal(app.state.lists.einkauf.items[0].text,"Brot");
    assert.equal(app.state.activeList,"einkauf");
    assert.equal(app.saves,1);
});

test("rename rejects duplicate names and rolls back on failed save", async () => {
    const lists={einkauf:{name:"Einkauf",categories:["essen"],items:[]},other:{name:"Andere Liste",categories:["essen"],items:[]}};
    const app=boot({name:" ANDERE   LISTE ",lists});
    await app.elements.get("renameListBtn").onclick();
    assert.equal(app.state.lists.einkauf.name,"Einkauf");
    assert.equal(app.saves,0);
    const failed=boot({name:"Neu",lists,saveError:true});
    await failed.elements.get("renameListBtn").onclick();
    assert.equal(failed.state.lists.einkauf.name,"Einkauf");
});

test("last list cannot be deleted", async () => {
    const app=boot();
    await app.elements.get("deleteListBtn").onclick();
    assert.equal(Object.keys(app.state.lists).length,1);
    assert.equal(app.alerts.length,1);
    assert.equal(app.saves,0);
});

test("deletion requires confirmation and switches to remaining list", async () => {
    const lists={einkauf:{name:"Einkauf",categories:["essen"],items:[]},other:{name:"Andere",categories:["trinken"],items:[{text:"Wasser"}]}};
    const cancelled=boot({lists,confirmed:false});
    await cancelled.elements.get("deleteListBtn").onclick();
    assert.equal(Object.keys(cancelled.state.lists).length,2);
    const app=boot({lists});
    await app.elements.get("deleteListBtn").onclick();
    assert.equal(Object.keys(app.state.lists).length,1);
    assert.equal(app.state.activeList,"other");
    assert.equal(app.state.activeCategory,"trinken");
    assert.equal(app.state.lists.other.items[0].text,"Wasser");
    assert.equal(app.saves,1);
});

test("failed deletion restores lists and active category", async () => {
    const app=boot({lists:{einkauf:{name:"Einkauf",categories:["essen"],items:[]},other:{name:"Andere",categories:["trinken"],items:[]}},saveError:true});
    await app.elements.get("deleteListBtn").onclick();
    assert.equal(Object.keys(app.state.lists).length,2);
    assert.equal(app.state.activeList,"einkauf");
    assert.equal(app.state.activeCategory,"essen");
});

test("explicit update activation blocks while another app tab is open", async () => {
    let handler, activated=0, blocked=0, pending;
    const scope="https://example.test/Pantilist/";
    const source={id:"one",postMessage:msg=>{assert.equal(msg.type,"UPDATE_BLOCKED");blocked++;}};
    let clients=[{id:"one",url:scope},{id:"two",url:scope}];
    runInNewContext(worker,{
        self:{registration:{scope},addEventListener:(type,fn)=>{if(type==="message")handler=fn;},
            clients:{matchAll:async()=>clients},skipWaiting:async()=>{activated++;}}, URL,Request,Response
    });
    handler({data:{type:"ACTIVATE_UPDATE"},source,waitUntil:p=>{pending=p;}});
    await pending;
    assert.equal(blocked,1);
    assert.equal(activated,0);
    clients=[{id:"one",url:scope}];
    handler({data:{type:"ACTIVATE_UPDATE"},source,waitUntil:p=>{pending=p;}});
    await pending;
    assert.equal(activated,1);
});

test("build marker is included in the app shell", async () => {
    assert.match(html,/id="appBuild">[^<]+ · Build \d{3,}/);
});

test("old display name may be reused after renaming without overwriting stable ID", async () => {
    const lists={einkauf:{name:"Wocheneinkauf",categories:["essen"],items:[{text:"Brot"}]}};
    const app=boot({name:"Einkauf",lists});
    await app.elements.get("addListBtn").onclick();
    assert.equal(app.state.lists.einkauf.name,"Wocheneinkauf");
    assert.equal(app.state.lists.einkauf.items[0].text,"Brot");
    assert.equal(app.state.lists.einkauf_2.name,"Einkauf");
    assert.equal(app.state.activeList,"einkauf_2");
    assert.equal(app.saves,1);
});

test("installed app icons match manifest dimensions", () => {
    const manifest = JSON.parse(readFileSync("Pantilist/manifest.json", "utf8"));
    for (const size of [192, 512]) {
        const icon = manifest.icons.find(entry => entry.sizes === size + "x" + size);
        const png = readFileSync("Pantilist/" + icon.src);
        assert.equal(png.toString("ascii", 1, 4), "PNG");
        assert.equal(png.readUInt32BE(16), size);
        assert.equal(png.readUInt32BE(20), size);
        assert.ok(png.length < 512 * 1024);
    }
});

test("update UI displays waiting version, requests activation and reloads only when requested", async () => {
    const buttons={updateHint:{hidden:true},updateAppBtn:{hidden:true,disabled:false},updateStatus:{}};
    const events={};
    const messages=[];
    let reloads=0, checks=0;
    const registration={
        waiting:{postMessage:msg=>messages.push(msg.type)},
        addEventListener:(type,fn)=>{events[type]=fn;},
        update:async()=>{checks++;}
    };
    const source=main.slice(0,main.indexOf('window.addEventListener("DOMContentLoaded"'));
    runInNewContext(source+"\ninitUpdates();", {
        navigator:{serviceWorker:{controller:{},register:async()=>registration,addEventListener:(type,fn)=>{events[type]=fn;}}},
        document:{getElementById:id=>buttons[id]},
        window:{addEventListener:(type,fn)=>{events[type]=fn;},location:{reload:()=>{reloads++;}}},
        askConfirm:async()=>true,console
    });
    await Promise.resolve();
    await Promise.resolve();
    assert.equal(buttons.updateAppBtn.hidden,false);
    assert.equal(buttons.updateHint.hidden,false);
    assert.equal(buttons.updateAppBtn.textContent,"Update installieren");
    events.controllerchange();
    assert.equal(reloads,0);
    await buttons.updateAppBtn.onclick();
    assert.deepEqual(messages,["ACTIVATE_UPDATE"]);
    events.message({data:{type:"UPDATE_BLOCKED"}});
    assert.equal(buttons.updateAppBtn.disabled,false);
    events.controllerchange();
    assert.equal(reloads,0);
    await buttons.updateAppBtn.onclick();
    events.controllerchange();
    assert.equal(reloads,1);
    events.focus();
    assert.equal(checks,1);
});

test("Pantilist launcher uses the full brand with the existing installed start URL",()=>{
    const manifest=JSON.parse(readFileSync("Pantilist/manifest.json","utf8"));
    assert.equal(manifest.name,"Pantilist");
    assert.equal(manifest.short_name,manifest.name);
    assert.equal(manifest.start_url,"./index.html");
    assert.equal(manifest.scope,"./");
    assert.match(worker,/"\.\/manifest\.json"/);
    assert.match(html,/name="application-name" content="Pantilist"/);
});
