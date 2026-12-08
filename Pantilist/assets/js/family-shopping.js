// Family 02: only explicit cloud lists; never accesses local shopping storage.
export function bindFamilyShopping({api,run,confirm}){
    const el=id=>document.getElementById(id);
    const show=(id,visible)=>el(id).hidden=!visible;
    const message=text=>el("familyShoppingStatus").textContent=text;
    const pending=new Map(); // retry IDs are scoped to user and exact payload; memory only.
    let household="",list="",role="",lists=[],listLimit=false;
    const statusNames={open:"Offen",deferred:"Verschoben",approved:"Genehmigt",rejected:"Abgelehnt"};
    const decisions=[["approved","Genehmigen"],["deferred","Verschieben"],["rejected","Ablehnen"]];
    function clearRows(){
        el("familyRequests").replaceChildren();el("familyListItems").replaceChildren();
        show("familyShoppingLimit",false);show("familyShoppingContent",false);
    }
    function clear(resetSession=false){
        household="";list="";role="";lists=[];listLimit=false;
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
        if(!rows.length)empty(root,"Noch keine genehmigten Artikel.");
        for(const row of rows.slice(0,100)){
            const p=document.createElement("p");p.className="family-approved-item";p.textContent=label(row);root.append(p);
        }
    }
    async function refreshRows(){
        clearRows();if(!list)return;
        const [requests,items]=await Promise.all([api.requests(household,list),api.items(household,list)]);
        if(!Array.isArray(requests)||!Array.isArray(items))throw Error("Gemeinsame Liste konnte nicht geladen werden.");
        renderRequests(requests);renderItems(items);
        el("familyRequestsHint").textContent=role==="admin"?"Alle sichtbaren Anfragen dieser Liste.":"Deine Anfragen an den Haushalt.";
        show("familyShoppingLimit",listLimit||requests.length>100||items.length>100);
        show("familyShoppingContent",true);
    }
    async function load(h,ownRole,preferred=""){
        clear();household=h;role=ownRole;show("familyShopping",true);
        const rows=await api.lists(household);
        if(!Array.isArray(rows))throw Error("Gemeinsame Listen konnten nicht geladen werden.");
        listLimit=rows.length>100;lists=rows.slice(0,100);
        for(const row of lists){const o=document.createElement("option");o.value=row.id;o.textContent=row.name;el("familyListSelect").append(o);}
        list=lists.some(row=>row.id===preferred)?preferred:(lists[0]?.id||"");el("familyListSelect").value=list;
        show("familyListCreateForm",role==="admin");show("familyShoppingEmpty",!list);
        if(list)await refreshRows();
    }
    el("familyListCreateForm").onsubmit=e=>{e.preventDefault();run(async()=>{
        if(role!=="admin"||!household)return;
        const name=el("familyListName").value.trim();if(!name)throw Error("Bitte einen Listennamen eingeben.");
        const newId=await api.createList(household,name);
        await load(household,role,newId);message("Gemeinsame Liste erstellt.");
    });};
    el("familyListSelect").onchange=()=>run(async()=>{
        list=el("familyListSelect").value;el("familyRequestForm").reset();message("");await refreshRows();
    });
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
    return {clear,load,selection:()=>list};
}
