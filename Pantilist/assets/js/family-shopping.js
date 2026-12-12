// Family 03b: separate cloud lists and a scoped durable mutation outbox.
import {createFamilyOutbox} from "./family-outbox.js";
import {bindFamilyInbox} from "./family-inbox.js";
export function bindFamilyShopping({api,run,confirm,onActive}){
    const el=id=>document.getElementById(id);
    const show=(id,visible)=>el(id).hidden=!visible;
    let active=false;
    const feedback=text=>{
        if(el("sharedComposer").open)el("sharedError").textContent=text;
        else if(active)el("sharedFeedback").textContent=text;
    };
    const message=text=>{el("familyShoppingStatus").textContent=text;feedback(text);};
    const pending=new Map(); // request retry IDs remain memory-only.
    const outbox=createFamilyOutbox({get length(){return localStorage.length;},key:i=>localStorage.key(i),getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v),removeItem:k=>localStorage.removeItem(k)});
    let lastItems=[];
    function queued(){const user=api.getSession()?.userId;return user&&household&&list?outbox.entries(user,household,list):[];}
    function pendingNotice(){const user=api.getSession()?.userId;const n=user?outbox.countUser(user):0;el("familyOutboxStatus").textContent=n?n+" gespeicherte Änderung(en) warten auf Abgleich. Nur nach Anmeldung mit demselben Konto; öffne die betreffende Liste.":"";}
    function rerender(){renderItems(lastItems);itemSnapshot=null;pendingNotice();}
    function offlineStatus(){syncStatus("Offline – zuletzt geladener Stand. Abhaken wird lokal vorgemerkt.");inbox.state("Offline – zuletzt geladener Stand.");}
    let household="",list="",role="",lists=[],listLimit=false,requestSnapshot=null,itemSnapshot=null,listSnapshot=null;
    const syncStatus=text=>{if(active)el("sharedSync").textContent=text;const target=el("familySyncState");if(target.textContent!==text)target.textContent=text;};
    const statusNames={open:"Offen",deferred:"Verschoben",approved:"Genehmigt",rejected:"Abgelehnt"};
    const decisions=[["approved","Genehmigen"],["deferred","Verschieben"],["rejected","Ablehnen"]];
    const inbox=bindFamilyInbox({api,run,confirm,afterDecision:async()=>{await inbox.refresh();await refreshRows();message("Entscheidung gespeichert.");}});
    function leave(switching=false){
        if(active&&!switching)el("listPickerOptions").querySelector(".shared-options")?.remove();
        if(active&&!switching){
            el("listPicker").hidden=true;
            el("listSelect").setAttribute("aria-expanded","false");
        }
        if(!active)return;
        active=false;
        onActive(false);
        el("sharedComposer").close();
        el("sharedForm").reset();
        el("sharedItems").replaceChildren();
        for(const id of ["sharedHome","sharedCount","sharedFeedback","sharedSync","sharedTarget","sharedError"])el(id).textContent="";
        delete el("activeListName").dataset.shared;
        el("activeListName").textContent=el("managedListName").textContent;
        show("sharedView",false);
        for(const id of ["shoppingList","listManagement","addListBtn"])show(id,true);
        el("openAddItem").setAttribute("aria-label","Artikeleingabe öffnen");
        el("searchInput").value="";
        el("searchInput").dispatchEvent(new Event("input"));
    }
    function filter(){
        const query=el("searchInput").value.trim().toLocaleLowerCase("de-DE");
        for(const row of el("sharedItems").children)row.hidden=!!query&&!row.textContent.toLocaleLowerCase("de-DE").includes(query);
    }
    function heading(){
        const name=lists.find(x=>x.id===list)?.name;
        el("activeListName").textContent=name;
        el("activeListName").dataset.shared="true";
        el("sharedHome").textContent=el("familyCurrent").textContent+" · "+(role==="admin"?"Admin":"Mitglied");
    }
    function enter(){
        active=true;
        el("searchInput").value="";
        for(const id of ["shoppingList","listManagement","addListBtn"])show(id,false);
        show("sharedView",true);
        heading();
        el("openAddItem").setAttribute("aria-label",role==="admin"?"Familienartikel hinzufügen":"Einkaufswunsch einreichen");
        el("sharedSync").textContent=el("familySyncState").textContent;
        el("sharedFeedback").textContent="";
        renderItems(lastItems);
        onActive(true);
    }
    function options(group,close){
        const h=household;
        const title=document.createElement("strong");
        title.textContent="Gemeinsam · "+el("familyCurrent").textContent;
        group.append(title);
        if(!lists.length)empty(group,"Noch keine gemeinsame Liste.");
        for(const row of lists){
            const b=document.createElement("button");
            b.type="button";b.textContent=row.name;
            if(active&&row.id===list)b.setAttribute("aria-current","true");
            b.onclick=async()=>{
                if(h!==household||!api.getSession()||!lists.some(x=>x.id===row.id))return;
                if(row.id===list&&!el("familyShoppingContent").hidden){enter();close();return;}
                if(!navigator.onLine){title.textContent="Zum Laden dieser Liste bitte online gehen.";return;}
                title.textContent="Liste wird geladen …";
                const picker=el("listPicker");
                await run(async()=>{
                    if(active){
                        leave(true);
                        group.querySelector("[aria-current]")?.removeAttribute("aria-current");
                    }
                    await selectList(row.id);
                    if(group.isConnected&&!picker.hidden&&h===household&&list===row.id&&api.getSession()&&itemSnapshot!==null){
                        enter();close();
                    }
                });
                if(!picker.hidden)title.textContent="Bitte erneut versuchen.";
            };
            group.append(b);
        }
    }
    function clearRows(){
        el("familyRequests").replaceChildren();el("familyListItems").replaceChildren();
        requestSnapshot=null;itemSnapshot=null;lastItems=[];el("familyItemsProgress").textContent="";
        show("familyShoppingLimit",false);show("familyShoppingContent",false);
    }
    function clear(resetSession=false){
        if(resetSession)el("listPickerOptions").querySelector(".shared-options")?.remove();
        leave();
        household="";list="";role="";lists=[];listLimit=false;listSnapshot=null;syncStatus("");
        show("familyShopping",false);show("familyListCreateForm",false);show("familyShoppingEmpty",false);
        el("familyListSelect").replaceChildren();el("familyListCreateForm").reset();el("familyRequestForm").reset();
        clearRows();inbox.clear();message("");el("familyOutboxStatus").textContent="";if(resetSession)pending.clear();
    }
    function label(row){
        return String(row.quantity)+" "+(row.unit?row.unit+" ":"")+row.name;
    }
    function empty(parent,text){const p=document.createElement("p");p.textContent=text;parent.append(p);}
    function renderRequests(rows){
        const root=el("familyRequests");root.replaceChildren();
        if(!rows.length)empty(root,"Noch keine Anfragen.");
        for(const row of rows.slice(0,100)){
            const card=document.createElement("article");card.className="family-request-card";
            const name=document.createElement("strong");name.textContent=label(row);
            const state=document.createElement("span");state.className="family-request-state";state.textContent=statusNames[row.status]||"Unbekannt";
            const who=document.createElement("small");who.textContent=row.requested_by===api.getSession()?.userId?"Deine Anfrage":row.requested_by?"Mitglied "+String(row.requested_by).slice(0,8):"Ehemaliges Mitglied";
            card.append(name,state,who);
            if(role==="admin"&&(row.status==="open"||row.status==="deferred")){
                const actions=document.createElement("div");actions.className="family-request-actions";
                for(const [decision,title] of decisions){
                    if(row.status===decision)continue;
                    const b=document.createElement("button");b.type="button";b.textContent=title;
                    b.onclick=()=>run(async()=>{
                        if(!navigator.onLine)throw Error("Entscheidungen benötigen eine Internetverbindung.");
                        if(!await confirm(title+" – "+label(row)+"?"))return;
                        await api.decideRequest(household,row.id,decision);
                        message("Anfrage "+statusNames[decision].toLowerCase()+".");
                        await inbox.refresh();await refreshRows();
                    });
                    actions.append(b);
                }
                card.append(actions);
            }
            root.append(card);
        }
    }
    function renderItems(rows){
        const root=el("familyListItems");root.replaceChildren();
        const ops=new Map(queued().map(x=>[x.item,x]));
        const visible=rows.slice(0,100).map(row=>({...row,waiting:ops.has(row.id),completed:ops.get(row.id)?.completed??row.completed}));
        el("familyItemsProgress").textContent=visible.filter(x=>x.completed).length+" von "+visible.length+" angezeigten Artikeln erledigt"+(ops.size?" · "+ops.size+" ausstehend":"");
        if(active){
            el("sharedItems").replaceChildren();
            const done=visible.filter(x=>x.completed).length;
            el("sharedCount").textContent=done+" von "+visible.length+" erledigt"+(rows.length>100?" · erste 100 Artikel":"");
            el("sharedProgress").max=visible.length||1;
            el("sharedProgress").value=done;
            if(!visible.length)empty(el("sharedItems"),role==="admin"?"Noch keine Artikel. Tippe auf „Artikel“, um loszulegen.":"Noch keine Artikel. Über „Artikel“ kannst du dir etwas wünschen.");
        }
        if(!rows.length)empty(root,"Noch keine genehmigten Artikel.");
        for(const row of visible.slice().sort((a,b)=>Number(a.completed)-Number(b.completed))){
            const p=document.createElement("label");p.className="family-approved-item";
            if(row.completed)p.classList.add("family-item-completed");
            const check=document.createElement("input");check.type="checkbox";check.checked=!!row.completed;
            const name=document.createElement("span");name.textContent=label(row)+(row.waiting?" · wartet auf Abgleich":"");
            check.disabled=row.waiting;
            const change=event=>{
                const desired=event.target.checked;event.target.checked=!!row.completed;
                run(async()=>{
                    const user=api.getSession()?.userId;
                    if(!user||!household||!list)return;
                    const op={v:1,user,household,list,item:row.id,operation:crypto.randomUUID(),completed:desired,version:row.version};
                    try{outbox.put(op);}catch(error){message("Änderung nicht gespeichert. Offline-Speicher prüfen.");throw error;}
                    message("Änderung auf diesem Gerät gespeichert.");rerender();
                    if(!navigator.onLine){offlineStatus();return;}
                    try{await flush();await refreshRows();}
                    catch(error){syncStatus("Abgleich nicht möglich – vorgemerkte Änderungen bleiben gespeichert.");throw error;}
                });
            };
            check.onchange=change;
            p.append(check,name);root.append(p);
            if(active){
                const line=document.createElement("div");
                const toggle=document.createElement("input");
                toggle.type="checkbox";toggle.checked=check.checked;toggle.disabled=check.disabled;
                toggle.setAttribute("aria-label",label(row));
                toggle.onchange=change;
                const text=document.createElement("span");
                text.textContent=row.name+(row.waiting?" · Abgleich ausstehend":"");
                const amount=document.createElement("small");
                amount.textContent=String(row.quantity).replace(".",",")+" "+(row.unit||"");
                line.append(toggle,text,amount);
                el("sharedItems").append(line);
            }
        }
        if(active)filter();
        if(active&&!navigator.onLine)offlineStatus();
    }
    async function flush(){
        if(!navigator.onLine||!api.getSession())return;
        let conflict=false;
        for(const op of queued()){
            if(api.getSession()?.userId!==op.user||household!==op.household||list!==op.list)return;
            try{
                await api.setItemCompleted(op.household,op.list,op.item,op.completed,op.version);
                outbox.remove(op);
            }catch(error){
                if(error.code==="conflict"||error.code==="forbidden"){
                    // Explicit terminal rejection: do not overwrite newer state or retry without permission.
                    outbox.remove(op);conflict=true;
                }else{pendingNotice();throw error;}
            }
        }
        pendingNotice();
        if(conflict)message("Artikel wurde auf einem anderen Gerät geändert oder Zugriff entzogen. Serverstand hat Vorrang; bitte prüfen.");
        else message("Gespeicherte Änderungen abgeglichen.");
    }
    async function refreshRows(){
        if(!list){clearRows();return;}
        const h=household,l=list,u=api.getSession()?.userId;
        const [requests,items]=await Promise.all([api.requests(h,l),api.items(h,l)]);
        if(!u||api.getSession()?.userId!==u||household!==h||list!==l)return;
        if(!Array.isArray(requests)||!Array.isArray(items))throw Error("Gemeinsame Liste konnte nicht geladen werden.");
        const rs=JSON.stringify(requests),is=JSON.stringify(items);
        if(rs!==requestSnapshot){renderRequests(requests);requestSnapshot=rs;}
        lastItems=items;
        if(is!==itemSnapshot){renderItems(items);itemSnapshot=is;}
        pendingNotice();
        el("familyRequestsHint").textContent=role==="admin"?"Alle sichtbaren Anfragen dieser Liste.":"Deine Anfragen an den Haushalt.";
        show("familyShoppingLimit",listLimit||requests.length>100||items.length>100);
        show("familyShoppingContent",true);syncStatus("Mit Server abgeglichen · automatisch alle 30 Sekunden, solange geöffnet.");
    }
    async function syncLists(preferred=list){
        const h=household,u=api.getSession()?.userId;
        const rows=await api.lists(h);
        if(!u||api.getSession()?.userId!==u||household!==h)return;
        if(!Array.isArray(rows))throw Error("Gemeinsame Listen konnten nicht geladen werden.");
        const old=list,nextSnapshot=JSON.stringify(rows);
        listLimit=rows.length>100;lists=rows.slice(0,100);
        if(nextSnapshot!==listSnapshot){
            el("familyListSelect").replaceChildren();
            for(const row of lists){const o=document.createElement("option");o.value=row.id;o.textContent=row.name;el("familyListSelect").append(o);}
            listSnapshot=nextSnapshot;
        }
        list=lists.some(row=>row.id===preferred)?preferred:(lists[0]?.id||"");el("familyListSelect").value=list;
        if(old!==list){leave();el("familyRequestForm").reset();clearRows();}
        if(active)heading();
        show("familyListCreateForm",role==="admin");show("familyShoppingEmpty",!list);
        if(list){if(queued().length)await flush();await refreshRows();}else{pendingNotice();syncStatus("Mit Server abgeglichen · noch keine gemeinsame Liste.");}
    }
    async function load(h,ownRole,preferred=""){
        clear();household=h;role=ownRole;show("familyShopping",true);await syncLists(preferred);await inbox.load(h,ownRole);
    }
    async function sync(){if(household&&api.getSession()){await inbox.refresh();await syncLists();}}

    el("familyListCreateForm").onsubmit=e=>{e.preventDefault();run(async()=>{
        if(role!=="admin"||!household)return;
        if(!navigator.onLine)throw Error("Neue Listen benötigen eine Internetverbindung.");
        const name=el("familyListName").value.trim();if(!name)throw Error("Bitte einen Listennamen eingeben.");
        const newId=await api.createList(household,name);
        await load(household,role,newId);message("Gemeinsame Liste erstellt.");
    });};
    async function selectList(chosen){
        list=chosen;el("familyListSelect").value=list;
        el("familyRequestForm").reset();clearRows();message("");
        if(queued().length)await flush();
        await refreshRows();
    }
    el("familyListSelect").onchange=()=>{
        const chosen=el("familyListSelect").value;el("familyListSelect").value=list;
        run(async()=>{leave();await selectList(chosen);});
    };
    const composer=el("sharedComposer");
    function compose(){
        if(!active||!api.getSession())return;
        const admin=role==="admin";
        el("sharedTitle").textContent=admin?"Artikel hinzufügen":"Einkaufswunsch";
        el("sharedTarget").textContent=el("familyCurrent").textContent+" · "+el("activeListName").textContent;
        el("sharedSend").textContent=admin?"Hinzufügen":"Anfragen";
        el("sharedError").textContent="";
        composer.showModal();el("sharedName").focus();
    }
    el("sharedCancel").onclick=()=>composer.close();
    el("sharedForm").onsubmit=event=>{
        event.preventDefault();
        if(!active||!composer.open)return;
        run(async()=>{
            const user=api.getSession()?.userId;
            const name=el("sharedName").value.trim(),quantity=el("sharedQuantity").valueAsNumber,unit=el("sharedUnit").value.trim();
            if(!user||!household||!list||!name||!Number.isFinite(quantity))throw Error("Bitte Artikel und Menge eingeben.");
            if(!navigator.onLine)throw Error("Zum Senden bitte online gehen.");
            const direct=role==="admin";
            const key=JSON.stringify([user,household,list,name,quantity,unit,direct]);
            if(!pending.has(key)){
                if(pending.size>=100)throw Error("Bitte offene Übertragungen prüfen.");
                pending.set(key,crypto.randomUUID());
            }
            const send=direct?api.addItem:api.submitRequest;
            el("sharedSend").disabled=true;
            try{
                await send(household,list,pending.get(key),name,quantity,unit);
            }finally{el("sharedSend").disabled=false;}
            pending.delete(key);
            el("sharedForm").reset();composer.close();
            feedback(direct?"Artikel hinzugefügt.":"Wunsch gesendet. Nach der Freigabe erscheint er hier.");
            try{await refreshRows();await inbox.refresh();}
            catch{syncStatus("Gespeichert. Ansicht konnte noch nicht aktualisiert werden.");}
        });
    };
    el("familyRequestForm").onsubmit=e=>{e.preventDefault();run(async()=>{
        const user=api.getSession(),name=el("familyRequestName").value.trim(),quantity=el("familyRequestQuantity").valueAsNumber,unit=el("familyRequestUnit").value.trim();
        if(!user||!household||!list||!name||!Number.isFinite(quantity)||quantity<0.001||quantity>999999)throw Error("Bitte Artikel und gültige Menge eingeben.");
        if(!navigator.onLine)throw Error("Neue Einkaufsanfragen benötigen eine Internetverbindung.");
        const fingerprint=JSON.stringify([user.userId,household,list,name,quantity,unit]);
        if(!pending.has(fingerprint)){
            if(pending.size>=100)throw Error("Zu viele ungeklärte Anfragen. Bitte erneut anmelden und Anfrageliste prüfen.");
            pending.set(fingerprint,crypto.randomUUID());
        }
        const id=pending.get(fingerprint);
        message("");
        try{await api.submitRequest(household,list,id,name,quantity,unit);}
        catch(error){message("Versand nicht bestätigt. Mit unveränderten Angaben erneut versuchen.");throw error;}
        pending.delete(fingerprint);el("familyRequestForm").reset();message("Einkaufsanfrage gesendet.");
        await inbox.refresh();await refreshRows();
    });};
    window.addEventListener("storage",event=>{if(event.key?.startsWith("pantilist_family_outbox_v1:")&&household&&list&&api.getSession()){try{rerender();}catch{message("Offline-Speicher konnte nicht gelesen werden.");}}});
    return {active:()=>active,ready:()=>!!household&&listSnapshot!==null,options,leave,compose,feedback,filter,clear,load,sync,syncStatus,offlineStatus,selection:()=>list};
}
