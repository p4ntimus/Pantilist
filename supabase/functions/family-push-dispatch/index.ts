// Deploy only to Pantilist-Dev. Default disabled; no secrets in source.
import { buildPushPayload } from "npm:@block65/webcrypto-web-push@2.0.0";
import { adaptBuilder } from "./crypto-adapter.mjs";
import { createHandler, createRpc } from "./dispatcher.mjs";
const env=(key:string)=>Deno.env.get(key)||"";
const getConfig=()=>{
 let privateJwk=null;
 try{privateJwk=JSON.parse(env("PANTILIST_VAPID_PRIVATE_JWK"));}catch{/* fail closed */}
 return {enabled:env("PANTILIST_PUSH_DISPATCH_ENABLED")==="true",dispatchToken:env("PANTILIST_DISPATCH_TOKEN"),privateJwk,contact:env("PANTILIST_VAPID_CONTACT")};
};
const handler=createHandler({getConfig,rpc:(name:string,body:Record<string,unknown>)=>createRpc({url:env("SUPABASE_URL"),serviceKey:env("SUPABASE_SERVICE_ROLE_KEY")})(name,body),buildRequest:adaptBuilder(buildPushPayload)});
Deno.serve(handler);
