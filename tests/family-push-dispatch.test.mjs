import test from "node:test";
import assert from "node:assert/strict";
import {createHandler,createRpc,validateVapid} from "../supabase/functions/family-push-dispatch/dispatcher.mjs";
const key=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
const privateJwk=await crypto.subtle.exportKey("jwk",key.privateKey);
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const row={subscription_id:id(1),event_id:id(2),lease_id:id(3),endpoint:"https://fcm.googleapis.com/fcm/send/test-only",p256dh:"B"+"a".repeat(86),auth_secret:"b".repeat(22)};
const token="t".repeat(43),contact="https://pantilist.vercel.app";
function setup({cfg={},rows=[row],validation=true,http=201,ack=true,prepare,networkError=false}={}){
 const calls=[],sends=[],builds=[];
 const handler=createHandler({getConfig:()=>({enabled:true,dispatchToken:token,privateJwk,contact,...cfg}),rpc:async(name,body)=>{
  calls.push({name,body});
  if(name==="pantilist_push_claim")return rows;
  if(name.endsWith("_validate"))return validation;
  return ack;
 },buildRequest:async options=>{builds.push(options);return prepare?prepare(options):{endpoint:options.subscription.endpoint,headers:{"Content-Encoding":"aes128gcm",Authorization:"vapid test-only"},body:new Uint8Array([1])};},
 fetcher:async(url,options)=>{sends.push({url,options});if(networkError)throw Error("network");return new Response(null,{status:http});}});
 const run=(headers={"x-pantilist-dispatch":token},method="POST")=>handler(new Request("https://test.invalid/",{method,headers}));
 return {run,calls,sends,builds};
}
test("dispatcher refuses unauthenticated, disabled and bad-key requests before claiming",async()=>{
 for(const [options,headers,status] of [[{}, {},403],[{cfg:{enabled:false}},undefined,503],[{cfg:{privateJwk:{}}},undefined,503],[{cfg:{dispatchToken:"short"}},undefined,403]]){
  const x=setup(options);assert.equal((await x.run(headers)).status,status);assert.equal(x.calls.length,0);assert.equal(x.sends.length,0);
 }
 const x=setup();assert.equal((await x.run(undefined,"GET")).status,405);assert.equal(x.calls.length,0);
});
test("dispatcher claims bounded batch, validates before sending and uses generic payload",async()=>{
 const x=setup();const r=await x.run();assert.equal(r.status,200);assert.equal((await r.json()).accepted,1);
 assert.deepEqual(x.calls.map(c=>c.name),["pantilist_push_claim","family_push_validate","family_push_ack"]);
 assert.deepEqual(x.calls[0].body,{p_limit:3});assert.equal(x.calls[2].body.p_result,"sent");
 assert.deepEqual(x.builds[0].message.payload,{kind:"family-request"});assert.equal(x.builds[0].message.options.ttl,300);
 assert.equal(x.sends[0].options.redirect,"error");assert.equal(x.sends[0].url,row.endpoint);
});
test("unsafe endpoint, changed endpoint and revoked lease never send",async()=>{
 for(const opts of [{rows:[{...row,endpoint:"https://fcm.googleapis.com@evil.example/fcm/send/test"}]},{prepare:()=>({endpoint:"https://evil.example"})},{validation:false}]){
  const x=setup(opts);await x.run();assert.equal(x.sends.length,0);assert.equal(x.calls.at(-1).name,"family_push_ack");
 }
});
test("provider responses, network errors and unconfirmed acknowledgements",async()=>{
 for(const [opts,result] of [[{http:410},"gone"],[{http:404},"gone"],[{http:429},"retry"],[{http:503},"retry"],[{http:401},"retry"],[{http:400},"invalid"],[{networkError:true},"retry"]]){
  const x=setup(opts);await x.run();assert.equal(x.calls.at(-1).body.p_result,result);
 }
 const x=setup({ack:false});const r=await x.run();assert.equal((await r.json()).unconfirmed,1);
});
test("RPC uses only fixed development URL and allowlisted functions",async()=>{
 assert.throws(()=>createRpc({url:"https://evil.example",serviceKey:"fake"}));
 let call;
 const rpc=createRpc({url:"https://qnmehyuqbiaeyayyplcp.supabase.co",serviceKey:"fake-test-only",fetcher:async(url,options)=>{call={url,options};return new Response("[]");}});
 await assert.rejects(rpc("other",{}));assert.equal(call,undefined);
 await rpc("pantilist_push_claim",{p_limit:3});assert.equal(call.options.redirect,"error");assert.equal(call.options.headers.Authorization,"Bearer fake-test-only");
});
test("VAPID rejects mismatched key pair and invalid contact",async()=>{
 await validateVapid(privateJwk,contact);
 const other=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
 const wrong=await crypto.subtle.exportKey("jwk",other.privateKey);
 await assert.rejects(validateVapid({...privateJwk,d:wrong.d},contact));
 await assert.rejects(validateVapid(privateJwk,"http://localhost"));
});

test("WNS dispatch uses restricted endpoint, raw headers and no redirects",async()=>{
 const endpoint="https://wns2-db5p.notify.windows.com/w/?token=synthetic%2Ftest%3D";
 const x=setup({rows:[{...row,endpoint}]});await x.run();
 assert.equal(x.sends[0].url,endpoint);
 const headers=new Headers(x.sends[0].options.headers);
 assert.equal(headers.get("x-wns-type"),"wns/raw");
 assert.equal(headers.get("content-type"),"application/octet-stream");
 assert.equal(headers.get("topic"),null);assert.equal(x.sends[0].options.redirect,"error");
 const y=setup({rows:[{...row,endpoint}],http:400});await y.run();assert.equal(y.calls.at(-1).body.p_result,"retry");
 for(const bad of ["https://wns2-db5p.notify.windows.com.evil.example/w/?token=x","https://wns2-db5p.notify.windows.com@evil.example/w/?token=x","https://wns2-db5p.notify.windows.com:444/w/?token=x","https://wns2-db5p.notify.windows.com/other?token=x",endpoint+"&foo=x",endpoint+"#fragment",endpoint+"%ZZ"]){const z=setup({rows:[{...row,endpoint:bad}]});await z.run();assert.equal(z.sends.length,0);}
});

test("announcements use fixed kinds, separate leases and no arbitrary content",async()=>{
 for(const kind of ["app-update","system-info"]){
  const x=setup({rows:[{...row,kind,body:"private"}]});
  await x.run();
  assert.deepEqual(x.builds[0].message.payload,{kind});
  assert.deepEqual(x.calls.map(c=>c.name),["pantilist_push_claim","pantilist_push_validate","pantilist_push_ack"]);
  const revoked=setup({rows:[{...row,kind}],validation:false});
  await revoked.run();assert.equal(revoked.sends.length,0);
 }
 const bad=setup({rows:[{...row,kind:"unknown"}]});
 assert.equal((await bad.run()).status,503);assert.equal(bad.sends.length,0);
});
