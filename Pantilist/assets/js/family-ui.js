import {bindFeedback} from "./feedback.js";
import {inviteTools,readInvitation} from "./family-invite.js";
import {profileHead,profileEditor,displayName} from "./family-profile.js";
import { familyConfig } from "./family-config.js";
import { createFamilyApi } from "./family-api.js";
import { askConfirm } from "./dialogs.js";
import { bindFamilyShopping } from "./family-shopping.js";
import { bindFamilyPush } from "./family-push.js";

export function bindFamily(){
    const el=id=>document.getElementById(id);
    const panel=el("familyPanel"),open=el("familyOpen");
    if(!panel||!open)return;
    const api=createFamilyApi(familyConfig);
    const refreshFeedback=bindFeedback(api);
    let selected="",households=[],busy=false,timer=null,pollTimer=null,lastAutomatic=0;
    const status=message=>{
        el("familyStatus").textContent=message;
        if(!panel.open||el("sharedComposer").open)shopping.feedback(message);
    };
    const show=(id,visible)=>el(id).hidden=!visible;
    // Only keep the last explicit shopping selection. Never serialize family content.
    const selectionKey=user=>"pantilist:family:last-list:"+familyConfig.url+":"+user;
    const validId=/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
    let resumeAttempt=0,retryResume=false;
    function savedSelection(){
        const user=api.getSession()?.userId;
        if(!user)return null;
        try{
            const value=JSON.parse(localStorage.getItem(selectionKey(user)));
            if(validId.test(value?.household)&&validId.test(value?.list))return {...value,user};
        }catch{}
        return null;
    }
    function finishResume(){
        resumeAttempt++;retryResume=false;
        document.body.classList.remove("resuming-list");show("listResume",false);
    }
    function remember(household,list){
        finishResume();
        const user=api.getSession()?.userId;
        if(!user)return;
        try{
            if(household&&list)localStorage.setItem(selectionKey(user),JSON.stringify({household,list}));
            else localStorage.removeItem(selectionKey(user));
        }catch{}
    }
    function resumeNotice(text,loading=false){
        document.body.classList.toggle("resuming-list",loading);
        el("listResumeText").textContent=text;
        el("resumePrivate").textContent=loading?"Private Liste öffnen":"Bei privater Liste bleiben";
        show("listResume",true);
    }
    async function restoreSelection(saved){
        const attempt=++resumeAttempt;
        const current=()=>attempt===resumeAttempt&&api.getSession()?.userId===saved.user;
        retryResume=false;
        if(!navigator.onLine){
            retryResume=true;
            resumeNotice("Offline. Die Familienliste öffnet sich wieder, sobald du online bist.");
            return;
        }
        resumeNotice("Familienliste wird geladen …",true);
        const timeout=setTimeout(()=>{
            if(!current())return;
            resumeAttempt++;
            resumeNotice("Das Laden dauert zu lange. Du kannst die Familienliste später oben auswählen.");
        },10000);
        try{
            await refresh(saved.household,saved.list);
            if(!current())return;
            if(!shopping.reopen(saved.household,saved.list)){
                remember();
                resumeNotice("Die letzte Familienliste ist nicht mehr verfügbar. Deine private Liste ist geöffnet.");
            }
        }catch{
            if(!current())return;
            retryResume=true;
            resumeNotice("Familienliste gerade nicht erreichbar. Deine Auswahl bleibt gespeichert.");
        }finally{clearTimeout(timeout);}
    }
    el("resumePrivate").onclick=()=>remember();
    function retrySelection(){
        if(!retryResume||busy||document.hidden||document.querySelector("dialog[open]"))return;
        const saved=savedSelection();
        if(saved)run(()=>restoreSelection(saved),{automatic:true});
        else finishResume();
    }
    window.addEventListener("online",retrySelection);
    document.addEventListener("visibilitychange",retrySelection);
    // A delayed response must not switch views while someone is shopping locally.
    document.addEventListener("pointerdown",event=>{
        if(!el("listResume").hidden&&!el("listResume").contains(event.target)&&!el("releaseNews").contains(event.target))finishResume();
    },true);
    const names=new Map();
    const memberName=id=>names.get(id)||"Ehemaliges Mitglied";
    const shopping=bindFamilyShopping({api,run,confirm:askConfirm,memberName,
        onActive:(active,h,l)=>{if(active){remember(h,l);startPolling();}else if(!panel.open)stopPolling();}
    });
    const push=bindFamilyPush({api,key:familyConfig.vapidPublicKey,run});
    const bell=el("inboxBell"),badge=el("inboxBadge"),picker=el("inboxHousehold");
    let bellGeneration=0,waiting=false,afterLogin=false;
    const direct=()=>panel.classList.contains("inbox-only");
    function directView(enabled){
        panel.classList.toggle("inbox-only",enabled);
        if(enabled)show("familyBack",false);
        show("inboxNavigation",enabled);
        el("familyTitle").textContent=enabled?"Anfragezentrum":"Familie";
        el("familyClose").setAttribute("aria-label",enabled?"Anfragezentrum schließen":"Familienbereich schließen");
        if(!enabled)picker.replaceChildren();
    }
    function resetBell(){
        bellGeneration++;bell.hidden=true;badge.hidden=true;badge.textContent="";
        bell.setAttribute("aria-label","Anfragezentrum");
        directView(false);
    }
    async function countOpen(){
        const user=api.getSession()?.userId,g=++bellGeneration;
        if(!user){finishResume();resetBell();return [];}
        let rows;
        try{
            if(!navigator.onLine)throw Error();
            rows=await api.inboxCounts();
            if(!Array.isArray(rows))throw Error();
        }catch{
            if(g===bellGeneration){
                badge.hidden=true;badge.textContent="";
                bell.setAttribute("aria-label","Anfragezentrum – Anzahl unbekannt");
            }
            return null;
        }
        if(g!==bellGeneration||api.getSession()?.userId!==user)return null;
        const total=rows.reduce((n,r)=>n+Number(r.open_count),0);
        bell.hidden=!rows.length;badge.hidden=!total;
        badge.textContent=total>99?"99+":total?String(total):"";
        bell.setAttribute("aria-label","Anfragezentrum – "+total+(total===1?" offene Anfrage":" offene Anfragen"));
        if(direct()){
            const options=rows.map(r=>new Option(r.name+" ("+r.open_count+")",r.household_id));
            picker.replaceChildren(...options);picker.value=selected;
        }
        return rows;
    }
    function openInbox(preferred=""){
        if(busy||document.querySelector("dialog[open]:not(#familyPanel)")){
            waiting=true;return;
        }
        waiting=false;
        if(!panel.open)panel.showModal();
        view();startPolling();checkGoogle();
        if(!api.getSession()){
            afterLogin=true;status("Bitte anmelden, um die Anfragen zu öffnen.");
            el("familyClose").focus();return;
        }
        afterLogin=false;
        directView(true);panel.scrollTop=0;el("familyClose").focus();
        run(async()=>{
            status("Anfragen werden geladen …");
            const rows=await countOpen();
            if(!panel.open||!direct())return;
            if(!rows){shopping.offlineStatus();status("Anfragen konnten nicht geladen werden. Bitte Verbindung prüfen und aktualisieren.");return;}
            if(!rows.length){
                directView(false);await refresh();
                status("Keine Berechtigung zum Entscheiden über Anfragen.");return;
            }
            const target=rows.find(r=>r.household_id===preferred)||
                rows.find(r=>r.household_id===selected&&Number(r.open_count)>0)||rows[0];
            const h=target.household_id;
            picker.value=h;
            if(selected===h&&shopping.ready()){
                if(await sameRights())await shopping.sync();
            }else await refresh(h);
            if(!panel.open||!direct())return;
            if(selected!==h||el("familyInbox").hidden){
                status("Anfragezentrum derzeit nicht verfügbar.");return;
            }
            el("familyInboxOpen").click();status("");panel.scrollTop=0;
        });
    }
    function resumeInbox(){
        if(waiting&&!busy&&!document.querySelector("dialog[open]:not(#familyPanel)"))openInbox();
    }
    bell.onclick=()=>openInbox();
    el("inboxReload").onclick=()=>openInbox(selected);
    picker.onchange=()=>{const h=picker.value;picker.value=selected;if(!busy)openInbox(h);};
    document.addEventListener("close",resumeInbox,true);
    navigator.serviceWorker?.addEventListener("message",event=>{
        if(event.data?.type==="OPEN_FAMILY_INBOX")openInbox();
    });
    function checkFragment(){
        const token=readInvitation();
        if(token!==null){openInvitation(token);return;}
        if(location.hash!=="#anfragen")return;
        history.replaceState(history.state,"",location.pathname+location.search);
        openInbox();
    }
    window.addEventListener("hashchange",checkFragment);
    function backgroundCount(){
        if(!document.hidden&&!busy&&!panel.open&&!shopping.active()&&api.getSession())countOpen();
    }
    setInterval(backgroundCount,30000);
    window.addEventListener("online",backgroundCount);
    document.addEventListener("visibilitychange",backgroundCount);
    window.addEventListener("offline",()=>{if(api.getSession())countOpen();});
    const invites=inviteTools(el,api,{home:()=>selected,run,confirm:askConfirm}),clearInvite=invites.clear;
    function openInvitation(token){
        waiting=afterLogin=false;
        finishResume();directView(false);clearInvite();status("");
        invites.receive(token);
        if(!panel.open)panel.showModal();
        panel.scrollTop=0;view();checkGoogle();
        if(api.getSession()){
            if(busy)el("familyRetry").hidden=false;
            else run(invites.preview);
        }
    }
    el("familyRetry").onclick=()=>run(invites.preview);
    el("familyDismiss").onclick=()=>panel.close();
    el("familyConfirm").onclick=()=>run(async()=>{
        const id=await invites.accept();
        if(!id)return;
        await refresh(id);navigate("home");startPolling();panel.scrollTop=0;
        status("Familie beigetreten.");
    });
    const deletion=el("deleteAccount"),deletionStatus=el("deleteStatus");
    let deletionUser=null;
    function resetDeletion(){
        deletionUser=null;
        deletionStatus.textContent="";
        show("deleteSubmit",false);show("deleteCancel",false);
    }
    function deletionAction(action){
        const owner=api.getSession()?.userId;
        if(!owner||!deletion.open||action!=="status"&&owner!==deletionUser)return;
        run(async()=>{
            if(action!=="status"&&!await askConfirm(action==="request"
                ?"Kontolöschung bei der Projektleitung beantragen? Es wird noch nichts gelöscht."
                :"Den offenen Löschantrag zurücknehmen?"))return;
            if(owner!==api.getSession()?.userId||!deletion.open)return;
            resetDeletion();
            deletionStatus.textContent="Antrag wird geprüft …";
            try{
                const result=await api.accountDeletion(action);
                if(owner!==api.getSession()?.userId||!deletion.open)return;
                const stamp=result?.requested_at;
                if(stamp!==null&&(typeof stamp!=="string"||!Number.isFinite(Date.parse(stamp))))throw Error();
                deletionUser=owner;
                deletionStatus.textContent=stamp?"Antrag vom "+new Date(stamp).toLocaleDateString("de-DE")+" liegt zur Prüfung vor.":"Kein offener Antrag.";
                show("deleteSubmit",!stamp);show("deleteCancel",!!stamp);
            }catch{
                if(owner===api.getSession()?.userId)deletionStatus.textContent="Status nicht bestätigt. Bitte erneut prüfen oder die Projektleitung kontaktieren.";
            }
        });
    }
    deletion.ontoggle=()=>{resetDeletion();if(deletion.open)deletionAction("status");};
    el("deleteCheck").onclick=()=>deletionAction("status");
    el("deleteSubmit").onclick=()=>deletionAction("request");
    el("deleteCancel").onclick=()=>deletionAction("cancel");
    panel.addEventListener("close",()=>{deletion.open=false;resetDeletion();});
    function view(){
        refreshFeedback();
        const user=api.getSession();
        if(!user||deletionUser&&deletionUser!==user.userId){deletion.open=false;resetDeletion();}
        show("familyUnavailable",!api.configured);
        show("familyAuth",api.configured&&!user);
        show("familyPrivacy",!user);
        show("familyAccount",api.configured&&!!user&&invites.token()===null);
        if(!user&&invites.token())invites.receive(invites.token());
        if(!user){show("familySetup",false);familyLoading(false);names.clear();resetBell();households=[];selected="";el("familyHouseholds").replaceChildren();el("familyMembers").replaceChildren();show("familySelected",false);clearInvite();shopping.clear(true);push.clear();}
        hub();
        scheduleExpiry(user);
    }
    function scheduleExpiry(user){
        clearTimeout(timer);timer=null;
        if(!user)return;
        // A 90-day delay exceeds the browser timer range. Recheck after each slice.
        timer=setTimeout(checkExpiry,Math.min(2147483647,Math.max(1,user.expiresAt-Date.now()+30)));
    }
    function checkExpiry(){
        if(timer===null)return;
        const user=api.getSession();
        if(user){scheduleExpiry(user);return;}
        view();checkGoogle();status("Sitzung abgelaufen. Bitte erneut anmelden.");
    }
    function activity(event){
        if(!event.isTrusted||document.hidden||timer===null)return;
        if(!api.getSession()){checkExpiry();return;}
        api.recordActivity();
    }
    for(const type of ["pointerdown","click","keydown","wheel","input"])
        document.addEventListener(type,activity,{capture:true,passive:true});
    document.addEventListener("visibilitychange",()=>{if(!document.hidden)checkExpiry();});
    window.addEventListener("pageshow",checkExpiry);
    let syncRequested=false;
    async function run(fn,{automatic=false,syncIfBusy=false}={}){
        if(busy&&syncIfBusy){syncRequested=true;return false;}
        if(busy){if(!automatic)status("Eine Aktion läuft bereits. Bitte erneut versuchen.");return false;}
        busy=true;if(!automatic)status("");panel.setAttribute("aria-busy","true");
        try{await fn();}catch(error){
            if(automatic&& !el("familySelected").hidden)shopping.syncStatus("Abgleich nicht möglich – Stand möglicherweise veraltet.");
            else status(error.message||"Aktion nicht möglich.");
        }
        finally{
            busy=false;panel.removeAttribute("aria-busy");view();
            if(syncRequested){syncRequested=false;queueMicrotask(()=>automaticRefresh(true));}
            if(waiting)resumeInbox();
            else if(afterLogin&&api.getSession()&&panel.open)openInbox();
            else if(api.getSession())countOpen();
        }
        return true;
    }
    function automaticRefresh(force=false){
        if(busy&&force){syncRequested=true;return;}
        if(invites.token()!==null||(!panel.open&&!shopping.active())||document.hidden||busy||!api.getSession()||!selected)return;
        if(!navigator.onLine){shopping.offlineStatus();return;}
        if(!force&&Date.now()-lastAutomatic<5000)return;
        lastAutomatic=Date.now();
        run(async()=>{
            if(await sameRights())await shopping.sync();
        },{automatic:true});
    }
    async function sameRights(){
        const h=selected,user=api.getSession()?.userId;
        if(!user||!h)return false;
        let members;
        try{members=await api.members(h);}
        catch(error){
            if(error.code!=="forbidden")throw error;
            if(h===selected&&user===api.getSession()?.userId){
                shopping.clear(true);
                await refresh();
            }
            return false;
        }
        if(h!==selected||user!==api.getSession()?.userId)return false;
        const own=members.find(m=>m.user_id===user);
        const current=households.find(h=>h.id===selected);
        if(own&&current&&own.role===current.role&&JSON.stringify(own.permissions||[])===JSON.stringify(current.permissions))return true;
        if(!own||own.role!=="admin"&&!own.permissions?.includes("read"))shopping.clear(true);
        discardIfRevoked(user,h,own);
        await refresh(h);
        return false;
    }
    function discardIfRevoked(user,h,own){
        if(own&&(own.role==="admin"||["read","check"].every(key=>own.permissions?.includes(key))))return;
        try{
            if(shopping.discardHousehold(user,h))status("Freigabe geändert. Ausstehende Häkchen dieser Familie wurden verworfen.");
        }catch{status("Offline-Speicher konnte nicht bereinigt werden.");}
    }
    function startPolling(){
        clearInterval(pollTimer);pollTimer=setInterval(()=>automaticRefresh(true),30000);
    }
    function stopPolling(){clearInterval(pollTimer);pollTimer=null;lastAutomatic=0;}
    document.addEventListener("visibilitychange",()=>{if(!document.hidden)automaticRefresh();});
    window.addEventListener("storage", event => {
        if (api.onStorageChange(event)) {
            resetBell();shopping.clear(true);selected="";households=[];show("familySelected",false);show("familySetup",false);
            view();
            checkGoogle();status("Anmeldung in einem anderen Tab geändert.");backgroundCount();
        }
    });
    window.addEventListener("focus",()=>automaticRefresh());
    window.addEventListener("online",()=>automaticRefresh(true));
    window.addEventListener("offline",()=>{if((panel.open||shopping.active())&&selected)shopping.offlineStatus();});
    const button=(label,action)=>{const b=document.createElement("button");b.type="button";b.textContent=label;b.onclick=action;return b;};
    // Loading or a failed lookup must never be treated as an empty membership list.
    function familyLoading(active){
        show("familyLoading",active);
        if(active)show("familySetup",false);
    }
    async function refresh(preferred=selected,resumeList=""){
        familyLoading(true);
        try{await loadHouseholds(preferred,resumeList);}
        finally{familyLoading(false);}
    }
    async function loadHouseholds(preferred,resumeList){
        const previous=selected,preferredList=shopping.selection(),wasActive=shopping.active();
        names.clear();clearInvite();el("familyMembers").replaceChildren();show("familySelected",false);shopping.clear();push.clear();
        show("familyHouseholdChoice",false);el("familyHouseholds").replaceChildren();
        const user=api.getSession()?.userId;
        if(!user)return;
        // A known family can be checked in parallel. Never reuse old roles or list content.
        const known=preferred&&preferred===previous&&households.some(row=>row.id===preferred);
        const [membership,profiles]=await Promise.allSettled([
            api.households(), known ? api.members(preferred,true) : null
        ]);
        if(membership.status==="rejected")throw membership.reason;
        const result=membership.value;
        if(user!==api.getSession()?.userId)return;
        if(preferred&&!result.some(row=>row.id===preferred))discardIfRevoked(user,preferred,null);
        households=result;
        const select=el("familyHouseholds");select.replaceChildren();
        for(const h of households){const option=document.createElement("option");option.value=h.id;option.textContent=h.name+" · "+(h.role==="admin"?"Admin":"Mitglied");select.appendChild(option);}
        selected=households.some(h=>h.id===preferred)?preferred:(households[0]?.id||"");select.value=selected;
        show("familyHouseholdChoice",households.length>1);
        setupMode(false);
        el("familySetup").open=!selected;
        show("familySetup",!selected);
        if(selected){
            const useProfiles=known&&selected===preferred;
            if(useProfiles&&profiles.status==="rejected")throw profiles.reason;
            await refreshMembers(selected===preferred&&resumeList?resumeList:selected===previous?preferredList:"",
                useProfiles?profiles.value:null);
        }
        if(wasActive&&!resumeList&&selected===previous)shopping.reopen(previous,preferredList);
    }
    const rights=[
        ["wish","Artikel anfragen"],["read","Familienlisten ansehen"],["check","Abhaken und wieder öffnen"],
        ["add","Artikel direkt hinzufügen"],["edit","Artikel bearbeiten"],["delete","Artikel löschen"],["decide","Anfragen entscheiden"],["create","Listen erstellen"]
    ];
    const invitationPresets=[["Nur anfragen",["wish"]],["Listen ansehen",["wish","read"]],["Gemeinsam einkaufen",["wish","read","check"]]];
    const presets=[...invitationPresets,["Listen bearbeiten",["wish","read","check","add","edit","delete"]]];
    const choice=el("familyPreset");
    const presetByKey=key=>invitationPresets.find(([,keys])=>keys.at(-1)===key);
    const description={
        wish:"Artikel anfragen, ohne die Listen zu sehen.",
        read:"Artikel anfragen und alle Familienlisten ansehen.",
        check:"Artikel anfragen, alle Familienlisten ansehen und Artikel abhaken."
    };
    for(const [name,keys] of invitationPresets)choice.add(new Option(name,keys.at(-1)));
    choice.onchange=()=>{el("familyPresetInfo").textContent=description[choice.value]+
        (choice.value==="wish"?"":" Nach dem Beitritt zuerst die Person prüfen und freigeben.");};
    choice.onchange();
    function accessLabel(member){
        if(member.role==="admin")return "Admin";
        const keys=member.permissions||["wish"];
        if(!keys.length)return "Keine Einkaufsrechte";
        return presets.find(([,preset])=>keys.length===preset.length&&preset.every(key=>keys.includes(key)))?.[0]||"Individuelle Rechte";
    }
    function permissionsEditor(member,onSaved){
        const h=selected;
        const box=document.createElement("details");box.className="member-permissions";
        const title=document.createElement("summary");title.textContent="Rechte";
        const preset=document.createElement("select");preset.setAttribute("aria-label","Vorlage für Rechte");
        for(const [name] of presets)preset.add(new Option(name,name));
        preset.add(new Option("Individuell einstellen","custom"));
        const info=document.createElement("small");
        const custom=document.createElement("div");
        box.append(title,preset,info,custom);
        const inputs=new Map();
        const values=()=>rights.map(([key])=>key).filter(key=>inputs.get(key).checked);
        function update(){
            const chosen=values();
            const match=presets.find(([,keys])=>keys.join()===chosen.join());
            preset.value=match?.[0]||"custom";
            custom.hidden=!!match;
            info.textContent=(match?(description[match[1].at(-1)]||"Gemeinsam einkaufen und Artikel hinzufügen, ändern und löschen."):"Wähle die einzelnen Rechte.")+" Gilt für alle Familienlisten.";
            title.textContent="Rechte · "+(match?.[0]||"Individuell einstellen");
            for(const [key,input] of inputs)input.disabled=key!=="wish"&&key!=="read"&&!inputs.get("read").checked;
        }
        for(const [key,text] of rights){
            const label=document.createElement("label"),input=document.createElement("input");
            input.type="checkbox";input.value=key;inputs.set(key,input);
            input.onchange=()=>{
                if(key==="read"&&!input.checked)for(const [k,c] of inputs)if(k!=="wish")c.checked=false;
                update();custom.hidden=false;preset.value="custom";
            };
            label.append(input,text);custom.append(label);
        }
        function apply(keys){for(const [key,input] of inputs)input.checked=keys.includes(key);update();}
        apply(member.permissions||["wish"]);
        preset.onchange=()=>{const p=presets.find(([name])=>name===preset.value);if(p)apply(p[1]);else{custom.hidden=false;info.textContent="Wähle die einzelnen Rechte für alle Familienlisten.";title.textContent="Rechte · Individuell einstellen";}};
        box.append(button("Rechte speichern",()=>run(async()=>{
            if(selected!==h)return;
            const chosen=values();
            await api.setPermissions(h,member.user_id,chosen);
            if(selected!==h||!box.isConnected)return;
            member.permissions=chosen;
            apply(chosen);box.open=false;onSaved();
        })));
        return box;
    }
    async function refreshMembers(preferredList="",profiles=null){
        familyLoading(true);
        try{await loadMembers(preferredList,profiles);}
        finally{familyLoading(false);}
    }
    async function loadMembers(preferredList,profiles){
        el("familyPeople").open=false;el("familyPush").open=false;
        clearInvite();show("familySelected",false);el("familyMembers").replaceChildren();shopping.clear();push.clear();
        const household=households.find(h=>h.id===selected),user=api.getSession();
        if(!household||!user)return;
        const h=selected;
        names.clear();el("familyProfileStatus").textContent="";
        const members=profiles??await api.members(h,true);
        if(h!==selected||user.userId!==api.getSession()?.userId)return;
        members.forEach((m,index)=>names.set(m.user_id,displayName(m,index)));
        const own=members.find(m=>m.user_id===user.userId);
        discardIfRevoked(user.userId,h,own);
        if(!own){show("familySelected",false);throw Error("Mitgliedschaft nicht mehr verfügbar. Bitte aktualisieren.");}
        household.role=own.role;household.permissions=own.permissions||[];
        show("familyAdmin",own.role==="admin");
        const list=el("familyMembers");
        el("familyMemberCount").textContent=String(members.length);
        const admin=own.role==="admin";
        const updateReviews=()=>{
            const count=admin?members.filter(m=>m.pending_access).length:0;
            el("familyReviews").textContent=count?" · Rechte prüfen ("+count+")":"";
            show("familyReviews",count>0);
        };
        updateReviews();
        const ordered=[own,...members.filter(m=>m!==own).sort((a,b)=>
            Number(b.role==="admin")-Number(a.role==="admin")||
            memberName(a.user_id).localeCompare(memberName(b.user_id),"de",{numeric:true,sensitivity:"base"}))];
        for(const member of ordered){
            const self=member===own;
            const row=document.createElement(self||admin?"details":"div");
            row.className="family-member profile-card";
            if(self||admin)row.setAttribute("name","family-member-card");
            const options={member,index:members.indexOf(member),self,admin};
            const head=()=>profileHead({...options,access:accessLabel(member)+(admin&&member.pending_access?" · Rechte prüfen":"")});
            row.append(head());
            const saved=message=>{
                row.firstElementChild.replaceWith(head());
                row.open=false;
                row.firstElementChild.focus({preventScroll:true});
                row.firstElementChild.scrollIntoView({block:"nearest"});
                el("familyProfileStatus").textContent=message;
                status(message);
            };
            const makeEditor=()=>profileEditor({...options,
                save:(name,photo)=>run(async()=>{
                    if(h!==selected||user.userId!==api.getSession()?.userId||!row.isConnected)return;
                    await api.saveProfile(h,member.user_id,name,photo);
                    if(h!==selected||user.userId!==api.getSession()?.userId||!row.isConnected)return;
                    if(name!==null){member.profile_name=name;member.name_by_member=self&&!!name;}
                    if(photo!==null){member.profile_photo=photo;member.photo_by_member=self&&!!photo;}
                    names.set(member.user_id,displayName(member,options.index));
                    row.querySelector(".profile-editor").replaceWith(makeEditor());
                    for(const author of el("familyInboxRows").querySelectorAll("[data-author]")){
                        if(author.dataset.author===member.user_id)author.textContent=memberName(member.user_id);
                    }
                    saved("Profil gespeichert.");
                })
            });
            if(admin&&!self&&member.role==="member"){
                const review=document.createElement("div");
                const clearReview=()=>{
                    member.pending_access=null;member.access_request_id=null;
                    review.remove();updateReviews();
                };
                const editor=()=>permissionsEditor(member,()=>{clearReview();saved("Rechte gespeichert.");});
                let controls=editor();
                const key=member.pending_access,request=member.access_request_id;
                const proposal=presetByKey(key);
                if(request&&proposal&&key!=="wish"){
                    review.className="access-review";
                    const info=document.createElement("strong");
                    info.textContent="Vorgeschlagen · "+proposal[0];
                    const details=document.createElement("small");
                    details.textContent=description[key]+" Bis zur Freigabe gilt „Nur anfragen“. Prüfe zuerst, wer beigetreten ist.";
                    const decide=approve=>run(async()=>{
                        const current=()=>row.isConnected&&panel.open&&h===selected&&user.userId===api.getSession()?.userId&&member.access_request_id===request;
                        const target=approve?proposal:presets[0];
                        if(!current()||!await askConfirm("Für „"+memberName(member.user_id)+"“ die Rechte „"+target[0]+"“ bestätigen? "+description[target[1].at(-1)])||!current())return;
                        try{await api.reviewAccess(h,member.user_id,request,approve);}
                        catch{details.textContent="Entscheidung nicht bestätigt. Bitte Familie aktualisieren und Rechte prüfen.";return;}
                        if(!current())return;
                        member.permissions=[...target[1]];
                        clearReview();
                        controls.replaceWith(editor());
                        saved("Rechte gespeichert · "+target[0]);
                    });
                    review.append(info,details,button("Rechte freigeben",()=>decide(true)),button("Nur Anfragen erlauben",()=>decide(false)));
                    row.append(review);
                }
                row.append(controls);
            }
            if(self&&member.role!=="admin"){
                const granted=rights.filter(([key])=>(member.permissions||["wish"]).includes(key));
                if(granted.length){
                    const info=document.createElement("small");
                    info.className="my-permissions";
                    info.textContent="Deine Rechte · "+granted.map(([,text])=>text).join(", ");
                    row.append(info);
                }
            }
            const editor=makeEditor();
            if(editor)row.append(editor);
            if(admin&&!self){
                const manage=document.createElement("details"),more=document.createElement("summary");
                manage.className="member-management";more.textContent="Rolle und Mitgliedschaft";
                const demote=member.role==="admin";
                const valid=()=>h===selected&&user.userId===api.getSession()?.userId&&row.isConnected;
                manage.append(more,button(demote?"Zum Mitglied":"Zum Admin",()=>run(async()=>{
                    const question=demote?" die Adminrechte entziehen?":" zum Admin machen? Damit kann die Person Mitglieder und Rechte verwalten.";
                    if(!await askConfirm("„"+memberName(member.user_id)+"“"+question)||!valid())return;
                    await api.setRole(h,member.user_id,demote?"member":"admin");await refresh();
                    el("familyPeople").open=true;
                })),button("Entfernen",()=>run(async()=>{
                    if(!await askConfirm("„"+memberName(member.user_id)+"“ aus der Familie entfernen?")||!valid())return;
                    await api.removeMember(h,member.user_id);await refresh();
                    el("familyPeople").open=true;
                })));
                row.append(manage);
            }
            list.append(row);
        }
        try{
            const results=await Promise.allSettled([
                shopping.load(h,own.role,preferredList,household.permissions),
                push.refresh(h,own.role)
            ]);
            for(const result of results)if(result.status==="rejected")throw result.reason;
        }
        finally{
            if(h===selected&&user.userId===api.getSession()?.userId){
                el("familyCurrent").textContent=household.name;
                show("familySelected",true);
                show("familySetup",true);
            }
        }
    }
    function form(id,fn){el(id).onsubmit=event=>{event.preventDefault();run(fn);};}
    async function signedIn(){
        el("familyRemember").checked=false;view();if(invites.token()!==null)return invites.preview();const saved=savedSelection();if(saved&&!afterLogin)await restoreSelection(saved);else await refresh();
    }
    let googleCheck=0;
    async function checkGoogle(){
        const check=++googleCheck;
        show("familyGoogle",false);
        show("familyGoogleRetry",false);
        show("familyGoogleHint",false);
        if(!panel.open||!api.configured||api.getSession())return;
        const hint=el("familyGoogleHint");
        hint.textContent="Anmeldung wird vorbereitet …";
        hint.hidden=false;
        let enabled=false;
        if(navigator.onLine){
            try{enabled=await api.googleAvailable();}
            catch{ /* Keep the retry option available. */ }
        }
        if(check!==googleCheck||!panel.open||api.getSession())return;
        hint.textContent=enabled?"":navigator.onLine
            ?"Die Google-Anmeldung ist gerade nicht verfügbar. Bitte versuche es später erneut."
            :"Du bist offline. Für die Anmeldung brauchst du eine Internetverbindung.";
        hint.hidden=enabled;
        show("familyGoogle",enabled);
        show("familyGoogleRetry",!enabled);
    }
    el("familyGoogleRetry").onclick=checkGoogle;
    window.addEventListener("online",()=>{if(panel.open&&!api.getSession())checkGoogle();});
    el("familyGoogle").onclick=()=>run(()=>api.startGoogle(el("familyRemember").checked,afterLogin,invites.token()));
    const pages={home:"Familie",requests:"Anfragen",lists:"Einkaufslisten",people:"Mitglieder",account:"Mein Konto"};
    let lastLink=null;
    function navigate(page,focus=false){
        if(direct())return;
        if(page!=="lists")show("firstSteps",false);
        if(panel.dataset.inviting){
            delete panel.dataset.inviting;
            if(el("familyInviteResult").hidden)clearInvite();
        }
        panel.dataset.pane=page;
        el("familyTitle").textContent=pages[page];
        show("familyBack",page!=="home");
        el("familyPeople").open=page==="people";
        
        panel.scrollTop=0;
        if(focus){
            const target=page==="home"?lastLink:el("familyBack");
            (target?.getClientRects().length?target:el("familyClose")).focus({preventScroll:true});
        }
    }
    function hub(){
        if(direct())return;
        if(el("familyAccount").hidden||el("familySelected").hidden){
            if(!busy)navigate("home");
            show("familyHub",false);
            return;
        }
        const read=!el("familyShopping").hidden, admin=!el("familyAdmin").hidden;
        show("familyHub",true);
        show("hubLists",read);
        show("hubRequests",read);
        show("hubInvite",admin);
        if(el("familyInbox").hidden)el("hubCount").textContent="Bisherige Entscheidungen";
        else if(!el("familyInboxCount").textContent)el("hubCount").textContent=el("familyInboxState").textContent||"Offen und verschoben";
        el("hubListName").textContent=el("familyListSelect").selectedOptions[0]?.textContent||(el("familyNewList").hidden?"Noch keine Liste":"Erste Liste erstellen");
        el("hubPeople").textContent=el("familyReviews").hidden?(admin?"Profile und Rechte":"Familienprofile"):el("familyReviews").textContent.replace(/^\s*·\s*/,"");
        el("hubAccountHint").textContent=el("familyPush").hidden?"Familien und Abmeldung":"Familien, Benachrichtigungen und Abmeldung";
        if(!read&&["requests","lists"].includes(panel.dataset.pane))navigate("home");
        if(panel.dataset.inviting&&(!admin||(el("inviteSetup").hidden&&el("familyInviteResult").hidden)))navigate("home");
        if(panel.dataset.pane==="people")el("familyPeople").open=true;
    }
    function invite(){
        if(el("familyAdmin").hidden)return;
        lastLink=el("hubInvite");
        navigate("people",true);
        panel.dataset.inviting="true";
        el("familyTitle").textContent="Einladen";
        if(el("familyInviteResult").hidden&&el("inviteSetup").hidden)el("inviteStart").click();
        const target=el("familyInviteResult").hidden?el("familyPreset"):(el("familyShare").hidden?el("familyCopy"):el("familyShare"));
        target.focus();
        el("familyAdmin").scrollIntoView({block:"nearest"});
    }
    el("familyHub").onclick=e=>{
        const link=e.target.closest("button[data-page]");
        if(!link||link.hidden)return;
        lastLink=link;
        if(link.id==="hubInvite")invite();else navigate(link.dataset.page,true);
    };
    el("firstInvite").onclick=invite;
    el("finishSetup").onclick=()=>navigate("home",true);
    el("familyDone").addEventListener("click",()=>{
        if(panel.dataset.inviting)navigate("home",true);
    });
    function setupMode(join){
        show("familyCreateForm",!join);
        show("familyJoinForm",join);
        el("startFamily").setAttribute("aria-pressed",String(!join));
        el("joinFamily").setAttribute("aria-pressed",String(join));
    }
    el("startFamily").onclick=()=>setupMode(false);
    el("joinFamily").onclick=()=>setupMode(true);
    el("familyBack").onclick=()=>navigate("home",true);
    panel.addEventListener("cancel",e=>{
        if(!direct()&&!el("familyBack").hidden){e.preventDefault();navigate("home",true);}
    });
    const counts=new MutationObserver(hub);
    for(const id of ["familyInboxCount","familyReviews","familyListSelect"])counts.observe(el(id),{childList:true,subtree:true,characterData:true});
    navigate("home");
    open.onclick=()=>{directView(false);navigate("home");if(!panel.showModal){status("Familienbereich benötigt einen aktuellen Browser.");return;}panel.showModal();panel.scrollTop=0;view();startPolling();checkGoogle();if(api.getSession()){if(busy)return;if(!navigator.onLine&&selected&&shopping.selection())shopping.offlineStatus();else if(shopping.active())automaticRefresh(true);else run(()=>refresh());}};
    // The shortcut returns to notification preferences on close.
    el("settingsFamily").onclick=open.onclick;
    el("familyClose").onclick=()=>panel.close();
    panel.addEventListener("close",()=>{if(panel.open)return;invites.receive(null);directView(false);navigate("home");afterLogin=false;if(!shopping.active())stopPolling();clearInvite();el("familyRemember").checked=false;el("familyJoinCode").value="";status("");});
    el("familyLogout").onclick=()=>run(async()=>{remember();clearInvite();let pushOK=true;try{const result=await push.disable();pushOK=result.local&&result.server;}catch{pushOK=false;}try{await api.signOut();status(pushOK?"Abgemeldet.":"Abgemeldet; Push-Abmeldung nicht vollständig bestätigt. Bitte Browser-Berechtigung entfernen.");}catch{status("Lokal abgemeldet; Server-Abmeldung konnte nicht bestätigt werden.");}finally{view();checkGoogle();}});
    el("familyRefresh").onclick=()=>run(()=>{if(!navigator.onLine&&shopping.selection()){shopping.offlineStatus();return;}return refresh();});
    form("familyCreateForm",async()=>{const name=el("familyName").value.trim();if(!name)throw Error("Bitte einen Namen für die Familie eingeben.");const id=await api.createHousehold(name);el("familyName").value="";await refresh(id);navigate("lists",true);if(el("familyListName").getClientRects().length)el("familyListName").focus();status("Familie erstellt.");});
    form("familyJoinForm",async()=>{
        const token=el("familyJoinCode").value.trim();
        el("familyJoinCode").value="";
        invites.receive(/^[0-9a-f]{64}$/.test(token)?token:"");
        panel.scrollTop=0;view();await invites.preview();
    });
    el("familyHouseholds").onchange=()=>{const chosen=el("familyHouseholds").value;el("familyHouseholds").value=selected;run(async()=>{navigate("home");selected=chosen;el("familyHouseholds").value=selected;await refreshMembers();});};
    el("familyInvite").onclick=()=>run(async()=>{
        const key=choice.value,name=presetByKey(key)[0];
        const home=selected,[row]=await api.createInvitation(home,key);
        if(panel.open&&home===selected&&api.getSession())invites.offer(row,name,key);
    });
    el("familyRevoke").onclick=()=>run(async()=>{const invitation=invites.outgoing();if(!invitation||!await askConfirm("Diese Einladung widerrufen? Link und QR-Code werden ungültig.")||invitation!==invites.outgoing())return;await api.revokeInvitation(selected,invitation.invitation_id);clearInvite();if(panel.dataset.inviting)navigate("home",true);status("Einladung widerrufen.");});
    el("familyLeave").onclick=()=>run(async()=>{if(!await askConfirm("Diese Familie verlassen?"))return;await api.removeMember(selected,api.getSession().userId);await refresh("");status("Familie verlassen.");});
    view();
    const saved=savedSelection();
    const finishGoogle=api.googleReturn(invites.receive);
    if(finishGoogle){
        panel.showModal();startPolling();
        run(async()=>{
            try{afterLogin=await finishGoogle();await signedIn();}
            finally{checkGoogle();}
        });
    }else if(!location.hash.startsWith("#einladung=")&&saved)run(()=>restoreSelection(saved),{automatic:true});
    checkFragment();backgroundCount();
    return {
        ...shopping,
        leave(){remember();shopping.leave();},
        async options(root,close){
            if(!api.getSession())return;
            const group=document.createElement("div");
            group.className="shared-options";
            root.append(group);
            if(!shopping.ready()){
                group.textContent="Familienlisten werden geladen …";
                if(navigator.onLine)await run(()=>refresh());
            }else if(!shopping.active()&&navigator.onLine){
                let verified=false;
                group.textContent="Freigaben werden geprüft …";
                await run(async()=>{await sameRights();verified=true;},{automatic:true});
                if(!verified){group.textContent="Freigaben konnten nicht geprüft werden. Bitte erneut öffnen.";return;}
            }
            if(!group.isConnected||!api.getSession())return;
            group.replaceChildren();
            if(!shopping.ready()){
                group.textContent="Familienlisten nicht verfügbar. Öffne „Familie“ zum Prüfen.";
                return;
            }
            if(!shopping.canRead()){group.remove();return;}
            shopping.options(group,close);
        }
    };
}
