// Central actionable inbox for administrators of the selected household.
// RLS and the existing decision RPC remain the authority for access and writes.
export function bindFamilyInbox({api,run,confirm,place,memberName,targets,categories,afterDecision}){
    const el=id=>document.getElementById(id);
    const root=el("familyInboxRows"),panel=el("familyInbox");
    let household="",user="",mode="open",data={open:[],deferred:[]},signature="",generation=0,stale=true;
    const titles={open:"Offen",deferred:"Verschoben"};
    const decisions=[["approved","Genehmigen"],["deferred","Verschieben"],["rejected","Ablehnen"]];
    function clear(){
        el("hubBadge").hidden=true;
        generation++;household="";user="";mode="open";data={open:[],deferred:[]};signature="";stale=true;
        root.replaceChildren();panel.hidden=true;el("familyInboxCount").textContent="";el("familyInboxState").textContent="";el("familyInboxLimit").hidden=true;
        el("familyInboxOpen").setAttribute("aria-pressed","true");el("familyInboxDeferred").setAttribute("aria-pressed","false");
    }
    function valid(){return household&&user===api.getSession()?.userId;}
    function state(text){
        stale=true;el("familyInboxState").textContent=text;
        for(const b of root.querySelectorAll("button"))b.disabled=true;
        signature="";
    }
    function render(){
        const count=rows=>rows.length>100?"100+":String(rows.length);
        const badge=el("hubBadge");
        badge.hidden=!data.open.length;
        badge.textContent=count(data.open);
        const summary=count(data.open)+" offen · "+count(data.deferred)+" verschoben";
        el("hubCount").textContent=data.open.length ? summary :
            "Keine offenen Anfragen"+(data.deferred.length?" · "+count(data.deferred)+" verschoben":"");
        if(el("familyInboxCount").textContent!==summary)el("familyInboxCount").textContent=summary;
        el("familyInboxOpen").textContent="Offen ("+count(data.open)+")";
        el("familyInboxDeferred").textContent="Verschoben ("+count(data.deferred)+")";
        el("familyInboxOpen").setAttribute("aria-pressed",String(mode==="open"));
        el("familyInboxDeferred").setAttribute("aria-pressed",String(mode==="deferred"));
        el("familyInboxLimit").hidden=data[mode].length<=100;
        const next=JSON.stringify([mode,stale,data[mode],targets()]);if(next===signature)return;
        signature=next;root.replaceChildren();
        const rows=data[mode].slice(0,100);
        if(!rows.length){const p=document.createElement("p");p.textContent="Keine "+(mode==="open"?"offenen":"verschobenen")+" Anfragen.";root.append(p);}
        for(const row of rows){
            const card=document.createElement("article");card.className="family-inbox-card";
            if(/^#[0-9a-f]{6}$/i.test(row.category_color))card.style.borderInlineStart="6px solid "+row.category_color;
            const name=document.createElement("strong");name.textContent=String(row.quantity)+" "+(row.unit?row.unit+" ":"")+row.name;
            const meta=document.createElement("small");meta.textContent=(row.list_id?(row.family_lists?.name||"Gemeinsame Liste"):"Anfrage ohne Zielliste")+" · "+(row.category?row.category+" · ":"");
            const author=document.createElement("span");
            if(row.requested_by&&row.requested_by!==user)author.dataset.author=row.requested_by;
            author.textContent=row.requested_by===user?"Deine Anfrage":memberName(row.requested_by);
            meta.append(author);
            const status=document.createElement("span");status.className="family-request-state";status.textContent=titles[row.status]||"Unbekannt";
            const destination=document.createElement("select"),category=document.createElement("select");
            destination.setAttribute("aria-label","Zielliste für "+row.name);
            category.setAttribute("aria-label","Kategorie für "+row.name);
            if(!row.list_id){
                for(const list of targets())destination.add(new Option(list.name,list.id));
                destination.onchange=()=>{
                    category.replaceChildren();
                    for(const [title,hex,icon] of categories(destination.value))category.add(new Option(icon+" "+title,title));
                    category.value="Sonstiges";
                };
                destination.onchange();
            }
            const actions=document.createElement("div");actions.className="family-request-actions";
            for(const [decision,label] of decisions){
                if(row.status===decision)continue;
                const button=document.createElement("button");button.type="button";button.textContent=label;button.disabled=stale||(!row.list_id&&decision==="approved"&&!destination.value);
                button.onclick=()=>run(async()=>{
                    if(!valid()||stale||!navigator.onLine)throw Error("Anfragezentrum bitte zuerst online aktualisieren.");
                    const h=household,g=generation;
                    const route=decision==="approved"&&!row.list_id;
                    const detail=route?" → "+destination.selectedOptions[0].textContent+" · "+category.value:"";
                    if(!await confirm(label+" – "+name.textContent+detail+"?"))return;
                    if(g!==generation||!valid())return;
                    try{
                        if(decision==="approved"){
                            const data=route?{category:category.value,category_color:categories(destination.value).find(([key])=>key===category.value)[1]}:{};
                            if(!await place(h,route?destination.value:row.list_id,row.id,route?"route":"approve",data))return;
                        }else await api.decideRequest(h,row.id,decision);
                    }
                    catch(error){state("Entscheidung nicht bestätigt. Bitte aktualisieren.");throw error;}
                    state("Entscheidung gespeichert – Ansicht wird aktualisiert.");
                    await afterDecision();
                });
                actions.append(button);
            }
            card.append(name,meta,status);
            if(row.note){const note=document.createElement("p");note.textContent=row.note;card.append(note);}
            if(!row.list_id){
                if(destination.value)card.append("Zielliste",destination,"Kategorie",category);
                else card.append("Bitte zuerst eine gemeinsame Liste erstellen.");
            }
            card.append(actions);root.append(card);
        }
    }
    async function refresh(){
        if(!valid())return;
        if(!navigator.onLine){state("Offline – zuletzt geladener Stand.");return;}
        const g=generation,h=household;
        try{
            const [open,deferred]=await Promise.all([api.inbox(h,"open"),api.inbox(h,"deferred")]);
            if(g!==generation||!valid())return;
            if(!Array.isArray(open)||!Array.isArray(deferred))throw Error("Anfragezentrum konnte nicht geladen werden.");
            data={open,deferred};stale=false;el("familyInboxState").textContent="";render();
        }catch(error){if(g===generation&&valid())state("Abgleich nicht möglich – bitte aktualisieren.");throw error;}
    }
    async function load(h,role){
        clear();if(role!=="admin"||!api.getSession())return;
        household=h;user=api.getSession().userId;panel.hidden=false;state("Anfragen werden geladen.");await refresh();
    }
    el("familyInboxOpen").onclick=()=>{mode="open";render();};
    el("familyInboxDeferred").onclick=()=>{mode="deferred";render();};
    return {clear,load,refresh,state};
}
