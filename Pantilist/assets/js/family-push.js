// Explicit consent, one browser subscription. Never persist endpoint or credentials in app storage.
const endpointPattern=/^https:\/\/fcm\.googleapis\.com\/fcm\/send\/[A-Za-z0-9_:-]+$/;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function decodePublicKey(key){
 if(typeof key!=="string"||!/^B[A-Za-z0-9_-]{86}$/.test(key))throw Error("Ungültiger öffentlicher Push-Schlüssel.");
 const bytes=Uint8Array.from(atob(key.replace(/-/g,"+").replace(/_/g,"/")+"="),c=>c.charCodeAt(0));
 if(bytes.length!==65||bytes[0]!==4)throw Error("Ungültiger öffentlicher Push-Schlüssel.");
 return bytes;
}
export function serializePush(subscription){
 const value=subscription.toJSON();
 if(typeof value.endpoint!=="string"||value.endpoint.length>2048||!endpointPattern.test(value.endpoint)||/[\r\n]/.test(value.endpoint)||!/^B[A-Za-z0-9_-]{86}$/.test(value.keys?.p256dh||"")||!/^[A-Za-z0-9_-]{22}$/.test(value.keys?.auth||""))throw Error("Dieser Push-Anbieter wird im Test noch nicht unterstützt.");
 return {endpoint:value.endpoint,keys:{p256dh:value.keys.p256dh,auth:value.keys.auth}};
}
export function createPushDevice({api,key,notification,registration,supported}){
 let cached=null;
 async function current(){const r=await registration();if(!r?.active||!r.pushManager)throw Error("App noch nicht vollständig geladen. Bitte später erneut versuchen.");return {manager:r.pushManager,subscription:await r.pushManager.getSubscription()};}
 async function status(household){
  if(!supported||!key)return {available:false};
  const {subscription}=await current();
  const result=await api.pushDeviceStatus(household,subscription?.endpoint||null);
  if(typeof result?.registered!=="boolean"||typeof result?.enrollment!=="boolean")throw Error("Gerätestatus nicht bestätigt.");
  return {available:true,...result,hasSubscription:!!subscription,permission:notification.permission};
 }
 async function enable(household){
  if(!supported||!key||!api.getSession())throw Error("Push-Anmeldung nicht verfügbar.");
  const applicationServerKey=decodePublicKey(key);
  // Invoke directly during the explicit button gesture, before asynchronous network calls.
  const permission=notification.permission==="granted"?"granted":await notification.requestPermission();
  if(permission!=="granted")throw Error("Benachrichtigungsberechtigung nicht erteilt.");
  const {manager,subscription:existing}=await current();
  const before=await api.pushDeviceStatus(household,existing?.endpoint||null);
  if(!before?.enrollment)throw Error("Geräteanmeldung ist serverseitig noch gesperrt.");
  if(existing&&!before.registered)throw Error("Dieses Browser-Abo ist nicht diesem Haushalt zugeordnet. Bitte zuerst Benachrichtigungen deaktivieren.");
  let sub=existing,created=false;
  try{
   if(!sub){sub=await manager.subscribe({userVisibleOnly:true,applicationServerKey});created=true;}
   const value=serializePush(sub);cached=value.endpoint;
   const id=await api.registerPush(household,value);
   if(typeof id!=="string"||!uuid.test(id))throw Error("Geräteanmeldung nicht bestätigt.");
   return true;
  }catch(error){
   // An uncertain registration must not leave an active browser subscription.
   if(created&&sub){
    try{await api.unregisterPushEndpoint(sub.endpoint);}catch{}
    try{await sub.unsubscribe();}catch{}
   }
   throw error;
  }
 }
 async function disable(){
  if(!supported||!key)return {local:true,server:true};
  const {subscription}=await current();
  const endpoint=subscription?.endpoint||cached;
  let server=true,local=true;
  if(endpoint){try{if(!api.getSession())server=false;else await api.unregisterPushEndpoint(endpoint);}catch{server=false;}}
  if(subscription){try{local=await subscription.unsubscribe();}catch{local=false;}}
  if(server&&local)cached=null;
  return {server,local};
 }
 return {status,enable,disable};
}
export function bindFamilyPush({api,key,run}){
 const el=id=>document.getElementById(id);
 const supported=!!(globalThis.isSecureContext&&globalThis.Notification&&navigator.serviceWorker&&globalThis.PushManager&&key);
 const device=createPushDevice({api,key,supported,notification:globalThis.Notification,registration:()=>navigator.serviceWorker.getRegistration()});
 let household="",generation=0,canEnable=false;
 function clear(){generation++;household="";canEnable=false;el("familyPush").hidden=true;el("familyPushState").textContent="";el("familyPushEnable").disabled=true;el("familyPushDisable").disabled=true;}
 async function refresh(h,role){
  clear();if(role!=="admin"||!key)return;
  household=h;const g=generation;el("familyPush").hidden=false;
  el("familyPushState").textContent="Gerätestatus wird geprüft.";
  try{
   const s=await device.status(h);if(g!==generation)return;
   if(!s.available){el("familyPushState").textContent="Dieser Browser unterstützt den Push-Test nicht.";return;}
   canEnable=s.enrollment&&!s.hasSubscription&&s.permission!=="denied";
   el("familyPushEnable").disabled=!canEnable;
   el("familyPushDisable").disabled=!s.hasSubscription;
   el("familyPushState").textContent=s.registered?"Gerät registriert. Versand im Entwicklungsversuch noch deaktiviert.":s.hasSubscription?"Browser-Abo vorhanden, nicht für diesen Haushalt bestätigt. Zuerst deaktivieren.":s.permission==="denied"?"Benachrichtigungen sind in den Browser-Einstellungen blockiert.":s.enrollment?"Gerät nicht registriert. Freiwillige Testanmeldung möglich.":"Geräteanmeldung noch nicht freigegeben.";
  }catch{if(g===generation){el("familyPushState").textContent="Gerätestatus nicht verfügbar. Bitte aktualisieren.";el("familyPushDisable").disabled=!supported;}}
 }
 el("familyPushEnable").onclick=()=>run(async()=>{
  if(!household||!canEnable)return;
  const h=household;canEnable=false;el("familyPushEnable").disabled=true;
  try{await device.enable(h);}finally{await refresh(h,"admin");}
 });
 el("familyPushDisable").onclick=()=>run(async()=>{
  const h=household;const result=await device.disable();await refresh(h,"admin");
  if(!result.local||!result.server)throw Error("Abmeldung nicht vollständig bestätigt. Browser-Berechtigung entfernen und später erneut prüfen.");
 });
 return {clear,refresh,disable:()=>device.disable()};
}
