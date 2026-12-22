import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { chromium } from "playwright";

const root = resolve("Pantilist");
const releaseHtml = await readFile(resolve(root,"index.html"),"utf8");
const releaseWorker = await readFile(resolve(root,"service-worker.js"),"utf8");
const buildLabel = releaseHtml.match(/id="appBuild">([^<]+)</)[1];
const versionDeclaration = releaseWorker.match(/const CACHE_VERSION = "[^"]+";/)[0];
const types = {".html":"text/html; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".json":"application/json",".png":"image/png"};
let nextBuild = false, familyBuild=false;
const server = createServer(async (req,res) => {
    try {
        const pathname = decodeURIComponent(new URL(req.url,"http://localhost").pathname);
        const file = resolve(root, "." + (pathname === "/" ? "/index.html" : pathname));
        if (!file.startsWith(root+sep)) {res.writeHead(403).end();return;}
        let data = await readFile(file);
        if(familyBuild&&pathname==="/assets/js/family-config.js")data='export const familyConfig={url:"https://test-project.supabase.co",publishableKey:"sb_publishable_test"};';
        // Controlled second release on the SAME origin, to test the real update lifecycle.
        if (nextBuild && pathname === "/service-worker.js") data = data.toString().replace(versionDeclaration,'const CACHE_VERSION = "browser-test-next"');
        if (nextBuild && (pathname === "/" || pathname === "/index.html")) data = data.toString().replace(buildLabel,"Browser test next build");
        res.writeHead(200,{"Content-Type":types[extname(file)]||"application/octet-stream","Cache-Control":"no-store"}).end(data);
    } catch {res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,"127.0.0.1",r));
const url = "http://127.0.0.1:"+server.address().port+"/";
const browser = await chromium.launch({headless:true});
const key = "pantilist_lists_v2";
const mobile = {viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:"de-DE"};
const stored = page => page.evaluate(k=>JSON.parse(localStorage.getItem(k)),key);
const active = async page => {const s=await stored(page);return s.lists[s.activeList];};
async function fresh(fn) {
    const context=await browser.newContext(mobile);
    const page=await context.newPage();
    const errors=[];
    page.on("pageerror",e=>errors.push(String(e)));
    page.setDefaultTimeout(10000);
    try {
        await page.goto(url);
        await page.locator("#activeListName").waitFor();
        await fn(page,context);
        assert.deepEqual(errors,[]);
    } finally {await context.close();}
}
async function dialogClick(page,selector,answer) {
    await page.locator(selector).click();
    const modal=page.locator("#appDialog");
    await modal.waitFor({state:"visible"});
    const message=await page.locator("#appDialogMessage").innerText();
    if(typeof answer==="string")await page.locator("#appDialogInput").fill(answer);
    await page.locator(answer===false?"#appDialogNo":"#appDialogYes").click();
    await modal.waitFor({state:"hidden"});
    return message;
}
async function listAction(page, selector, answer) {
    await page.locator("#listSelect").tap();
    if (selector !== "#addListBtn") {
        await page.locator("#listManagement summary").tap();
        assert.equal(await page.locator("#managedListName").innerText(),(await active(page)).name);
    }
    const message = await dialogClick(page,selector,answer);
    assert.equal(await page.locator("#listPicker").isVisible(),false);
    return message;
}
async function openPreferences(page,key) {
    await page.locator(".settings-btn").tap();
    await page.locator('[aria-controls="prefs'+key+'"]').tap();
}
async function openComposer(page) {
    if (!await page.locator("#addItemPanel").isVisible()) await page.locator("#openAddItem").click();
}
async function add(page,text) {
    await openComposer(page);
    await page.locator("#itemInput").fill(text);
    await page.locator(".add-btn").click();
    assert.equal(await page.locator("#itemInput").inputValue(),"");
    await page.locator("#closeAddItem").click();
}
async function controlled(page) {
    await page.evaluate(()=>navigator.serviceWorker.ready);
    await page.reload();
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
}
try {
    await test("mobile: first privacy notice links to the local help and dismisses once",async()=>fresh(async page=>{
        await page.setViewportSize({width:320,height:568});
        const card=page.locator("#firstPrivacy");
        assert.ok(await card.isVisible());
        assert.equal(await card.locator("a").getAttribute("href"),"datenschutz.html");
        assert.ok(await card.evaluate(el=>el.scrollWidth<=el.clientWidth));
        await page.tap("#dismissPrivacy");
        assert.ok(await card.isHidden());
        await page.reload();
        await page.locator("#activeListName").waitFor();
        assert.ok(await card.isHidden());
    }));
    await test("mobile: release notes once after an upgrade, independent disabled opt-ins",async()=>fresh(async page=>{
        await page.evaluate(()=>localStorage.setItem("pantilist:release","previous"));
        await page.reload();
        await page.locator("#releaseNews[open]").waitFor();
        await page.tap("#releaseNews button");
        await page.reload();
        assert.equal(await page.locator("#releaseNews").isVisible(),false);
        await openPreferences(page,"Push");
        assert.equal(await page.locator("#prefsPush [data-channel]:disabled:not(:checked)").count(),2);
        await page.goto(url+"?reset=1");
        await page.goto(url+"#system");
        await page.locator("#systemNotes").waitFor();
        assert.equal(await page.locator("#releaseNotes").isVisible(),false);
    }));
    await test("mobile: shopping mode, large amounts, safe taps, undo and exit",async()=>fresh(async page=>{
        await add(page,"1,5 kg Kartoffeln aus regionalem Anbau");
        await page.click("#shoppingList .trip-start");
        await page.click("#tripSettings");
        await page.evaluate(()=>{
            window.releases=0;
            Object.defineProperty(navigator,"wakeLock",{value:{request:async()=>({
                addEventListener(){},release:async()=>{window.releases++;}
            })}});
            document.querySelector("#tripAwake").disabled=false;
            document.querySelector("#tripAwake").checked=false;
        });
        await page.check("#tripAwake");
        await page.check("#tripContrast");
        await page.check("#tripAmount");
        await page.click("#tripOptions button");
        for(const width of [320,360,430]){
            await page.setViewportSize({width,height:710});
            for(const size of ["compact","normal","large","xlarge"]){
                await page.evaluate(size=>{
                    document.body.classList.remove("size-compact","size-normal","size-large","size-xlarge");
                    document.body.classList.add("size-"+size);
                },size);
                assert.ok(await page.evaluate(()=>{
                    const el=s=>document.querySelector(s);
                    return document.documentElement.scrollWidth<=innerWidth &&
                        el("#list .item-check").offsetWidth>=52 &&
                        getComputedStyle(el("#list .item-text")).fontSize===getComputedStyle(el("#list .trip-copy")).fontSize &&
                        !el("#list .item-action-btn").offsetWidth && !el("#list button.item-quantity").offsetWidth;
                }),width+" "+size);
            }
        }
        await page.setViewportSize({width:320,height:568});
        for (const theme of ["forest","diablo","blackfantasy","unicorn","coreblue","default"]) {
            await page.evaluate(theme=>document.body.dataset.theme=theme,theme);
            const dark=!["default","unicorn"].includes(theme);
            const colors=await page.evaluate(()=>{
                const style=selector=>getComputedStyle(document.querySelector(selector));
                return {text:style("#list .item-text").color, surfaces:
                    ["#shoppingList","#sharedView",".display-preview","#tripBar"].map(selector=>style(selector).backgroundColor)};
            });
            assert.equal(colors.text,await page.locator("#list .item-quantity").first().evaluate(el=>getComputedStyle(el).color),theme);
            for(const surface of colors.surfaces){
                assert.equal(surface,colors.surfaces[0],theme);
                assert.equal(surface==="rgb(255, 255, 255)",!dark,theme);
            }
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        }
        await page.click("#list .trip-copy");
        await page.click("#list .item-text");
        assert.equal(await page.locator("#shoppingProgress").getAttribute("value"),"0");
        await page.click("#list .item-check");
        await page.click("#tripUndo");
        assert.equal(await page.locator("#shoppingProgress").getAttribute("value"),"0");
        await page.click("#tripFinish");
        assert.equal(await page.evaluate(()=>window.releases),1);
        assert.ok(await page.isChecked("#displayAmount"));
        await page.reload();
        await page.waitForSelector("#list button.item-quantity");
        assert.ok(await page.isChecked("#displayContrast"));
        assert.ok(await page.isHidden("#tripBar"));
        assert.ok(await page.isVisible("#list button.item-quantity"));
        assert.ok(await page.isVisible("#openAddItem"));
    }));
    await test("mobile: vibration settings, real taps, undo and unsupported browsers",async()=>fresh(async page=>{
        await page.addInitScript(()=>{
            window.buzzes=[];
            Object.defineProperty(navigator,"vibrate",{configurable:true,value:sessionStorage.noBuzz ? undefined : ms=>{window.buzzes.push(ms);return true;}});
        });
        await page.reload();
        await add(page,"Milch");
        await openPreferences(page,"Display");
        assert.ok(!await page.isChecked("#displayBuzz"));
        await page.selectOption("#buzzDuration","100");
        await page.tap("#buzzTest");
        assert.deepEqual(await page.evaluate(()=>window.buzzes),[100]);
        await page.check("#displayBuzz");
        await page.reload();
        assert.equal(await page.inputValue("#buzzDuration"),"100");
        assert.ok(await page.isChecked("#tripBuzz"));
        await page.tap("#list .item-check");
        assert.deepEqual(await page.evaluate(()=>window.buzzes),[100]);
        await page.tap("#shoppingDoneToggle");
        await page.tap("#list .item-check");
        await page.tap("#shoppingList .trip-start");
        await page.tap("#list .item-check");
        await page.tap("#tripUndo");
        assert.deepEqual(await page.evaluate(()=>window.buzzes),[100,100]);
        await page.tap("#tripSettings");
        await page.uncheck("#tripBuzz");
        await page.tap("#tripOptions button");
        assert.ok(!await page.isChecked("#displayBuzz"));
        await page.tap("#list .item-check");
        assert.deepEqual(await page.evaluate(()=>window.buzzes),[100,100]);
        await page.evaluate(()=>{sessionStorage.noBuzz="yes";});
        await page.reload();
        await openPreferences(page,"Display");
        assert.ok(await page.isDisabled("#displayBuzz"));
        assert.ok(await page.isHidden("#buzzTest"));
        assert.match(await page.innerText("#buzzStatus"),/keine Vibration/);
    }));
    await test("mobile: signed-out privacy help offline and sensitive feedback blocked",async()=>fresh(async (page,context)=>{
        await page.evaluate(()=>navigator.serviceWorker.ready.then(()=>true));
        await page.reload();
        await page.tap(".settings-btn");
        const help=page.locator("#settingsPrivacy");
        await help.waitFor();
        await context.setOffline(true);
        const popup=context.waitForEvent("page");
        await help.tap();
        const info=await popup;
        await info.locator("#kontakt").waitFor({timeout:5000});
        assert.match(await info.innerText("body"),/Bitte lösche mein Pantilist-Konto/);
        assert.ok(await info.locator("#familie").isVisible());
        assert.match(await info.innerText("#familie"),/Google-Verbindung beenden/);
        await info.close();
        await context.setOffline(false);
        await page.tap('[aria-controls="prefsFeedback"]');
        await page.check('#feedbackForm [value="Unklar"]');
        for(const value of ["test@example.org","https://example.org/#invite=abc"]){
            await page.fill("#feedbackNote",value);
            await page.tap("#feedbackCopy");
            assert.match(await page.innerText("#feedbackStatus"),/entferne Links/);
        }
    }));
    await test("mobile: feedback can be copied without login and contains no shopping data",async()=>fresh(async page=>{
        await add(page,"Privater Artikel");
        await page.evaluate(()=>Object.defineProperty(navigator,"clipboard",{value:{writeText:async text=>{window.copied=text;}}}));
        await openPreferences(page,"Feedback");
        assert.ok(await page.isDisabled("#feedbackSend"));
        await page.check('#feedbackForm [value="Unklar"]');
        await page.selectOption("#feedbackTopic","Einstieg");
        await page.fill("#feedbackNote","Anmeldung unklar");
        await page.tap("#feedbackCopy");
        await page.locator("#feedbackStatus").filter({hasText:"Kopiert"}).waitFor();
        const text=await page.evaluate(()=>window.copied);
        assert.match(text,/Einstieg · Unklar/);
        assert.match(text,/Anmeldung unklar/);
        assert.doesNotMatch(text,/Privater Artikel/);
        await page.setViewportSize({width:320,height:568});
        await page.tap("#overallMode");
        assert.ok(await page.locator("#overallReport").isVisible());
        assert.ok(await page.locator(".settings-inner").evaluate(el=>el.scrollWidth<=el.clientWidth+1));
        await page.check('#overallReport [value="Nein"]');
        await page.tap("#feedbackCopy");
        await page.waitForFunction(()=>window.copied.includes("Gesamteindruck · Nein"));
        assert.doesNotMatch(await page.evaluate(()=>window.copied),/Anmeldung unklar/);
        await page.tap("#singleMode");
        assert.equal(await page.inputValue("#feedbackNote"),"Anmeldung unklar");
    }));
    await test("mobile: feedback needs confirmation, retries once with same key and clears on success",async()=>{
        const ctx=await browser.newContext({...mobile,serviceWorkers:"block"});
        try{
            const page=await ctx.newPage(),reports=[];
            page.setDefaultTimeout(7500);
            await page.addInitScript(()=>sessionStorage.setItem("pantilist:family:session:https://test-project.supabase.co",
                JSON.stringify({userId:"11111111-2222-4333-8444-555555555555",accessToken:"test-only",expiresAt:Date.now()+3600000})));
            await page.route("**/assets/js/family-config.js",r=>r.fulfill({contentType:"text/javascript",body:'export const familyConfig={url:"https://test-project.supabase.co",publishableKey:"sb_publishable_test"};'}));
            await page.route("https://test-project.supabase.co/**",async r=>{
                const req=r.request(),headers={"access-control-allow-origin":"*","access-control-allow-headers":"apikey,authorization,content-type","access-control-allow-methods":"GET,POST,OPTIONS"};
                if(req.method()==="OPTIONS")return r.fulfill({status:204,headers});
                if(!req.url().endsWith("/rpc/submit_alpha_feedback"))return r.fulfill({headers,json:[]});
                reports.push(req.postDataJSON());
                return r.fulfill({headers,json:reports.length>1});
            });
            await page.goto(url);
            await openPreferences(page,"Feedback");
            await page.check('#feedbackForm [value="Fehler"]');
            await page.selectOption("#feedbackTopic","Einkauf");
            await page.selectOption("#feedbackRole","Mitglied");
            await page.fill("#feedbackNote","   ");
            await page.tap("#feedbackSend");
            assert.equal(reports.length,0);
            await page.fill("#feedbackNote","Haken fehlt");
            await page.tap("#feedbackSend");
            await page.locator("#feedbackStatus").filter({hasText:"nicht bestätigt"}).waitFor();
            assert.equal(await page.inputValue("#feedbackNote"),"Haken fehlt");
            await page.tap("#feedbackSend");
            await page.locator("#feedbackStatus").filter({hasText:"angekommen"}).waitFor();
            assert.equal(reports.length,2);
            assert.deepEqual(reports[0],reports[1]);
            assert.deepEqual(reports[0],{p_operation:reports[0].p_operation,p_topic:"Einkauf",p_perspective:"Mitglied",p_build:buildLabel.split("Build ").pop(),p_outcome:"Fehler",p_note:"Haken fehlt"});
            assert.equal(await page.inputValue("#feedbackNote"),"");
            await page.fill("#feedbackNote","Entwurf");
            await page.tap("#overallMode");
            await page.tap("#feedbackSend");
            assert.equal(reports.length,2);
            await page.check('#overallReport [value="Vielleicht"]');
            await page.fill("#overallReason","Einfach zu bedienen");
            await page.fill("#overallChange","Mehr Kategorien");
            await page.tap("#feedbackSend");
            await page.locator("#feedbackStatus").filter({hasText:"Gesamteindruck ist angekommen"}).waitFor();
            assert.equal(reports.length,3);
            assert.equal(reports[2].p_topic,"Gesamteindruck");
            assert.equal(reports[2].p_outcome,"Vielleicht");
            assert.equal(reports[2].p_note,"Erneut nutzen: Vielleicht\nGrund: Einfach zu bedienen\nErste Änderung: Mehr Kategorien");
            assert.notEqual(reports[2].p_operation,reports[1].p_operation);
            assert.equal(await page.inputValue("#overallReason"),"");
            await page.tap("#singleMode");
            assert.equal(await page.inputValue("#feedbackNote"),"Entwurf");
        }finally{await ctx.close();}
    });
    await test("mobile: Google PKCE, disabled provider, cancellation, single-use callback and remembered login",async()=>{
        const context=await browser.newContext({...mobile,serviceWorkers:"block"});
        try{
            const page=await context.newPage();
            page.setDefaultTimeout(7500);
            let accepts=0,enabled=false,cancel=true,challenge,token,exchanges=0;
            await page.route("**/assets/js/family-config.js",r=>r.fulfill({contentType:"text/javascript",body:'export const familyConfig={url:"https://test-project.supabase.co",publishableKey:"sb_publishable_test"};'}));
            await page.route("https://test-project.supabase.co/**",async r=>{
                const req=r.request(),u=new URL(req.url()),headers={"access-control-allow-origin":"*","access-control-allow-headers":"apikey,authorization,content-type","access-control-allow-methods":"GET,POST,OPTIONS"};
                if(req.method()==="OPTIONS")return r.fulfill({status:204,headers});
                if(u.pathname.endsWith("/authorize")){
                    challenge=u.searchParams;
                    return r.fulfill({status:302,headers:{location:url+(cancel?"#error=access_denied":"?code=example")}});
                }
                let data=[];
                if(u.pathname.endsWith("/settings"))data={external:{google:enabled}};
                if(u.pathname.endsWith("/family_accept_invitation"))accepts++;
                if(u.pathname.endsWith("/family_invitation_preview")&&req.postDataJSON().p_token==="b".repeat(64))data=[{family_name:"Familie Beispiel",already_member:false}];
                if(u.searchParams.get("grant_type")==="pkce"){
                    token=req.postDataJSON();exchanges++;
                    data={user:{id:"11111111-2222-4333-8444-555555555555"},access_token:"test-only",refresh_token:"test-renew",expires_in:3600};
                }
                return r.fulfill({headers,json:data});
            });
            await page.goto(url);
            await page.locator("#familyOpen").click();
            await page.locator("#familyGoogleRetry").waitFor();
            assert.ok(await page.locator("#googlePrivacy").isVisible());
            assert.equal(await page.locator("#googlePrivacy a").getAttribute("href"),"datenschutz.html#familie");
            assert.match(await page.innerText("#familyGoogleHint"),/nicht verfügbar/);
            assert.equal(await page.locator("#familyEmailForm,#familyVerifyForm,#familyOtp,input[type=email]").count(),0);
            assert.doesNotMatch(await page.innerText("#familyPanel"),/Resend|E-Mail-Code|Anmeldecode/);
            assert.equal(await page.locator("#familyGoogle").isVisible(),false);
            enabled=true;
            await context.setOffline(true);
            await page.click("#familyGoogleRetry");
            await page.locator("#familyGoogleHint").filter({hasText:"offline"}).waitFor();
            await context.setOffline(false);

            await page.locator("#familyGoogle").click();
            await page.locator("#familyStatus").filter({hasText:"abgebrochen"}).waitFor();
            assert.equal(page.url(),url);
            assert.equal(exchanges,0);
            await page.goto(url+"?code=replayed");
            await page.locator("#familyStatus").filter({hasText:"neu starten"}).waitFor();
            assert.equal(exchanges,0);
            cancel=false;
            await page.goto(url+"#einladung="+"b".repeat(64));
            await page.locator("#familyInvitation").waitFor();
            assert.equal(page.url(),url);
            await page.locator("#familyRemember").check();
            await page.locator("#familyGoogle").click();
            await page.locator("#familyPreview").filter({hasText:"Familie Beispiel"}).waitFor();
            assert.equal(await page.locator("#familyConfirm").isVisible(),true);
            assert.equal(await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage]).includes("b".repeat(64))),false);
            await page.locator("#familyDismiss").click();
            await page.goto(url+"#einladung="+"c".repeat(64));
            await page.locator("#familyPreview").filter({hasText:"abgelaufen"}).waitFor();
            assert.equal(await page.locator("#familyConfirm").isVisible(),false);
            assert.equal(accepts,0);
            await page.locator("#familyDismiss").click();
            assert.equal(page.url(),url);
            assert.equal(challenge.get("redirect_to"),url);
            assert.equal(challenge.get("provider"),"google");
            assert.equal(challenge.has("scopes"),false);
            assert.equal(challenge.has("scope"),false);
            assert.equal(challenge.get("code_challenge_method"),"s256");
            assert.equal(token.auth_code,"example");
            const {createHash}=await import("node:crypto");
            assert.equal(createHash("sha256").update(token.code_verifier).digest("base64url"),challenge.get("code_challenge"));
            assert.equal(await page.evaluate(()=>JSON.stringify(sessionStorage).includes("verifier")),false);
            await page.reload();
            await page.locator("#familyOpen").click();
            await page.locator("#familyAccount").waitFor();
            assert.equal(exchanges,1);
        }finally{await context.close();}
    });
    await test("mobile: main navigation stays reachable across family and preferences",async()=>fresh(async page=>{
        for(const [width,height] of [[320,568],[390,844]]){
            await page.setViewportSize({width,height});
            const check=async (selector,current)=>{
                const nav=page.locator(selector+" > .shopping-nav");
                await nav.waitFor();
                assert.equal(await page.locator(".shopping-nav").count(),1);
                assert.equal(await nav.locator("button[aria-current=page]"+current).count(),1);
                await page.waitForFunction(()=>[...document.querySelectorAll(".shopping-nav button")].every(button=>{
                    const r=button.getBoundingClientRect();
                    return r.height>=44&&r.left>=-1&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&
                        button.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
                }),null,{timeout:3000});
            };
            await page.tap("#familyOpen");
            await check("#familyPanel","#familyOpen");
            await page.tap(".settings-btn");
            assert.equal(await page.locator("#familyPanel").isVisible(),false);
            await check("#settingsPanel",".settings-btn");
            await page.tap('[aria-controls="prefsDisplay"]');
            await page.locator(".settings-inner").evaluate(el=>el.scrollTop=el.scrollHeight);
            await check("#settingsPanel",".settings-btn");
            await page.tap("#familyOpen");
            assert.equal(await page.locator("#settingsPanel").isVisible(),false);
            await page.tap("#familyOpen");
            await check("#familyPanel","#familyOpen");
            await page.tap("#openShoppingList");
            assert.equal(await page.locator("dialog[open]").count(),0);
            assert.equal(await page.locator("#openShoppingList").getAttribute("aria-current"),"page");
            await page.tap(".settings-btn");
            await page.tap("#openAddItem");
            await page.locator("#addItemPanel").waitFor();
            assert.equal(await page.locator("dialog[open]").count(),1);
            await page.tap("#closeAddItem");
        }
    }));
    await test("mobile: settings navigation, scroll, focus and narrow screens",async()=>fresh(async page=>{
        for(const [width,height] of [[320,568],[360,740],[430,932]]) {
            await page.setViewportSize({width,height});
            await page.locator(".settings-btn").tap();
            const panel=page.locator("#settingsPanel");
            const pane=panel.locator(".settings-inner");
            assert.equal(await panel.locator("#settingsMenu button").count(),6);
            assert.ok(await panel.locator("#settingsMenu button").evaluateAll(all=>all.every(b=>{
                const rect=b.getBoundingClientRect();
                return rect.height>=44&&rect.bottom<=innerHeight&&b.scrollWidth<=b.clientWidth+1;
            })));
            assert.ok((await panel.locator("#buildSummary").innerText()).includes(buildLabel.split("·").pop().trim()));
            for(const key of ["Display","Categories","Push","Backup","Feedback","About"]) {
                const link=panel.locator('[aria-controls="prefs'+key+'"]');
                await link.tap();
                assert.ok(await page.locator("#prefs"+key).isVisible());
                assert.equal(await panel.locator("section:visible").count(),1);
                assert.ok(await pane.evaluate(el=>el.scrollWidth<=el.clientWidth),key+" horizontal overflow "+width);
                if(key==="Display"){
                    await page.locator("#sizeSelect").selectOption("xlarge");
                    await page.locator("#themeSelect").selectOption("forest");
                }
                if(key==="Push"){
                    assert.equal(await page.locator("#settingsTitle").innerText(),"Benachrichtigungen");
                    await page.locator("#settingsFamily").tap();
                    assert.ok(await page.locator("#familyPanel").isVisible());
                    await page.locator("#familyClose").tap();
                }
                if(key==="About") assert.equal(await panel.locator("#appBuild").innerText(),buildLabel);
                await pane.evaluate(el=>el.scrollTop=el.scrollHeight);
                for(const selector of ["#settingsBack",".close-btn"]) {
                    const box=await panel.locator(selector).boundingBox();
                    assert.ok(box.width>=44 && box.height>=44 && box.y>=0 && box.y+box.height<=height);
                }
                if(key==="Categories") await page.keyboard.press("Escape");
                else await page.locator("#settingsBack").tap();
                await page.locator("#settingsMenu").waitFor();
                assert.ok(await link.evaluate(el=>document.activeElement===el));
                if(key==="Display"){
                    assert.equal(await page.locator("#displaySummary").innerText(),"Wald & Natur · Extra groß");
                    assert.ok(await pane.evaluate(el=>el.scrollHeight<=el.clientHeight+1&&el.scrollWidth<=el.clientWidth+1));
                }
            }
            await page.locator(".close-btn").tap();
            await page.locator("#settingsPanel").waitFor({state:"hidden"});
            assert.equal(await page.locator("main #appBuild").count(),0);
            assert.equal(await page.locator("#updateHint").isVisible(),false);
            assert.ok(await page.locator(".settings-btn").evaluate(el=>document.activeElement===el));
        }
    }));
    await test("mobile: create, rename, reuse name, cancel deletion, delete, protect last list",async()=>fresh(async page=>{
        assert.equal(await page.locator("#prefsAbout #appBuild").textContent(),buildLabel);
        assert.equal(await page.locator("#addListBtn").isVisible(),false);
        assert.equal(await page.locator("#prefsList").count(),0);
        await page.locator("#listSelect").tap();
        await page.locator("#addListBtn").tap();
        await page.locator("#appDialogInput").fill("Standardliste");
        await page.locator("#appDialogYes").click();
        await page.waitForFunction(()=>document.querySelector("#appDialog").open&&document.querySelector("#appDialogMessage").textContent.includes("existiert bereits"));
        await page.locator("#appDialogYes").click();
        await page.locator("#appDialog").waitFor({state:"hidden"});
        await page.locator("#listSelect").tap();
        const picker = page.locator("#listPickerOptions");
        assert.equal(await picker.isVisible(),true);
        assert.equal(await picker.locator("button").count(),1);
        assert.equal(await picker.locator("[aria-current=true]").innerText(),"Standardliste");
        const selector = await page.locator("#listSelect").boundingBox();
        const options = await picker.boundingBox();
        const list = await page.locator("#shoppingList").boundingBox();
        assert.ok(options.y >= selector.y + selector.height);
        assert.ok(options.y - selector.y - selector.height <= 12);
        assert.ok(list.y >= options.y + options.height);
        await page.locator("#listSelect").press("Escape");
        assert.equal(await picker.isVisible(),false);
        await listAction(page,"#addListBtn","Testliste");
        await add(page,"Kakao");
        const original=(await stored(page)).activeList;
        await listAction(page,"#renameListBtn","Wocheneinkauf");
        assert.equal((await stored(page)).activeList,original);
        assert.equal((await active(page)).name,"Wocheneinkauf");
        assert.equal((await active(page)).items[0].text,"Kakao");
        await listAction(page,"#addListBtn","Testliste");
        assert.notEqual((await stored(page)).activeList,original);
        await listAction(page,"#deleteListBtn",false);
        assert.equal(Object.keys((await stored(page)).lists).length,3);
        await listAction(page,"#deleteListBtn",true);
        assert.equal(Object.keys((await stored(page)).lists).length,2);
        // Remove the initial standard list; keep the renamed list and its item.
        await page.locator("#listSelect").click();
        await page.locator("#listPickerOptions").getByRole("button",{name:"Standardliste",exact:true}).click();
        assert.equal(await page.locator("#activeListName").innerText(),"Standardliste");
        await listAction(page,"#deleteListBtn",true);
        assert.equal((await active(page)).items[0].text,"Kakao");
        assert.match(await listAction(page,"#deleteListBtn",true),/Mindestens eine Einkaufsliste/);
        await page.reload();
        assert.equal((await active(page)).name,"Wocheneinkauf");
        assert.equal((await active(page)).items[0].text,"Kakao");
    }));
    await test("mobile: many lists, long names and independent article action",async()=>fresh(async page=>{
        await page.setViewportSize({width:320,height:568});
        await page.evaluate(k=>{
            const data=JSON.parse(localStorage.getItem(k));
            for(let i=1;i<=12;i++) data.lists["l"+i]={...data.lists.default,name:"Wochenliste "+i};
            data.lists.l12.name="Wocheneinkauf".repeat(10);
            localStorage.setItem(k,JSON.stringify(data));
        },key);
        await page.reload();
        const picker=page.locator("#listPickerOptions");
        await page.locator("#listSelect").tap();
        assert.ok(await picker.evaluate(el=>el.scrollHeight>el.clientHeight && el.scrollWidth<=el.clientWidth));
        await picker.locator("button").last().tap();
        assert.equal((await stored(page)).activeList,"l12");
        await page.locator("#listSelect").tap();
        await page.locator("#listManagement summary").tap();
        assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        assert.equal(await page.locator("#managedListName").innerText(),"Wocheneinkauf".repeat(10));
        await page.locator("#renameListBtn").press("Escape");
        assert.equal(await page.locator("#listPicker").isVisible(),false);
        await page.locator("#listSelect").tap();
        assert.equal(await page.locator("#deleteListBtn").isVisible(),false);
        await page.locator("#openAddItem").tap();
        assert.ok(await page.locator("#addItemPanel").isVisible());
        assert.equal(await page.locator("#listPicker").isVisible(),false);
        assert.equal(Object.keys((await stored(page)).lists).length,13);
    }));
    await test("mobile: change only the color of an existing category, cancel and reload",async()=>fresh(async page=>{
        await page.setViewportSize({width:320,height:568});
        await add(page,"Testartikel");
        const cat=(await active(page)).items[0].category;
        const index=(await active(page)).categories.indexOf(cat);
        const edit=page.locator("#categoryEditor .category-edit").nth(index);
        const dialog=page.locator("#categoryDialog");
        const code=dialog.getByLabel("Farbcode");
        const row=page.locator("#list li[data-index]").first();
        await openPreferences(page,"Categories");
        await edit.tap();
        await dialog.locator(".custom-tint summary").tap();
        await code.fill("12a4eb");
        await dialog.locator("input[type=range]").first().press("End");
        assert.equal(await code.inputValue(),"#ffa4eb");
        assert.equal(await page.locator("#categoryColor").inputValue(),"#ffa4eb");
        assert.equal(await dialog.locator(".tint-preview").evaluate(e=>getComputedStyle(e).backgroundColor),"rgb(255, 164, 235)");
        assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth));
        await page.locator("#categorySave").tap();
        await dialog.waitFor({state:"hidden"});
        assert.equal(await row.evaluate(e=>getComputedStyle(e).backgroundColor),"rgb(255, 164, 235)");
        await edit.tap();
        await page.locator("#categoryColor").fill("#010203");
        await page.locator("#categoryCancel").tap();
        await page.reload();
        assert.equal(await row.evaluate(e=>getComputedStyle(e).backgroundColor),"rgb(255, 164, 235)");
        await openPreferences(page,"Categories");
        await edit.tap();
        await page.locator("#categoryColor").fill("#034589");
        await page.locator("#categorySave").tap();
        await page.reload();
        assert.equal(await row.evaluate(e=>getComputedStyle(e).backgroundColor),"rgb(3, 69, 137)");
        assert.equal((await active(page)).categoryMeta[cat].color,"#034589");
    }));
    await test("mobile: category editor fits, cancels and saves changes on small screens",async()=>fresh(async page=>{
        await page.setViewportSize({width:320,height:568});
        await openPreferences(page,"Categories");
        const edit=page.getByRole("button",{name:"Essen bearbeiten"});
        await edit.tap();
        const dialog=page.locator("#categoryDialog");
        assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth));
        for (const selector of ["#categoryName","#categoryEmoji","#categoryColor","#categoryColors button","#categorySave"]) {
            for (const button of await dialog.locator(selector).all()) {
                const b=await button.boundingBox();
                assert.ok(b.width>=44 && b.height>=44 && b.x>=0 && b.x+b.width<=320,selector);
            }
        }
        await page.locator("#categoryName").fill("Probe");
        await page.locator("#categoryCancel").tap();
        await edit.tap();
        assert.equal(await page.locator("#categoryName").inputValue(),"Essen");
        await page.locator("#categoryName").fill("Obst und Gemüse");
        await page.locator("#categoryEmoji").fill("🍐");
        await dialog.getByRole("button",{name:"Grün"}).tap();
        await page.locator("#categorySave").tap();
        const row=page.locator(".cat-editor-item").filter({hasText:"Obst und Gemüse"});
        assert.equal(await row.locator(".category-name").innerText(),"Obst und Gemüse");
        const left=await row.locator(".category-edit").boundingBox();
        const right=await row.locator(".cat-up").boundingBox();
        assert.ok(left.x+left.width<=right.x && right.width>=44);
        await page.reload();
        const list=await active(page);
        assert.deepEqual(list.categoryMeta["obst und gemüse"],{emoji:"🍐",color:"#c7edce",label:"Obst und Gemüse"});
        assert.ok(!list.categories.includes("essen"));
        await openComposer(page);
        assert.ok(await page.locator("#categoryTabs button").filter({hasText:"🍐 Obst und Gemüse"}).isVisible());
    }));
    await test("mobile: category deletion transfers items and favorites, last category protected",async()=>fresh(async page=>{
        await listAction(page,"#addListBtn","Kategorien");
        await openPreferences(page,"Categories");
        await page.locator(".category-edit").tap();
        assert.match(await page.locator("#categoryProtected").innerText(),/Mindestens eine Kategorie/);
        assert.equal(await page.locator("#categoryRemoval").isVisible(),false);
        await page.locator("#categoryCancel").tap();
        await page.locator("#catInput").fill("Getränke");
        await page.locator("#catAddBtn").click();
        await page.locator(".close-btn").click();
        // Simulate an existing list from Build 036 before upgrading.
        await page.evaluate(k=>{
            const data=JSON.parse(localStorage.getItem(k));
            data.lists[data.activeList].favorites["getränke"]=[{text:"Wasser",category:"getränke"}];
            localStorage.setItem(k,JSON.stringify(data));
        },key);
        await page.reload();
        assert.equal(await page.locator("#prefsFavorites").count(),0);
        await add(page,"Saft");
        await openPreferences(page,"Categories");
        await page.getByRole("button",{name:"Getränke bearbeiten"}).tap();
        await page.locator("#categoryRemoval summary").tap();
        assert.match(await dialogClick(page,".cat-delete",false),/Allgemein/);
        assert.equal((await active(page)).categories.length,2);
        await dialogClick(page,".cat-delete",true);
        const list=await active(page);
        assert.deepEqual(list.categories,["allgemein"]);
        assert.equal(list.items[0].category,"allgemein");
        assert.equal(list.favorites.allgemein[0].category,"allgemein");
        await page.locator(".close-btn").click();
        assert.equal(await page.locator("#favoritesMain").count(), 0);
        await openComposer(page);
        await page.locator("#itemInput").fill("Wass");
        await page.locator("#articleSuggestions button").filter({hasText:"Favorit"}).click();
        await page.locator("#closeAddItem").click();
        const row = page.locator("#list li[data-index]").filter({hasText:"Wasser"}).first();
        assert.equal(await row.evaluate(el => getComputedStyle(el).borderInlineStartWidth), "0px");
        assert.ok((await active(page)).items.some(i=>i.text==="Wasser"));
    }));
    await test("mobile: remove a single older purchase, preserve favorites and override suggested amount",async()=>fresh(async page=>{
        await page.setViewportSize({width:320,height:640});
        await page.evaluate(k=>{
            const data=JSON.parse(localStorage.getItem(k));
            const list=data.lists[data.activeList];
            list.favorites.trinken=[{text:"Wasser",category:"trinken"}];
            list.history=Array.from({length:13},(_,i)=>({
                text:i===0?"Saft":"Artikel "+i, category:"trinken",count:2,unit:"l",times:3,lastAt:i+1
            }));
            localStorage.setItem(k,JSON.stringify(data));
        },key);
        await page.reload();
        await openComposer(page);
        await page.locator("#itemInput").fill("3 Flaschen Saf");
        await page.locator(".article-suggestion").tap();
        const before=await active(page);
        assert.equal(before.items[0].count,3);
        assert.equal(before.items[0].unit,"Flasche");
        assert.equal(before.items[0].category,"trinken");
        await page.locator("#closeAddItem").tap();
        await page.locator("#shoppingList .shopping-history summary").tap();
        await page.locator("#moreHistory").tap();
        const remove='.history-remove[aria-label^="Saft"]';
        await dialogClick(page,remove,false);
        assert.equal((await active(page)).history.length,13);
        await dialogClick(page,remove,true);
        await page.reload();
        const after=await active(page);
        assert.equal(after.history.length,12);
        assert.ok(!after.history.some(item=>item.text==="Saft"));
        assert.deepEqual(after.favorites,before.favorites);
        assert.deepEqual(after.items,before.items);
        await openComposer(page);
        await page.locator("#itemInput").fill("Wass");
        assert.match(await page.locator("#articleSuggestions button").first().innerText(),/Wasser[\s\S]*Favorit/);
    }));
    await test("mobile: actual Chromium offline navigation, add item, close and reopen, persistence",async()=>fresh(async (page,context)=>{
        await add(page,"Online Brot");
        await controlled(page);
        await context.setOffline(true);
        await page.reload();
        await page.locator(".item-text").filter({hasText:"Online Brot"}).waitFor();
        await add(page,"Offline Milch");
        await page.close();
        const reopened=await context.newPage();
        await reopened.goto(url);
        await reopened.locator(".item-text").filter({hasText:"Offline Milch"}).waitFor();
        assert.ok((await active(reopened)).items.some(i=>i.text==="Offline Milch"));
        await context.setOffline(false);
        await reopened.reload();
        await reopened.locator(".item-text").filter({hasText:"Offline Milch"}).waitFor();
    }));
    await test("mobile: legacy v5 lists migrate and survive reload",async()=>{
        const context=await browser.newContext(mobile);
        try {
            const page=await context.newPage();
            await page.addInitScript(()=>{
                if(!localStorage.getItem("pantilist_lists_v2") && !localStorage.getItem("shoppingLists_v5")){
                    localStorage.setItem("shoppingLists_v5",JSON.stringify({haushalt:[{text:"Altbestand",count:2,done:false}]}));
                    localStorage.setItem("shoppingCategories_v5",JSON.stringify([]));
                    localStorage.setItem("shoppingFavorites_v5",JSON.stringify(["Alt-Favorit"]));
                }
            });
            await page.goto(url);
            await page.locator(".item-text").filter({hasText:"Altbestand"}).waitFor();
            assert.equal((await active(page)).items[0].count,2);
            assert.equal((await active(page)).favorites.haushalt[0].text,"Alt-Favorit");
            assert.ok(await page.evaluate(()=>localStorage.getItem("shoppingLists_v5")));
            await page.reload();
            await page.locator(".item-text").filter({hasText:"Altbestand"}).waitFor();
            assert.equal((await active(page)).items.length,1);
        } finally {await context.close();}
    });
    await test("mobile: compact shopping screen, progress, search and completed items",async()=>fresh(async page=>{
        await add(page,"Brot");
        await add(page,"Milch");
        assert.equal(await page.locator("#shoppingCount").innerText(),"0 von 2 erledigt");
        assert.equal(await page.locator(".favorites-section").isVisible(),false);
        assert.equal(await page.locator(".clear-done").isVisible(),false);
        const item=page.getByRole("checkbox",{name:"Brot",exact:true});
        const box=await item.boundingBox();
        assert.ok(box.y+box.height<520,"first article must be visible early on mobile");
        assert.ok(box.height>=44 && box.width===44);
        const itemName = page.locator("#list li[data-index]").filter({hasText:"Brot"}).locator(".item-main");
        const labelBox = await itemName.boundingBox();
        await page.mouse.click(labelBox.x + labelBox.width - 4, labelBox.y + labelBox.height / 2);
        await itemName.locator(".item-text").click();
        assert.equal(await item.getAttribute("aria-checked"),"false");
        await item.click();
        assert.equal(await page.locator("#shoppingCount").innerText(),"1 von 2 erledigt");
        const done = page.locator("#shoppingDoneToggle");
        assert.equal(await done.innerText(),"Erledigt (1)");
        assert.equal(await done.getAttribute("aria-expanded"),"false");
        assert.equal(await item.isVisible(),false);
        await page.locator(".search-section summary").click();
        await page.locator("#searchInput").fill("Brot");
        assert.equal(await item.isVisible(),true);
        await page.locator("#searchInput").fill("Milch");
        assert.equal(await page.locator("#list li[data-index]:visible").count(),1);
        await add(page,"Apfel");
        assert.equal(await page.locator("#list li[data-index]:visible").count(),1);
        await page.locator("#searchInput").fill("");
        await page.locator('#shoppingDoneToggle[aria-expanded="false"]').click();
        await page.locator(".clear-done").click();
        assert.equal(await page.locator("#shoppingCount").innerText(),"0 von 2 erledigt");
        assert.equal(await page.locator(".ad-inline").count(),0);
    }));
    await test("mobile: reduced motion and immediate composer reuse",async()=>fresh(async page=>{
        await page.emulateMedia({reducedMotion:"reduce"});
        await openComposer(page);
        await page.click("#closeAddItem");
        await openComposer(page);
        await page.fill("#itemInput","Brot");
        await page.click(".add-btn");
        assert.equal(await page.locator("#addItemPanel").evaluate(p=>p.getAnimations({subtree:true}).length),0);
        await page.click("#closeAddItem");
        assert.equal(await page.locator("#list .item-text").textContent(),"Brot");
    }));
    await test("mobile: full category fill and readable controls in both lists",async()=>fresh(async page=>{
        const failures=await page.evaluate(async()=>{
            const {renderShoppingRows}=await import("./assets/js/ui.js");
            const errors=[];
            const colors=["#ff0000","#ff00ff","#00ff00","#00ffff","#0000ff","#141414","#ffffff"];
            const list={categories:colors,categoryMeta:Object.fromEntries(colors.map(color=>[color,{color}]))};
            const items=colors.flatMap(color=>[false,true].map(done=>({color,category:color,text:"Test",count:1,done})));
            const rgb=hex=>"rgb("+hex.slice(1).match(/../g).map(x=>parseInt(x,16)).join(", ")+")";
            for(const shared of [false,true]){
                const ul=document.querySelector(shared?"#sharedItems":"#list");
                renderShoppingRows(ul,list,items,colors.length,shared,true,true);
                for(const theme of ["forest","diablo","blackfantasy","unicorn","coreblue","default"])
                for(const trip of [false,true])for(const contrast of [false,true]){
                    document.body.dataset.theme=theme;
                    document.body.classList.toggle("trip",trip);
                    document.body.classList.toggle("trip-contrast",contrast);
                    for(const row of ul.querySelectorAll("li[data-index]")){
                        const hex=items[row.dataset.index].color;
                        const ink=rgb(["#141414","#0000ff"].includes(hex)?"#ffffff":"#000000");
                        const bg=getComputedStyle(row).backgroundColor;
                        if(bg!==rgb(hex))errors.push([hex,bg,theme,trip,contrast]);
                        for(const sel of [".item-text",".item-quantity",".item-action-btn",".check-mark"]){
                            const style=getComputedStyle(row.querySelector(sel));
                            const value=sel===".check-mark"?style.borderTopColor:style.color;
                            if(value!==ink)errors.push([sel,hex,value,theme,trip,contrast]);
                        }
                    }
                }
            }
            return errors.slice(0,6);
        });
        assert.deepEqual(failures,[]);
    }));
    await test("mobile: reading sizes, touch targets and category contrast across all themes",async()=>fresh(async page=>{
        await page.setViewportSize({width:320,height:568});
        await add(page,"12 Packungen Vollkornsonnenblumenkernbrot");
        await openPreferences(page,"Categories");
        await page.getByRole("button",{name:"Haushalt bearbeiten"}).tap();
        await page.locator("#categoryColor").evaluate(el=>{
            el.value="#141414";
            el.dispatchEvent(new Event("input",{bubbles:true}));
        });
        await page.locator("#categorySave").tap();
        await page.locator(".close-btn").tap();
        const font=locator=>locator.evaluate(el=>parseFloat(getComputedStyle(el).fontSize));
        for(const theme of ["default","forest","diablo","blackfantasy","unicorn","coreblue"]) {
            let previous=0;
            for(const size of ["compact","normal","large","xlarge"]) {
                await openPreferences(page,"Display");
                await page.locator("#themeSelect").selectOption(theme);
                await page.locator("#sizeSelect").selectOption(size);
                const preview=await font(page.locator(".preview-row strong"));
                assert.ok(preview>previous,theme+" "+size+" preview");
                previous=preview;
                assert.ok(await page.locator(".settings-inner").evaluate(el=>el.scrollWidth<=el.clientWidth));
                await page.locator(".close-btn").tap();
                if(size==="compact"&&theme==="default"){
                    await page.reload();
                    await page.locator("body.size-compact .item-text").waitFor();
                    assert.equal(preview,14);
                    assert.equal(await page.locator("#sizeSelect").inputValue(),"compact");
                }
                assert.equal(await font(page.locator(".item-text")),preview);
                const quantitySize=await font(page.locator(".item-quantity"));
                assert.ok(Math.abs(quantitySize-preview*.9)<.1,theme+" "+size+" quantity "+quantitySize+" preview "+preview);
                const issues=await page.evaluate(()=>{
                    const errors=[];
                    if(document.documentElement.scrollWidth>innerWidth)errors.push("page width");
                    const controls=[...document.querySelectorAll(".item-row button,.shopping-nav button")];
                    for(const button of controls){
                        const rect=button.getBoundingClientRect();
                        if(rect.width<44 || rect.height<44 || rect.left<0 || rect.right>innerWidth+1 ||
                           button.scrollWidth>button.clientWidth+1)errors.push(button.id||button.className);
                    }
                    const name=document.querySelector(".item-main").getBoundingClientRect();
                    const amount=document.querySelector(".item-quantity").getBoundingClientRect();
                    if(amount.top>=name.bottom-1&&Math.abs(amount.left-name.left)>1)errors.push("stacked amount alignment");
                    if(name.right>amount.left+1 && name.bottom>amount.top+1)errors.push("name/amount overlap");
                    if(getComputedStyle(document.querySelector("#familyOpen")).backgroundColor!=="rgba(0, 0, 0, 0)")errors.push("family highlight");
                    return errors;
                });
                assert.deepEqual(issues,[],theme+" "+size+": "+issues.join(", "));
            }
        }
        await page.reload();
        assert.equal(await page.locator("body.size-xlarge[data-theme=coreblue]").count(),1);
        await openComposer(page);
        assert.equal(await page.locator("#categoryTabs button").first().evaluate(el=>getComputedStyle(el).color),"rgb(255, 255, 255)");
        assert.equal(await page.locator("#categoryTabs button").nth(1).evaluate(el=>getComputedStyle(el).color),"rgb(0, 0, 0)");
        assert.ok(await page.locator("#addItemPanel").evaluate(el=>el.scrollWidth<=el.clientWidth));
        await page.locator("#closeAddItem").tap();
        await page.locator(".item-action-btn").tap();
        assert.ok(await page.locator("#itemActionPanel").evaluate(el=>el.scrollWidth<=el.clientWidth));
        await page.locator("#itemActionClose").tap();
        for(const width of [360,390,430]){
            await page.setViewportSize({width,height:740});
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
        }
    }));
    await test("mobile: themes and header fit at 320px width",async()=>fresh(async page=>{
        await page.setViewportSize({width:320,height:700});
        const logo = page.locator("#brandLogo");
        assert.equal(await logo.getAttribute("data-logo"), "original");
        const size = await logo.boundingBox();
        await openPreferences(page,"Display");
        await page.locator("#brandChoice").selectOption("bag");
        await page.reload();
        await page.waitForSelector('#brandLogo[data-logo="bag"]');
        assert.equal((await logo.boundingBox()).width, size.width);
        await openPreferences(page,"Display");
        await page.locator("#brandChoice").selectOption("original");
        await page.locator(".close-btn").click();
        await add(page,"Ein sehr langer Artikelname für den kleinen Bildschirm");
        for(const theme of ["default","forest","diablo","blackfantasy","unicorn","coreblue"]){
            await openPreferences(page,"Display");
            await page.locator("#themeSelect").selectOption(theme);
            await page.locator(".close-btn").click();
            assert.equal(await page.locator("body").getAttribute("data-theme"),theme);
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"horizontal overflow in "+theme);
            const left=await page.locator("#listSelect").boundingBox();
            assert.ok(left.width>=280 && left.height>=44);
            assert.equal(await page.locator("#addListBtn").isVisible(),false);
            await page.locator("#listSelect").tap();
            assert.ok(await page.locator("#addListBtn").isVisible());
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
            await page.locator("#listSelect").tap();
            const search = page.locator(".search-section summary");
            await search.click();
            const logo = await page.locator(".shopping-brand h1").boundingBox();
            const searchButton = await search.boundingBox();
            const searchField = await page.locator("#searchInput").boundingBox();
            const listSelector = await page.locator("#listSelect").boundingBox();
            assert.ok(logo.x + logo.width <= searchButton.x, "logo overlaps the search button");
            assert.ok(searchButton.y + searchButton.height <= searchField.y, "search button overlaps the search field");
            assert.ok(searchField.y + searchField.height <= listSelector.y, "search field overlaps the list selector");
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"open search overflows the header");
            await search.click();
        }
    }));
    await test("mobile: first purchase has offline shortcuts and prefix suggestions",async()=>fresh(async(page,context)=>{
        await controlled(page);
        await context.setOffline(true);
        await page.reload();
        await page.setViewportSize({width:320,height:568});
        await openComposer(page);
        const choices=page.locator("#articleSuggestions button");
        assert.equal(await choices.count(),5);
        assert.equal((await active(page)).items.length,0);
        assert.ok(await page.locator("#addItemPanel").evaluate(panel=>panel.scrollWidth<=panel.clientWidth+1));
        await choices.filter({hasText:"Brot"}).tap();
        assert.equal(await choices.filter({hasText:"Brot"}).count(),0);
        await page.fill("#itemInput","2 l Mi");
        assert.match(await choices.first().innerText(),/Milch[\s\S]*Trinken · 2 l · Vorschlag/);
        await choices.first().tap();
        const list=await active(page);
        assert.deepEqual(list.items.map(i=>[i.text,i.count,i.unit,i.category]),
            [["Brot",1,"Stück","essen"],["Milch",2,"l","trinken"]]);
        assert.equal(list.history?.length||0,0);
        await page.fill("#itemInput","Mil");
        assert.equal(await choices.count(),1);
        assert.match(await choices.first().innerText(),/2 l · Liste/);
        await page.fill("#itemInput","NichtImKatalog");
        assert.equal(await choices.count(),0);
    }));
    await test("mobile: quantity parsing, grouped items and local history suggestions",async()=>fresh(async (page,context)=>{
        assert.equal(await page.locator("#addItemPanel").isVisible(),false);
        await openComposer(page);
        const input = page.locator("#itemInput");
        assert.equal(await input.evaluate(el=>el === document.activeElement),true);
        const inputBox = await input.boundingBox();
        const categoryBox = await page.locator('#categoryTabs button[aria-pressed="true"]').boundingBox();
        assert.ok(categoryBox.y - inputBox.y - inputBox.height >= 8,
            "The input focus ring needs clearance above the category buttons");
        await page.locator("#categoryTabs button").filter({hasText:"Essen"}).click();
        await page.locator("#itemInput").fill("500 g Gouda");
        await page.locator("#itemInput").press("Enter");
        assert.equal(await page.locator("#addItemPanel").isVisible(),true);
        await add(page,"2 x Brot");
        assert.equal(await page.locator("#openAddItem").evaluate(el=>el === document.activeElement),true);
        await openComposer(page);
        await page.locator("#categoryTabs button").filter({hasText:"Trinken"}).click();
        await add(page,"1,5 l Milch");
        assert.deepEqual((await active(page)).items.map(i=>[i.text,i.count,i.unit]),[["Brot",2,"Stück"],["Gouda",500,"g"],["Milch",1.5,"l"]]);
        assert.deepEqual(await page.locator(".shopping-group").allTextContents(),["Essen","Trinken"]);
        assert.ok(await page.locator(".shopping-group").first().getAttribute("data-icon"));
        await page.getByRole("checkbox",{name:"Milch",exact:true}).click();
        await page.locator('#shoppingDoneToggle[aria-expanded="false"]').click();
        await page.locator(".clear-done").click();
        assert.equal((await active(page)).history[0].text,"Milch");
        await controlled(page);
        await context.setOffline(true);
        await page.reload();
        await openComposer(page);
        await page.locator("#itemInput").fill("Mil");
        const suggestion=page.locator(".article-suggestion").filter({hasText:"Milch"});
        await suggestion.waitFor();
        assert.match(await suggestion.innerText(),/Trinken · 1,5 l · 1× gekauft/);
        await suggestion.click();
        assert.equal(await page.locator("#itemInput").inputValue(),"");
        assert.ok((await active(page)).items.some(i=>i.text==="Milch"&&i.count===1.5&&i.unit==="l"&&i.category==="trinken"));
        await page.locator("#closeAddItem").click();
        await page.locator("#shoppingList .shopping-history summary").click();
        await page.locator(".history-item").filter({hasText:"Milch"}).waitFor();
        await dialogClick(page,"#clearHistoryBtn",true);
        assert.equal((await active(page)).history.length,0);
        assert.ok((await active(page)).items.some(i=>i.text==="Milch"));
    }));
    await test("mobile: edit name, amount, unit, category and cancel changes",async()=>fresh(async page=>{
        await add(page,"Brot");
        const quantity = page.locator(".item-quantity");
        await quantity.click();
        const minus = page.locator(".quantity-minus");
        const plus = page.locator(".quantity-plus");
        assert.equal(await minus.isDisabled(),true);
        await plus.click();
        await plus.click();
        await minus.click();
        assert.equal(await quantity.innerText(),"2 Stück");
        assert.equal((await active(page)).items[0].done,false);
        await page.reload();
        assert.equal(await quantity.innerText(),"2 Stück");
        await page.locator(".item-action-btn").click();
        await page.locator("#itemActionName").fill("Roggenbrot");
        await page.locator("#itemActionCount").fill("1.5");
        await page.locator("#itemActionUnit").selectOption("kg");
        await page.locator("#itemActionCategory").selectOption("essen");
        await page.locator("#itemActionSave").click();
        assert.equal(await page.locator("#itemActionPanel").isVisible(),false);
        assert.deepEqual((await active(page)).items[0],{text:"Roggenbrot",count:1.5,unit:"kg",done:false,category:"essen"});
        await page.locator(".item-action-btn").click();
        await page.locator("#itemActionName").fill("Nicht speichern");
        await page.locator("#itemActionClose").click();
        assert.equal((await active(page)).items[0].text,"Roggenbrot");
        await page.reload();
        assert.equal((await active(page)).items[0].count,1.5);
    }));
    await test("mobile: delete and undo single and completed articles without overwriting later additions",async()=>fresh(async page=>{
        await add(page,"Brot");await add(page,"Milch");
        await page.locator("#list li[data-index]").filter({hasText:"Brot"}).locator(".item-action-btn").click();
        await page.locator("#itemActionDelete").click();
        assert.equal((await active(page)).items.length,1);
        await add(page,"Apfel");
        await page.locator("#shoppingUndoBtn").click();
        assert.equal((await active(page)).items.length,3);
        assert.ok((await active(page)).items.some(i=>i.text==="Apfel"));
        await page.getByRole("checkbox",{name:"Brot",exact:true}).click();
        await page.locator('#shoppingDoneToggle[aria-expanded="false"]').click();
        await page.locator(".clear-done").click();
        assert.equal((await active(page)).history[0].text,"Brot");
        await page.locator("#shoppingUndoBtn").click();
        assert.ok((await active(page)).items.some(i=>i.text==="Brot"&&i.done));
        assert.equal(((await active(page)).history||[]).length,0);
        assert.equal(await page.locator("#shoppingUndo").isVisible(),false);
    }));
    await test("desktop: cancelled, foreign and stale category drops cannot reorder a list",async()=>fresh(async page=>{
        await openPreferences(page,"Categories");
        const before=(await active(page)).categories;
        const result=await page.evaluate(()=>{
            const rows=[...document.querySelectorAll(".cat-editor-item")];
            function send(row,type,dataTransfer){
                return row.dispatchEvent(new DragEvent(type,{bubbles:true,cancelable:true,dataTransfer}));
            }
            const first=new DataTransfer();
            send(rows[0],"dragstart",first);
            send(rows[0],"dragend",first);
            const cancelled=send(rows[2],"drop",first);
            const other=new DataTransfer();
            other.setData("text/plain","unrelated");
            send(rows[0],"dragstart",first);
            const foreign=send(rows[2],"drop",other);
            send(rows[0],"dragend",first);
            send(rows[1],"dragstart",first);
            rows[1].remove();
            const stale=send(rows[2],"drop",first);
            return [cancelled,foreign,stale];
        });
        assert.deepEqual(result,[true,true,true]);
        assert.deepEqual((await active(page)).categories,before);
        await page.reload();
        await openPreferences(page,"Categories");
        await page.evaluate(()=>{
            const rows=[...document.querySelectorAll(".cat-editor-item")],dataTransfer=new DataTransfer();
            rows[0].dispatchEvent(new DragEvent("dragstart",{dataTransfer}));
            rows[2].dispatchEvent(new DragEvent("drop",{dataTransfer}));
        });
        assert.deepEqual((await active(page)).categories.slice(0,3),[before[1],before[2],before[0]]);
    }));
    await test("mobile: drag a private category across several positions and reload",async()=>fresh(async page=>{
        await openPreferences(page,"Categories");
        const rows=page.locator("#categoryEditor .cat-editor-item");
        await rows.first().evaluate(e=>e.scrollIntoView({block:"start"}));
        const source=rows.nth(3).locator(".category-grip");
        assert.equal(await source.evaluate(e=>getComputedStyle(e).touchAction),"none");
        await source.dragTo(rows.first().locator(".category-grip"));
        assert.deepEqual((await active(page)).categories.slice(0,4),["drogerie","haushalt","essen","trinken"]);
        await page.reload();
        assert.equal((await active(page)).categories[0],"drogerie");
    }));
    await test("mobile: reorder categories with touch buttons and persist",async()=>fresh(async page=>{
        await openComposer(page);
        await page.locator("#categoryTabs button").filter({hasText:"Essen"}).click();await add(page,"Brot");
        await openComposer(page);
        await page.locator("#categoryTabs button").filter({hasText:"Trinken"}).click();await add(page,"Milch");
        await openPreferences(page,"Categories");
        await page.locator(".cat-editor-item").filter({hasText:"Trinken"}).locator(".cat-up").tap();
        await page.locator(".close-btn").click();
        assert.deepEqual(await page.locator(".shopping-group").allTextContents(),["Trinken","Essen"]);
        await page.reload();
        assert.deepEqual(await page.locator(".shopping-group").allTextContents(),["Trinken","Essen"]);
    }));
    await test("mobile: move edited item to another list",async()=>fresh(async page=>{
        await add(page,"Brot");
        await listAction(page,"#addListBtn","Zweite");
        await page.locator("#listSelect").click();
        await page.locator("#listPickerOptions").getByRole("button",{name:"Standardliste",exact:true}).click();
        assert.equal(await page.locator("#activeListName").innerText(),"Standardliste");
        await page.locator(".item-action-btn").click();
        await page.locator("#itemActionList").selectOption("zweite");
        await page.locator("#itemActionSave").click();
        const data=await stored(page);
        assert.equal(data.activeList,"zweite");
        assert.equal(data.lists.default.items.length,0);
        assert.equal(data.lists.zweite.items[0].category,"allgemein");
        assert.equal(data.lists.zweite.items[0].text,"Brot");
    }));
    await test("mobile: export backup, import copies and reject invalid files offline",async()=>fresh(async(page,context)=>{
        await add(page,"2 x Brot");
        await page.locator(".item-check").click();
        await page.locator('#shoppingDoneToggle[aria-expanded="false"]').click();
        await page.locator(".clear-done").click();
        await add(page,"1,5 l Milch");
        await controlled(page);await context.setOffline(true);
        await openPreferences(page,"Backup");
        await page.fill("#backupPass","Muster für offline 052");
        await page.fill("#backupRepeat","Muster für offline 052");
        const encrypted=page.waitForEvent("download");
        await page.click("#secureExport");
        const sealed=await readFile(await (await encrypted).path(),"utf8");
        assert.ok(!sealed.includes("Milch"));
        assert.equal(await page.inputValue("#backupPass"),"");
        await page.fill("#backupPass","Muster für offline 052");
        await page.locator("#backupFile").setInputFiles({name:"protected.json",mimeType:"application/json",buffer:Buffer.from(sealed)});
        await page.locator("#appDialogMessage").filter({hasText:"importieren?"}).waitFor();
        await page.click("#appDialogNo");
        await page.click("#prefsBackup summary");
        const downloadPromise=page.waitForEvent("download");
        await page.locator("#exportBackupBtn").click();
        await page.click("#appDialogYes");
        const download=await downloadPromise;
        assert.match(download.suggestedFilename(),/^Pantilist-Sicherung-.*\.json$/);
        const raw=await readFile(await download.path(),"utf8"),backup=JSON.parse(raw);
        assert.equal(backup.data.lists.default.history[0].text,"Brot");
        assert.equal(backup.data.lists.default.items[0].count,1.5);
        const file=page.locator("#backupFile");
        await file.setInputFiles({name:"backup.json",mimeType:"application/json",buffer:Buffer.from(raw)});
        await page.locator("#appDialog").waitFor({state:"visible"});
        await page.locator("#appDialogNo").click();
        await page.locator("#appDialog").waitFor({state:"hidden"});
        assert.equal(Object.keys((await stored(page)).lists).length,1);
        await file.setInputFiles({name:"backup.json",mimeType:"application/json",buffer:Buffer.from(raw)});
        await page.locator("#appDialog").waitFor({state:"visible"});
        await page.locator("#appDialogYes").click();
        await page.waitForFunction(()=>document.querySelector("#appDialog").open&&document.querySelector("#appDialogMessage").textContent.includes("Listen importiert"));
        await page.locator("#appDialogYes").click();await page.locator("#appDialog").waitFor({state:"hidden"});
        const data=await stored(page);
        assert.equal(Object.keys(data.lists).length,2);
        assert.equal(data.lists.default.items[0].text,"Milch");
        assert.equal(data.lists[data.activeList].name,"Standardliste (Import)");
        assert.equal(data.lists[data.activeList].history[0].text,"Brot");
        await file.setInputFiles({name:"invalid.json",mimeType:"application/json",buffer:Buffer.from("{}")});
        await page.waitForFunction(()=>document.querySelector("#appDialog").open&&document.querySelector("#appDialogMessage").textContent.includes("Import nicht möglich"));
        await page.locator("#appDialogYes").click();await page.locator("#appDialog").waitFor({state:"hidden"});
        assert.deepEqual(await stored(page),data);
        await page.locator(".close-btn").click();
        await page.reload();assert.equal(Object.keys((await stored(page)).lists).length,2);
    }));
    await test("mobile: other tab changes lock stale window and reload preserves new items",async()=>fresh(async(page,context)=>{
        await add(page,"Brot");
        const other=await context.newPage();await other.goto(url);
        await other.locator("#activeListName").waitFor();
        await add(other,"Milch");
        await page.locator("#recoveryPanel").waitFor({state:"visible"});
        assert.match(await page.locator("#recoveryTitle").innerText(),/anderem Fenster/);
        assert.equal(await page.locator("main").evaluate(el=>el.inert),true);
        assert.equal(await page.locator("#recoveryOptions").isVisible(),false);
        await page.locator("#recoveryReload").click();
        await page.locator(".item-text").filter({hasText:"Milch"}).waitFor();
        assert.equal((await active(page)).items.length,2);
        await other.close();
    }));
    await test("mobile: damaged local data can be exported and restored from validated backup",async()=>fresh(async(page)=>{
        await add(page,"Rettung Brot");
        const data=await stored(page);
        const raw=await page.evaluate(async data=>(await import("./assets/js/backup.js")).protectBackup(
            JSON.stringify({format:"pantilist-backup",version:1,data}),"Rettung der Testliste"),data);
        await page.evaluate(k=>localStorage.setItem(k,"{broken"),key);
        await page.reload();
        await page.locator("#recoveryPanel").waitFor({state:"visible"});
        assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),"{broken");
        const dl=page.waitForEvent("download");await page.locator("#recoveryExport").click();
        const download=await dl,bundle=JSON.parse(await readFile(await download.path(),"utf8"));
        assert.equal(bundle.raw[key],"{broken");
        await page.locator("#recoveryFile").setInputFiles({name:"bad.json",mimeType:"application/json",buffer:Buffer.from("{}")});
        await page.waitForFunction(()=>document.querySelector("#recoveryStatus").textContent.includes("Ungültige Sicherung"));
        assert.equal(await page.locator("#recoveryRestore").isDisabled(),true);
        await page.fill("#recoveryPass","Rettung der Testliste");
        await page.locator("#recoveryFile").setInputFiles({name:"backup.json",mimeType:"application/json",buffer:Buffer.from(raw)});
        await page.waitForFunction(()=>!document.querySelector("#recoveryRestore").disabled);
        await page.locator("#recoveryRestore").click();
        await page.locator(".item-text").filter({hasText:"Rettung Brot"}).waitFor();
        assert.equal(await page.evaluate(()=>localStorage.getItem("pantilist_recovery_original_v1")),"{broken");
        assert.equal((await active(page)).items.length,1);
    }));
    await test("mobile: unconfigured family remains optional and local shopping stays offline",async()=>fresh(async(page,context)=>{
        await add(page,"Privater Einkauf");
        await controlled(page);await context.setOffline(true);
        await page.locator("#familyOpen").click();
        await page.locator("#familyUnavailable").waitFor();
        assert.equal(await page.locator("#familyEmailForm").isVisible(),false);
        await page.locator("#familyClose").click();
        await add(page,"Offline Brot");
        assert.equal((await active(page)).items.length,2);
    }));
    await test("mobile: configured family UI contract with simulated API, multiple households and sign-out",async()=>{
        const context=await browser.newContext({...mobile,serviceWorkers:"block"});
        const page=await context.newPage();
        const errors=[];page.on("pageerror",e=>errors.push(String(e)));
        const user="00000000-0000-4000-8000-000000000001",home="00000000-0000-4000-8000-000000000002",other="00000000-0000-4000-8000-000000000003",invite="00000000-0000-4000-8000-000000000004";
        const code="a".repeat(64),rows=[],revoked=[];
        const sharedList="00000000-0000-4000-8000-000000000005",otherList="00000000-0000-4000-8000-000000000006";
        const lists=[],requests=[],items=[],templates=[],profiles=new Map(),extraPeople=[];let lostResponse=true;
        let deletionStamp=null;
        let delayHouseholds=false,failHouseholds=false,asRequester=false,rights=["wish"],savedRights=["wish"],pendingAccess="read";
        const decisions=[],requestedAccess=[];
        const calls=[];
        await page.route("**/assets/js/family-config.js",r=>r.fulfill({contentType:"text/javascript",body:'export const familyConfig={url:"https://test-project.supabase.co",publishableKey:"sb_publishable_test"};'}));
        const respond=async r=>{
            const req=r.request(),url=new URL(req.url()),path=url.pathname,headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"apikey,authorization,content-type"};
            if(req.method()==="OPTIONS")return r.fulfill({status:204,headers});
            calls.push({path,body:req.postDataJSON(),auth:req.headers().authorization});
            let data=null;
            if(path.endsWith("/authorize"))return r.fulfill({status:302,headers:{location:url.searchParams.get("redirect_to")+"?code=example"}});
            if(path.endsWith("/settings"))data={external:{google:true}};
            else if(url.searchParams.get("grant_type")==="pkce")data={user:{id:user,user_metadata:{full_name:"Google Testname",picture:"https://example.org/avatar.png"}},access_token:"test-only-jwt",refresh_token:"test-only-refresh",expires_in:3600};
            else if(path.endsWith("/account_deletion")){
                const action=req.postDataJSON().p_action;
                if(action==="request")deletionStamp="2026-12-22T00:00:00Z";
                if(action==="cancel")deletionStamp=null;
                data={requested_at:deletionStamp};
            }
            else if(path.endsWith("/family_create_household")){rows.push({household_id:home,role:"admin",households:{id:home,name:"Unser Haushalt"}});data=home;}
            else if(path.endsWith("/family_invitation_preview"))data=[{family_name:"Zweiter Haushalt",already_member:false}];
            else if(path.endsWith("/family_accept_invitation")){rows.push({household_id:other,role:"member",households:{id:other,name:"Zweiter Haushalt"}});data=other;}
            else if(path.endsWith("/family_save_profile")){
                const b=req.postDataJSON(),profile=profiles.get(b.p_user)||{};
                assert.equal(b.p_household,home);
                if(b.p_name!==null){profile.profile_name=b.p_name;profile.name_by_member=b.p_user===user&&!!b.p_name;}
                if(b.p_photo!==null){profile.profile_photo=b.p_photo;profile.photo_by_member=b.p_user===user&&!!b.p_photo;}
                profiles.set(b.p_user,profile);
            }
            else if(path.endsWith("/family_set_permissions"))savedRights=req.postDataJSON().p_permissions;
            else if(path.endsWith("/family_send_wish")){
                const b=req.postDataJSON();data=b.p_request;
                requests.push({id:data,household_id:b.p_household,list_id:null,status:"open",name:b.p_name,quantity:b.p_quantity,unit:b.p_unit,note:b.p_note});
            }else if(path.endsWith("/family_inbox_counts")){
                data=rows.filter(x=>x.role==="admin").map(x=>({household_id:x.household_id,name:x.households.name,open_count:requests.filter(r=>r.household_id===x.household_id&&r.status==="open").length}));
            }else if(path.endsWith("/family_place_article")){
                const b=req.postDataJSON(),request=requests.find(x=>x.id===b.p_operation);
                const row=request?{...request,list_id:b.p_list,category:b.p_category||request.category,category_color:b.p_color||request.category_color}:
                    {id:b.p_operation,household_id:b.p_household,list_id:b.p_list,name:b.p_name,quantity:b.p_quantity,unit:b.p_unit,category:b.p_category,category_color:b.p_color};
                const match=items.find(x=>!x.completed&&!x.removed&&x.list_id===b.p_list&&x.name.toLowerCase()===row.name.toLowerCase()&&x.unit===row.unit&&x.category===row.category);
                if(match&&b.p_choice==="check"){
                    data={...match,status:"duplicate",target:match.id,editable:true,extra:row.quantity,total:match.quantity+row.quantity};
                }else{
                    if(request)Object.assign(request,row,{status:"approved"});
                    if(b.p_choice==="merge"){
                        assert.equal(b.p_target,match.id);assert.equal(b.p_version,match.version);
                        match.quantity+=row.quantity;match.version++;
                    }else items.push({...row,completed:false,version:1});
                    data={status:b.p_choice==="merge"?"merged":"saved"};
                }
            }else if(path.endsWith("/family_route_wish")){
                const b=req.postDataJSON(),row=requests.find(x=>x.id===b.p_request);
                Object.assign(row,{list_id:b.p_list,status:"approved",category:b.p_category,category_color:b.p_color});
                items.push({...row,completed:false,version:1});data=row.id;
            }
            else if(path.endsWith("/family_open_invitations"))data=revoked.length?[]:[{invitation_id:invite,created_at:"2098-12-30T00:00:00Z",expires_at:"2099-01-01T00:00:00Z"}];
            else if(path.endsWith("/family_revoke_invitation"))revoked.push(req.postDataJSON().p_invitation);
            else if(path.endsWith("/family_invite_with_access")){
                requestedAccess.push(req.postDataJSON().p_access);
                data=[{invitation_id:invite,token:code,expires_at:"2099-01-01T00:00:00Z"}];
            }
            else if(path.endsWith("/family_review_access")){
                const body=req.postDataJSON();decisions.push(body);
                savedRights=body.p_approve?["wish","read"]:["wish"];pendingAccess=null;
            }
            else if(path.endsWith("/family_create_list")){
                const b=req.postDataJSON();lists.push({id:sharedList,name:b.p_name,household_id:b.p_household,category_revision:0,category_config:[["Haushalt","#e1e9fa","🧽"],["Essen","#d9f4d8","🍎"],["Trinken","#dceefc","🥤"],["Drogerie","#f4d9ee","🧴"],["Vorrat","#7744bb","🍯"],["Sonstiges","#ffd966","📦"]]});data=sharedList;
            }else if(path.endsWith("/family_save_article")){
                const b=req.postDataJSON();
                const row={id:b.p_operation,household_id:b.p_household,list_id:b.p_list,name:b.p_name,quantity:b.p_quantity,unit:b.p_unit,category:b.p_category,category_color:b.p_color};
                if(b.p_mode==="request"){
                    if(!requests.some(x=>x.id===row.id))requests.push({...row,status:"open",requested_by:user});
                    if(lostResponse){lostResponse=false;return r.fulfill({status:503,headers,body:"{}"});}
                }else{
                    assert.equal(b.p_household,home);
                    assert.equal(b.p_list,sharedList);
                    if(b.p_mode==="edit"){
                        const item=items.find(x=>x.id===row.id);
                        assert.equal(b.p_version,item.version);
                        Object.assign(item,row,{version:item.version+1});
                    }else items.push({...row,completed:false,version:1});
                }
                data=row.id;
            }else if(path.endsWith("/family_decide_request")){
                const b=req.postDataJSON(),row=requests.find(x=>x.id===b.p_request);
                row.status=b.p_decision;if(row.status==="approved"&&!items.some(x=>x.id===row.id))items.push({...row,completed:false,version:1});
                data=row.status==="approved"?row.id:null;
            }else if(path.endsWith("/family_move_category")){
                const b=req.postDataJSON(),target=lists.find(x=>x.id===b.p_list);
                assert.equal(b.p_revision,target.category_revision);
                const cfg=target.category_config,from=cfg.findIndex(x=>x[0]===b.p_old);
                assert.ok(from>=0&&from<cfg.length-1&&from+b.p_delta>=0&&from+b.p_delta<cfg.length-1);
                cfg.splice(from+b.p_delta,0,...cfg.splice(from,1));
                target.category_revision+=Math.abs(b.p_delta);
            }else if(path.endsWith("/family_change_category")){
                const b=req.postDataJSON(),target=lists.find(x=>x.id===b.p_list);
                assert.equal(b.p_revision,target.category_revision||0);
                const cfg=target.category_config??=[["Essen","#d9f4d8","🍎"],["Sonstiges","#ffd966","📦"]];
                const index=cfg.findIndex(x=>x[0]===b.p_old);
                const entry=[b.p_name,b.p_color,b.p_icon];
                if(b.p_action==="add")cfg.splice(-1,0,entry);
                if(b.p_action==="up")cfg.splice(index-1,0,...cfg.splice(index,1));
                if(b.p_action==="edit")cfg[index]=entry;
                if(b.p_action==="transfer")cfg.splice(index,1);
                target.category_revision=b.p_revision+1;
            }else if(path.endsWith("/family_article_sources")){
                const b=req.postDataJSON();
                data={favorites:templates.filter(x=>x.list_id===b.p_list),history:items.filter(x=>x.list_id===b.p_list&&x.purchased&&x.removed).map(x=>({...x,times:1,last_at:"2026-12-12T12:00:00Z"}))};
            }else if(path.endsWith("/family_set_favorite")){
                const b=req.postDataJSON();
                if(b.p_enabled)templates.push({list_id:b.p_list,name:b.p_name,quantity:b.p_quantity,unit:b.p_unit,category:b.p_category,category_color:b.p_color});
                else templates.splice(0,1);
                data=true;
            }else if(path.endsWith("/family_step_quantity")){
                const b=req.postDataJSON(),row=items.find(x=>x.id===b.p_item);
                if(row.version!==b.p_version)return r.fulfill({status:409,headers,body:"{}"});
                row.quantity+=b.p_step;row.version++;data=row.quantity;
            }else if(path.endsWith("/family_remove_items")){
                const b=req.postDataJSON();data=crypto.randomUUID();
                for(const ref of b.p_items){
                    const item=items.find(x=>x.id===ref.id);
                    assert.equal(item.version,ref.version);
                    assert.ok(!b.p_done_only||item.completed);
                    item.purchased=b.p_done_only;item.removed=data;item.version++;
                }
            }else if(path.endsWith("/family_restore_items")){
                const b=req.postDataJSON();data=0;
                for(const item of items.filter(x=>x.removed===b.p_batch)){item.purchased=false;item.removed=null;item.version++;data++;}
            }else if(path.endsWith("/family_set_item_completed")){
                const b=req.postDataJSON(),row=items.find(x=>x.id===b.p_item);
                if(row.completed!==b.p_completed&&row.version!==b.p_expected_version)return r.fulfill({status:409,headers,body:"{}"});
                if(row.completed!==b.p_completed){row.completed=b.p_completed;row.version++;}
                data=row.version;
            }else if(path.endsWith("/family_lists")){
                const h=url.searchParams.get("household_id");
                data=h==="eq."+other?[{id:otherList,name:"Andere Liste"}]:lists.filter(x=>"eq."+x.household_id===h);
            }else if(path.endsWith("/family_requests")){
                const l=url.searchParams.get("list_id"),status=url.searchParams.get("status");
                data=requests.filter(x=>"eq."+x.household_id===url.searchParams.get("household_id")&&(!l||"eq."+x.list_id===l)&&(!status||"eq."+x.status===status||(status.startsWith("in.(")&&status.slice(4,-1).split(",").includes(x.status)))).slice(Number(url.searchParams.get("offset")),Number(url.searchParams.get("offset"))+Number(url.searchParams.get("limit"))).map(x=>({...x,family_lists:{name:lists.find(l=>l.id===x.list_id)?.name||"Andere Liste"}}));
            }
            else if(path.endsWith("/family_list_items"))data=items.filter(x=>!x.removed&&"eq."+x.household_id===url.searchParams.get("household_id")&&"eq."+x.list_id===url.searchParams.get("list_id"));
            else if(path.endsWith("/household_members")){
                if(url.searchParams.has("user_id")){
                    if(delayHouseholds)await new Promise(resolve=>setTimeout(resolve,2200));
                    if(failHouseholds)return r.fulfill({status:503,headers,body:"{}"});
                    data=rows;
                }
                else if(url.searchParams.get("household_id")==="eq."+home)data=[{user_id:user,role:asRequester?"member":"admin",permissions:asRequester?["read","wish"]:[],...profiles.get(user)},{user_id:invite,role:"member",permissions:savedRights,pending_access:pendingAccess,access_request_id:pendingAccess?invite:null,...profiles.get(invite)},...extraPeople];
                else data=[{user_id:user,role:"member",permissions:rights}];
            }
            await r.fulfill({status:200,headers,contentType:"application/json",body:JSON.stringify(data)});
        };
        await page.route("https://test-project.supabase.co/**",respond);
        try{
            await page.goto(url);await page.locator("#activeListName").waitFor();
            await listAction(page,"#addListBtn","Privat B");
            await add(page,"Reis");
            await add(page,"Privates Brot");const before=await stored(page);
            const measure=async selector=>page.locator(selector).filter({hasText:"Reis"}).evaluate(row=>{
                const name=getComputedStyle(row.querySelector(".item-text"));
                return [name.fontSize,name.fontWeight,row.querySelector(".item-check").offsetWidth,row.offsetHeight];
            });
            const baseline=[];
            for(const width of [320,390]){
                await page.setViewportSize({width,height:720});
                baseline.push(await measure("#list li[data-index]"));
            }
            await page.setViewportSize(mobile.viewport);
            await page.locator("#familyOpen").click();
            await page.locator("#familyGoogle").click();

            await page.locator("#familyName").waitFor();
            await page.reload();
            await page.locator("#familyOpen").click();
            // The account form is visible while the initial household sync still holds the busy guard.
            await page.locator('#familyPanel[open]:not([aria-busy]) #familyName').waitFor();
            assert.ok(await page.isHidden("#familyJoinForm"));
            await page.click("#joinFamily");
            assert.ok(await page.isVisible("#familyJoinForm"));
            assert.ok(await page.isHidden("#familyCreateForm"));
            await page.click("#startFamily");
            await page.setViewportSize({width:320,height:640});
            assert.ok(await page.locator("#familyName").evaluate(e=>e.getBoundingClientRect().right<=e.closest("details").getBoundingClientRect().right));
            await page.setViewportSize(mobile.viewport);
            await page.locator("#familyName").fill("Unser Haushalt");await page.locator("#familyCreateForm button").click();
            await page.locator("#familyCurrent").filter({hasText:"Unser Haushalt"}).waitFor();
            await page.locator("#familyListName").fill("Wocheneinkauf");await page.locator("#familyListCreateForm button").click();
            const action=page.locator("#familyNewRequest summary");
            const reloadRights=async()=>{
                await page.waitForSelector("#familyPanel:not([aria-busy])");
                await page.click("#familyRefresh");
                await page.waitForSelector("#familyPanel:not([aria-busy])");
            };
            await page.waitForSelector("#firstSteps");
            assert.ok(await page.isHidden("#familyShoppingContent"));
            assert.ok(await page.isVisible("#finishSetup"));
            const go=async id=>{
                await page.waitForSelector("#familyPanel:not([aria-busy])");
                if(await page.isVisible("#familyBack"))await page.click("#familyBack");
                await page.click("#hub"+id);
            };
            await page.click("#firstInvite");
            await page.waitForSelector("#familyPreset");
            assert.ok(await page.isHidden("#familyMembers"));
            await page.click("#familyInvite");
            await page.waitForSelector("#familyInviteResult");
            assert.match(await page.innerText("#inviteNext"),/sofort Artikel anfragen/);
            assert.ok(await page.isVisible("#familyCopy"));
            await page.click("#familyDone");
            assert.ok(await page.isVisible("#familyHub"));
            assert.equal(await page.textContent("#hubCount"),"Keine offenen Anfragen");
            assert.ok(await page.isHidden("#hubBadge"));
            assert.ok(await page.isVisible("#familyPanel > .item-action-header #familyRefresh"));
            for(const width of [320,360,430]){
                await page.setViewportSize({width,height:680});
                assert.ok(await page.locator("#familyHub").evaluate(h=>h.scrollWidth<=h.clientWidth+1&&
                    [...h.querySelectorAll("button:not([hidden])")].every(b=>b.offsetHeight>=44)));
            }
            await page.setViewportSize(mobile.viewport);
            await page.click("#hubInvite");
            await page.waitForSelector("#familyPreset");
            assert.ok(await page.isHidden("#familyMembers"));
            await page.keyboard.press("Escape");
            assert.ok(await page.isVisible("#familyHub"));
            await go("Lists");
            assert.equal(await action.innerText(),"Artikel hinzufügen");
            assert.ok(await page.isHidden("#wishForm"));
            asRequester=true;
            await reloadRights();
            assert.equal(await action.innerText(),"Artikel anfragen");
            assert.ok(await page.isHidden("#wishForm"));
            await action.click();
            await page.locator("#familyRequestName").fill("Schokolade");
            await page.locator("#familyRequestQuantity").fill("2");
            await page.locator("#familyRequestUnit").selectOption("Packung");
            await page.locator('#familyRequestDetails button[value="Essen"]').click();
            await page.locator("#familyRequestForm button[type=submit]").click();
            await page.locator("#familyShoppingStatus").filter({hasText:"Versand nicht bestätigt"}).waitFor();
            await page.waitForFunction(()=>!document.querySelector("#familyPanel").hasAttribute("aria-busy"));
            await page.locator("#familyRequestForm button[type=submit]").click();
            await page.locator("#familyShoppingStatus").filter({hasText:"Anfrage gesendet"}).waitFor();
            asRequester=false;
            await reloadRights();
            await go("Requests");
            const request=page.locator(".family-inbox-card").filter({hasText:"Schokolade"});
            await request.filter({hasText:"Offen"}).waitFor();
            assert.equal(requests.length,1);
            await page.locator("#familyInboxCount").filter({hasText:"1 offen"}).waitFor();
            assert.equal(await page.textContent("#hubBadge"),"1");
            assert.equal(await page.locator(".family-inbox-card").filter({hasText:"Wocheneinkauf"}).count(),1);
            const submissions=calls.filter(c=>c.path.endsWith("/family_save_article"));
            assert.equal(submissions.length,2);assert.equal(submissions[0].body.p_operation,submissions[1].body.p_operation);
            await page.waitForFunction(()=>!document.querySelector("#familyPanel").hasAttribute("aria-busy"));
            await page.locator("#familyClose").click();
            const bell=page.locator("#inboxBell"),badge=page.locator("#inboxBadge");
            await badge.filter({hasText:"1"}).waitFor();
            await page.setViewportSize({width:320,height:680});
            const bellBox=await bell.boundingBox(),searchBox=await page.locator(".search-section summary").boundingBox();
            assert.ok(bellBox.width>=44&&bellBox.x+bellBox.width<=searchBox.x+1);
            await bell.tap();
            await page.locator("#familyPanel.inbox-only:not([aria-busy]) #familyInbox").waitFor();
            assert.equal(await page.locator("#familyCreateForm").isVisible(),false);
            assert.ok(await page.locator("#familyPanel").evaluate(e=>e.scrollWidth<=e.clientWidth+1));
            await page.locator("#familyClose").click();
            await page.evaluate(()=>navigator.serviceWorker.dispatchEvent(new MessageEvent("message",{data:{type:"OPEN_FAMILY_INBOX"}})));
            await page.waitForFunction(()=>!document.querySelector("#familyPanel").hasAttribute("aria-busy"));
            assert.deepEqual(await page.locator("#familyPanel").evaluate(p=>[p.open,p.classList.contains("inbox-only"),document.querySelector("#familyInbox").hidden]),[true,true,false]);
            await page.locator("#familyPanel.inbox-only:not([aria-busy]) #familyInbox").waitFor();
            await page.locator("#familyClose").click();
            await page.setViewportSize(mobile.viewport);
            delayHouseholds=true;
            await page.locator("#familyOpen").click();
            await page.waitForSelector("#familyPanel[aria-busy]");
            assert.ok(await page.isHidden("#familySetup"),"Setup must not flash before membership is known");
            await page.waitForSelector("#familyLoading");
            await page.waitForSelector("#familyHub");
            delayHouseholds=false;
            assert.ok(await page.isHidden("#familyLoading"));
            assert.ok(await page.isHidden("#familySetup"));
            failHouseholds=true;
            await reloadRights();
            assert.ok(await page.isHidden("#familySetup"));
            assert.ok(await page.isHidden("#familyLoading"));
            assert.ok(await page.isVisible("#familyRefresh"));
            failHouseholds=false;
            await reloadRights();
            await go("Requests");
            await page.locator("#familyPanel[open]:not([aria-busy]) .family-inbox-card").filter({hasText:"Schokolade"}).waitFor();
            await request.getByRole("button",{name:"Verschieben"}).click();
            await page.locator("#appDialogYes").click();
            await request.waitFor({state:"hidden"});
            await page.locator("#familyInboxCount").filter({hasText:"0 offen · 1 verschoben"}).waitFor();
            await badge.waitFor({state:"hidden"});
            assert.equal(await bell.getAttribute("aria-label"),"Anfragezentrum – 0 offene Anfragen");
            await page.locator("#familyInboxDeferred").click();
            await page.locator(".family-inbox-card").filter({hasText:"Schokolade"}).waitFor();
            assert.equal(items.length,0);
            await page.waitForFunction(()=>!document.querySelector("#familyPanel").hasAttribute("aria-busy"));
            await page.locator(".family-inbox-card").filter({hasText:"Schokolade"}).getByRole("button",{name:"Genehmigen"}).click();
            await page.locator("#appDialogYes").click();
            await go("Lists");
            await page.locator("#familyItemsFold summary").click();
            await page.locator("#familyListItems").filter({hasText:"2 Packung Schokolade"}).waitFor();
            assert.equal(items.length,1);
            await go("Requests");
            await page.locator("#familyInboxCount").filter({hasText:"0 offen · 0 verschoben"}).waitFor();
            await go("Lists");
            await page.waitForFunction(()=>!document.querySelector("#familyPanel").hasAttribute("aria-busy"));
            const itemCheck=page.locator("#familyListItems input[type=checkbox]");
            await itemCheck.click();
            await page.waitForFunction(()=>document.querySelector("#familyListItems input")?.checked===true&&!document.querySelector("#familyPanel").hasAttribute("aria-busy"));
            assert.equal(items[0].version,2);
            // Simulate remote write after we fetched version 2. Tap while the membership read is in flight.
            items[0].version=4;
            await page.evaluate(()=>{
                window.dispatchEvent(new Event("online"));
                if(!document.querySelector("#familyPanel").hasAttribute("aria-busy"))throw Error("Expected background sync");
                document.querySelector("#familyListItems input").click();
                if(!Object.keys(localStorage).some(k=>k.startsWith("pantilist_family_outbox_v1:")))throw Error("Tap lost during sync");
            });
            await page.locator("#familyShoppingStatus").filter({hasText:"anderen Gerät geändert"}).waitFor();
            await page.waitForFunction(()=>!document.querySelector("#familyPanel").hasAttribute("aria-busy"));
            assert.equal(await itemCheck.isChecked(),true);
            await itemCheck.click();
            await page.waitForFunction(()=>document.querySelector("#familyListItems input")?.checked===false&&!document.querySelector("#familyPanel").hasAttribute("aria-busy"));
            assert.equal(items[0].version,5);
            // Simulate second device completing the item, then browser online event.
            // The admin adds directly. A duplicate must use the existing confirmation dialog.
            await action.click();
            assert.equal(await page.innerText("#familyRequestForm button[type=submit]"),"Hinzufügen");
            await page.fill("#familyRequestName","Schokolade");
            await page.selectOption("#familyRequestUnit","Packung");
            await page.click('#familyRequestDetails button[value="Essen"]');
            await page.click("#familyRequestForm button[type=submit]");
            await page.click("#duplicateCancel");
            await page.waitForSelector("#familyPanel:not([aria-busy])");
            assert.equal(items.length,1);
            assert.equal(requests.length,1);
            // Auto-refresh must preserve the in-progress article draft.
            await page.locator("#familyRequestName").fill("Noch nicht gesendet");
            items[0].completed=true;items[0].version=6;
            await page.evaluate(()=>window.dispatchEvent(new Event("online")));
            await page.waitForFunction(()=>document.querySelector("#familyListItems input")?.checked===true&&!document.querySelector("#familyPanel").hasAttribute("aria-busy"));
            assert.equal(await page.locator("#familyRequestName").inputValue(),"Noch nicht gesendet");
            // Offline completion persists before any server call. Reconnect safely replays.
            await context.setOffline(true);
            await page.evaluate(()=>window.dispatchEvent(new Event("offline")));
            await itemCheck.click();
            await page.locator("#familyOutboxStatus").filter({hasText:"1 gespeicherte"}).waitFor();
            assert.equal(await itemCheck.isChecked(),false);assert.equal(await itemCheck.isDisabled(),true);
            assert.equal(items[0].completed,true);
            assert.equal(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith("pantilist_family_outbox_v1:")).length),1);
            await context.setOffline(false);await page.evaluate(()=>window.dispatchEvent(new Event("online")));
            await page.waitForFunction(()=>document.querySelector("#familyListItems input")?.checked===false&&!document.querySelector("#familyListItems input")?.disabled&&!document.querySelector("#familyPanel").hasAttribute("aria-busy"));
            assert.equal(items[0].completed,false);assert.equal(items[0].version,7);
            assert.equal(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.startsWith("pantilist_family_outbox_v1:")).length),0);
            // Another list in the same household: central inbox sees the request without switching lists.
            const extraList="00000000-0000-4000-8000-000000000007";
            lists.push({id:extraList,name:"Drogerie",household_id:home});
            requests.push({id:"00000000-0000-4000-8000-000000000008",household_id:home,list_id:extraList,name:"Seife",quantity:1,unit:"",status:"open",requested_by:user});
            await page.evaluate(()=>window.dispatchEvent(new Event("online")));
            await go("Requests");
            await page.locator("#familyInboxCount").filter({hasText:"1 offen · 0 verschoben"}).waitFor();
            await page.waitForFunction(()=>!document.querySelector("#familyPanel").hasAttribute("aria-busy"));
            await page.locator("#familyInboxOpen").click();
            const extra=page.locator(".family-inbox-card").filter({hasText:"Seife"});
            await extra.filter({hasText:"Drogerie"}).waitFor();
            assert.equal(await page.locator("#familyListSelect").inputValue(),sharedList);
            assert.equal(await page.locator(".family-request-card").filter({hasText:"Seife"}).count(),0);
            await extra.getByRole("button",{name:"Ablehnen"}).click();await page.locator("#appDialogYes").click();
            await page.locator("#familyInboxCount").filter({hasText:"0 offen · 0 verschoben"}).waitFor();
            await page.waitForFunction(()=>!document.querySelector("#familyPanel").hasAttribute("aria-busy"));
            assert.equal(requests.find(x=>x.list_id===extraList).status,"rejected");
            assert.equal(items.length,1);
            // Even fifty decisions must not bury daily actions. History is private to this profile.
            const history=page.locator("#familyHistory"),cards=page.locator("#familyHistoryRows article");
            assert.equal(await history.evaluate(e=>e.open),false);
            assert.equal(await cards.count(),0);
            const beforeHistory=requests.length;
            for(let i=0;i<48;i++)requests.push({...requests[0],id:crypto.randomUUID(),status:"approved",name:"Historie"+i+"x".repeat(90)});
            await page.setViewportSize({width:320,height:680});
            await history.locator("summary").click();
            await cards.filter({hasText:"Schokolade"}).filter({hasText:"Genehmigt"}).waitFor();
            await cards.filter({hasText:"Seife"}).filter({hasText:"Abgelehnt"}).waitFor();
            assert.equal(await cards.count(),5);
            assert.ok(await page.locator("#familyPanel").evaluate(p=>p.scrollWidth<=p.clientWidth+1));
            await cards.first().getByRole("button",{name:"Schokolade ausblenden"}).click();
            assert.equal(await cards.count(),4);
            await page.locator("#familyHistoryNext").click();
            await page.locator("#familyHistoryPage").filter({hasText:"Seite 2"}).waitFor();
            assert.equal(await cards.count(),5);
            await history.locator("summary").click();
            await page.waitForFunction(()=>!document.querySelector("#familyHistoryRows").childElementCount);
            await history.locator("summary").click();
            await page.locator("#familyHistoryRestore").waitFor();
            assert.equal(await cards.count(),4);
            await page.locator("#familyHistoryRestore").click();
            await cards.filter({hasText:"Schokolade"}).waitFor();
            assert.equal(items.length,1);assert.equal(requests[0].status,"approved");
            assert.equal(requests.length,beforeHistory+48);
            requests.splice(beforeHistory);
            await history.locator("summary").click();
            await page.setViewportSize(mobile.viewport);
            const chooseShared=async name=>{
                await page.locator("#familyClose").click();
                await page.locator("#listSelect").click();
                await page.locator(".shared-options button").filter({hasText:name}).click();
                await page.locator("#sharedView").waitFor();
                assert.equal(await page.locator("#shoppingList").isVisible(),false);
                assert.equal(await page.locator("#activeListName").innerText(),name);
                assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
            };
            const idle=()=>page.waitForFunction(()=>!document.querySelector("#familyPanel").hasAttribute("aria-busy"));
            await go("Lists");
            await page.getByRole("button",{name:"Schokolade bearbeiten"}).click();
            assert.equal(await page.locator("#sharedUnit").inputValue(),"Packung");
            assert.equal(await page.locator('#sharedDetails button[aria-pressed=true]').getAttribute("value"),"Essen");
            await page.locator("#sharedCancel").click();
            for(const [name,category] of [["Fanta","Trinken"],["Bananen","Essen"],["Cola","Trinken"],["Äpfel","Essen"],["Toilettenpapier","Haushalt"],["Salz",null]]){
                items.push({...items[0],id:crypto.randomUUID(),name,category,category_color:null,unit:"Stück",quantity:1,version:1});
            }
            await chooseShared("Wocheneinkauf");
            assert.equal(await page.locator("#sharedSync").isVisible(),false);
            assert.ok(await page.locator("#sharedIcon").isVisible());
            await page.setViewportSize({width:320,height:640});
            await page.locator("#openAddItem").click();
            const suggestions=page.locator("#sharedSuggestions button");
            await page.locator("#sharedName").fill("Scho");
            assert.match(await suggestions.first().innerText(),/Schokolade/);
            await page.locator("#sharedName").fill("Privates Brot");
            assert.equal(await suggestions.count(),0);
            await page.locator("#sharedName").fill("Reis");
            await page.locator('#sharedDetails button[value="Essen"]').click();
            await page.locator("#sharedUnit").selectOption("kg");
            await page.locator("#sharedQuantity").fill("2");
            await page.locator("#sharedFavorite").click();await idle();
            assert.equal(templates[0].name,"Reis");
            assert.ok(await page.locator("#sharedForm").evaluate(e=>e.scrollWidth<=e.clientWidth+1));
            await page.locator("#sharedSend").click();
            await page.locator("#sharedItems .item-text").filter({hasText:"Reis"}).waitFor();
            await idle();
            assert.deepEqual(await page.locator("#sharedItems .shopping-group").allTextContents(),["Haushalt","Essen","Trinken","Sonstiges"]);
            assert.deepEqual(await page.locator("#sharedItems .item-text").allTextContents(),["Toilettenpapier","Äpfel","Bananen","Reis","Schokolade","Cola","Fanta","Salz"]);
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
            const rice=page.locator("#sharedItems > li[data-index]").filter({hasText:"Reis"});
            assert.equal(await rice.evaluate(e=>e.style.getPropertyValue("--category-color")),"#d9f4d8");
            await openPreferences(page,"Categories");await idle();
            assert.ok(await page.locator("#familyCategories").evaluate(e=>e.open));
            assert.equal(await page.locator("#settingsPanel").isVisible(),false);
            assert.equal(await page.locator("#familyListSelect").inputValue(),sharedList);
            const lines=page.locator("#familyCategoryRows .category-line");
            const grips=lines.locator(".category-grip");
            assert.equal(await lines.last().locator(".category-grip").count(),0);
            const food=page.locator("#familyCategoryRows").getByLabel("Essen bearbeiten");
            assert.equal(await food.evaluate(e=>getComputedStyle(e).backgroundColor),"rgb(217, 244, 216)");
            await lines.first().evaluate(e=>e.scrollIntoView({block:"start"}));
            await grips.nth(4).dragTo(grips.first(),{targetPosition:{x:20,y:33}});await idle();
            assert.match(await lines.first().innerText(),/Vorrat/);
            await lines.first().evaluate(e=>e.scrollIntoView({block:"start"}));
            await grips.first().dragTo(grips.nth(4),{targetPosition:{x:20,y:10}});await idle();
            assert.match(await lines.nth(4).innerText(),/Vorrat/);
            assert.match(await lines.last().innerText(),/Sonstiges/);
            await food.tap();
            await page.locator("#familyCategoryEditor .custom-tint summary").tap();
            await page.locator("#familyCategoryEditor").getByLabel("Farbcode").fill("#142c68");
            await page.locator("#familyCategorySave").tap();await idle();
            await page.locator("#familyCategoryNotice").filter({hasText:"Gespeichert."}).waitFor();
            await page.locator("#familyCategories > summary").tap();
            await page.locator("#familyClose").tap();
            for(const article of ["Reis","Äpfel","Bananen"]){
                const row=page.locator("#sharedItems li[data-index]").filter({hasText:article});
                assert.equal(await row.evaluate(e=>getComputedStyle(e).backgroundColor),"rgb(20, 44, 104)");
                assert.equal(await row.locator(".item-text").evaluate(e=>getComputedStyle(e).color),"rgb(255, 255, 255)");
            }
            assert.deepEqual(await stored(page),before);
            assert.deepEqual(await measure("#sharedItems li[data-index]"),baseline[0]);
            assert.match(await rice.innerText(),/2 kg/);
            await page.locator("#openAddItem").click();
            await suggestions.filter({hasText:"Reis"}).click();
            await page.locator("#sharedQuantity").fill("1");
            await page.locator("#sharedSend").click();
            await page.locator("#familyDuplicate").waitFor();
            assert.equal(await page.locator("#duplicateAmount").innerText(),"2 kg + 1 kg = 3 kg");
            assert.ok(await page.locator("#familyDuplicate").evaluate(e=>e.scrollWidth<=e.clientWidth+1));
            await page.locator("#duplicateCancel").click();await idle();
            assert.equal(await page.locator("#sharedQuantity").inputValue(),"1");
            assert.equal(items.find(x=>x.name==="Reis").quantity,2);
            await page.locator("#sharedSend").click();
            await page.locator("#duplicateMerge").click();await idle();
            assert.match(await rice.innerText(),/3 kg/);
            assert.equal(await rice.count(),1);
            await rice.getByRole("button",{name:"Reis bearbeiten"}).click();
            assert.equal(await page.locator("#sharedUnit").inputValue(),"kg");
            await page.locator("#sharedQuantity").fill("3");
            await page.locator('#sharedDetails button[value="Vorrat"]').click();
            await page.locator("#sharedSend").click();
            await page.locator("#sharedItems .shopping-group").filter({hasText:"Vorrat"}).waitFor();
            await idle();
            assert.equal(await rice.evaluate(e=>e.style.getPropertyValue("--category-color")),"#7744bb");
            assert.match(await rice.innerText(),/3 kg/);
            await page.setViewportSize(mobile.viewport);
            assert.deepEqual(await measure("#sharedItems li[data-index]"),baseline[1]);
            await rice.locator(".item-quantity").tap();
            await rice.locator(".quantity-plus").tap();await idle();
            assert.match(await rice.innerText(),/4 kg/);
            await rice.locator(".quantity-minus").tap();await idle();
            assert.match(await rice.innerText(),/3 kg/);
            await rice.locator(".item-quantity").tap();
            await rice.locator(".item-action-btn").tap();
            await dialogClick(page,"#sharedDelete",false);await idle();
            assert.ok(await page.locator("#sharedComposer").isVisible());
            await dialogClick(page,"#sharedDelete",true);await idle();
            assert.equal(await rice.count(),0);
            await page.locator("#sharedUndo button").tap();await idle();
            assert.match(await rice.innerText(),/3 kg/);
            await rice.locator(".item-text").click();
            assert.equal(await rice.locator(".item-check").getAttribute("aria-checked"),"false");
            await page.evaluate(()=>{
                window.buzzes=[];
                Object.defineProperty(navigator,"vibrate",{value:ms=>{window.buzzes.push(ms);return true;}});
                document.getElementById("tripBuzz").checked=true;
            });
            await rice.locator(".item-check").tap();
            await idle();
            assert.deepEqual(await page.evaluate(()=>window.buzzes),[60]);
            assert.ok(items.find(x=>x.name==="Reis").completed);
            assert.equal(await rice.isVisible(),false);
            const completed=page.locator("#sharedDoneToggle");
            await completed.click();
            assert.ok(await rice.isVisible());
            await dialogClick(page,"#sharedClear",true);await idle();
            await page.locator("#sharedPast summary").click();
            assert.match(await page.locator("#sharedPurchases").innerText(),/Reis/);
            assert.equal(await rice.count(),0);
            assert.ok(await page.locator("#sharedItems .item-text").filter({hasText:"Cola"}).isVisible());
            await page.locator("#sharedUndo button").tap();await idle();
            assert.equal(await rice.locator(".item-check").getAttribute("aria-checked"),"true");
            await completed.click();
            assert.doesNotMatch(await page.locator("#sharedPurchases").textContent(),/Reis/);
            await page.locator(".search-section summary").click();
            await page.locator("#searchInput").fill("Reis");
            assert.ok(await rice.isVisible());
            assert.equal(await page.locator("#sharedItems .shopping-group:visible").count(),1);
            await page.locator("#searchInput").fill("");
            assert.equal(await rice.isVisible(),false);
            await page.locator(".search-section summary").click();
            assert.deepEqual(await stored(page),before);
            const second=await browser.newContext({...mobile,serviceWorkers:"block"});
            try{
                const phone=await second.newPage();
                await phone.route("**/assets/js/family-config.js",r=>r.fulfill({contentType:"text/javascript",body:'export const familyConfig={url:"https://test-project.supabase.co",publishableKey:"sb_publishable_test"};'}));
                await phone.route("https://test-project.supabase.co/**",respond);
                await phone.goto(url+"#anfragen");
                await phone.locator("#familyGoogle").waitFor();
                assert.equal(new URL(phone.url()).hash,"");



                await phone.locator("#familyGoogle").click();
                await phone.locator('#familyPanel[open].inbox-only:not([aria-busy]) #familyInbox').waitFor();
                await phone.locator("#familyClose").click();
                await phone.locator("#listSelect").click();
                await phone.locator(".shared-options button").filter({hasText:"Wocheneinkauf"}).click();
                await phone.locator("#sharedView").waitFor();
                await phone.locator("#openAddItem").click();
                await phone.locator("#sharedSuggestions button").filter({hasText:"Reis"}).click();
                assert.equal(await phone.locator("#sharedQuantity").inputValue(),"2");
                assert.equal(await phone.locator("#sharedUnit").inputValue(),"kg");
                assert.equal(await phone.locator('#sharedDetails button[aria-pressed=true]').getAttribute("value"),"Essen");
            }finally{await second.close();}
            await page.locator("#openAddItem").click();
            await page.locator("#sharedName").fill("4 kg Rei");
            await suggestions.filter({hasText:"★"}).click();
            assert.equal(await page.locator("#sharedQuantity").inputValue(),"4");
            await page.locator("#sharedCancel").click();
            await page.locator("#listSelect").click();
            await page.locator(".shared-options button").filter({hasText:"Drogerie"}).click();
            await page.locator("#activeListName").filter({hasText:"Drogerie"}).waitFor();
            await page.reload();
            await page.locator("#sharedView").waitFor({timeout:8000});
            assert.equal(await page.locator("#activeListName").innerText(),"Drogerie");
            await page.locator("#openAddItem").click();
            await page.locator("#sharedName").fill("Rei");
            // A fresh list sees generic rice, never the other list's saved 2 kg favorite.
            assert.equal(await suggestions.count(),1);
            assert.match(await suggestions.first().innerText(),/Reis[\s\S]*1 Packung · Vorschlag/);
            await suggestions.first().tap();
            assert.equal(await page.inputValue("#sharedName"),"Reis");
            assert.equal(await page.inputValue("#sharedUnit"),"Packung");
            await page.locator("#sharedCancel").click();
            assert.equal(await page.locator("#sharedItems span").count(),0);
            await page.locator("#listSelect").click();
            await page.locator("#listPickerOptions > button").first().click();
            await page.locator("#shoppingList").waitFor();
            assert.equal(await page.locator("#activeListName").innerText(),before.lists.default.name);
            await page.locator("#listSelect").click();
            await page.locator("#listPickerOptions > button").filter({hasText:"Privat B"}).click();
            await page.locator("#list .item-text").filter({hasText:"Privates Brot"}).waitFor();
            await page.locator("#familyOpen").click();await idle();
            await page.setViewportSize({width:320,height:680});
            await go("Lists");
            await page.locator("#familyListSelect").selectOption(extraList);await idle();
            await page.locator("#familyCategories > summary").click();
            const groups=page.locator("#familyCategoryRows");
            await page.locator("#familyCategoryTitle").fill("Backwaren");
            await page.locator("#familyCategoryIcon").fill("🥖");
            await page.locator("#familyCategoryEditor .custom-tint summary").tap();
            await page.locator("#familyCategoryEditor").getByLabel("Farbcode").fill("#112233");
            assert.equal(await page.locator("#familyCategoryTint").inputValue(),"#112233");
            await page.locator("#familyCategorySave").click();await idle();
            await groups.getByLabel("Backwaren nach oben").click();await idle();
            assert.match(await groups.locator(".category-line").first().innerText(),/Backwaren/);
            await groups.getByLabel("Backwaren bearbeiten").click();
            assert.equal(await page.locator("#familyCategoryTint").inputValue(),"#112233");
            await page.locator("#familyCategoryTitle").fill("Brot");
            await page.locator("#familyCategorySave").click();await idle();
            assert.deepEqual(await groups.evaluate(e=>[...e.querySelectorAll("button")].filter(b=>{
                const r=b.getBoundingClientRect(),area=e.getBoundingClientRect();
                return r.left<area.left-1||r.right>area.right+1||r.width<43||r.height<43;
            }).map(b=>[b.textContent,b.offsetWidth,b.offsetHeight,e.clientWidth])),[]);
            assert.ok(await groups.evaluate(e=>e.scrollWidth<=e.clientWidth+1));
            await groups.getByLabel("Brot bearbeiten").click();
            assert.equal(await page.locator("#familyCategoryDestination").inputValue(),"Sonstiges");
            await page.locator("#familyCategoryDestination").selectOption("Essen");
            await dialogClick(page,"#familyCategoryRemove",true);await idle();
            assert.equal(await groups.getByLabel("Brot bearbeiten").count(),0);
            assert.equal(lists.find(x=>x.id===sharedList).category_revision,9);
            assert.equal(lists.find(x=>x.id===sharedList).category_config.find(c=>c[0]==="Essen")[1],"#142c68");
            await page.locator("#familyCategories > summary").click();
            await page.setViewportSize(mobile.viewport);
            await go("Members");
            const profilesUI=page.locator("#familyMembers .profile-card");
            const mine=profilesUI.first(),theirs=profilesUI.nth(1);
            assert.doesNotMatch(await page.locator("#familyMembers").innerText(),/00000000/);
            await page.setViewportSize({width:320,height:680});
            await mine.locator(".profile-head").click();
            assert.equal(await mine.getByLabel("Anzeigename").inputValue(),"");
            await mine.getByLabel("Anzeigename").fill("Alex");
            const imageData=await page.evaluate(()=>{
                const c=document.createElement("canvas");c.width=60;c.height=40;
                const ctx=c.getContext("2d");ctx.fillStyle="#884422";ctx.fillRect(0,0,60,40);
                return c.toDataURL("image/png").split(",")[1];
            });
            await mine.locator('input[type=file]').setInputFiles({name:"test.png",mimeType:"image/png",buffer:Buffer.from(imageData,"base64")});
            await mine.locator("form canvas").waitFor();
            assert.ok(await page.locator("#familyPanel").evaluate(p=>p.scrollWidth<=p.clientWidth+1));
            await mine.getByText("Profil speichern").click();await idle();
            await mine.getByText("Alex (Du)").waitFor();
            assert.equal(profiles.get(user).profile_photo.length,36864);
            await theirs.locator(".profile-head").click();
            await theirs.locator(".profile-editor summary").click();
            await theirs.getByLabel("Anzeigename").fill("Sam");
            await theirs.getByText("Profil speichern").click();await idle();
            assert.equal(profiles.get(invite).profile_name,"Sam");
            await page.locator("#familyRefresh").click();await idle();
            await go("Members");
            await mine.locator(".profile-head canvas").waitFor();
            await mine.locator(".profile-head").click();
            await mine.getByText("Bild entfernen").click();
            await mine.getByText("Profil speichern").click();await idle();
            assert.equal(profiles.get(user).profile_photo,"");
            assert.equal(await mine.locator(".profile-head .profile-picture").innerText(),"A");
            await page.setViewportSize(mobile.viewport);
            await page.evaluate(()=>{
                history.replaceState(null,"","/?_vercel_share=fixture");
                Object.defineProperty(navigator,"share",{value:async d=>window.shared=d.url});
                Object.defineProperty(navigator,"clipboard",{value:{writeText:async v=>window.copied=v}});
            });
            assert.equal(await page.locator("#familyPreset").isVisible(),false);
            for(const width of [320,360,430]){
                await page.setViewportSize({width,height:680});
                assert.ok(await page.locator("#inviteActions").evaluate(bar=>{
                    const [a,b]=Array.from(bar.children,x=>x.getBoundingClientRect());
                    return a.height>=44&&b.height>=44&&a.right<=b.left&&bar.scrollWidth<=bar.clientWidth+1;
                }));
            }
            await page.setViewportSize({width:320,height:680});
            await page.locator("#inviteStart").click();
            assert.ok(await page.locator("#inviteSetup").evaluate(box=>box.scrollWidth<=box.clientWidth+1));
            assert.equal(await page.locator("#familyPreset").inputValue(),"wish");
            await page.locator("#familyPreset").selectOption("check");
            await page.locator("#familyInvite").click();
            await page.locator("#familyInviteLabel").filter({hasText:"Gemeinsam einkaufen"}).waitFor();
            assert.match(await page.innerText("#inviteExpires"),/Bis .*Uhr/);
            assert.match(await page.innerText("#inviteNext"),/Rechte freigeben/);
            await page.locator("#familyShare").click();
            await page.locator("#familyCopy").click();
            assert.deepEqual(await page.evaluate(()=>[window.shared,window.copied]),Array(2).fill(url+"#einladung="+code));
            await page.evaluate(()=>history.replaceState(null,"","/"));
            await page.locator("#familyCodeDetails summary").click();
            assert.equal(await page.locator("#familyInviteCode").inputValue(),code);
            await page.locator("#familyQrDetails summary").click();
            await page.waitForFunction(()=>document.querySelector("#familyQr").width>100);
            assert.ok(await page.locator("#familyQr").evaluate(c=>{
                const ctx=c.getContext("2d"),box=c.getBoundingClientRect();
                return box.width>100&&box.right<=innerWidth&&ctx.getImageData(0,0,1,1).data[0]===255&&ctx.getImageData(25,25,1,1).data[0]===0;
            }));
            await page.locator("#familyDone").click();
            assert.equal(await page.locator("#familyInviteCode").inputValue(),"");
            assert.equal(await page.locator("#familyQr").evaluate(c=>c.width),0);
            await page.locator("#inviteManage").click();
            await dialogClick(page,"#familyPendingRows button",false);
            await idle();
            assert.deepEqual(revoked,[]);
            await dialogClick(page,"#familyPendingRows button",true);
            await idle();
            assert.deepEqual(revoked,[invite]);
            await page.locator("#familyPendingNote").filter({hasText:"Keine offenen"}).waitFor();
            await page.locator("#inviteStart").click();
            assert.equal(await page.locator("#familyPending").isVisible(),false);
            await page.locator("#familyInvite").click();
            await dialogClick(page,"#familyRevoke",true);
            assert.deepEqual(requestedAccess,["wish","check","wish"]);
            await page.locator("#familyInviteResult").waitFor({state:"hidden"});
            await theirs.locator(".profile-head").click();
            await theirs.locator(".access-review").filter({hasText:"Listen ansehen"}).waitFor();
            assert.ok(await page.locator("#familyPanel").evaluate(p=>p.scrollWidth<=p.clientWidth+1));
            const decisionButton=".access-review button:first-of-type";
            assert.match(await dialogClick(page,decisionButton,false),/Sam/);await idle();
            assert.deepEqual(decisions,[]);assert.deepEqual(savedRights,["wish"]);
            await dialogClick(page,decisionButton,true);await idle();
            assert.deepEqual(decisions,[{p_household:home,p_user:invite,p_request:invite,p_approve:true}]);
            assert.deepEqual(savedRights,["wish","read"]);
            assert.equal(await page.locator("#familyReviews").isVisible(),false);
            await theirs.locator(".profile-head").click();
            const editor=theirs.locator(".member-permissions");
            await editor.locator("summary").click();
            assert.equal(await editor.locator("select").inputValue(),"Listen ansehen");
            assert.ok(await editor.evaluate(box=>box.querySelector("button").getBoundingClientRect().right<=box.getBoundingClientRect().right+1));
            await editor.locator("select").selectOption("Listen bearbeiten");
            assert.ok(await editor.locator('[value="delete"]').isChecked());
            assert.ok(!await editor.locator('[value="decide"]').isChecked());
            await editor.locator("select").selectOption("custom");
            assert.ok(await editor.locator('[value="add"]').isVisible());
            await editor.locator("select").selectOption("Nur anfragen");
            assert.ok(await editor.locator('[value="check"]').isDisabled());
            await editor.locator("select").selectOption("Gemeinsam einkaufen");
            assert.ok(await editor.locator('[value="check"]').isChecked());
            await editor.locator("button").click();await idle();
            assert.deepEqual(savedRights,["wish","read","check"]);
            await theirs.locator(".profile-head").filter({hasText:"Gemeinsam einkaufen"}).waitFor();
            assert.equal(await editor.isVisible(),false);
            const start=calls.length;
            await go("Account");
            await page.locator("#familySetup summary").click();
            await page.click("#joinFamily");
            await page.locator("#familyJoinCode").fill(code);await page.locator("#familyJoinForm button").click();
            await page.locator("#familyPreview").filter({hasText:"Zweiter Haushalt"}).waitFor();
            assert.equal(rows.length,1);
            await page.locator("#familyConfirm").click();
            await page.locator("#familyCurrent").filter({hasText:"Zweiter Haushalt"}).waitFor();
            assert.equal(await page.locator("#familyHouseholds option").count(),2);
            assert.equal(await page.locator("#familyAdmin").isVisible(),false);
            assert.equal(await page.locator("#familyListCreateForm").isVisible(),false);
            assert.equal(await page.locator("#familyInbox").isVisible(),false);
            assert.equal(await page.locator(".family-inbox-card").count(),0);
            await idle();
            assert.ok(await page.locator("#wishForm").isVisible());
            assert.equal(await page.locator("#familyShopping").isVisible(),false);
            assert.ok(await page.evaluate(()=>document.querySelector("#wishForm").getBoundingClientRect().top<document.querySelector("#familyHub").getBoundingClientRect().top));
            assert.ok(await page.isHidden("#hubInvite"));
            await page.locator("#wishName").fill("Kaf");
            await page.locator("#wishSuggestions button").filter({hasText:/^Kaffee$/}).tap();
            assert.equal(await page.inputValue("#wishName"),"Kaffee");
            await page.locator("#wishNote").fill("Im Angebot");
            await page.locator("#wishForm button[type=submit]").click();
            await page.locator("#wishResult").filter({hasText:"Anfrage gesendet"}).waitFor();
            assert.ok(!calls.slice(start).some(c=>/family_(lists|requests|list_items|article_sources)$/.test(c.path)));
            assert.equal(requests.at(-1).note,"Im Angebot");
            rights=["read"];
            await reloadRights();
            await go("Lists");
            assert.ok(await page.isHidden("#wishForm"));
            assert.ok(await page.isHidden("#familyNewRequest"));
            rights=["read","add","wish"];
            await reloadRights();
            assert.ok(await page.isHidden("#wishForm"));
            assert.equal(await action.innerText(),"Artikel hinzufügen");
            await action.click();
            await page.fill("#familyRequestName","Birnen");
            const beforeAdd=requests.length;
            await page.click("#familyRequestForm button[type=submit]");
            await idle();
            assert.ok(items.some(x=>x.name==="Birnen"&&x.list_id===otherList));
            assert.equal(requests.length,beforeAdd);
            items.splice(items.findIndex(x=>x.name==="Birnen"),1);
            rights=["wish","read"];
            await page.locator("#familyRefresh").click();await idle();
            assert.equal(await page.locator("#familyListSelect").inputValue(),otherList);
            assert.equal(await page.locator(".family-request-card").count(),0);
            assert.equal(await page.locator(".family-approved-item").count(),0);
            items.push({id:crypto.randomUUID(),household_id:other,list_id:otherList,name:"Zucker",quantity:1,unit:"kg",version:1,completed:false});
            await page.locator("#familyRefresh").click();await idle();
            assert.equal(await page.locator("#familyCategories").isVisible(),false);
            await chooseShared("Andere Liste");
            await page.click("#sharedView .trip-start");
            assert.ok(await page.locator("#sharedItems .item-check").isDisabled());
            assert.ok(await page.locator("#tripUndo").isDisabled());
            await page.click("#tripFinish");
            assert.equal(await page.locator("#sharedItems button.item-quantity").count(),0);
            assert.equal(await page.locator("#sharedClear").isVisible(),false);
            assert.equal(await page.locator("#sharedItems .item-action-btn").count(),0);
            await page.locator("#openAddItem").click();
            await page.locator("#sharedName").fill("Kakao");
            await page.locator('#sharedDetails button[value="Trinken"]').click();
            await page.locator("#sharedUnit").selectOption("Flasche");
            assert.equal(await page.locator("#sharedSend").innerText(),"Anfrage senden");
            await page.locator("#sharedSend").click();
            await page.locator("#sharedFeedback").filter({hasText:"Anfrage gesendet"}).waitFor();
            await idle();
            assert.ok(requests.some(r=>r.name==="Kakao"&&r.category==="Trinken"&&r.unit==="Flasche"&&r.list_id===otherList&&r.status==="open"));
            assert.ok(!items.some(r=>r.name==="Kakao"));
            await page.locator("#familyOpen").click();await idle();
            rights=["wish"];
            await page.locator("#familyRefresh").click();await idle();
            assert.ok(await page.locator("#wishForm").isVisible());
            assert.equal(await page.locator("#sharedItems li").count(),0);
            assert.equal(await page.locator("#familyListSelect option").count(),0);
            await page.locator("#familyHouseholds").selectOption(home);
            await go("Members");
            await page.locator("#inviteStart").waitFor();
            await idle();
            items.push({id:crypto.randomUUID(),household_id:home,list_id:sharedList,name:"Tee",quantity:1,unit:"Packung",category:"Trinken",completed:false,version:1});
            requests.push({id:crypto.randomUUID(),household_id:home,list_id:null,requested_by:invite,name:"Tee",quantity:2,unit:"Packung",note:"Grün",status:"open"});
            await page.locator("#familyRefresh").click();await idle();
            await go("Requests");
            const wish=page.locator(".family-inbox-card").filter({hasText:"Tee"});
            await wish.filter({hasText:"Sam"}).waitFor();
            await wish.locator("select").nth(1).selectOption("Trinken");
            await wish.getByRole("button",{name:"Genehmigen"}).click();
            await page.locator("#appDialogYes").click();
            await page.locator("#duplicateSeparate").click();await idle();
            assert.equal(items.filter(x=>x.name==="Tee").length,2);
            assert.ok(items.some(x=>x.name==="Tee"&&x.category==="Trinken"&&x.list_id===sharedList));
            // Compact people list, own card first and independently protected role controls.
            for(const [profile_name,role,permissions] of [
                ["Zweiter Admin","admin",[]],["Ada","member",["wish"]],
                ["B".repeat(32),"member",["read","wish"]],["Leo","member",["read","add"]]
            ])extraPeople.push({user_id:crypto.randomUUID(),role,permissions,profile_name});
            await page.locator("#familyRefresh").click();await idle();
            await page.setViewportSize({width:320,height:660});
            await go("Members");
            assert.equal(await page.locator("#familyMemberCount").innerText(),"6");
            assert.equal(await profilesUI.count(),6);
            const heads=profilesUI.locator(".profile-head");
            assert.deepEqual(await heads.locator("strong").allTextContents(),["Alex (Du)","Zweiter Admin","Ada","B".repeat(32),"Leo","Sam"]);
            assert.deepEqual(await heads.locator(".profile-role").allTextContents(),["Admin","Admin","Nur anfragen","Listen ansehen","Individuelle Rechte","Gemeinsam einkaufen"]);
            assert.equal(await page.locator(".member-management button:visible").count(),0);
            assert.ok(await heads.evaluateAll(rows=>rows.every(r=>r.offsetHeight>=48)));
            assert.ok(await page.locator("#familyPanel").evaluate(p=>p.scrollWidth<=p.clientWidth+1));
            await heads.nth(2).tap();
            await heads.nth(3).tap();
            assert.equal(await page.locator("#familyMembers > details[open]").count(),1);
            const management=profilesUI.nth(3).locator(".member-management");
            await management.locator("summary").click();
            await management.getByText("Entfernen").click();
            await page.locator("#appDialogMessage").filter({hasText:"B".repeat(32)}).waitFor();
            await page.locator("#appDialogNo").click();await idle();
            assert.equal(await profilesUI.count(),6);
            await page.setViewportSize(mobile.viewport);
            await go("Account");await idle();
            await page.click("#deleteAccount summary");
            await page.locator("#deleteSubmit").waitFor();await idle();
            await dialogClick(page,"#deleteSubmit",false);await idle();
            assert.equal(deletionStamp,null);
            await dialogClick(page,"#deleteSubmit",true);
            await page.locator("#deleteCancel").waitFor();await idle();
            assert.ok(deletionStamp);
            await dialogClick(page,"#deleteCancel",true);
            await page.locator("#deleteSubmit").waitFor();await idle();
            assert.equal(deletionStamp,null);
            await page.locator("#familyLogout").click();await page.locator("#familyGoogle").waitFor();
            assert.equal(await bell.isVisible(),false);
            assert.equal(await page.locator("#familyAccount").isVisible(),false);
            assert.deepEqual(await stored(page),before);
            assert.ok(calls.filter(c=>c.path.startsWith("/rest/")).every(c=>c.auth==="Bearer test-only-jwt"));
            assert.equal(await page.evaluate(()=>JSON.stringify(localStorage).includes("test-only-jwt")),false);

            const remember = page.locator("#familyRemember");
            assert.equal(await remember.isVisible(), true);
            assert.equal(await remember.isChecked(), false);
            assert.equal(await page.locator("#familyVerifyForm").count(),0);
            await page.locator("label.family-remember span").click();


            assert.equal(await remember.isChecked(), true);
            await page.locator("#familyGoogle").click();
            await page.locator("#familyAccount").waitFor();
            await page.waitForFunction(()=>!document.querySelector("#familyPanel").hasAttribute("aria-busy"));
            const activityKey="pantilist:family:session:https://test-project.supabase.co:activity";
            const stamp=()=>page.evaluate(k=>JSON.parse(localStorage.getItem(k))?.at??0,activityKey);
            const beforeSynthetic=await stamp();
            await page.evaluate(()=>document.dispatchEvent(new Event("pointerdown")));
            assert.equal(await stamp(),beforeSynthetic);
            const reopened = await context.newPage();
            await reopened.route("**/assets/js/family-config.js", route => route.fulfill({
                contentType:"text/javascript",
                body:'export const familyConfig={url:"https://test-project.supabase.co",publishableKey:"sb_publishable_test"};'
            }));
            await reopened.route("https://test-project.supabase.co/**", route => route.fulfill({
                contentType:"application/json",
                headers:{"access-control-allow-origin":"*","access-control-allow-headers":"apikey,authorization,content-type"},
                body:"[]"
            }));
            await reopened.goto(url);
            await reopened.locator("#familyOpen").click();
            await reopened.locator("#familyAccount").waitFor();
            assert.ok(await stamp()>beforeSynthetic);
            await go("Account");
            await page.locator("#familyLogout").click();
            await reopened.locator("#familyAuth").waitFor();
            assert.equal(await stamp(),0);
            assert.equal(await reopened.evaluate(()=>JSON.stringify(localStorage).includes("test-only-refresh")),false);
            await reopened.close();
            assert.deepEqual(errors,[]);
        }finally{await context.close();}
    });
    await test("mobile: Chrome PWA guest subscribes once, recovers from failure and keeps family registration",async()=>{
        const context=await browser.newContext({...mobile,serviceWorkers:"block"});
        try{
            const page=await context.newPage();
            page.setDefaultTimeout(7000);
            const state={updates:false,notices:false,family:true};
            const requests=[];
            let fail=true;
            const {getFamilyConfig,developmentHost}=await import("../Pantilist/assets/js/family-config.js");
            const config={url:"https://test-project.supabase.co",publishableKey:"sb_publishable_test",vapidPublicKey:getFamilyConfig(developmentHost).vapidPublicKey};
            await page.route("**/assets/js/family-config.js",r=>r.fulfill({contentType:"text/javascript",body:"export const familyConfig="+JSON.stringify(config)+";"}));
            await page.route("https://test-project.supabase.co/**",r=>{
                const headers={"access-control-allow-origin":"*","access-control-allow-headers":"apikey,authorization,content-type","access-control-allow-methods":"POST,GET,OPTIONS"};
                if(r.request().method()==="OPTIONS")return r.fulfill({status:204,headers});
                if(!r.request().url().endsWith("/device_notifications"))return r.fulfill({headers,json:{}});
                const b=r.request().postDataJSON();
                requests.push(r.request().headers().authorization);
                if(b.p_enabled!==null){
                    if(fail){fail=false;return r.fulfill({status:503,headers,json:{}});}
                    state[b.p_kind==="app-update"?"updates":"notices"]=b.p_enabled;
                }
                return r.fulfill({headers,json:state});
            });
            await page.addInitScript(()=>{
                const endpoint="https://fcm.googleapis.com/fcm/send/synthetic";
                window.subCount=0;window.unsubCount=0;
                let sub=null;
                const manager={getSubscription:async()=>sub,subscribe:async()=>{
                    window.subCount++;
                    return sub={endpoint,unsubscribe:async()=>{window.unsubCount++;return true;},toJSON:()=>({endpoint,keys:{auth:"a".repeat(22),p256dh:"B"+"a".repeat(86)}})};
                }};
                Object.defineProperty(globalThis,"Notification",{configurable:true,value:{permission:"default",requestPermission:async()=>"granted"}});
                Object.defineProperty(globalThis,"PushManager",{configurable:true,value:function(){}});
                Object.defineProperty(navigator.serviceWorker,"getRegistration",{configurable:true,value:async()=>({active:true,pushManager:manager})});
            });
            await page.goto(url);
            await openPreferences(page,"Push");
            const updates=page.locator('[data-channel="app-update"]');
            await updates.tap();
            await page.locator("#channelRetry").waitFor();
            assert.match(await page.innerText("#channelStatus"),/vorübergehend/);
            assert.equal(await updates.isChecked(),false);
            await updates.tap();
            await page.locator("#channelStatus").filter({hasText:"aktiviert"}).waitFor();
            assert.equal(state.updates,true);
            await updates.tap();
            await page.locator("#channelStatus").filter({hasText:"deaktiviert"}).waitFor();
            assert.equal(state.updates,false);
            assert.ok(requests.length>=3&&requests.every(x=>!x));
            assert.deepEqual(await page.evaluate(()=>[window.subCount,window.unsubCount]),[1,0]);
        }finally{await context.close();}
    });
    await test("mobile: guest retries AbortError once, then explicitly retries only the selected channel",async()=>fresh(async page=>{
        await page.evaluate(async()=>{
            const {bindFamilyPush}=await import("./assets/js/family-push.js");
            const {getFamilyConfig,developmentHost}=await import("./assets/js/family-config.js");
            const key=getFamilyConfig(developmentHost).vapidPublicKey;
            Object.defineProperty(globalThis,"Notification",{configurable:true,value:{permission:"granted"}});
            Object.defineProperty(globalThis,"PushManager",{configurable:true,value:function(){}});
            const endpoint="https://fcm.googleapis.com/fcm/send/synthetic";
            const sub={endpoint,toJSON:()=>({endpoint,keys:{auth:"a".repeat(22),p256dh:"B"+"a".repeat(86)}})};
            window.attempts=0;window.writes=[];
            let current=null;
            const manager={getSubscription:async()=>current,subscribe:async()=>{
                window.attempts++;
                if(window.attempts<=2)throw new DOMException("Registration failed - could not connect to push server secret","AbortError");
                if(window.attempts===3){
                    current=sub;
                    throw new DOMException("late result","AbortError");
                }
                throw Error("Duplicate registration");
            }};
            Object.defineProperty(navigator.serviceWorker,"getRegistration",{configurable:true,value:async()=>({active:true,pushManager:manager})});
            const api={appChannels:async(e,kind,value)=>{
                if(kind)window.writes.push([kind,value]);
                return {updates:false,notices:true,family:true};
            }};
            bindFamilyPush({api,key,run:fn=>fn()});
        });
        await openPreferences(page,"Push");
        const news=page.locator('[data-channel="system-info"]');
        await news.tap();
        const retry=page.locator("#channelRetry");
        await retry.waitFor({timeout:6000});
        assert.match(await retry.innerText(),/News und Systemhinweise erneut aktivieren/);
        assert.match(await page.innerText("#channelStatus"),/P04/);
        assert.doesNotMatch(await page.innerText("#channelStatus"),/secret/);
        assert.deepEqual(await page.evaluate(()=>[window.attempts,window.writes]),[2,[]]);
        assert.equal(await news.isChecked(),false);
        await retry.tap();
        await page.locator("#channelStatus").filter({hasText:"aktiviert"}).waitFor({timeout:6000});
        assert.deepEqual(await page.evaluate(()=>[window.attempts,window.writes]),[3,[["system-info",true]]]);
        assert.equal(await news.isChecked(),true);
        assert.equal(await page.locator('[data-channel="app-update"]').isChecked(),false);
    }));
    await test("mobile: pending device channels require consent, cancel, expire and resume independently",async()=>fresh(async page=>{
        await page.evaluate(async()=>{
            const {bindFamilyPush}=await import("./assets/js/family-push.js");
            const {getFamilyConfig,developmentHost}=await import("./assets/js/family-config.js");
            const key=getFamilyConfig(developmentHost).vapidPublicKey;
            Object.defineProperty(globalThis,"Notification",{configurable:true,value:{permission:"granted"}});
            Object.defineProperty(globalThis,"PushManager",{configurable:true,value:function(){}});
            Object.defineProperty(navigator,"onLine",{configurable:true,get:()=>window.connected===true});
            const endpoint="https://fcm.googleapis.com/fcm/send/synthetic";
            window.writes=[];
            let sub=null;
            const manager={getSubscription:async()=>sub,subscribe:async()=>sub={endpoint,toJSON:()=>({endpoint,keys:{auth:"a".repeat(22),p256dh:"B"+"a".repeat(86)}})}};
            Object.defineProperty(navigator.serviceWorker,"getRegistration",{configurable:true,value:async()=>({active:true,pushManager:manager})});
            const api={appChannels:async(e,kind,value)=>{
                if(kind)window.writes.push([kind,value]);
                return {updates:false,notices:!!window.writes.length,family:false};
            }};
            localStorage.setItem("pantilist_pending_push_app-update",String(Date.now()-1000));
            bindFamilyPush({api,key,run:fn=>fn()});
        });
        await openPreferences(page,"Push");
        const updates=page.locator('[data-channel="app-update"]'),news=page.locator('[data-channel="system-info"]');
        const queue=page.locator("#channelQueue");
        await updates.tap();await queue.waitFor();
        assert.equal(await page.evaluate(()=>localStorage.getItem("pantilist_pending_push_app-update")),null);
        await queue.tap();
        assert.equal(await updates.isChecked(),false);
        await news.tap();await queue.tap();
        assert.equal(await page.locator("#channelPending button").count(),2);
        await page.locator("#channelPending button").filter({hasText:"App-Updates"}).tap();
        assert.deepEqual(await page.evaluate(()=>window.writes),[]);
        await page.evaluate(()=>{window.connected=true;window.dispatchEvent(new Event("online"));window.dispatchEvent(new Event("online"));});
        await page.locator("#channelStatus").filter({hasText:"aktiviert"}).waitFor();
        assert.deepEqual(await page.evaluate(()=>window.writes),[["system-info",true]]);
        assert.equal(await news.isChecked(),true);
        assert.equal(await updates.isChecked(),false);
        assert.equal(await page.locator("#channelPending button").count(),0);
        assert.equal(await page.evaluate(()=>JSON.stringify(localStorage).includes("fcm.googleapis.com")),false);
    }));
    await test("mobile: P06 uses a real isolated worker, persists opt-in and reports double failure",async()=>fresh(async page=>{
        await page.evaluate(async()=>{
            await navigator.serviceWorker.ready;
            const {bindFamilyPush}=await import("./assets/js/family-push.js");
            const {getFamilyConfig,developmentHost}=await import("./assets/js/family-config.js");
            const key=getFamilyConfig(developmentHost).vapidPublicKey;
            Object.defineProperty(globalThis,"Notification",{configurable:true,value:{permission:"granted"}});
            const endpoint="https://fcm.googleapis.com/fcm/send/synthetic";
            window.calls=[];
            let sub=null,enabled=false;
            const fail=()=>{throw new DOMException("Registration failed - push service error","AbortError");};
            const main={getSubscription:async()=>null,subscribe:async()=>{window.calls.push("main");fail();}};
            const alt={getSubscription:async()=>sub,subscribe:async()=>{
                window.calls.push("alt");
                if(window.calls.length===2)fail();
                return sub={endpoint,unsubscribe:async()=>{window.calls.push("off");sub=null;return true;},toJSON:()=>({endpoint,keys:{auth:"a".repeat(22),p256dh:"B"+"a".repeat(86)}})};
            }};
            Object.defineProperty(ServiceWorkerRegistration.prototype,"pushManager",{configurable:true,get(){return this.scope.endsWith("/_device-notices/")?alt:main;}});
            const api={appChannels:async(e,kind,value)=>{
                if(kind){window.calls.push(kind);enabled=value;}
                return {updates:enabled,notices:false,family:false};
            }};
            bindFamilyPush({api,key,run:fn=>fn()});
        });
        await openPreferences(page,"Push");
        const updates=page.locator('[data-channel="app-update"]');
        await updates.tap();
        await page.locator("#channelStatus").filter({hasText:"P10"}).waitFor();
        assert.match(await page.innerText("#channelStatus"),/WLAN/);
        assert.ok(await page.locator("#channelQueue").isVisible());
        assert.equal(await updates.isChecked(),false);
        await page.locator("#channelRetry").tap();
        await page.locator("#channelStatus").filter({hasText:"aktiviert"}).waitFor();
        await page.locator("#settingsBack").click();
        await page.locator('[aria-controls="prefsPush"]').click();
        await page.locator('[data-channel="app-update"]:enabled:checked').waitFor();
        assert.equal(await page.evaluate(async()=>(await navigator.serviceWorker.getRegistration()).scope),url);
        await updates.tap();
        await page.locator("#channelStatus").filter({hasText:"deaktiviert"}).waitFor();
        assert.deepEqual(await page.evaluate(()=>window.calls),["main","alt","main","alt","app-update","app-update","off"]);
    }));
    await test("mobile: two app channels have independent preferences",async()=>fresh(async page=>{
        await page.evaluate(async()=>{
            const {bindFamilyPush}=await import("./assets/js/family-push.js");
            const {getFamilyConfig,developmentHost}=await import("./assets/js/family-config.js");
            const key=getFamilyConfig(developmentHost).vapidPublicKey;
            Object.defineProperty(globalThis,"Notification",{configurable:true,value:{permission:"granted"}});
            Object.defineProperty(globalThis,"PushManager",{configurable:true,value:function(){}});
            const endpoint="https://fcm.googleapis.com/fcm/send/synthetic";
            const sub={endpoint,toJSON:()=>({endpoint,keys:{auth:"a".repeat(22),p256dh:"B"+"a".repeat(86)}})};
            Object.defineProperty(navigator.serviceWorker,"getRegistration",{configurable:true,value:async()=>({active:true,pushManager:{getSubscription:async()=>sub}})});
            const state={family:true,notices:false,updates:false};
            const api={getSession:()=>({userId:"test"}),appChannels:async(e,kind,value)=>{
                if(kind)state[kind==="app-update"?"updates":"notices"]=value;
                return state;
            }};
            bindFamilyPush({api,key,run:fn=>fn()});
        });
        await openPreferences(page,"Push");
        const updates=page.locator('[data-channel="app-update"]'),system=page.locator('[data-channel="system-info"]');
        await updates.check();
        assert.equal(await system.isChecked(),false);
        await system.check();
        await updates.uncheck();
        assert.equal(await system.isChecked(),true);
        await page.locator("#settingsBack").click();
        await page.locator('[aria-controls="prefsPush"]').click();
        await page.locator('[data-channel="system-info"]:enabled:checked').waitFor();
        assert.equal(await updates.isChecked(),false);
    }));
    await test("mobile: push UI shows local progress and safe failure, including busy guard",async()=>fresh(async page=>{
        await page.evaluate(async()=>{
            const {bindFamilyPush}=await import("./assets/js/family-push.js");
            const {getFamilyConfig,developmentHost}=await import("./assets/js/family-config.js");
            const home="00000000-0000-4000-8000-000000000001";
            let busy=true;
            const key=getFamilyConfig(developmentHost).vapidPublicKey;
            Object.defineProperty(globalThis,"Notification",{configurable:true,value:{permission:"granted"}});
            Object.defineProperty(globalThis,"PushManager",{configurable:true,value:function(){}});
            Object.defineProperty(navigator.serviceWorker,"getRegistration",{configurable:true,value:async()=>({active:true,pushManager:{getSubscription:async()=>null,subscribe:async()=>{throw new DOMException("secret endpoint","AbortError");}}})});
            const api={getSession:()=>({userId:home}),pushDeviceStatus:async()=>({enrollment:true,registered:false})};
            const p=bindFamilyPush({api,key,run:async fn=>{if(busy){busy=false;return false;}await fn();return true;}});
            document.querySelector("#familyPanel").showModal();
            document.querySelector("#familyAccount").hidden=false;
            document.querySelector("#familySelected").hidden=false;
            document.querySelector("#familyPanel").dataset.pane="account";
            await p.refresh(home,"admin");
        });
        await page.locator("#familyPush summary").click();
        await page.locator("#familyPushEnable").click();
        await page.locator("#familyPushFeedback").filter({hasText:"Automatischer Abgleich läuft"}).waitFor();
        await page.locator("#familyPushEnable").click();
        await page.locator("#familyPushFeedback").filter({hasText:"Browser konnte kein Push-Abo erstellen"}).waitFor();
        assert.match(await page.locator("#familyPushFeedback").innerText(),/AbortError/);
        assert.doesNotMatch(await page.locator("#familyPushFeedback").innerText(),/secret endpoint/);
        assert.equal(await page.locator("#familyPushEnable").isEnabled(),true);
    }));
    await test("mobile: literal HTML input stays text",async()=>fresh(async page=>{
        const text='<img src=x onerror="window.injected=true">';
        await add(page,text);
        assert.equal(await page.locator(".item-text").innerText(),text);
        assert.equal(await page.locator("#list img").count(),0);
        assert.equal(await page.evaluate(()=>window.injected),undefined);
    }));
    await test("mobile: family selection survives a new tab and a real update; revocation and explicit private selection win",async()=>{
        familyBuild=true;nextBuild=false;
        const ctx=await browser.newContext(mobile);
        const user=crypto.randomUUID(),home=crypto.randomUUID(),first=crypto.randomUUID(),last=crypto.randomUUID();
        let readable=true;
        const errors=[];
        const route=async r=>{
            const req=r.request(),url=new URL(req.url()),path=url.pathname;
            const headers={"access-control-allow-origin":"*","access-control-allow-methods":"GET,POST,OPTIONS","access-control-allow-headers":"apikey,authorization,content-type"};
            if(req.method()==="OPTIONS")return r.fulfill({status:204,headers});
            let data=[];
            if(path.endsWith("/authorize"))return r.fulfill({status:302,headers:{location:url.searchParams.get("redirect_to")+"?code=example"}});
            if(path.endsWith("/settings"))data={external:{google:true}};
            else if(url.searchParams.get("grant_type")==="pkce")data={user:{id:user},access_token:"test-only",refresh_token:"test-refresh",expires_in:3600};
            if(path.endsWith("/household_members"))data=url.searchParams.has("user_id")?
                [{household_id:home,role:"member",households:{id:home,name:"Testfamilie"}}]:
                [{user_id:user,role:"member",permissions:readable?["read","wish"]:["wish"]}];
            if(path.endsWith("/family_lists"))data=[{id:first,name:"Erste"},{id:last,name:"Wochenende"}];
            if(path.endsWith("/family_article_sources"))data={history:[],favorites:[]};
            if(path.endsWith("/family_list_items")&&url.searchParams.get("list_id")==="eq."+last)
                data=[{id:crypto.randomUUID(),name:"Kartoffeln",quantity:2,unit:"kg",version:1,completed:false}];
            await r.fulfill({status:200,headers,contentType:"application/json",body:JSON.stringify(data)});
        };
        try{
            await ctx.route("https://test-project.supabase.co/**",route);
            let page=await ctx.newPage();
            ctx.on("weberror",e=>errors.push(String(e.error())));
            const restored=async()=>{
                await page.locator("#sharedView").waitFor({timeout:10000});
                assert.equal(await page.locator("#activeListName").innerText(),"Wochenende");
                assert.match(await page.locator("#sharedItems").innerText(),/Kartoffeln/);
                assert.equal(await page.locator("#shoppingList").isVisible(),false);
            };
            const selectFamily=async()=>{
                await page.locator("#listSelect").click();
                await page.locator(".shared-options button").filter({hasText:"Wochenende"}).click();
                await restored();
            };
            await page.goto(url);await controlled(page);
            await page.locator("#familyOpen").click();

            await page.locator("#familyRemember").check();
            await page.locator("#familyGoogle").click();
            await page.click("#hubLists");
            await page.locator("#familyPanel:not([aria-busy]) #familyShoppingContent").waitFor();
            await page.locator("#familyClose").click();
            await selectFamily();
            const before=await stored(page);
            await page.close();
            page=await ctx.newPage();await page.goto(url);await restored();
            await openPreferences(page,"About");
            nextBuild=true;
            await page.locator("#updateAppBtn").click();
            await page.waitForFunction(()=>document.querySelector("#updateAppBtn").textContent==="Update installieren",{},{timeout:20000});
            await dialogClick(page,"#updateAppBtn",true);
            await page.locator("#appBuild").filter({hasText:"Browser test next build"}).waitFor({state:"attached",timeout:20000});
            await page.locator("#releaseNews button").click();
            await restored();
            await ctx.setOffline(true);await page.reload();
            await page.locator("#listResume").filter({hasText:"Offline"}).waitFor({timeout:5000});
            assert.equal(await page.locator("#sharedView").isVisible(),false);
            await ctx.setOffline(false);await restored();
            await page.locator("#listSelect").click();
            await page.locator("#listPickerOptions > button").first().click();
            await page.reload();await page.locator("#shoppingList").waitFor();
            assert.equal(await page.locator("#listResume").isVisible(),false);
            assert.equal(await page.locator("#sharedView").isVisible(),false);
            await selectFamily();
            // A revoked user must never replay a previously saved offline check.
            const key=await page.evaluate(({user,home,last})=>{
                const item=crypto.randomUUID(),key="pantilist_family_outbox_v1:"+[user,home,last,item].join(":");
                localStorage.setItem(key,JSON.stringify({v:1,user,household:home,list:last,item,operation:crypto.randomUUID(),completed:true,version:1}));
                return key;
            },{user,home,last});
            readable=false;await page.reload();
            await page.locator("#listResume").filter({hasText:"nicht mehr verfügbar"}).waitFor({timeout:5000});
            assert.equal(await page.locator("#sharedItems li").count(),0);
            assert.equal(await page.evaluate(k=>localStorage.getItem(k),key),null);
            assert.ok(await page.locator("#shoppingList").isVisible());
            assert.deepEqual(await stored(page),before);
            assert.deepEqual(errors,[]);
        }finally{await ctx.close();familyBuild=false;nextBuild=false;}
    });
    await test("mobile: real service worker update, preserved data on same origin",async()=>{
        nextBuild=false;
        try {await fresh(async page=>{
            await add(page,"Update Brot");
            await controlled(page);
            await openPreferences(page,"About");
            nextBuild=true;
            await page.locator("#updateAppBtn").click();
            await page.waitForFunction(()=>document.querySelector("#updateAppBtn").textContent==="Update installieren",{},{timeout:20000});
            await page.locator(".close-btn").tap();
            await page.locator("#updateHint").tap();
            await page.locator("#prefsAbout").waitFor();
            assert.equal(await page.locator("#settingsTitle").innerText(),"Über Pantilist");
            const other = await page.context().newPage();
            await other.goto(url);
            await other.locator("#activeListName").waitFor();
            await dialogClick(page,"#updateAppBtn",true);
            await page.waitForFunction(()=>document.querySelector("#updateStatus").textContent.includes("anderen Pantilist-Tabs"));
            assert.equal(await page.locator("#appBuild").innerText(),buildLabel);
            await other.close();
            await dialogClick(page,"#updateAppBtn",true);
            await page.locator("#appBuild").filter({hasText:"Browser test next build"}).waitFor({state:"attached",timeout:20000});
            await page.locator("#releaseNews button").click();
            assert.equal(await page.locator("#updateHint").isVisible(),false);
            await openPreferences(page,"About");
            assert.equal(await page.locator("#appBuild").innerText(),"Browser test next build");
            await page.locator(".close-btn").tap();
            await page.locator(".item-text").filter({hasText:"Update Brot"}).waitFor();
            assert.ok((await active(page)).items.some(i=>i.text==="Update Brot"));
        });} finally {nextBuild=false;}
    });
} finally {
    await browser.close();
    await new Promise(r=>server.close(r));
}
