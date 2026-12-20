import test from "node:test";
import assert from "node:assert/strict";
import {decodePublicKey,serializePush,createPushDevice,pushFailure} from "../Pantilist/assets/js/family-push.js";
import {getFamilyConfig,developmentHost} from "../Pantilist/assets/js/family-config.js";
const key=getFamilyConfig(developmentHost).vapidPublicKey,house="00000000-0000-4000-8000-000000000001";
const endpoint="https://fcm.googleapis.com/fcm/send/synthetic";
function setup({allowed=true,permission="granted",existing=false,registered=false,fail=false,serverFail=false}={}){
 const calls=[];let sub=existing?make():null;
 function make(){return {endpoint,toJSON:()=>({endpoint,keys:{p256dh:"B"+"a".repeat(86),auth:"b".repeat(22)}}),unsubscribe:async()=>{calls.push("unsubscribe");sub=null;return true;}};}
 const manager={getSubscription:async()=>sub,subscribe:async options=>{calls.push("subscribe");assert.equal(options.userVisibleOnly,true);assert.equal(options.applicationServerKey.length,65);return sub=make();}};
 const api={getSession:()=>({userId:house}),pushDeviceStatus:async()=>({enrollment:allowed,registered}),registerPush:async()=>{calls.push("register");if(fail)throw Error("network");return house;},unregisterPushEndpoint:async e=>{assert.equal(e,endpoint);calls.push("revoke");if(serverFail)throw Error("network");}};
 const device=createPushDevice({api,key,supported:true,notification:{permission:"default",requestPermission:async()=>{calls.push("permission");return permission;}},registration:async()=>({active:true,pushManager:manager})});
 return {device,calls};
}
test("public VAPID key preview only and valid uncompressed P256 point",async()=>{
 assert.equal(decodePublicKey(key).length,65);assert.equal(getFamilyConfig("pantilist.vercel.app").vapidPublicKey,undefined);
 await crypto.subtle.importKey("raw",decodePublicKey(key),{name:"ECDSA",namedCurve:"P-256"},false,["verify"]);
 assert.throws(()=>decodePublicKey("invalid"));
});
test("status does not request permission, explicit opt-in registers, opt-out revokes",async()=>{
 const x=setup();assert.equal((await x.device.status(house)).enrollment,true);assert.deepEqual(x.calls,[]);
 await x.device.enable(house);assert.deepEqual(x.calls,["permission","subscribe","register"]);
 assert.deepEqual(await x.device.disable(),{local:true,server:true});assert.deepEqual(x.calls.slice(-2),["revoke","unsubscribe"]);
});
test("denied permission, disabled enrollment and unowned browser subscription do not register",async()=>{
 for(const options of [{permission:"denied"},{allowed:false},{existing:true}]){
  const x=setup(options);await assert.rejects(x.device.enable(house));assert.deepEqual(x.calls,["permission"]);
 }
});
test("uncertain registration cleans up browser and attempts own endpoint revocation",async()=>{
 const x=setup({fail:true,serverFail:true});await assert.rejects(x.device.enable(house));assert.deepEqual(x.calls,["permission","subscribe","register","revoke","unsubscribe"]);
});
test("opt-out still unsubscribes locally if server cleanup fails",async()=>{
 const x=setup({existing:true,serverFail:true});assert.deepEqual(await x.device.disable(),{server:false,local:true});assert.deepEqual(x.calls,["revoke","unsubscribe"]);
});
test("unsupported endpoint rejected",()=>assert.throws(()=>serializePush({toJSON:()=>({endpoint:"https://evil.example/",keys:{p256dh:"B"+"a".repeat(86),auth:"b".repeat(22)}})})));

test("safe stage-specific errors never disclose provider endpoint or secret",()=>{
 const e=new Error("https://secret.example/private");e.name="AbortError";
 assert.match(pushFailure("subscribe",e),/Browser konnte kein Push-Abo erstellen.*AbortError/);
 assert.doesNotMatch(pushFailure("subscribe",e),/secret|https/);
 assert.match(pushFailure("provider",e),/FCM und Microsoft WNS/);
});
test("registration progress and failure distinguish browser permission from server",async()=>{
 const x=setup({fail:true});const steps=[];
 await assert.rejects(x.device.enable(house,m=>steps.push(m)),/Familienserver hat die Geräteregistrierung nicht bestätigt/);
 assert.deepEqual(steps.map(m=>m.slice(0,3)),["1/4","2/4","3/4","4/4"]);
 const y=setup({permission:"denied"});await assert.rejects(y.device.enable(house),/Browser-Freigabe nicht erteilt/);
});

test("Edge WNS web push accepted but arbitrary endpoints, ports and paths rejected",()=>{
 const value=endpoint=>({toJSON:()=>({endpoint,keys:{p256dh:"B"+"a".repeat(86),auth:"b".repeat(22)}})});
 const wns="https://wns2-db5p.notify.windows.com/w/?token=synthetic%2Ftest%3D";
 assert.equal(serializePush(value(wns)).endpoint,wns);
 for(const bad of ["https://wns2-db5p.notify.windows.com.evil.example/w/?token=x","https://wns2-db5p.notify.windows.com@evil.example/w/?token=x","https://wns2-db5p.notify.windows.com:444/w/?token=x","https://wns2-db5p.notify.windows.com/other?token=x",wns+"&foo=x",wns+"#fragment",wns+"%ZZ",wns+"\n"]){assert.throws(()=>serializePush(value(bad)));}
});

test("failed revocation of a pre-existing endpoint can be repeated after unsubscribe",async()=>{
 const x=setup({existing:true,serverFail:true});
 await x.device.disable();
 assert.equal((await x.device.status(house)).pendingRemoval,true);
 await x.device.disable();
 assert.deepEqual(x.calls,["revoke","unsubscribe","revoke"]);
});

test("turning off shopping preserves other channels, logout keeps device preferences",async()=>{
 const actions=[];
 const sub={endpoint,toJSON:()=>({endpoint,keys:{auth:"a".repeat(22),p256dh:"B"+"a".repeat(86)}}),unsubscribe:async()=>{actions.push("unsubscribe");return true;}};
 const api={
  getSession:()=>({userId:house}),unregisterPushEndpoint:async()=>actions.push("family-off"),
  appChannels:async(e,kind)=>{assert.equal(e,endpoint);actions.push(kind||"status");return {family:true,notices:!kind};}
 };
 const device=createPushDevice({api,key,supported:true,registration:async()=>({active:true,pushManager:{getSubscription:async()=>sub}})});
 await device.disable();
 assert.deepEqual(actions,["status","family-off"]);
 await device.disable(true);
 assert.deepEqual(actions.slice(2),["status","family-off"]);
});
