import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
const code=readFileSync(new URL("../Pantilist/service-worker.js",import.meta.url),"utf8");
const scope="https://pantilist-git-feature-family-foundation-p4ntimus-projects.vercel.app/";
function worker(url=scope){
 const handlers={},notifications=[],opened=[],focused=[],windows=[];
 const self={registration:{scope:url,showNotification:async(title,options)=>{notifications.push({title,options});}},clients:{matchAll:async()=>windows,openWindow:async url=>opened.push(url)},addEventListener:(name,fn)=>{handlers[name]=fn;}};
 runInNewContext(code,{URL,Set,self});
 const dispatch=async(name,event)=>{let task;handlers[name]({...event,waitUntil:p=>{task=p;}});if(task)await task;};
 return {notifications,opened,focused,windows,dispatch};
}
test("push worker only shows a generic known event on development origin",async()=>{
 const w=worker();
 await w.dispatch("push",{data:{json:()=>({kind:"family-request",title:"secret",body:"private shopping data",url:"https://evil.example"})}});
 assert.equal(w.notifications.length,1);const n=w.notifications[0];
 assert.equal(n.title,"Pantilist");assert.equal(n.options.body,"Neue Einkaufsanfrage. Öffne Pantilist, um deine Anfragen zu prüfen.");
 assert.equal(n.options.tag,"pantilist-family-request");assert.equal(n.options.data,undefined);
 await w.dispatch("push",{data:{json:()=>({kind:"unknown"})}});
 await w.dispatch("push",{data:{json:()=>{throw Error("invalid");}}});
 await w.dispatch("push",{});
 assert.equal(w.notifications.length,1);
 const prod=worker("https://pantilist.vercel.app/");
 await prod.dispatch("push",{data:{json:()=>({kind:"family-request"})}});
 assert.equal(prod.notifications.length,0);
});
test("notification click focuses only a known same-origin app or opens fixed inbox fragment",async()=>{
 const w=worker();let closed=0;
 const notification={tag:"pantilist-family-request",data:{url:"https://evil.example"},close:()=>closed++};
 w.windows.push({url:"https://evil.example/",focus:async()=>w.focused.push("foreign")});
 w.windows.push({url:scope+"other",focus:async()=>w.focused.push("other")});
 await w.dispatch("notificationclick",{notification});assert.deepEqual(w.opened,[scope+"#anfragen"]);assert.deepEqual(w.focused,[]);
 const messages=[];
 w.windows.push({url:scope+"index.html?test=1",focus:async()=>w.focused.push("app"),postMessage:m=>messages.push(JSON.stringify(m))});
 await w.dispatch("notificationclick",{notification});assert.deepEqual(w.focused,["app"]);assert.deepEqual(messages,[JSON.stringify({type:"OPEN_FAMILY_INBOX"})]);assert.equal(closed,2);
 await w.dispatch("notificationclick",{notification:{...notification,tag:"other"}});
 assert.equal(closed,2);assert.equal(w.opened.length,1);
});
test("updates and system notices never open family requests or reflect custom payloads",async()=>{
 for(const [kind,target] of [["app-update","neu"],["system-info","system"]]){
  const w=worker();
  await w.dispatch("push",{data:{json:()=>({kind,body:"UNTRUSTED_BODY_123",url:"https://evil.example"})}});
  const n=w.notifications[0];
  assert.equal(n.options.tag,"pantilist-"+kind);
  assert.doesNotMatch(n.options.body,/UNTRUSTED_BODY_123|Einkaufsanfrage/);
  await w.dispatch("notificationclick",{notification:{tag:n.options.tag,close(){}}});
  assert.deepEqual(w.opened,[scope+"#"+target]);
 }
});
test("device notices scope opens the app root and ignores family messages",async()=>{
 const w=worker(scope+"_device-notices/");
 for(const kind of ["family-request","app-update","system-info"]){
  await w.dispatch("push",{data:{json:()=>({kind})}});
  await w.dispatch("notificationclick",{notification:{tag:"pantilist-"+kind,close(){}}});
 }
 assert.equal(w.notifications.length,2);
 assert.equal(w.notifications[0].options.icon,scope+"assets/img/icon-192.png");
 assert.deepEqual(w.opened,[scope+"#neu",scope+"#system"]);
});
