// Family 03b: separate cloud lists and a scoped durable mutation outbox.
import {starterSuggestions} from "./catalog.js";
import {parseArticle,normalizeText,rankSuggestions} from "./history.js";
import {addCategoryGrip} from "./dragdrop.js";
import {categoryInk,pulse,renderShoppingRows,filterShoppingRows,bindCategoryTint} from "./ui.js";
import {createFamilyOutbox} from "./family-outbox.js";
import {bindFamilyInbox} from "./family-inbox.js";
export function bindFamilyShopping({api,run,confirm,onActive,memberName}){
    const el=id=>document.getElementById(id);
    const show=(id,visible)=>el(id).hidden=!visible;
    let active=false,doneOpen=false,permissions=[];
    const can=key=>role==="admin"||permissions.includes(key);
    const syncHint=text=>text.startsWith("Mit Server")?"":text;
    const feedback=text=>{
        if(el("sharedComposer").open)el("sharedError").textContent=text;
        else if(active)el("sharedFeedback").textContent=text;
    };
    const message=text=>{el("familyShoppingStatus").textContent=text;feedback(text);};
    const pending=new Map(); // request retry IDs remain memory-only.
    const outbox=createFamilyOutbox({get length(){return localStorage.length;},key:i=>localStorage.key(i),getItem:k=>localStorage.getItem(k),setItem:(k,v)=>localStorage.setItem(k,v),removeItem:k=>localStorage.removeItem(k)});
    let lastItems=[],catalog=null,inlineCategory=false;
    // Only shared rows contribute additional categories. Private lists never leave the device.
    const defaults=[
        ["Essen","#d9f4d8","🍎"],["Trinken","#dceefc","🥤"],["Drogerie","#f4d9ee","🧴"],
        ["Haushalt","#e1e9fa","🧽"],["Sonstiges","#ffd966","📦"]
    ];
    function listColor(row){
        // Use the shared palette verbatim, even for the original pastel defaults.
        const chosen=catalog?.find(([name])=>name===row.category)?.[1];
        if(validColor(chosen))return chosen;
        if(validColor(row.category_color))return row.category_color;
        return defaults.find(([name])=>name===row.category)?.[1]||"#ffd966";
    }
    const units=["Stück","kg","g","l","ml","Packung","Flasche","Dose","Bund","Kasten","Beutel"];
    const validColor=value=>/^#[0-9a-f]{6}$/i.test(value);
    function articleDetails(prefix){
        const root=el(prefix+"Details"),unit=el(prefix+"Unit");
        for(const value of [...units,"Andere …"])unit.add(new Option(value,value==="Andere …"?"":value));
        const custom=document.createElement("input");
        custom.maxLength=30;custom.placeholder="Eigene Einheit";custom.setAttribute("aria-label","Eigene Einheit");
        unit.onchange=()=>{custom.hidden=!!unit.value;custom.required=!unit.value;};
        const choices=document.createElement("div");
        choices.className="article-choices";choices.setAttribute("role","group");choices.setAttribute("aria-label","Kategorie");
        const category=document.createElement("input");
        category.maxLength=60;category.placeholder="Eigene Kategorie";category.setAttribute("aria-label","Eigene Kategorie");
        const color=document.createElement("input");
        color.type="color";color.setAttribute("aria-label","Farbe für diesen Artikel");
        const caption=document.createElement("strong");caption.textContent="Kategorie";
        const header=document.createElement("div");header.className="article-caption";header.append(caption,color);
        root.append(custom,header,choices,category);
        let selected="";
        function reset(row={}){
            const value=row.unit||"Stück";
            unit.value=units.includes(value)?value:"";
            custom.value=unit.value?"":value;unit.onchange();
            category.value="";
            const palette=new Map((catalog||defaults).map(([name,hex,icon])=>[name,{hex,icon}]));
            color.hidden=!inlineCategory;
            for(const item of catalog?[]:lastItems){
                if(item.category&&validColor(item.category_color)&&!palette.has(item.category))
                    palette.set(item.category,{hex:item.category_color,icon:""});
            }
            if(row.category&&!palette.has(row.category))palette.set(row.category,{hex:row.category_color||"#ffd966",icon:""});
            choices.replaceChildren();
            function choose(name){
                selected=name;
                category.hidden=!!name;category.required=!name;
                color.value=palette.get(name)?.hex||"#ffd966";
                for(const button of choices.children)button.setAttribute("aria-pressed",String(name===button.value));
            }
            for(const [name,{hex,icon}] of (inlineCategory?[...palette,["",{hex:"#e1e9fa",icon:"+"}]]:palette)){
                const b=document.createElement("button");b.type="button";b.value=name;
                b.textContent=(icon?icon+" ":"")+(name||"Eigene");
                b.style.backgroundColor=hex;
                const rgb=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
                b.style.color=rgb[0]*.2126+rgb[1]*.7152+rgb[2]*.0722>.179?"black":"white";
                b.onclick=()=>{choose(name);if(!name)category.focus();};
                choices.append(b);
            }
            choose(row.category||"Sonstiges");
            if(inlineCategory&&validColor(row.category_color))color.value=row.category_color;
        }
        reset();
        return {reset,read(){
            const name=selected||category.value.trim(),amount=unit.value||custom.value.trim();
            if(!name||!amount)throw Error("Bitte Kategorie und Einheit eingeben.");
            return {category:name,color:color.value,unit:amount};
        }};
    }
    const details=articleDetails("shared"),requestDetails=articleDetails("familyRequest");
    let editing=null;
    function queued(){const user=api.getSession()?.userId;return user&&household&&list?outbox.entries(user,household,list):[];}
    function pendingNotice(){const user=api.getSession()?.userId;const n=user?outbox.countUser(user):0;el("familyOutboxStatus").textContent=n?n+" gespeicherte Änderung(en) warten auf Abgleich. Nur nach Anmeldung mit demselben Konto; öffne die betreffende Liste.":"";}
    function rerender(){renderItems(lastItems);itemSnapshot=null;pendingNotice();}
    function offlineStatus(){syncStatus("Offline – zuletzt geladener Stand. Abhaken wird lokal vorgemerkt.");inbox.state("Offline – zuletzt geladener Stand.");}
    let household="",list="",role="",lists=[],listLimit=false,requestSnapshot=null,itemSnapshot=null,listSnapshot=null;
    const syncStatus=text=>{if(active)el("sharedSync").textContent=syncHint(text);const target=el("familySyncState");if(target.textContent!==syncHint(text))target.textContent=syncHint(text);};
    const statusNames={open:"Offen",deferred:"Verschoben",approved:"Genehmigt",rejected:"Abgelehnt"};
    const configFor=id=>lists.find(row=>row.id===id);
    const paletteFor=id=>configFor(id)?.category_config||defaults;
    let selectedCategory="",categorySnapshot="";
    const editor=el("familyCategoryEditor"),notice=el("familyCategoryNotice");
    function editCategory(entry){
        selectedCategory=entry?.[0]||"";
        const reserved=selectedCategory==="Sonstiges";
        el("familyCategoryTitle").value=selectedCategory;
        el("familyCategoryTitle").readOnly=reserved;
        el("familyCategoryIcon").value=entry?.[2]||"";
        bindCategoryTint(el("familyCategoryTint"),entry?.[1]||"#36b82e");
        el("familyCategoryHeading").textContent=entry?"Kategorie bearbeiten":"Neue Kategorie";
        el("familyCategorySave").textContent=entry?"Änderungen speichern":"Kategorie hinzufügen";
        const target=el("familyCategoryDestination");target.replaceChildren();
        if(entry&&!reserved){
            for(const [name] of paletteFor(list))if(name!==selectedCategory)target.add(new Option(name,name));
            target.value="Sonstiges";
        }
        show("familyCategoryTransfer",!!entry&&!reserved);
        show("familyCategoryCancel",!!entry);show("familyCategoryRemove",!!entry&&!reserved);
        for(const b of el("familyCategoryRows").querySelectorAll("[data-title]"))b.setAttribute("aria-pressed",String(b.dataset.title===selectedCategory));
    }
    function renderCategories(){
        const current=configFor(list);
        const snapshot=JSON.stringify([list,current?.category_revision,current?.category_config,role]);
        if(snapshot===categorySnapshot)return;
        const changed=!!categorySnapshot;
        categorySnapshot=snapshot;
        catalog=current?.category_config||null;
        inlineCategory=role==="admin"&&!catalog;
        itemSnapshot=null;
        if(changed&&composer.open){
            composer.close();message("Kategorien aktualisiert. Bitte den Artikel erneut öffnen.");
        }
        requestDetails.reset();
        const root=el("familyCategoryRows");root.replaceChildren();
        const admin=role==="admin"&&!!current;
        show("familyCategories",admin);
        notice.textContent=changed?"Kategorien aktualisiert.":"";
        editCategory();
        if(!admin)return;
        for(const [index,entry] of paletteFor(list).entries()){
            const [name,hex,icon]=entry,line=document.createElement("div");
            line.className="category-line";
            function button(label,title,click){
                const b=document.createElement("button");b.type="button";b.textContent=label;
                b.setAttribute("aria-label",title);b.onclick=click;line.append(b);return b;
            }
            const select=button((icon?icon+" ":"")+name,name+" bearbeiten",()=>{
                editCategory(entry);notice.textContent="";
                editor.scrollIntoView({block:"nearest"});
            });
            select.style.backgroundColor=hex;
            select.style.color=categoryInk(hex);
            select.dataset.title=name;select.setAttribute("aria-pressed","false");
            if(name!=="Sonstiges"){
                addCategoryGrip(line,el("familyPanel"),(from,to)=>changeCategory("move",name,to-from));
                if(index>0)button("↑",name+" nach oben",()=>changeCategory("up",name)).style.gridColumn="3";
                if(index<paletteFor(list).length-2)button("↓",name+" nach unten",()=>changeCategory("down",name)).style.gridColumn="4";
            }
            root.append(line);
        }
    }
    function changeCategory(action,old=selectedCategory,delta=0){
        const h=household,l=list,rev=configFor(l)?.category_revision||0;
        const name=action==="transfer"?el("familyCategoryDestination").value:el("familyCategoryTitle").value.trim(),icon=el("familyCategoryIcon").value.trim(),color=el("familyCategoryTint").value;
        if(!l||role!=="admin")return;
        if(["add","edit"].includes(action)){
            if(!name){notice.textContent="Bitte einen Namen eingeben.";return;}
            if(paletteFor(l).some(([title])=>title!==old&&title.toLowerCase()===name.toLowerCase())){
                notice.textContent="Diese Kategorie gibt es bereits.";return;
            }
        }
        run(async()=>{
            if(action==="transfer"&&!await confirm("„"+old+"“ löschen? Artikel, Anfragen, frühere Käufe und Favoriten wechseln zu „"+name+"“."))return;
            if(h!==household||l!==list)return;
            notice.textContent="Wird gespeichert …";
            try{
                if(action==="move")await api.moveCategory(h,l,rev,old,delta);
                else await api.changeCategory(h,l,rev,action,old,name,color,icon);
            }catch(error){
                if(error.code==="conflict"){
                    await sync();
                    notice.textContent=action==="move"?"Reihenfolge wurde inzwischen geändert. Bitte erneut ziehen.":"Bitte die aktuelle Reihenfolge prüfen. Beim Löschen dürfen keine gleichnamigen Favoriten in der Zielkategorie entstehen.";
                }else notice.textContent="Nicht gespeichert. Bitte Verbindung und Rechte prüfen.";
                return;
            }
            if(h!==household||l!==list)return;
            notice.textContent="Gespeichert. Ansicht wird aktualisiert …";
            await sync();notice.textContent="Gespeichert.";
            if(action==="move"&&h===household&&l===list){
                const moved=[...el("familyCategoryRows").querySelectorAll("[data-title]")].find(b=>b.dataset.title===old);
                moved?.scrollIntoView({block:"nearest"});
            }
        }).then(started=>{
            if(started===false&&h===household&&l===list)notice.textContent="Abgleich läuft. Bitte gleich erneut speichern.";
        });
    }
    editor.onsubmit=e=>{e.preventDefault();changeCategory(selectedCategory?"edit":"add");};
    el("familyCategoryCancel").onclick=()=>{editCategory();notice.textContent="";};
    el("familyCategoryRemove").onclick=()=>changeCategory("transfer");
    const duplicate=el("familyDuplicate");
    function askDuplicate(l,match){
        const amount=n=>Number(n).toLocaleString("de-DE",{maximumFractionDigits:3})+" "+match.unit;
        el("duplicateTitle").textContent=match.name+" steht schon auf der Liste";
        el("duplicateList").textContent=configFor(l).name+" · "+match.category;
        el("duplicateAmount").textContent=amount(match.quantity)+" + "+amount(match.extra)+" = "+amount(match.total);
        const reason=!match.editable?"Zum Zusammenführen brauchst du das Recht „Bearbeiten“.":
            match.total>999999?"Die Gesamtmenge wäre zu groß.":"Soll die Menge des vorhandenen Artikels erhöht werden?";
        show("duplicateMerge",match.editable&&match.total<=999999);
        el("duplicateHint").textContent=reason;
        duplicate.returnValue="cancel";
        return new Promise(resolve=>{
            duplicate.onclose=()=>resolve(duplicate.returnValue);
            duplicate.showModal();
        });
    }
    async function place(h,l,op,mode,row){
        const user=api.getSession()?.userId;
        const valid=()=>user&&user===api.getSession()?.userId&&h===household&&!!configFor(l);
        if(!valid())throw Error("Bitte die Familienliste erneut öffnen.");
        try{
            let result=await api.placeArticle(h,l,op,mode,row);
            if(result?.status==="duplicate"){
                if(!valid())return false;
                const choice=await askDuplicate(l,result);
                if(!valid()||!["merge","separate"].includes(choice))return false;
                result=await api.placeArticle(h,l,op,mode,row,choice,result);
            }
            if(!["saved","merged"].includes(result?.status))throw Error("Speichern nicht bestätigt. Bitte erneut versuchen.");
            return result.status;
        }catch(error){
            if(error.code==="conflict"&&valid()){
                try{await refreshRows();await inbox.refresh();}catch{}
            }
            if(composer.open)el("sharedError").textContent=error.message;
            throw error;
        }
    }
    const inbox=bindFamilyInbox({api,run,confirm,place,memberName,targets:()=>lists,categories:paletteFor,afterDecision:async()=>{await inbox.refresh();await refreshRows();if(el("familyHistory").open)loadHistory(0);message("Entscheidung gespeichert.");}});
    function leave(switching=false){
        if(active&&!switching)el("listPickerOptions").querySelector(".shared-options")?.remove();
        if(active&&!switching){
            el("listPicker").hidden=true;
            el("listSelect").setAttribute("aria-expanded","false");
        }
        if(!active)return;
        show("openAddItem",true);
        active=false;doneOpen=false;show("sharedIcon",false);
        el("listSelect").setAttribute("aria-labelledby","activeListName listSelectLabel");
        onActive(false);
        el("sharedComposer").close();
        el("sharedForm").reset();editing=null;details.reset();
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
        const {rows,matching}=filterShoppingRows(el("sharedItems"),query,doneOpen);
        const completed=rows.filter(row=>row.classList.contains("done"));
        show("sharedClear",can("delete")&&doneOpen&&!query&&completed.length>0);
        el("sharedClear").disabled=completed.some(row=>row.hasAttribute("data-waiting"));
        show("sharedEmpty",!matching);
        el("sharedEmpty").textContent=rows.length?"Keine passenden Artikel gefunden.":
            can("add")?"Noch keine Artikel. Tippe auf „Artikel“, um loszulegen.":can("wish")?"Noch keine Artikel. Tippe auf „Artikel“, um eine Anfrage zu senden.":"Noch keine Artikel.";
    }
    function heading(){
        const name=lists.find(x=>x.id===list)?.name;
        el("activeListName").textContent=name;
        el("activeListName").dataset.shared="true";
        el("sharedHome").textContent=el("familyCurrent").textContent+" · "+(role==="admin"?"Admin":"Mitglied");
    }
    function enter(){
        active=true;show("sharedIcon",true);
        el("listSelect").setAttribute("aria-labelledby","activeListName sharedHome listSelectLabel");
        el("searchInput").value="";
        for(const id of ["shoppingList","listManagement","addListBtn"])show(id,false);
        show("sharedView",true);pulse(el("sharedView"));
        heading();
        show("openAddItem",can("add")||can("wish"));
        el("openAddItem").setAttribute("aria-label",can("add")?"Familienartikel hinzufügen":"Artikel anfragen");
        el("sharedSync").textContent=syncHint(el("familySyncState").textContent);
        el("sharedFeedback").textContent="";
        renderItems(lastItems);
        onActive(true,household,list);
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
        categorySnapshot="";catalog=null;inlineCategory=false;
        el("familyCategories").open=false;show("familyCategories",false);
        el("familyCategoryRows").replaceChildren();editCategory();notice.textContent="";
        favorites=[];purchases=[];pastLimit=12;
        el("sharedPast").open=false;
        for(const id of ["sharedPurchases","familyRequestSuggestions","sharedSuggestions"])el(id).replaceChildren();
        for(const id of ["sharedPast","familyRequestSuggestions","sharedSuggestions"])show(id,false);
        clearUndo();openQuantity="";show("familyClear",false);show("sharedClear",false);
        resetHistory();show("familyRequestsHint",false);el("familyNewRequest").open=false;
        el("familyItemsFold").open=false;el("familyRequests").replaceChildren();el("familyListItems").replaceChildren();
        requestSnapshot=null;itemSnapshot=null;lastItems=[];details.reset();requestDetails.reset();el("familyItemsProgress").textContent="";
        show("familyShoppingLimit",false);show("familyShoppingContent",false);
    }
    function clear(resetSession=false){
        if(duplicate.open)duplicate.close("cancel");
        if(composer.open)composer.close();
        if(resetSession)el("listPickerOptions").querySelector(".shared-options")?.remove();
        leave();
        permissions=[];show("wishOnly",false);show("familyRestricted",false);
        el("wishForm").reset();el("wishResult").textContent="";
        household="";list="";role="";lists=[];listLimit=false;listSnapshot=null;syncStatus("");
        show("firstSteps",false);show("familyNewList",false);el("familyNewList").open=false;
        show("familyShopping",false);show("familyListCreateForm",false);show("familyShoppingEmpty",false);
        el("familyListSelect").replaceChildren();el("familyListCreateForm").reset();el("familyRequestForm").reset();
        clearRows();inbox.clear();message("");el("familyOutboxStatus").textContent="";if(resetSession)pending.clear();
    }
    function label(row){
        return String(row.quantity)+" "+(row.unit?row.unit+" ":"")+row.name;
    }
    function empty(parent,text){const p=document.createElement("p");p.textContent=text;parent.append(p);}
    // Household-wide history is fetched only while expanded. Store only dismissed IDs.
    const historyPanel=el("familyHistory"),historyRows=el("familyHistoryRows");
    const historyState=el("familyHistoryState");
    let historyVersion=0,historyPage=0;
    function resetHistory(){
        historyVersion++;historyPanel.open=false;historyRows.replaceChildren();
        historyState.textContent="";show("familyHistoryPager",false);show("familyHistoryRestore",false);
    }
    el("familyPanel").addEventListener("close",resetHistory);
    historyPanel.ontoggle=()=>{if(historyPanel.open)loadHistory(0);else resetHistory();};
    el("familyHistoryBack").onclick=()=>loadHistory(Math.max(0,historyPage-1));
    el("familyHistoryNext").onclick=()=>loadHistory(historyPage+1);
    async function loadHistory(page){
        const h=household,u=api.getSession()?.userId,version=++historyVersion;
        const current=()=>version===historyVersion&&historyPanel.open&&household===h&&
            u&&h&&can("read")&&api.getSession()?.userId===u;
        if(!current())return;
        const key="pantilist:family:hidden-decisions:"+u+":"+h;
        const readHidden=()=>{
            try{
                const ids=JSON.parse(localStorage.getItem(key));
                return new Set(Array.isArray(ids)?ids.filter(id=>typeof id==="string"):[]);
            }catch{return new Set();}
        };
        historyRows.replaceChildren();show("familyHistoryPager",false);show("familyHistoryRestore",false);
        historyState.textContent="Verlauf wird geladen …";
        let rows;
        try{
            rows=await api.requestHistory(h,page);
            if(!Array.isArray(rows))throw Error();
        }catch{
            if(current())historyState.textContent="Verlauf nicht verfügbar. Zum erneuten Laden schließen und wieder öffnen.";
            return;
        }
        if(!current())return;
        historyPage=page;
        const hidden=readHidden();
        const update=()=>{
            const count=historyRows.childElementCount;
            historyState.textContent=count?"":rows.length?"Alle Anfragen dieser Seite sind ausgeblendet.":"Keine Entscheidungen vorhanden.";
            show("familyHistoryRestore",hidden.size>0);
        };
        el("familyHistoryRestore").onclick=()=>{
            if(!current())return;
            try{localStorage.removeItem(key);loadHistory(page);}
            catch{historyState.textContent="Einblenden fehlgeschlagen. Gerätespeicher prüfen.";}
        };
        for(const row of rows.slice(0,5)){
            if(hidden.has(row.id))continue;
            const card=document.createElement("article"),name=document.createElement("strong");
            const detail=document.createElement("small"),dismiss=document.createElement("button");
            name.textContent=label(row);
            const date=new Date(row.created_at);
            detail.textContent=[statusNames[row.status],row.family_lists?.name,
                Number.isFinite(date.getTime())?"Anfrage vom "+date.toLocaleDateString("de-DE"):""].filter(Boolean).join(" · ");
            dismiss.type="button";dismiss.textContent="Ausblenden";
            dismiss.setAttribute("aria-label",row.name+" ausblenden");
            dismiss.onclick=()=>{
                if(!current())return;
                try{localStorage.setItem(key,JSON.stringify([...readHidden().add(row.id)]));}
                catch{historyState.textContent="Ausblenden fehlgeschlagen. Gerätespeicher prüfen.";return;}
                hidden.add(row.id);
                const next=card.nextElementSibling||card.previousElementSibling;
                card.remove();update();
                (next?.querySelector("button")||el("familyHistoryRestore")).focus({preventScroll:true});
            };
            card.append(name,detail,dismiss);historyRows.append(card);
        }
        update();
        el("familyHistoryPage").textContent="Seite "+(page+1);
        el("familyHistoryBack").disabled=page===0;
        el("familyHistoryNext").disabled=rows.length<=5;
        show("familyHistoryPager",page>0||rows.length>5);
        if(page>0)historyPanel.querySelector("summary").scrollIntoView({block:"nearest"});
    }
    function renderRequests(rows){
        const root=el("familyRequests");root.replaceChildren();
        show("familyRequestsHint",rows.length>0);
        for(const row of rows.slice(0,100)){
            const card=document.createElement("article");card.className="family-request-card";
            if(validColor(row.category_color))card.style.borderInlineStart="6px solid "+row.category_color;
            const name=document.createElement("strong");name.textContent=label(row)+(row.category?" · "+row.category:"");
            const state=document.createElement("span");state.className="family-request-state";state.textContent=statusNames[row.status]||"Unbekannt";
            const who=document.createElement("small");who.textContent=row.requested_by===api.getSession()?.userId?"Deine Anfrage":memberName(row.requested_by);
            card.append(name,state,who);
            root.append(card);
        }
    }
    let openQuantity="",undo=null,undoTimer;
    const undoBars=["sharedUndo","familyUndo"];
    function clearUndo(){
        clearTimeout(undoTimer);undo=null;
        for(const id of undoBars)show(id,false);
    }
    function offerUndo(batch,count){
        clearUndo();
        undo={batch,h:household,l:list,user:api.getSession()?.userId};
        for(const id of undoBars){
            el(id).querySelector("span").textContent=count===1?"Artikel gelöscht":count+" Artikel gelöscht";
            show(id,true);
        }
        undoTimer=setTimeout(clearUndo,15000);
    }
    async function mutate(fn){
        if(!navigator.onLine)throw Error("Für diese Änderung bitte online gehen.");
        try{return await fn();}
        catch(error){
            if(error.code==="conflict"||error.code==="forbidden"){
                if(composer.open)composer.close();
                try{await refreshRows();}catch{syncStatus("Abgleich nicht möglich. Bitte aktualisieren.");}
            }
            throw error;
        }
    }
    async function reloadRows(){
        try{await refreshRows();}catch{syncStatus("Änderung gespeichert. Bitte Liste aktualisieren.");}
    }
    for(const id of undoBars)el(id).querySelector("button").onclick=()=>run(async()=>{
        const saved=undo;
        if(!saved||!can("delete")||saved.h!==household||saved.l!==list||saved.user!==api.getSession()?.userId)return;
        await mutate(()=>api.restoreItems(saved.h,saved.l,saved.batch));
        clearUndo();
        await reloadRows();
        message("Wiederhergestellt.");
    });
    function removeRows(rows,doneOnly){
        const h=household,l=list,user=api.getSession()?.userId;
        run(async()=>{
            if(!can("delete")||!user||!rows.length)return;
            if(rows.some(row=>queued().some(op=>op.item===row.id)))throw Error("Bitte zuerst den Abgleich abwarten.");
            if(!navigator.onLine)throw Error("Zum Löschen bitte online gehen.");
            const title=doneOnly?rows.length+" angezeigte erledigte Artikel":"„"+rows[0].name+"“";
            if(!await confirm(title+" für alle aus dieser Familienliste löschen?"))return;
            if(h!==household||l!==list||user!==api.getSession()?.userId)return;
            const batch=await mutate(()=>api.removeItems(h,l,rows,doneOnly));
            if(h!==household||l!==list||user!==api.getSession()?.userId)return;
            if(composer.open)composer.close();
            editing=null;openQuantity="";
            const removed=new Set(rows.map(row=>row.id));
            lastItems=lastItems.filter(row=>!removed.has(row.id));
            rerender();offerUndo(batch,rows.length);
            await reloadRows();
        });
    }
    function clearCompleted(){
        removeRows(lastItems.slice(0,100).filter(row=>row.completed),true);
    }
    el("familyClear").onclick=clearCompleted;
    el("sharedClear").onclick=clearCompleted;
    el("sharedDelete").onclick=()=>{if(editing)removeRows([editing],false);};
    function quantityControls(line,row){
        const toggle=line.querySelector("button.item-quantity");
        if(!toggle)return;
        const controls=line.querySelector(".item-quantity-controls");
        const minus=controls.querySelector(".quantity-minus"),plus=controls.querySelector(".quantity-plus");
        const qty=Number(row.quantity);
        minus.disabled=row.waiting||qty<=1;
        plus.disabled=row.waiting||qty>999998;
        toggle.tripKey=row.id;
                toggle.disabled=row.waiting;
        const expand=on=>{
            controls.hidden=!on;
            toggle.setAttribute("aria-expanded",String(on));
        };
        expand(openQuantity===row.id&&!row.waiting);
        toggle.onclick=()=>{
            const showControls=controls.hidden;
            for(const other of el("sharedItems").querySelectorAll(".item-quantity-controls"))other.hidden=true;
            for(const other of el("sharedItems").querySelectorAll("button.item-quantity"))other.setAttribute("aria-expanded","false");
            openQuantity=showControls?row.id:"";
            expand(showControls);
        };
        const step=delta=>run(async()=>{
            if(!can("edit")||row.waiting)return;
            const value=await mutate(()=>api.stepQuantity(household,list,row,delta));
            const current=lastItems.find(r=>r.id===row.id);
            if(current&&current.version===row.version){
                current.quantity=value;current.version++;rerender();
            }
            await reloadRows();
        });
        minus.onclick=()=>step(-1);plus.onclick=()=>step(1);
    }
    function renderItems(rows){
        const root=el("familyListItems");root.replaceChildren();
        const ops=new Map(queued().map(x=>[x.item,x]));
        const visible=rows.slice(0,100).map(row=>({...row,waiting:ops.has(row.id),completed:ops.get(row.id)?.completed??row.completed}));
        el("familyItemsProgress").textContent=visible.filter(x=>x.completed).length+" von "+visible.length+" erledigt"+(ops.size?" · "+ops.size+" ausstehend":"");
        show("familyClear",can("delete")&&visible.some(row=>row.completed));
        el("familyClear").disabled=visible.some(row=>row.completed&&row.waiting);
        const order=catalog?catalog.map(x=>x[0]).filter(n=>n!=="Sonstiges"):["Haushalt","Essen","Trinken","Drogerie"];
        const names=new Map([...order,"Sonstiges"].map(name=>[name.toLocaleLowerCase("de-DE"),name]));
        for(const row of visible){
            const name=row.category?.trim()||"Sonstiges";
            const key=name.toLocaleLowerCase("de-DE");
            if(!names.has(key))names.set(key,name);
            row.category=names.get(key);
        }
        const alpha=new Intl.Collator("de",{sensitivity:"base"});
        const custom=[...names.values()].slice(order.length+1).sort(alpha.compare);
        const categories=[...order,...custom,"Sonstiges"];
        const shared=el("sharedItems");
        if(active){
            const done=visible.filter(x=>x.completed).length;
            el("sharedCount").textContent=done+" von "+visible.length+" erledigt"+(rows.length>100?" · erste 100 Artikel":"");
            el("sharedProgress").max=visible.length||1;
            el("sharedProgress").value=done;
            const items=visible.map(row=>({text:row.name,category:row.category,color:listColor(row),
                count:String(row.quantity).replace(".",","),unit:row.unit,done:row.completed}));
            renderShoppingRows(shared,{categories},items,done,true,can("edit"),can("delete"));
            for(const heading of shared.querySelectorAll(".shopping-group:not(.shopping-done-group)")){
                const icon=catalog?.find(([name])=>name===heading.textContent)?.[2];
                if(icon)heading.dataset.icon=icon;
            }
            const doneToggle=el("sharedDoneToggle");
            if(doneToggle)doneToggle.onclick=()=>{doneOpen=!doneOpen;filter();};
        }
        if(!rows.length)empty(root,"Noch keine genehmigten Artikel.");
        const nodes=new Map([...shared.querySelectorAll("li[data-index]")].map(node=>[visible[Number(node.dataset.index)],node]));
        const rank=row=>categories.indexOf(row.category);
        for(const row of visible.slice().sort((a,b)=>Number(a.completed)-Number(b.completed)||rank(a)-rank(b)||alpha.compare(a.name,b.name))){
            const p=document.createElement("label");p.className="family-approved-item";
            if(row.completed)p.classList.add("family-item-completed");
            const check=document.createElement("input");check.type="checkbox";check.checked=!!row.completed;
            const name=document.createElement("span");if(validColor(listColor(row)))p.style.borderInlineStart="6px solid "+listColor(row);
            name.textContent=label(row)+(row.category?" · "+row.category:"")+(row.waiting?" · wartet auf Abgleich":"");
            check.disabled=row.waiting||!can("check");
            const change=event=>{
                if(!can("check"))return;
                const desired=!row.completed;check.checked=!!row.completed;
                // Persist before the async action lock so a background read cannot swallow a tap.
                const user=api.getSession()?.userId;
                if(!user||!household||!list||row.waiting)return;
                const op={v:1,user,household,list,item:row.id,operation:crypto.randomUUID(),completed:desired,version:row.version};
                try{outbox.put(op);}catch(error){message("Änderung nicht gespeichert. Offline-Speicher prüfen.");return;}
                if(desired && event.isTrusted) document.dispatchEvent(new Event("pantilist:checked"));
                message("Änderung auf diesem Gerät gespeichert.");rerender();pulse(el("sharedCount"));
                if(!navigator.onLine){offlineStatus();return;}
                run(async()=>{
                    try{await flush();await refreshRows();}
                    catch(error){syncStatus("Abgleich nicht möglich – vorgemerkte Änderungen bleiben gespeichert.");throw error;}
                },{syncIfBusy:true});
            };
            check.onchange=change;
            p.append(check,name);
            const editButton=()=>{
                const edit=document.createElement("button");edit.type="button";edit.textContent="⋯";
                edit.setAttribute("aria-label",row.name+(can("edit")?" bearbeiten":" löschen"));edit.disabled=row.waiting;
                edit.onclick=()=>can("edit")?compose(row):removeRows([row],false);
                return edit;
            };
            if(can("edit")||can("delete")){
                const entry=document.createElement("div");entry.className="family-edit-row";
                entry.append(p,editButton());root.append(entry);
            }else root.append(p);
            if(active){
                const line=nodes.get(row);
                const toggle=line.querySelector(".item-check");
                toggle.tripKey=row.id;
                toggle.disabled=row.waiting||!can("check");
                toggle.onclick=change;
                if(row.waiting)line.setAttribute("data-waiting","");
                quantityControls(line,row);
                const edit=line.querySelector(".item-action-btn");
                if(edit){edit.disabled=row.waiting;edit.onclick=()=>can("edit")?compose(row):removeRows([row],false);}
            }
        }
        if(active)filter();
        if(active&&!navigator.onLine)offlineStatus();
    }
    async function flush(){
        if(!can("check")||!navigator.onLine||!api.getSession())return;
        let conflict=false;
        for(const op of queued()){
            if(api.getSession()?.userId!==op.user||household!==op.household||list!==op.list)return;
            try{
                await api.setItemCompleted(op.household,op.list,op.item,op.completed,op.version);
                outbox.remove(op);itemSnapshot=null;
            }catch(error){
                if(error.code==="conflict"||error.code==="forbidden"){
                    // Explicit terminal rejection: do not overwrite newer state or retry without permission.
                    outbox.remove(op);itemSnapshot=null;conflict=true;
                }else{pendingNotice();throw error;}
            }
        }
        pendingNotice();
        if(conflict)message("Artikel wurde auf einem anderen Gerät geändert oder Zugriff entzogen. Serverstand hat Vorrang; bitte prüfen.");
        else {el("familyShoppingStatus").textContent="Gespeicherte Änderungen abgeglichen.";if(active)el("sharedFeedback").textContent="";}
    }
    async function refreshRows(){
        if(!list){clearRows();return;}
        const h=household,l=list,u=api.getSession()?.userId;
        const [requests,items,sources]=await Promise.all([can("decide")?[]:api.requests(h,l),api.items(h,l),api.sources(h,l).catch(()=>null)]);
        if(!u||api.getSession()?.userId!==u||household!==h||list!==l)return;
        if(!Array.isArray(requests)||!Array.isArray(items))throw Error("Gemeinsame Liste konnte nicht geladen werden.");
        const rs=JSON.stringify(requests),is=JSON.stringify(items);
        if(rs!==requestSnapshot){renderRequests(requests);requestSnapshot=rs;}
        if(itemSnapshot===null&&!lastItems.length){lastItems=items;requestDetails.reset();}
        lastItems=items;
        if(Array.isArray(sources?.favorites)&&Array.isArray(sources?.history)){
            const changed=JSON.stringify([favorites,purchases])!==JSON.stringify([sources.favorites,sources.history]);
            favorites=sources.favorites;purchases=sources.history;
            if(changed||el("sharedPast").hidden)renderPurchases();
            if(changed||is!==itemSnapshot){
                if(composer.open)suggest("shared");
                if(!el("familyRequestForm").hidden)suggest("familyRequest");
            }
        }
        if(is!==itemSnapshot){renderItems(items);itemSnapshot=is;}
        pendingNotice();
        show("familyShoppingLimit",listLimit||requests.length>100||items.length>100);
        show("familyShoppingContent",true);syncStatus(queued().length?"Änderungen warten auf Abgleich.":!sources?"Favoriten und Verlauf konnten nicht aktualisiert werden.":"Mit Server abgeglichen · automatisch alle 30 Sekunden, solange geöffnet.");
    }
    function updateArticleActions(){
        const direct=can("add"), available=!!list&&can("read")&&(direct||can("wish"));
        show("wishOnly",can("wish")&&!direct&&!list);
        show("familyNewRequest",available);
        show("familyRequestForm",available);
        el("familyNewRequest").querySelector("summary").textContent=direct?"Artikel hinzufügen":"Artikel anfragen";
        el("familyRequestForm").querySelector("button[type=submit]").textContent=direct?"Hinzufügen":"Anfrage senden";
    }
    async function syncLists(preferred=list,initial=false){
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
        renderCategories();
        if(active)heading();
        updateArticleActions();
        show("familyNewList",can("create"));
        if(!list){
            el("familyNewList").open=true;
            el("familyShoppingEmpty").textContent=can("create")?"2 von 3 · Gib deiner ersten Einkaufsliste einen Namen.":"Noch keine gemeinsame Liste. Ein Admin kann eine anlegen.";
        }
        show("familyListCreateForm",can("create"));show("familyShoppingEmpty",!list);
        if(list&&queued().length)await flush();
        if(u!==api.getSession()?.userId||household!==h)return;
        if(!list){pendingNotice();syncStatus("Mit Server abgeglichen · noch keine gemeinsame Liste.");}
        // Both readers depend on the resolved list, but not on each other.
        const results=await Promise.allSettled([
            list?refreshRows():null,
            initial?inbox.load(h,can("decide")?"admin":"member"):inbox.refresh()
        ]);
        for(const result of results)if(result.status==="rejected")throw result.reason;
    }
    async function load(h,ownRole,preferred="",rights=[]){
        clear();household=h;role=ownRole;permissions=rights;
        if(!can("read"))updateArticleActions();
        show("familyRestricted",!can("read")&&!can("wish"));
        if(!can("read")){listSnapshot="[]";return;}
        show("familyShopping",true);
        await syncLists(preferred,true);
    }
    async function sync(){if(household&&api.getSession()&&can("read")){await syncLists();}}
    // Request-only members get generic names, never private or shared purchase data.
    const wishSuggestions=el("wishSuggestions");
    function clearWishSuggestions(){
        wishSuggestions.replaceChildren();
        wishSuggestions.hidden=true;
    }
    el("wishForm").addEventListener("reset",clearWishSuggestions);
    el("wishName").oninput=()=>{
        clearWishSuggestions();
        const raw=el("wishName").value.trim();
        if(!raw)return;
        for(const item of starterSuggestions(raw,["Sonstiges"])){
            const button=document.createElement("button");
            button.type="button";button.className="article-suggestion";
            button.textContent=item.text;
            button.onclick=()=>{
                el("wishName").value=item.text;
                if(parseArticle(raw).text!==raw){
                    el("wishQuantity").value=item.count;
                    el("wishUnit").value=item.unit;
                }else if(!el("wishUnit").value.trim())el("wishUnit").value=item.unit;
                clearWishSuggestions();
                el("wishName").focus({preventScroll:true});
            };
            wishSuggestions.append(button);
        }
        wishSuggestions.hidden=!wishSuggestions.childElementCount;
        wishSuggestions.scrollTop=0;
    };
    el("wishForm").onsubmit=e=>{
        e.preventDefault();
        run(async()=>{
            const user=api.getSession()?.userId,h=household;
            if(!user||!h||!can("wish")||can("add")||list)return;
            const name=el("wishName").value.trim(),quantity=el("wishQuantity").valueAsNumber;
            const unit=el("wishUnit").value.trim()||"Stück",note=el("wishNote").value.trim();
            const result=el("wishResult");
            if(!name){result.textContent="Bitte einen Artikel eingeben.";return;}
            if(!navigator.onLine){result.textContent="Zum Senden bitte online gehen.";return;}
            const key=JSON.stringify(["wish",user,h,name,quantity,unit,note]);
            if(!pending.has(key)){
                if(pending.size>=100)throw Error("Bitte offene Übertragungen prüfen.");
                pending.set(key,crypto.randomUUID());
            }
            result.textContent="Wird gesendet …";
            try{await api.sendWish(h,pending.get(key),name,quantity,unit,note);}
            catch(error){result.textContent=error.message;return;}
            pending.delete(key);
            if(h===household&&user===api.getSession()?.userId){
                el("wishForm").reset();result.textContent="Anfrage gesendet.";
            }
        });
    };
    el("familyListCreateForm").onsubmit=e=>{e.preventDefault();run(async()=>{
        if(!can("create")||!household)return;
        if(!navigator.onLine)throw Error("Neue Listen benötigen eine Internetverbindung.");
        const name=el("familyListName").value.trim();if(!name)throw Error("Bitte einen Listennamen eingeben.");
        const newId=await api.createList(household,name);
        const first=!lists.length;
        await load(household,role,newId,permissions);const guide=first&&role==="admin"&&el("familyPanel").dataset.pane==="lists";
        show("firstSteps",guide);
        message(guide?"":"Gemeinsame Liste erstellt.");
        if(guide){el("familyPanel").scrollTop=0;el("firstInvite").focus({preventScroll:true});}
    });};
    async function selectList(chosen){
        list=chosen;el("familyListSelect").value=list;
        el("familyRequestForm").reset();clearRows();renderCategories();message("");
        if(queued().length)await flush();
        await refreshRows();
    }
    el("familyListSelect").onchange=()=>{
        const chosen=el("familyListSelect").value;el("familyListSelect").value=list;
        run(async()=>{leave();await selectList(chosen);});
    };
    const composer=el("sharedComposer");
    let favorites=[],purchases=[],pastLimit=12;
    const favoriteKey=row=>JSON.stringify([normalizeText(row.name),normalizeText(row.category||"Sonstiges")]);
    const favoriteFor=row=>favorites.find(entry=>favoriteKey(entry)===favoriteKey(row));
    function formArticle(prefix){
        const raw=el(prefix+"Name").value.trim();
        const parsed=prefix==="shared"&&editing?{text:raw}:parseArticle(raw);
        const data=(prefix==="shared"?details:requestDetails).read();
        const explicit=parsed.text!==raw;
        const quantity=explicit?parsed.count:el(prefix+"Quantity").valueAsNumber;
        if(!parsed.text||!Number.isFinite(quantity)||quantity<0.001||quantity>999999||Math.round(quantity*1000)/1000!==quantity)
            throw Error("Bitte Artikel und gültige Menge eingeben.");
        return {name:parsed.text,quantity,unit:explicit?parsed.unit:data.unit,category:data.category,category_color:data.color};
    }
    function star(){
        const button=el("sharedFavorite");
        button.hidden=!can("edit")||!el("sharedName").value.trim();
        if(button.hidden)return;
        let saved=false;
        try{saved=!!favoriteFor(formArticle("shared"));}catch{}
        button.textContent=saved?"★ Aus Familienfavoriten entfernen":"☆ Als Familienfavorit speichern";
        button.setAttribute("aria-pressed",String(saved));
    }
    function useArticle(prefix,row){
        el(prefix+"Name").value=row.name;
        el(prefix+"Quantity").value=row.quantity;
        (prefix==="shared"?details:requestDetails).reset(row);
        const root=el(prefix+"Suggestions");
        root.replaceChildren();root.hidden=true;
        if(prefix==="shared"){star();el("sharedError").textContent="";}
    }
    function suggest(prefix){
        const root=el(prefix+"Suggestions"),raw=el(prefix+"Name").value.trim();
        root.replaceChildren();root.hidden=true;
        if(prefix==="shared")star();
        if(!can("read")||!list||(prefix==="shared"&&editing))return;
        const parsed=parseArticle(raw),query=normalizeText(parsed.text);
        const choices=new Map();
        function add(row,source){
            if(!normalizeText(row.name).includes(query))return;
            const key=favoriteKey(row);
            if(!choices.has(key))choices.set(key,{text:row.name,source,row,times:0,lastAt:0});
            const entry=choices.get(key);
            if(source==="Historie"){
                entry.times+=Number(row.times);
                entry.lastAt=Math.max(entry.lastAt,Date.parse(row.last_at)||0);
            }
        }
        for(const row of favorites)add(row,"Favorit");
        if(query){
            for(const row of purchases)add(row,"Historie");
            for(const row of lastItems)add(row,"Liste");
        }
        const matches=rankSuggestions([...choices.values()],query);
        const palette=catalog||defaults;
        const quick=!query&&!matches.length&&!purchases.length;
        root.classList.toggle("starter-strip",quick);
        if(query||quick){
            const skip=quick?lastItems.map(row=>row.name):[];
            for(const item of starterSuggestions(raw,palette.map(row=>row[0]),matches,skip)){
                const color=palette.find(row=>row[0]===item.category)?.[1];
                matches.push({source:item.source,row:{name:item.text,unit:item.unit,quantity:item.count,category:item.category,category_color:color}});
            }
        }
        for(const entry of matches){
            const row={...entry.row};
            if(raw!==parsed.text){row.quantity=parsed.count;row.unit=parsed.unit;}
            const b=document.createElement("button");b.type="button";b.className="article-suggestion";
            const name=document.createElement("span"),info=document.createElement("small");
            name.textContent=(entry.source==="Favorit"?"★ ":"")+row.name;
            const source=entry.times?entry.times+"× gekauft":entry.source;
            info.textContent=(row.category||"Sonstiges")+" · "+Number(row.quantity).toLocaleString("de-DE")+" "+(row.unit||"Stück")+" · "+source;
            b.style.borderInlineStart="5px solid "+(validColor(row.category_color)?row.category_color:"#ffd966");
            if(quick){
                b.append(name);
                b.setAttribute("aria-label",row.name+", "+info.textContent);
            }else b.append(name,info);
            b.onclick=()=>useArticle(prefix,row);
            root.append(b);
        }
        root.hidden=!root.children.length;
        root.scrollLeft=root.scrollTop=0;
    }
    for(const prefix of ["shared","familyRequest"]){
        el(prefix+"Name").addEventListener("input",()=>suggest(prefix));
    }
    el("sharedDetails").addEventListener("click",star);
    el("sharedForm").addEventListener("input",star);
    el("sharedFavorite").onclick=()=>run(async()=>{
        if(!can("edit")||!list)return;
        const row=formArticle("shared"),existing=favoriteFor(row),h=household,l=list;
        const root=el("sharedError");
        if(!existing&&favorites.length>=200)throw Error("Bitte zuerst einen Familienfavoriten entfernen.");
        await mutate(()=>api.favorite(h,l,existing||row,!existing));
        if(h!==household||l!==list)return;
        favorites=existing?favorites.filter(x=>x!==existing):[row,...favorites];
        star();suggest("familyRequest");
        el("sharedSuggestions").replaceChildren();show("sharedSuggestions",false);
        root.textContent=existing?"Familienfavorit entfernt.":"Familienfavorit gespeichert.";
    });
    function renderPurchases(){
        const root=el("sharedPurchases");
        root.replaceChildren();
        const usable=can("add")||can("wish");
        show("sharedPast",can("read"));
        if(!purchases.length)empty(root,"Nach „Erledigte löschen“ erscheinen eure Einkäufe hier.");
        for(const row of purchases.slice(0,pastLimit)){
            const line=document.createElement("div");line.className="history-row";
            const b=document.createElement(usable?"button":"div");b.className="history-item";
            if(usable){
                b.type="button";
                b.onclick=()=>{compose();useArticle("shared",row);};
            }
            const info=document.createElement("small");
            info.textContent=Number(row.quantity).toLocaleString("de-DE")+" "+(row.unit||"Stück")+" · "+row.category+" · "+row.times+"× gekauft";
            b.append((usable?"+ ":"")+row.name,info);line.append(b);
            if(can("delete")){
                const forget=document.createElement("button");forget.type="button";forget.className="history-remove";
                forget.textContent="×";forget.setAttribute("aria-label",row.name+" aus dem Familienverlauf entfernen");
                forget.onclick=()=>run(async()=>{
                    if(!await confirm("„"+row.name+"“ für alle aus dem Verlauf entfernen? Die Favoriten bleiben erhalten."))return;
                    await mutate(()=>api.forgetPurchase(household,list,row.id));
                    await reloadRows();
                });
                line.append(forget);
            }
            root.append(line);
        }
        show("moreSharedPurchases",purchases.length>pastLimit);
    }
    el("moreSharedPurchases").onclick=()=>{pastLimit+=12;renderPurchases();};

    function compose(row=null){
        if((!active&&!(row&&el("familyPanel").open))||!api.getSession())return;
        if(row?!can("edit"):!can("add")&&!can("wish"))return;
        const admin=can("add");
        editing=row;
        show("sharedDelete",!!row&&can("delete"));
        el("sharedForm").reset();
        details.reset(row||{});
        el("sharedName").value=row?.name||"";
        el("sharedQuantity").value=row?.quantity??1;
        el("sharedTitle").textContent=row?"Artikel bearbeiten":admin?"Artikel hinzufügen":"Artikel anfragen";
        el("sharedTarget").textContent=el("familyCurrent").textContent+" · "+lists.find(x=>x.id===list)?.name;
        el("sharedSend").textContent=row?"Speichern":admin?"Hinzufügen":"Anfrage senden";
        el("sharedError").textContent="";
        suggest("shared");composer.showModal();el("sharedName").focus();
    }
    el("sharedCancel").onclick=()=>composer.close();
    el("sharedForm").onsubmit=event=>{
        event.preventDefault();
        if(!composer.open||(!active&&!editing))return;
        run(async()=>{
            const user=api.getSession()?.userId;
            const {name,quantity,unit,category,category_color:color}=formArticle("shared");
            if(!user||!household||!list||!name||!Number.isFinite(quantity))throw Error("Bitte Artikel und Menge eingeben.");
            if(!navigator.onLine)throw Error("Zum Senden bitte online gehen.");
            const direct=can("add");
            const key=JSON.stringify([user,household,list,name,quantity,unit,category,color,direct]);
            if(!editing&&!pending.has(key)){
                if(pending.size>=100)throw Error("Bitte offene Übertragungen prüfen.");
                pending.set(key,crypto.randomUUID());
            }
            const mode=editing?"edit":direct?"add":"request";
            el("sharedSend").disabled=true;
            try{
                if(mode==="add"){
                    const result=await place(household,list,pending.get(key),mode,{name,quantity,unit,category,category_color:color});
                    if(!result){pending.delete(key);return;}
                }else await api.saveArticle(household,list,editing?.id||pending.get(key),name,quantity,unit,category,color,mode,editing?.version);
            }finally{el("sharedSend").disabled=false;}
            if(!editing)pending.delete(key);
            editing=null;
            el("sharedForm").reset();composer.close();pulse(el("sharedCount"));
            message(mode==="edit"?"Artikel geändert.":direct?"Artikel hinzugefügt.":"Anfrage gesendet. Nach der Freigabe erscheint der Artikel hier.");
            try{await refreshRows();await inbox.refresh();}
            catch{syncStatus("Gespeichert. Ansicht konnte noch nicht aktualisiert werden.");}
        });
    };
    el("familyRequestForm").onsubmit=e=>{e.preventDefault();run(async()=>{
        const direct=can("add");
        if(!can("read")||(!direct&&!can("wish"))||el("familyRequestForm").hidden)return;
        const user=api.getSession();
        const {name,quantity,unit,category,category_color:color}=formArticle("familyRequest");
        if(!user||!household||!list||!name||!Number.isFinite(quantity)||quantity<0.001||quantity>999999)throw Error("Bitte Artikel und gültige Menge eingeben.");
        if(!navigator.onLine)throw Error("Bitte stelle eine Internetverbindung her.");
        const fingerprint=JSON.stringify([user.userId,household,list,name,quantity,unit,category,color,direct]);
        if(!pending.has(fingerprint)){
            if(pending.size>=100)throw Error("Zu viele ungeklärte Anfragen. Bitte erneut anmelden und Anfrageliste prüfen.");
            pending.set(fingerprint,crypto.randomUUID());
        }
        const id=pending.get(fingerprint);
        message("");
        if(direct){
            const saved=await place(household,list,id,"add",{name,quantity,unit,category,category_color:color});
            if(!saved){pending.delete(fingerprint);return;}
        }else{
            try{await api.saveArticle(household,list,id,name,quantity,unit,category,color,"request");}
            catch(error){message("Versand nicht bestätigt. Mit unveränderten Angaben erneut versuchen.");throw error;}
        }
        pending.delete(fingerprint);el("familyRequestForm").reset();requestDetails.reset();suggest("familyRequest");message(direct?"Artikel hinzugefügt.":"Anfrage gesendet.");
        await inbox.refresh();await refreshRows();
    });};
    window.addEventListener("storage",event=>{if(event.key?.startsWith("pantilist_family_outbox_v1:")&&household&&list&&api.getSession()){try{rerender();}catch{message("Offline-Speicher konnte nicht gelesen werden.");}}});
    function reopen(h,id){
        if(!api.getSession()||h!==household||!can("read")||id!==list||itemSnapshot===null||
            !lists.some(row=>row.id===id)||el("familyShoppingContent").hidden)return false;
        enter();return true;
    }
    return {discardHousehold:outbox.discardHousehold,reopen,canRead:()=>can("read"),active:()=>active,ready:()=>!!household&&listSnapshot!==null,options,leave,compose,feedback,filter,clear,load,sync,syncStatus,offlineStatus,selection:()=>list};
}
