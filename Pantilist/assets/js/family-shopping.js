// Family 03b: separate cloud lists and a scoped durable mutation outbox.
import {createFamilyOutbox} from "./family-outbox.js";
import {bindFamilyInbox} from "./family-inbox.js";
export function bindFamilyShopping({api,run,confirm}){
    const el=id=>document.getElementById(id);
    const show=(id,visible)=>el(id).hidden=!visible;
    const message=text=>el("familyShoppingStatus").textContent=text;
    const pending=new Map(); // request retry IDs remain memory-only.
    const outbox=createFamilyOutbox({get length(){return localStorage.length;},key:i=>localStorage.key(i),getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v),removeItem:k=>localStorage.removeItem(k)});
    let lastItems=[];
    function queued(){const user=api.getSession()?.userId;return user&&household&&list?outbox.entries(user,household,list):[];}
    function pendingNotice(){const user=api.getSession()?.userId;const n=user?outbox.countUser(user):0;el("familyOutboxStatus").textContent=n?n+" gespeicherte Änderung(en) warten auf Abgleich. Nur nach Anmeldung mit demselben Konto; öffne die betreffende Liste.":"";}
    function rerender(){renderItems(lastItems);itemSnapshot=null;pendingNotice();}
    function offlineStatus(){syncStatus("Offline – zuletzt geladener Stand. Abhaken wird lokal vorgemerkt.");inbox.state("Offline – zuletzt geladener Stand.");}
    let household="",list="",role="",lists=[],listLimit=false,requestSnapshot=null,itemSnapshot=null,listSnapshot=null;
    const syncStatus=text=>{const target=el("familySyncState");if(target.textContent!==text)target.textContent=text;};
    const statusNames={open:"Offen",deferred:"Verschoben",approved:"Genehmigt",rejected:"Abgelehnt"};
    const decisions=[["approved","Genehmigen"],["deferred","Verschieben"],["rejected","Ablehnen"]];
    const inbox=bindFamilyInbox({api,run,confirm,afterDecision:async()=>{await inbox.refresh();await refreshRows();message("Entscheidung gespeichert.");}});
    function clearRows(){
        el("familyRequests").replaceChildren();el("familyListItems").replaceChildren();
        requestSnapshot=null;itemSnapshot=null;lastItems=[];el("familyItemsProgress").textContent="";
        show("familyShoppingLimit",false);show("familyShoppingContent",false);
    }
    function clear(resetSession=false){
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
        if(!rows.length)empty(root,"Noch keine genehmigten Artikel.");
        for(const row of visible.slice().sort((a,b)=>Number(a.completed)-Number(b.completed))){
            const p=document.createElement("label");p.className="family-approved-item";
            if(row.completed)p.classList.add("family-item-completed");
            const check=document.createElement("input");check.type="checkbox";check.checked=!!row.completed;
            const name=document.createElement("span");name.textContent=label(row)+(row.waiting?" · wartet auf Abgleich":"");
            check.disabled=row.waiting;
            check.onchange=()=>{
                const desired=check.checked;check.checked=!!row.completed;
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
            p.append(check,name);root.append(p);
        }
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
        if(old!==list){el("familyRequestForm").reset();clearRows();}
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
    el("familyListSelect").onchange=()=>{
        const chosen=el("familyListSelect").value;el("familyListSelect").value=list;
        run(async()=>{list=chosen;el("familyListSelect").value=list;el("familyRequestForm").reset();clearRows();message("");if(queued().length)await flush();await refreshRows();});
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
    return {clear,load,sync,syncStatus,offlineStatus,selection:()=>list};
}
