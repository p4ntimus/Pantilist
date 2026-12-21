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
function abortReason(error){
 const message=String(error?.message||"").toLowerCase();
 if(message.includes("no service worker"))return "worker";
 if(message.includes("storage error"))return "storage";
 if(message.includes("registration limit"))return "limit";
 if(message.includes("could not connect"))return "network";
 if(message.includes("push service not available"))return "unavailable";
 if(message.includes("push service error"))return "service";
 if(/sender id|applicationserverkey|public key/.test(message))return "key";
 return "unknown";
}
export function pushFailure(stage,error){
 if(stage==="subscribe"&&error?.name==="AbortError"){
  const hint={
   worker:"Der Hintergrunddienst ist noch nicht bereit. Öffne Pantilist erneut. (P01)",
   storage:"Der Browser meldet einen Speicherfehler. Prüfe den freien Gerätespeicher. (P02)",
   limit:"Der Browser meldet zu viele Push-Anmeldungen. (P03)",
   network:"Der Push-Dienst ist nicht erreichbar. Wechsle zwischen WLAN und mobilen Daten. (P04)",
   unavailable:"Der Push-Dienst ist derzeit nicht verfügbar. Versuche es später erneut. (P05)",
   service:"Der Push-Dienst meldet einen Fehler. (P06)",
   key:"Der Browser meldet ein Problem mit dem Push-Schlüssel. Bitte melde diesen Code. (P07)",
   unknown:"Der Browser hat die Anmeldung abgebrochen. (P08)"
  }[abortReason(error)];
  return "Browser konnte kein Push-Abo erstellen (AbortError). "+hint;
 }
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
function deviceState(api,sub,kind=null,enabled=null){
 const {endpoint,keys}=serializePush(sub);
 return api.appChannels(endpoint,kind,enabled,keys);
}
export function createPushDevice({api,key,notification,registration,supported}){
 let cached=null;
 async function current(){const r=await registration();if(!r?.active||!r.pushManager)throw Error("App noch nicht vollständig geladen. Bitte später erneut versuchen.");return {manager:r.pushManager,subscription:await r.pushManager.getSubscription()};}
 async function status(household){
  if(!supported||!key)return {available:false};
  const {subscription}=await current();
  const result=await api.pushDeviceStatus(household,subscription?.endpoint||null);
  if(typeof result?.registered!=="boolean"||typeof result?.enrollment!=="boolean")throw Error("Gerätestatus nicht bestätigt.");
  const shared=subscription&&!result.registered&&api.appChannels?await deviceState(api,subscription):null;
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
   const state=api.appChannels?await deviceState(api,existing):null;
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
  if(subscription&&api.appChannels&&api.getSession()){
   let app;
   try{app=await deviceState(api,subscription);}
   catch{
    if(!logout)throw Error("Abmeldung erneut versuchen.");
    server=false;
   }
   if(app&&(app.updates||app.notices)){
    // Keep an independent device opt-in when signing out of a family account.
    try{
     if(app.family)await api.unregisterPushEndpoint(endpoint);
     cached=null;
     return {server:true,local:true};
    }catch{
     if(!logout)throw Error("Abmeldung erneut versuchen.");
     // Fail closed if a family channel could remain active on a shared device.
     server=false;
    }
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
   if(input.checked)forget(input);
  }
  drawPending();
  status.textContent=message;
 }
 const retry=document.getElementById("channelRetry");
 const offer=document.getElementById("channelQueue");
 const pendingBox=document.getElementById("channelPending");
 const label=input=>input.dataset.channel==="app-update"?"App-Updates":"News und Systemhinweise";
 const pendingKey=input=>"pantilist_pending_push_"+input.dataset.channel;
 const lifetime=24*60*60*1000;
 function forget(input){
  try{localStorage.removeItem(pendingKey(input));return true;}catch{return false;}
 }
 function pending(input){
  if(!supported)return 0;
  try{
   const raw=localStorage.getItem(pendingKey(input));
   if(!raw)return 0;
   const until=Number(raw),now=Date.now();
   if(Notification.permission==="granted"&&Number.isSafeInteger(until)&&until>now&&until<=now+lifetime)return until;
   forget(input);
  }catch{/* No access to browser storage. */}
  return 0;
 }
 function drawPending(){
  pendingBox.replaceChildren();
  for(const input of switches){
   const until=pending(input);
   if(!until)continue;
   const info=document.createElement("p"),cancel=document.createElement("button");
   const time=new Date(until).toLocaleString("de-DE",{day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});
   info.textContent=label(input)+" · Aktivierung ausstehend bis "+time+". Bei erneuter Verbindung oder beim Öffnen versucht Pantilist es automatisch.";
   cancel.type="button";cancel.textContent="Vormerkung für "+label(input)+" aufheben";
   cancel.onclick=()=>{
    if(!forget(input)){status.textContent="Vormerkung konnte nicht entfernt werden. Bitte Browserfreigabe prüfen.";return;}
    drawPending();
    status.textContent="Vormerkung aufgehoben.";
   };
   pendingBox.append(info,cancel);
  }
 }
 function offerRetry(input){
  if(pending(input)||Notification.permission!=="granted")return;
  offer.hidden=false;
  offer.textContent=label(input)+" für 24 Stunden zur automatischen Aktivierung vormerken";
  offer.onclick=()=>{
   offer.hidden=true;
   if(busy||input.checked||Notification.permission!=="granted")return;
   try{localStorage.setItem(pendingKey(input),String(Date.now()+lifetime));}catch{}
   drawPending();
   status.textContent=pending(input)?"Auf diesem Gerät vorgemerkt. Noch nicht aktiviert.":"Vormerken fehlgeschlagen. Bitte später manuell aktivieren.";
  };
 }
 async function manager(){
  const registration=await navigator.serviceWorker.getRegistration();
  if(registration?.active&&registration.pushManager){
   const worker=registration.active;
   if(worker.state!=="activating")return registration.pushManager;
   await new Promise((resolve,reject)=>{
    const done=()=>{
     clearTimeout(timer);
     worker.removeEventListener("statechange",changed);
     if(worker.state==="activated")resolve();else reject(Error());
    };
    const changed=()=>{if(worker.state!=="activating")done();};
    const timer=setTimeout(done,5000);
    worker.addEventListener("statechange",changed);
    changed();
   });
   return registration.pushManager;
  }
  let timeout;
  try{
   const ready=await Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>{
    timeout=setTimeout(()=>reject(Error()),5000);
   })]);
   if(!ready?.pushManager)throw Error();
   return ready.pushManager;
  }finally{clearTimeout(timeout);}
 }
 const noticeScope=new URL("./_device-notices/",location.href).href;
 async function noticeManager(create){
  // getRegistration also matches the parent scope. Only use the exact child.
  let reg=await navigator.serviceWorker.getRegistration(noticeScope);
  if(reg?.scope!==noticeScope){
   if(!create)return null;
   reg=await navigator.serviceWorker.register("./service-worker.js",{scope:noticeScope,updateViaCache:"none"});
  }
  if(reg?.scope!==noticeScope)throw Error();
  const worker=reg.active||reg.waiting||reg.installing;
  if(!worker||!reg.pushManager)throw Error();
  if(worker.state!=="activated"){
   await new Promise((resolve,reject)=>{
    const finish=()=>{
     clearTimeout(timer);
     worker.removeEventListener("statechange",check);
     if(worker.state==="activated")resolve();else reject(Error());
    };
    const check=()=>{if(["activated","redundant"].includes(worker.state))finish();};
    const timer=setTimeout(finish,8000);
    worker.addEventListener("statechange",check);
    check();
   });
  }
  return reg.pushManager;
 }
 async function currentDevice(){
  const alt=await noticeManager(false);
  const existing=await alt?.getSubscription();
  if(existing)return {m:alt,sub:existing};
  const m=await manager();
  return {m,sub:await m.getSubscription()};
 }
 async function subscribe(m){
  const options={userVisibleOnly:true,applicationServerKey:decodePublicKey(key)};
  try{return {sub:await m.subscribe(options),created:true};}
  catch(error){
   if(error?.name!=="AbortError"||["storage","limit","key"].includes(abortReason(error))||
      Notification.permission!=="granted"||!navigator.onLine)throw error;
   status.textContent="Anmeldung unterbrochen. Pantilist versucht es noch einmal …";
   await new Promise(resolve=>setTimeout(resolve,1500));
   if(Notification.permission!=="granted"||!navigator.onLine)throw error;
   // Reacquire the worker after a possible app update. Never tear down family push.
   const current=await currentDevice();
   if(current.sub)return {sub:current.sub,created:false};
   if(abortReason(error)!=="service")return {sub:await current.m.subscribe(options),created:true};
   status.textContent="Pantilist versucht eine getrennte Anmeldung für Updates und News …";
   let alt;
   try{alt=await noticeManager(true);}
   catch{throw Error("notice-worker");}
   const existing=await alt.getSubscription();
   if(existing)return {sub:existing,created:false};
   if(Notification.permission!=="granted"||!navigator.onLine)throw error;
   try{return {sub:await alt.subscribe(options),created:true};}
   catch(second){
    const late=await alt.getSubscription();
    if(late)return {sub:late,created:false};
    if(second?.name==="AbortError"&&abortReason(second)==="service")throw Error("both-failed");
    throw second;
   }
  }
 }
 function explain(stage,error){
  if(Notification.permission==="denied")return "Benachrichtigungen blockiert. Prüfe in Android die App-Berechtigung und in Chrome die Website-Einstellungen.";
  if(error?.code==="network"||!navigator.onLine)return "Keine Verbindung zum Push-Server. Bitte erneut versuchen.";
  if(error?.code==="retry")return "Geräteanmeldung vorübergehend nicht verfügbar. Bitte später erneut versuchen.";
  if(error?.code==="forbidden")return "Gerät konnte nicht bestätigt werden. Bitte aktualisiere Pantilist und prüfe den Status erneut.";
  if(stage==="subscribe"&&error?.message==="notice-worker")return "Die getrennte Anmeldung konnte nicht gestartet werden. (P09)";
  if(stage==="subscribe"&&error?.message==="both-failed")return "Die Push-Anmeldung ist zweimal fehlgeschlagen. Versuche es über WLAN oder später erneut. Deine Listen bleiben erhalten. (P10)";
  if(stage==="save")return "Der Server hat die Änderung nicht bestätigt. Bitte Status erneut prüfen.";
  if(stage==="read")return "Gerätestatus konnte nicht geladen werden. Bitte erneut prüfen.";
  return pushFailure(stage,error);
 }
 async function refresh(reconcile=false){
  if(busy&&reconcile!==true)return;
  offer.hidden=true;drawPending();
  retry.onclick=refresh;
  retry.textContent="Erneut prüfen";
  const my=++version;
  lock();retry.hidden=true;
  switches.forEach(input=>{input.checked=false;});
  if(!supported){status.textContent="Push ist in diesem Browser oder auf dieser Testadresse nicht verfügbar.";return;}
  status.textContent="Einstellungen werden geladen …";
  let stage="worker";
  try{
   const {sub}=await currentDevice();
   stage="provider";
   if(sub)serializePush(sub);
   stage="read";
   const state=sub?await deviceState(api,sub):{};
   if(my===version)display(state,"Gilt für dieses Gerät, auch ohne Anmeldung.");
  }catch(error){
   if(my!==version)return;
   status.textContent=explain(stage,error);
   retry.hidden=false;
  }
 }
 retry.onclick=refresh;
 document.querySelector('[aria-controls="prefsPush"]').addEventListener("click",refresh);
 for(const input of switches)input.onchange=()=>change(input,input.checked);
 async function change(input,on,ticket=0){
  if(busy)return;
  if(on&&!ticket)ticket=pending(input);
  const channel=input.dataset.channel;
  lock();busy=true;version++;retry.hidden=true;offer.hidden=true;
  input.checked=!on;
  if(!on)forget(input);
  status.textContent="Wird gespeichert …";
  let stage="permission",created;
  try{
   if(ticket&&pending(input)!==ticket){await refresh(true);return;}
   if(on&&Notification.permission!=="granted"&&await Notification.requestPermission()!=="granted")throw Error();
   stage="worker";
   let {m,sub}=await currentDevice();
   stage="subscribe";
   if(on&&!sub){
    if(!navigator.onLine)throw Object.assign(Error(),{code:"network"});
    const result=await subscribe(m);
    sub=result.sub;
    if(result.created)created=sub;
   }
   if(!sub)throw Error();
   stage="provider";
   const value=serializePush(sub);
   // Consume before sending. Never silently replay an unconfirmed server write.
   if(ticket&&pending(input)!==ticket){
    await refresh(true);
    return;
   }
   if(pending(input)){
    if(!forget(input))throw Error();
    drawPending();
   }
   stage="save";
   const state=await api.appChannels(value.endpoint,channel,on,value.keys);
   if(state[channel==="app-update"?"updates":"notices"]!==on)throw Error();
   created=null;
   if(!state.family&&!state.updates&&!state.notices){
    try{await sub.unsubscribe();}catch{/* No server registrations remain. */}
   }
   display(state,on?"Benachrichtigung aktiviert.":"Benachrichtigung deaktiviert.");
  }catch(error){
   // A lost response can mask a successful write. Re-read before offering another tap.
   if(created&&stage==="provider")try{await created.unsubscribe();}catch{}
   input.checked=!on;
   const reason=explain(stage,error);
   await refresh(true);
   if(ticket&&pending(input)!==ticket&&stage!=="save")return;
   if(input.disabled||input.checked!==on){
    const transient=error?.message==="both-failed"||error?.code==="network"||error?.name==="NetworkError"||
       (error?.name==="AbortError"&&!["storage","limit","key"].includes(abortReason(error)));
    if(on&&stage==="subscribe"&&transient)offerRetry(input);
    if(ticket&&!transient){forget(input);drawPending();}
    if(!input.disabled&&on&&stage==="subscribe"&&Notification.permission==="granted"){
     retry.textContent=(channel==="app-update"?"App-Updates":"News und Systemhinweise")+" erneut aktivieren";
     retry.onclick=()=>change(input,true);
    }
    status.textContent=reason;
    retry.hidden=false;
   }else status.textContent=on?"Benachrichtigung aktiviert.":"Benachrichtigung deaktiviert.";
  }finally{busy=false;}
 }
 let running=false,lastAttempt=0;
 async function resume(){
  if(!supported||running||busy||document.hidden)return;
  drawPending();
  if(!navigator.onLine||!switches.some(pending)||Date.now()-lastAttempt<5000)return;
  running=true;lastAttempt=Date.now();
  try{
   for(const input of switches){
    const ticket=pending(input);
    if(ticket&&!busy&&navigator.onLine&&!document.hidden)await change(input,true,ticket);
   }
  }finally{running=false;}
 }
 if(supported){
  window.addEventListener("online",resume);
  navigator.connection?.addEventListener?.("change",resume);
  document.addEventListener("visibilitychange",resume);
  window.addEventListener("storage",event=>{
   if(!event.key||switches.some(input=>pendingKey(input)===event.key)){
    drawPending();
    if(!busy&&!panel.hidden)refresh();
   }
  });
  resume();
 }
}
