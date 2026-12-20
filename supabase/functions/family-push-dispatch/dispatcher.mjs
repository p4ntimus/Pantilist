// Server-only push dispatcher. Dependencies injected for deterministic tests.
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const endpointPattern=/^https:\/\/fcm\.googleapis\.com\/fcm\/send\/[A-Za-z0-9_:-]+$/;
const wnsPattern=/^https:\/\/wns2-[a-z0-9]{1,20}\.notify\.windows\.com\/w\/\?token=(?:[A-Za-z0-9._~+\/=-]|%[0-9A-Fa-f]{2})+$/;
const pushProvider=value=>typeof value==="string"&&value.length<=2048&&!/[\r\n]/.test(value)?(endpointPattern.test(value)?"fcm":wnsPattern.test(value)?"wns":null):null;
const validEndpoint=value=>!!pushProvider(value);
const validRow=row=>row&&[undefined,"family-request","app-update","system-info"].includes(row.kind)&&[row.subscription_id,row.event_id,row.lease_id].every(x=>typeof x==="string"&&uuid.test(x));
const response=(status,body)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
const encoder=new TextEncoder();
async function equalSecret(a,b){
 if(typeof a!=="string"||a.length>256||typeof b!=="string"||b.length<43||b.length>256)return false;
 const [x,y]=await Promise.all([a,b].map(v=>crypto.subtle.digest("SHA-256",encoder.encode(v))));
 const aa=new Uint8Array(x),bb=new Uint8Array(y);let diff=0;
 for(let i=0;i<aa.length;i++)diff|=aa[i]^bb[i];
 return diff===0;
}
export async function validateVapid(jwk,contact){
 if(!jwk||jwk.kty!=="EC"||jwk.crv!=="P-256"||![jwk.x,jwk.y,jwk.d].every(x=>typeof x==="string"&&/^[A-Za-z0-9_-]{43}$/.test(x)))throw Error("Invalid VAPID configuration");
 if(typeof contact!=="string"||contact.length>254||!/^(mailto:[^\s@]+@[^\s@]+\.[^\s@]+|https:\/\/[a-zA-Z0-9.-]+(?:\/[a-zA-Z0-9/_-]*)?)$/.test(contact))throw Error("Invalid VAPID contact");
 const {kty,crv,x,y,d}=jwk;
 const priv=await crypto.subtle.importKey("jwk",{kty,crv,x,y,d},{name:"ECDSA",namedCurve:"P-256"},false,["sign"]);
 const pub=await crypto.subtle.importKey("jwk",{kty,crv,x,y},{name:"ECDSA",namedCurve:"P-256"},false,["verify"]);
 const data=encoder.encode("pantilist-vapid-check"),sig=await crypto.subtle.sign({name:"ECDSA",hash:"SHA-256"},priv,data);
 if(!await crypto.subtle.verify({name:"ECDSA",hash:"SHA-256"},pub,sig,data))throw Error("Invalid VAPID key pair");
 return {kty,crv,x,y,d};
}
export function createRpc({url,serviceKey,fetcher=fetch}){
 if(url!=="https://qnmehyuqbiaeyayyplcp.supabase.co"||typeof serviceKey!=="string"||!serviceKey.length)throw Error("Invalid server configuration");
 const allowed=new Set(["pantilist_push_claim","family_push_validate","family_push_ack","pantilist_push_validate","pantilist_push_ack"]);
 return async(name,body)=>{
  if(!allowed.has(name))throw Error("Invalid RPC");
  const res=await fetcher(url+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey,"Content-Type":"application/json"},body:JSON.stringify(body),redirect:"error",cache:"no-store",signal:AbortSignal.timeout(5000)});
  if(!res.ok){await res.body?.cancel();throw Error("RPC failed");}
  return await res.json();
 };
}
export function createHandler({getConfig,rpc,buildRequest,fetcher=fetch}){
 return async req=>{
  if(req.method!=="POST")return response(405,{error:"method_not_allowed"});
  // No caller-supplied recipients, payloads, database arguments or configuration.
  const cfg=getConfig();
  if(!await equalSecret(req.headers.get("x-pantilist-dispatch"),cfg?.dispatchToken))return response(403,{error:"forbidden"});
  if(cfg.enabled!==true)return response(503,{error:"dispatch_disabled"});
  let jwk;
  try{jwk=await validateVapid(cfg.privateJwk,cfg.contact);}catch{return response(503,{error:"configuration_unavailable"});}
  const stats={claimed:0,accepted:0,retried:0,removed:0,invalid:0,skipped:0,unconfirmed:0};
  let rows;
  try{rows=await rpc("pantilist_push_claim",{p_limit:3});if(!Array.isArray(rows)||rows.length>3||!rows.every(validRow))throw Error("Invalid claim");}
  catch{return response(503,{error:"queue_unavailable"});}
  stats.claimed=rows.length;
  await Promise.all(rows.map(async row=>{
   const kind=row.kind||"family-request";
   const prefix=kind==="family-request"?"family_push_":"pantilist_push_";
   const args={p_subscription:row.subscription_id,p_event:row.event_id,p_lease:row.lease_id};
   let outcome;
   try{
    if(!validEndpoint(row.endpoint)||typeof row.p256dh!=="string"||!/^B[A-Za-z0-9_-]{86}$/.test(row.p256dh)||typeof row.auth_secret!=="string"||!/^[A-Za-z0-9_-]{22}$/.test(row.auth_secret)){outcome="invalid";}
    else{
     // Use audited protocol primitives supplied by a pinned library; no homegrown encryption.
     let prepared;
     try{prepared=await buildRequest({privateJWK:jwk,subscription:{endpoint:row.endpoint,keys:{p256dh:row.p256dh,auth:row.auth_secret}},message:{payload:{kind},adminContact:cfg.contact,options:{ttl:300,urgency:"normal",topic:"pantilist-"+kind}}});}
     catch{outcome="invalid";}
     if(prepared){
      if(prepared.endpoint!==row.endpoint||!validEndpoint(prepared.endpoint)||new Headers(prepared.headers).get("content-encoding")!=="aes128gcm"||!/^vapid /i.test(new Headers(prepared.headers).get("authorization")||"")){outcome="invalid";}
      else if(await rpc(prefix+"validate",args)!==true){stats.skipped++;outcome="retry";}
      else{
       try{
        const headers=new Headers(prepared.headers);
        if(pushProvider(row.endpoint)==="wns"){
         headers.set("X-WNS-Type","wns/raw");headers.set("Content-Type","application/octet-stream");
         headers.delete("Urgency");headers.delete("Topic");
        }
        const res=await fetcher(prepared.endpoint,{method:"POST",headers,body:prepared.body,redirect:"error",credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(8000)});
        if(res.status>=200&&res.status<300)outcome="sent";
        else if(res.status===404||res.status===410)outcome="gone";
        else if(res.status===413||(res.status===400&&pushProvider(row.endpoint)!=="wns"))outcome="invalid";
        else outcome="retry";
        try{await res.body?.cancel();}catch{/* outcome already known */}
       }catch{outcome="retry";}
      }
     }
    }
    const ack=await rpc(prefix+"ack",{...args,p_result:outcome||"retry"});
    if(ack!==true){stats.unconfirmed++;return;}
    stats[({sent:"accepted",retry:"retried",gone:"removed",invalid:"invalid"})[outcome||"retry"]]++;
   }catch{stats.unconfirmed++;/* lease expires; no endpoint or exception details logged */}
  }));
  return response(200,stats);
 };
}
