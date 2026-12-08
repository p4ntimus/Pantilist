// Family 02: only explicit cloud lists; never accesses local shopping storage.
export function bindFamilyShopping({api,run,confirm}){
    const el=id=>document.getElementById(id);
    const show=(id,visible)=>el(id).hidden=!visible;
    const message=text=>el("familyShoppingStatus").textContent=text;
    const pending=new Map(); // retry IDs are scoped to user and exact payload; memory only.
    let household="",list="",role="",lists=[],listLimit=false,requestSnapshot=null,itemSnapshot=null,listSnapshot=null;
    const syncStatus=text=>{const target=el("familySyncState");if(target.textContent!==text)target.textContent=text;};
    const statusNames={open:"Offen",deferred:"Verschoben",approved:"Genehmigt",rejected:"Abgelehnt"};
    const decisions=[["approved","Genehmigen"],["deferred","Verschieben"],["rejected","Ablehnen"]];
    function clearRows(){
        el("familyRequests").replaceChildren();el("familyListItems").replaceChildren();
        requestSnapshot=null;itemSnapshot=null;el("familyItemsProgress").textContent="";
        show("familyShoppingLimit",false);show("familyShoppingContent",false);
    }
    function clear(resetSession=false){
        household="";list="";role="";lists=[];listLimit=false;listSnapshot=null;syncStatus("");
        show("familyShopping",false);show("familyListCreateForm",false);show("familyShoppingEmpty",false);
        el("familyListSelect").replaceChildren();el("familyListCreateForm").reset();el("familyRequestForm").reset();
        clearRows();message("");if(resetSession)pending.clear();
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
                        if(!await confirm(title+" – "+label(row)+"?"))return;
                        await api.decideRequest(household,row.id,decision);
                        message("Anfrage "+statusNames[decision].toLowerCase()+".");
                        await refreshRows();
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
        const visible=rows.slice(0,100);
        el("familyItemsProgress").textContent=visible.filter(x=>x.completed).length+" von "+visible.length+" angezeigten Artikeln erledigt";
        if(!rows.length)empty(root,"Noch keine genehmigten Artikel.");
        for(const row of visible.slice().sort((a,b)=>Number(a.completed)-Number(b.completed))){
            const p=document.createElement("label");p.className="family-approved-item";
            if(row.completed)p.classList.add("family-item-completed");
            const check=document.createElement("input");check.type="checkbox";check.checked=!!row.completed;
            const name=document.createElement("span");name.textContent=label(row);
            check.onchange=()=>{
                const desired=check.checked;check.checked=!!row.completed;
                run(async()=>{
                    if(!household||!list)return;
                    message("");
                    try{
                        await api.setItemCompleted(household,list,row.id,desired,row.version);
                        await refreshRows();
                        message(desired?"Artikel abgehakt.":"Artikel wieder geöffnet.");
                    }catch(error){
                        try{await refreshRows();}catch{syncStatus("Abgleich nicht möglich – Stand möglicherweise veraltet.");}
                        message(error.code==="conflict"?"Artikel wurde auf einem anderen Gerät geändert. Bitte aktuellen Stand prüfen.":"Änderung nicht bestätigt. Bitte aktuellen Stand prüfen.");
                        throw error;
                    }
                });
            };
            p.append(check,name);root.append(p);
        }
    }
    async function refreshRows(){
        if(!list){clearRows();return;}
        const h=household,l=list,u=api.getSession()?.userId;
        const [requests,items]=await Promise.all([api.requests(h,l),api.items(h,l)]);
        if(!u||api.getSession()?.userId!==u||household!==h||list!==l)return;
        if(!Array.isArray(requests)||!Array.isArray(items))throw Error("Gemeinsame Liste konnte nicht geladen werden.");
        const rs=JSON.stringify(requests),is=JSON.stringify(items);
        if(rs!==requestSnapshot){renderRequests(requests);requestSnapshot=rs;}
        if(is!==itemSnapshot){renderItems(items);itemSnapshot=is;}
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
        if(list)await refreshRows();else syncStatus("Mit Server abgeglichen · noch keine gemeinsame Liste.");
    }
    async function load(h,ownRole,preferred=""){
        clear();household=h;role=ownRole;show("familyShopping",true);await syncLists(preferred);
    }
    async function sync(){if(household&&api.getSession())await syncLists();}

    el("familyListCreateForm").onsubmit=e=>{e.preventDefault();run(async()=>{
        if(role!=="admin"||!household)return;
        const name=el("familyListName").value.trim();if(!name)throw Error("Bitte einen Listennamen eingeben.");
        const newId=await api.createList(household,name);
        await load(household,role,newId);message("Gemeinsame Liste erstellt.");
    });};
    el("familyListSelect").onchange=()=>{
        const chosen=el("familyListSelect").value;el("familyListSelect").value=list;
        run(async()=>{list=chosen;el("familyListSelect").value=list;el("familyRequestForm").reset();clearRows();message("");await refreshRows();});
    };
    el("familyRequestForm").onsubmit=e=>{e.preventDefault();run(async()=>{
        const user=api.getSession(),name=el("familyRequestName").value.trim(),quantity=el("familyRequestQuantity").valueAsNumber,unit=el("familyRequestUnit").value.trim();
        if(!user||!household||!list||!name||!Number.isFinite(quantity)||quantity<0.001||quantity>999999)throw Error("Bitte Artikel und gültige Menge eingeben.");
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
        await refreshRows();
    });};
    return {clear,load,sync,syncStatus,selection:()=>list};
}
