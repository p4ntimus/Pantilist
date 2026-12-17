import qrcode from "./vendor/qrcode.js";

function renderQr(canvas,url){
    const code=qrcode(0,"M");
    code.addData(url,"Byte");
    code.make();
    const n=code.getModuleCount(),scale=6;
    canvas.width=canvas.height=(n+8)*scale;
    const ctx=canvas.getContext("2d");
    ctx.fillStyle="#fff";
    ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle="#000";
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
        if(code.isDark(y,x))ctx.fillRect((x+4)*scale,(y+4)*scale,scale,scale);
    }
}

const label=row=>"Einladung "+row.invitation_id.slice(0,8).toUpperCase();
const date=value=>new Date(value).toLocaleString("de-DE",{dateStyle:"short",timeStyle:"short"});

// Never forward the current query string, OAuth parameters or preview access.
export function readInvitation(){
    if(!location.hash.startsWith("#einladung="))return null;
    const token=location.hash.slice("#einladung=".length);
    history.replaceState(history.state,"",location.pathname+location.search);
    return /^[0-9a-f]{64}$/.test(token)?token:"";
}

export function inviteTools(el,api,{home,run,confirm}){
    const pending=el("familyPending"),rows=el("familyPendingRows");
    const report=text=>{el("familyPendingNote").textContent=text;};
    let generation=0;
    function resetPending(){
        generation++;pending.hidden=true;rows.replaceChildren();report("");
    }
    async function reload(){
        const household=home(),version=++generation;
        const valid=()=>version===generation&&!pending.hidden&&household===home()&&api.getSession();
        if(!household||!valid())return;
        rows.replaceChildren();report("Einladungen werden geladen …");
        try{
            const entries=await api.openInvitations(household);
            if(!valid())return;
            report(entries.length?"":"Keine offenen Einladungen.");
            for(const row of entries){
                const item=document.createElement("article"),info=document.createElement("span"),button=document.createElement("button");
                info.textContent=label(row)+"\nErstellt "+date(row.created_at)+"\nBis "+date(row.expires_at);
                button.type="button";button.textContent="Widerrufen";
                button.setAttribute("aria-label",label(row)+" widerrufen");
                button.onclick=()=>run(async()=>{
                    if(!valid()||!await confirm(label(row)+" vom "+date(row.created_at)+" widerrufen? Link und QR-Code werden ungültig.")||!valid())return;
                    try{
                        await api.revokeInvitation(household,row.invitation_id);
                        if(!valid())return;
                        item.remove();
                        report("Einladung widerrufen."+(rows.childElementCount?"":" Keine offenen Einladungen."));
                    }catch{
                        if(valid())report("Widerruf nicht bestätigt. Bitte aktualisieren.");
                    }
                });
                item.append(info,button);rows.append(item);
            }
        }catch{
            if(valid())report("Einladungen konnten nicht geladen werden. Bitte aktualisieren.");
        }
    }
    const setup=el("inviteSetup"),start=el("inviteStart"),manage=el("inviteManage");
    function expand(mode){
        resetPending();
        setup.hidden=mode!=="create";
        pending.hidden=mode!=="manage";
        start.setAttribute("aria-expanded",String(!setup.hidden));
        manage.setAttribute("aria-expanded",String(!pending.hidden));
        if(setup.hidden){
            el("familyPreset").selectedIndex=0;
            el("familyPreset").onchange?.();
        }
        if(!pending.hidden)reload();
    }
    start.onclick=()=>expand(setup.hidden?"create":"");
    manage.onclick=()=>expand(pending.hidden?"manage":"");
    el("familyPendingRefresh").onclick=reload;
    el("familyDone").onclick=()=>{clear();start.focus();};
    el("familyQrDetails").ontoggle=()=>{
        if(!outgoing||!el("familyQrDetails").open){el("familyQr").width=0;return;}
        try{renderQr(el("familyQr"),link(outgoing));}
        catch{el("familyQrDetails").open=false;note("QR-Code nicht verfügbar. Bitte den Link kopieren.");}
    };
    let outgoing=null,incoming=null,verified=null;
    const note=text=>{el("familyShareStatus").textContent=text;};
    function clear(){
        expand("");el("inviteActions").hidden=false;
        el("familyQrDetails").open=false;el("familyQr").width=0;
        el("familyInviteLabel").textContent="";
        outgoing=null;
        el("familyPresetBox").hidden=false;
        el("familyInvite").hidden=false;
        el("familyInviteResult").hidden=true;
        el("familyCodeDetails").open=false;
        el("familyManual").hidden=true;
        el("familyLink").value=el("familyInviteCode").value="";
        note("");
    }
    function offer(row,preset,access){
        clear();
        outgoing=row;el("inviteActions").hidden=true;
        el("familyPresetBox").hidden=true;
        el("familyProfileStatus").textContent="";
        el("familyInviteLabel").textContent="Einladung · "+preset;
        const expiry=Date.parse(row.expires_at);
        el("inviteExpires").textContent=Number.isFinite(expiry)? "Bis "+date(expiry)+" Uhr · Nr. "+row.invitation_id.slice(0,8).toUpperCase()+".":"48 Stunden gültig.";
        el("inviteNext").textContent=access==="wish"
            ?"Nach dem Beitritt kann die Person sofort Artikel anfragen."
            :"Nach dem Beitritt unter „Mitglieder“ die Person prüfen und „Rechte freigeben“ wählen. Bis dahin sind nur Anfragen möglich.";
        el("familyInviteCode").value=row.token;
        el("familyShare").hidden=typeof navigator.share!=="function";
        el("familyInvite").hidden=true;
        el("familyInviteResult").hidden=false;
        (el("familyShare").hidden?el("familyCopy"):el("familyShare")).focus();
        el("familyInviteResult").scrollIntoView({block:"start"});
    }
    const link=row=>location.origin+"/#einladung="+row.token;
    el("familyShare").onclick=async()=>{
        const row=outgoing;
        if(!row)return;
        note("");
        try{
            await navigator.share({title:"Pantilist",text:"Komm in meine Familie bei Pantilist!",url:link(row)});
        }catch(error){
            if(outgoing===row&&error.name!=="AbortError")note("Teilen nicht möglich. Kopiere den Link.");
        }
    };
    el("familyCopy").onclick=async()=>{
        const row=outgoing;
        if(!row)return;
        try{
            await navigator.clipboard.writeText(link(row));
            if(outgoing===row)note("Link kopiert.");
        }catch{
            if(outgoing!==row)return;
            el("familyManual").hidden=false;
            el("familyLink").value=link(row);
            el("familyLink").select();
            note("Bitte den markierten Link kopieren.");
        }
    };

    const message=text=>{el("familyPreview").textContent=text;};
    function receive(token){
        incoming=token;
        verified=null;
        el("familyInvitation").hidden=token===null;
        el("familyConfirm").hidden=el("familyRetry").hidden=true;
        message(token===null?"":token?"Melde dich an, um die Einladung zu prüfen.":"Diese Einladung ist ungültig.");
    }
    async function preview(){
        const token=incoming,user=api.getSession()?.userId;
        if(!user||!token)return;
        receive(token);
        message("Einladung wird geprüft …");
        try{
            const [row]=await api.invitationPreview(token);
            if(incoming!==token||api.getSession()?.userId!==user)return;
            if(!row||row.already_member){
                receive("");
                message(row?"Du bist bereits Mitglied bei „"+row.family_name+"“.":"Einladung ungültig, abgelaufen oder bereits verwendet.");
                return;
            }
            verified=user;
            message("Möchtest du der Familie „"+row.family_name+"“ beitreten?");
            el("familyConfirm").hidden=false;
        }catch{
            if(incoming!==token)return;
            message("Einladung konnte nicht geprüft werden.");
            el("familyRetry").hidden=false;
        }
    }
    async function accept(){
        if(!verified||verified!==api.getSession()?.userId)return preview();
        const token=incoming;
        verified=null;
        el("familyConfirm").hidden=true;
        try{
            const id=await api.acceptInvitation(token);
            if(incoming!==token)return;
            receive(null);
            return id;
        }catch{
            if(incoming!==token)return;
            message("Beitritt nicht bestätigt. Bitte Einladung erneut prüfen.");
            el("familyRetry").hidden=false;
        }
    }
    return {clear,offer,receive,preview,accept,token:()=>incoming,outgoing:()=>outgoing};
}
