// Deno-only integration test: no Node polyfills or network permissions.
import {buildPushPayload} from "@block65/webcrypto-web-push";
import {adaptBuilder} from "../../supabase/functions/family-push-dispatch/crypto-adapter.mjs";
import {validateVapid} from "../../supabase/functions/family-push-dispatch/dispatcher.mjs";
const encode=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
const assert=(condition,message)=>{if(!condition)throw Error(message);};
Deno.test("frozen Web Push library encrypts synthetic payload under Deno",async()=>{
 const sender=await crypto.subtle.generateKey({name:"ECDSA",namedCurve:"P-256"},true,["sign","verify"]);
 const receiver=await crypto.subtle.generateKey({name:"ECDH",namedCurve:"P-256"},true,["deriveBits"]);
 const publicBytes=new Uint8Array(await crypto.subtle.exportKey("raw",receiver.publicKey));
 const auth=crypto.getRandomValues(new Uint8Array(16));
 const endpoint="https://fcm.googleapis.com/fcm/send/synthetic";
 const contact="https://pantilist.vercel.app";
 const privateJWK=await validateVapid(await crypto.subtle.exportKey("jwk",sender.privateKey),contact);
 const req=await adaptBuilder(buildPushPayload)({privateJWK,subscription:{endpoint,keys:{p256dh:encode(publicBytes),auth:encode(auth)}},message:{payload:{kind:"family-request"},adminContact:contact,options:{ttl:300,urgency:"normal",topic:"pantilist-family-request"}}});
 const h=new Headers(req.headers);
 assert(req.endpoint===endpoint,"unexpected endpoint");
 assert(h.get("content-encoding")==="aes128gcm","wrong encryption");
 assert(h.get("ttl")==="300","wrong TTL");
 assert(/^vapid /i.test(h.get("authorization")||""),"wrong VAPID scheme");
 assert(req.body.byteLength>100,"missing encrypted body");
 assert(!new TextDecoder().decode(req.body).includes("family-request"),"plaintext body");
});
