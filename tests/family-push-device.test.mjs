import test from "node:test";
import assert from "node:assert/strict";
import {decodePublicKey,serializePush,createPushDevice} from "../Pantilist/assets/js/family-push.js";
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
