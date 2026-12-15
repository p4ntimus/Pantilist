// Never forward the current query string, OAuth parameters or preview access.
export function readInvitation(){
    if(!location.hash.startsWith("#einladung="))return null;
    const token=location.hash.slice("#einladung=".length);
    history.replaceState(history.state,"",location.pathname+location.search);
    return /^[0-9a-f]{64}$/.test(token)?token:"";
}

export function inviteTools(el,api){
    let outgoing=null,incoming=null,verified=null;
    const note=text=>{el("familyShareStatus").textContent=text;};
    function clear(){
        outgoing=null;
        el("familyInvite").hidden=false;
        el("familyInviteResult").hidden=true;
        el("familyCodeDetails").open=false;
        el("familyManual").hidden=true;
        el("familyLink").value=el("familyInviteCode").value="";
        note("");
    }
    function offer(row){
        clear();
        outgoing=row;
        el("familyInviteCode").value=row.token;
        el("familyShare").hidden=typeof navigator.share!=="function";
        el("familyInvite").hidden=true;
        el("familyInviteResult").hidden=false;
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
