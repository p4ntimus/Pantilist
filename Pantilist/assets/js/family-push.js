// Explicit consent, one browser subscription. Never persist endpoint or credentials in app storage.
const endpointPattern=/^https:\/\/fcm\.googleapis\.com\/fcm\/send\/[A-Za-z0-9_:-]+$/;
const wnsPattern=/^https:\/\/wns2-[a-z0-9]{1,20}\.notify\.windows\.com\/w\/\?token=(?:[A-Za-z0-9._~+\/=-]|%[0-9A-Fa-f]{2})+$/;
const pushProvider=value=>typeof value==="string"&&value.length<=2048&&!/[\r\n]/.test(value)?(endpointPattern.test(value)?"fcm":wnsPattern.test(value)?"wns":null):null;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function decodePublicKey(key){
 if(typeof key!=="string"||!/^B[A-Za-z0-9_-]{86}$/.test(key))throw Error("Ungültiger öffentlicher Push-Schlüssel.");
 const bytes=Uint8Array.from(atob(key.replace(/-/g,"+").replace(/_/g,"/")+"="),c=>c.charCodeAt(0));
 if(bytes.length!==65||bytes[0]!==4)throw Error("Ungültiger öffentlicher Push-Schlüssel.");
 return bytes;
}
export function serializePush(subscription){
 const value=subscription.toJSON();
 if(!pushProvider(value.endpoint)||!/^B[A-Za-z0-9_-]{86}$/.test(value.keys?.p256dh||"")||!/^[A-Za-z0-9_-]{22}$/.test(value.keys?.auth||""))throw Error("Dieser Push-Anbieter wird im Test noch nicht unterstützt.");
 return {endpoint:value.endpoint,keys:{p256dh:value.keys.p256dh,auth:value.keys.auth}};
}
// Only fixed labels and known DOMException names reach the UI; no subscription URLs or keys.
export function pushFailure(stage,error){
 const names=new Set(["NotAllowedError","AbortError","InvalidStateError","NotSupportedError","SecurityError","NetworkError","NotFoundError","TimeoutError"]);
 const suffix=names.has(error?.name)?" ("+error.name+")":"";
 return ({
  permission:"Browser-Freigabe nicht erteilt. Prüfe das Benachrichtigungssymbol oder die Websiteberechtigung",
  worker:"App-Hintergrunddienst nicht bereit. Aktualisiere Pantilist",
  status:"Gerätestatus konnte nicht beim Familienserver geprüft werden",
  disabled:"Geräteanmeldung ist serverseitig gesperrt",
  existing:"Dieses Browser-Abo gehört nicht zum gewählten Haushalt. Zuerst deaktivieren",
  subscribe:"Browser konnte kein Push-Abo erstellen. Push-Dienst, Browserprofil oder Netzwerk prüfen",
  provider:"Push-Anbieter oder Abo-Format wird in dieser Testversion noch nicht unterstützt. Derzeit sind FCM und Microsoft WNS freigegeben",
  register:"Familienserver hat die Geräteregistrierung nicht bestätigt"
 }[stage]||"Geräteanmeldung fehlgeschlagen")+suffix+".";
}
export function createPushDevice({api,key,notification,registration,supported}){
 let cached=null;
 async function current(){const r=await registration();if(!r?.active||!r.pushManager)throw Error("App noch nicht vollständig geladen. Bitte später erneut versuchen.");return {manager:r.pushManager,subscription:await r.pushManager.getSubscription()};}
 async function status(household){
  if(!supported||!key)return {available:false};
  const {subscription}=await current();
  const result=await api.pushDeviceStatus(household,subscription?.endpoint||null);
  if(typeof result?.registered!=="boolean"||typeof result?.enrollment!=="boolean")throw Error("Gerätestatus nicht bestätigt.");
  const shared=subscription&&api.appChannels?await api.appChannels(subscription.endpoint):null;
  return {available:true,...result,appOnly:!!(shared&&!shared.family&&(shared.updates||shared.notices)),pendingRemoval:!subscription&&!!cached,hasSubscription:!!subscription,permission:notification.permission};
 }
 async function enable(household,progress=()=>{}){
  if(!supported||!key||!api.getSession())throw Error("Push-Anmeldung nicht verfügbar.");
  const applicationServerKey=decodePublicKey(key);
  // Invoke directly during the explicit button gesture, before asynchronous network calls.
  let permission;
  progress("1/4 – Browser-Berechtigung wird geprüft.");
  try{permission=notification.permission==="granted"?"granted":await notification.requestPermission();}
  catch(error){throw Error(pushFailure("permission",error));}
  if(permission!=="granted")throw Error(pushFailure("permission"));
  progress("2/4 – App-Hintergrunddienst und Familienserver werden geprüft.");
  let manager,existing,before;
  try{({manager,subscription:existing}=await current());}
  catch(error){throw Error(pushFailure("worker",error));}
  try{before=await api.pushDeviceStatus(household,existing?.endpoint||null);}
  catch(error){throw Error(pushFailure("status",error));}
  if(!before?.enrollment)throw Error(pushFailure("disabled"));
  if(existing&&!before.registered){
   const state=await api.appChannels?.(existing.endpoint);
   if(!state||state.family||!(state.updates||state.notices))throw Error(pushFailure("existing"));
  }
  let sub=existing,created=false,stage="subscribe";
  try{
   progress("3/4 – Browser erstellt das Push-Abo. Das kann kurz dauern.");
   if(!sub){sub=await manager.subscribe({userVisibleOnly:true,applicationServerKey});created=true;}
   stage="provider";
   const value=serializePush(sub);cached=value.endpoint;
   stage="register";progress("4/4 – Gerät wird beim Familienserver registriert.");
   const id=await api.registerPush(household,value);
   if(typeof id!=="string"||!uuid.test(id))throw Error("Geräteanmeldung nicht bestätigt.");
   return true;
  }catch(error){
   // An uncertain registration must not leave an active browser subscription.
   if(created&&sub){
    try{await api.unregisterPushEndpoint(sub.endpoint);cached=null;}catch{}
    try{await sub.unsubscribe();}catch{}
   }
   throw Error(pushFailure(stage,error));
  }
 }
 async function disable(logout=false){
  if(!supported||!key)return {local:true,server:true};
  const {subscription}=await current();
  const endpoint=subscription?.endpoint||cached;
  let server=true,local=true;
  if(endpoint&&api.appChannels&&api.getSession()){
   try{
    const app=logout?await api.appChannels(endpoint,"all-off",false):await api.appChannels(endpoint);
    if(!logout&&(app.updates||app.notices)){
     await api.unregisterPushEndpoint(endpoint);
     cached=null;
     return {server:true,local:true};
    }
   }catch{
    if(!logout)throw Error("Abmeldung erneut versuchen.");
    server=false;
   }
  }
  if(endpoint){cached=endpoint;try{if(!api.getSession())server=false;else await api.unregisterPushEndpoint(endpoint);}catch{server=false;}}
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
 bindAnnouncements(api,key,supported);
 let household="",generation=0,canEnable=false;
 function clear(){generation++;household="";canEnable=false;el("familyPush").hidden=true;el("familyPushState").textContent="";el("familyPushFeedback").textContent="";el("familyPushEnable").disabled=true;el("familyPushDisable").disabled=true;}
 async function refresh(h,role){
  clear();if(role!=="admin"||!key)return;
  household=h;const g=generation;el("familyPush").hidden=false;
  el("familyPushState").textContent="Gerätestatus wird geprüft.";
  try{
   const s=await device.status(h);if(g!==generation)return;
   if(!s.available){el("familyPushState").textContent="Dieser Browser unterstützt den Push-Test nicht.";return;}
   if(s.pendingRemoval){
    el("familyPushDisable").disabled=false;
    el("familyPushState").textContent="Abmeldung noch offen. Bitte erneut deaktivieren, solange dieses Fenster geöffnet ist.";
    return;
   }
   canEnable=s.enrollment&&(!s.hasSubscription||s.appOnly)&&s.permission!=="denied";
   el("familyPushEnable").disabled=!canEnable;
   el("familyPushDisable").disabled=!s.hasSubscription||s.appOnly;
   el("familyPushState").textContent=s.registered?"Einkaufsanfragen für diesen Haushalt aktiv.":s.appOnly?"Einkaufsanfragen ausgeschaltet. Andere Kanäle bleiben aktiv.":s.hasSubscription?"Browser-Abo vorhanden, nicht für diesen Haushalt bestätigt. Zuerst deaktivieren.":s.permission==="denied"?"Benachrichtigungen sind in den Browser-Einstellungen blockiert.":s.enrollment?"Gerät nicht registriert. Freiwillige Testanmeldung möglich.":"Geräteanmeldung noch nicht freigegeben.";
  }catch{if(g===generation){el("familyPushState").textContent="Gerätestatus nicht verfügbar. Bitte aktualisieren.";el("familyPushDisable").disabled=!supported;}}
 }
 el("familyPushEnable").onclick=async()=>{
  if(!household||!canEnable)return;
  const feedback=message=>el("familyPushFeedback").textContent=message;
  feedback("Registrierung wird gestartet …");
  const started=await run(async()=>{
   const h=household;canEnable=false;el("familyPushEnable").disabled=true;el("familyPushDisable").disabled=true;
   let message="Gerät erfolgreich registriert.";
   try{await device.enable(h,feedback);}
   catch(error){message=error.message||"Geräteanmeldung fehlgeschlagen.";}
   finally{await refresh(h,"admin");feedback(message);}
  });
  if(started===false)feedback("Automatischer Abgleich läuft. Bitte gleich erneut auf Registrieren klicken.");
 };
 el("familyPushDisable").onclick=()=>run(async()=>{
  const h=household;el("familyPushFeedback").textContent="Gerät wird abgemeldet …";
  let message="Gerät abgemeldet.";
  try{const result=await device.disable();if(!result.local||!result.server)message="Abmeldung nicht vollständig bestätigt. Browser-Berechtigung entfernen und später erneut prüfen.";}
  catch{message="Abmeldung nicht bestätigt. Browser-Berechtigung entfernen und erneut prüfen.";}
  await refresh(h,"admin");el("familyPushFeedback").textContent=message;
 });
 return {clear,refresh,disable:()=>device.disable(true)};
}

// A single PushManager subscription may serve independent channel registrations.
function bindAnnouncements(api,key,supported){
 const panel=document.getElementById("prefsPush");
 if(!panel)return;
 const switches=[...panel.querySelectorAll("[data-channel]")];
 const status=document.getElementById("channelStatus");
 let busy=false,version=0;
 const lock=()=>switches.forEach(input=>{input.disabled=true;});
 function display(state,message){
  for(const input of switches){
   input.checked=!!state[input.dataset.channel==="app-update"?"updates":"notices"];
   input.disabled=false;
  }
  status.textContent=message;
 }
 async function refresh(){
  if(busy)return;
  const my=++version;
  lock();
  switches.forEach(input=>{input.checked=false;});
  if(!api.getSession()){status.textContent="Für Push bitte unter Familie anmelden.";return;}
  if(!supported){status.textContent="Push ist in diesem Browser nicht verfügbar.";return;}
  status.textContent="Einstellungen werden geladen …";
  try{
   const manager=(await navigator.serviceWorker.getRegistration())?.pushManager;
   if(!manager)throw Error();
   const sub=await manager.getSubscription();
   const state=sub?await api.appChannels(sub.endpoint):{};
   if(my===version)display(state,"Gilt für dieses Browserprofil. Beide Kanäle sind freiwillig.");
  }catch{if(my===version)status.textContent="Status nicht verfügbar. Bitte öffne die Einstellungen erneut.";}
 }
 document.querySelector('[aria-controls="prefsPush"]').addEventListener("click",refresh);
 for(const input of switches)input.onchange=async()=>{
  if(busy)return;
  const user=api.getSession()?.userId;
  if(!user)return refresh();
  const on=input.checked;
  const channel=input.dataset.channel;
  lock();busy=true;version++;
  status.textContent="Wird gespeichert …";
  let created;
  try{
   if(on&&Notification.permission!=="granted"&&await Notification.requestPermission()!=="granted")throw Error();
   const manager=(await navigator.serviceWorker.getRegistration())?.pushManager;
   let sub=await manager.getSubscription();
   if(on&&!sub)sub=created=await manager.subscribe({userVisibleOnly:true,applicationServerKey:decodePublicKey(key)});
   if(!sub||api.getSession()?.userId!==user)throw Error();
   const state=await api.appChannels(sub.endpoint,channel,on,on?serializePush(sub).keys:null);
   created=null;
   if(!state.family&&!state.updates&&!state.notices)await sub.unsubscribe();
   if(api.getSession()?.userId!==user)throw Error();
   display(state,on?"Benachrichtigung aktiviert.":"Benachrichtigung deaktiviert.");
  }catch{
   if(created){
    try{await api.appChannels(created.endpoint,"all-off",false);}catch{}
    try{await created.unsubscribe();}catch{}
   }
   busy=false;
   await refresh();
   status.textContent=Notification.permission==="denied"?"Browserfreigabe blockiert. Prüfe die Website-Einstellungen.":"Änderung nicht bestätigt. Bitte Status prüfen und erneut versuchen.";
  }finally{busy=false;}
 };
}
