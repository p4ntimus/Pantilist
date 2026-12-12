// Real pinned Web Push library, synthetic keys, no HTTP requests.
import test from "node:test";
import {Buffer} from "node:buffer";
import assert from "node:assert/strict";
import {buildPushPayload} from "@block65/webcrypto-web-push";
import {adaptBuilder} from "../../supabase/functions/family-push-dispatch/crypto-adapter.mjs";
const buildPushHTTPRequest=adaptBuilder(buildPushPayload);
import {validateVapid} from "../../supabase/functions/family-push-dispatch/dispatcher.mjs";
test("real encryption builder creates encrypted Web Push request for synthetic subscription",async()=>{
 const sender=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
 const receiver=await crypto.subtle.generateKey({name:"ECDH",namedCurve:"P-256"},true,["deriveBits"]);
 const publicBytes=new Uint8Array(await crypto.subtle.exportKey("raw",receiver.publicKey));
 const auth=crypto.getRandomValues(new Uint8Array(16));
 const endpoint="https://fcm.googleapis.com/fcm/send/synthetic";
 const privateJWK=await validateVapid(await crypto.subtle.exportKey("jwk",sender.privateKey),"https://pantilist.vercel.app");
 const req=await buildPushHTTPRequest({privateJWK,subscription:{endpoint,keys:{p256dh:Buffer.from(publicBytes).toString("base64url"),auth:Buffer.from(auth).toString("base64url")}},message:{payload:{kind:"family-request"},adminContact:"https://pantilist.vercel.app",options:{ttl:300,urgency:"normal",topic:"pantilist-family-request"}}});
 assert.equal(req.endpoint,endpoint);const h=new Headers(req.headers);
 assert.equal(h.get("content-encoding"),"aes128gcm");assert.equal(h.get("ttl"),"300");assert.match(h.get("authorization"),/^vapid /i);
 assert.ok(req.body.byteLength>100);assert.ok(!Buffer.from(req.body).includes(Buffer.from("family-request")));
});
