// Adapter for the RFC8291/RFC8292 WebCrypto library. No network access.
const decode=s=>Uint8Array.from(atob(s.replace(/-/g,"+").replace(/_/g,"/").padEnd(Math.ceil(s.length/4)*4,"=")),c=>c.charCodeAt(0));
const encode=bytes=>btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
export function adaptBuilder(buildPushPayload){
 return async({privateJWK,subscription,message})=>{
  const publicPoint=new Uint8Array(65);publicPoint[0]=4;
  publicPoint.set(decode(privateJWK.x),1);publicPoint.set(decode(privateJWK.y),33);
  const init=await buildPushPayload({data:JSON.stringify(message.payload),options:{ttl:message.options.ttl,urgency:message.options.urgency,topic:message.options.topic}},{...subscription,expirationTime:null},{subject:message.adminContact,publicKey:encode(publicPoint),privateKey:privateJWK.d});
  return {endpoint:subscription.endpoint,headers:init.headers,body:init.body};
 };
}
