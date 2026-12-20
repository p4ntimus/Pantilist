// Alpha test reports never become shopping-list data. Only an explicit submit sends a report.
export function bindFeedback(api) {
    const byId=id=>document.getElementById(id);
    const form=byId("feedbackForm"),fields=byId("feedbackFields"),status=byId("feedbackStatus");
    const note=byId("feedbackNote"),manual=byId("feedbackManual"),send=byId("feedbackSend");
    const build=byId("appBuild").textContent.split("Build ").pop().trim();
    const single=byId("singleReport"),overall=byId("overallReport");
    const pending=new Map();
    let owner=api.getSession()?.userId, busy=false;
    function setMode(summary){
        single.disabled=single.hidden=summary;
        overall.disabled=overall.hidden=!summary;
        byId("singleMode").setAttribute("aria-pressed",String(!summary));
        byId("overallMode").setAttribute("aria-pressed",String(summary));
        send.textContent=summary?"Gesamteindruck senden":"Feedback senden";
        clearCopy();
        status.textContent="";
    }
    byId("singleMode").onclick=()=>setMode(false);
    byId("overallMode").onclick=()=>setMode(true);
    function message(text){
        status.textContent=text;
        status.scrollIntoView({block:"nearest"});
    }
    function clearCopy(){
        manual.hidden=true;
        manual.value="";
    }
    function refresh(){
        const user=api.getSession()?.userId;
        if(user!==owner){
            form.reset();
            clearCopy();
            status.textContent="";
            pending.clear();
            note.setCustomValidity("");
            setMode(false);
        }
        owner=user;
        send.disabled=!user||!navigator.onLine;
        byId("feedbackHint").textContent=!user
            ?"Zum Senden unter „Familie“ mit Google anmelden. Alternativ Text kopieren und privat weitergeben."
            :!navigator.onLine?"Offline. Kopiere den Text oder sende ihn nach dem Verbinden.":"";
    }
    document.querySelector('[aria-controls="prefsFeedback"]').addEventListener("click",refresh);
    window.addEventListener("online",refresh);
    window.addEventListener("offline",refresh);
    form.oninput=()=>{
        clearCopy();
        status.textContent="";
        note.setCustomValidity("");
    };
    function read(){
        note.setCustomValidity(single.disabled||note.value.trim()?"":"Bitte beschreibe kurz deine Erfahrung.");
        if(!form.reportValidity())return;
        const sensitive = /(?:https?:\/\/|_vercel_share=|#invite=|[^\s@]+@[^\s@]+\.[^\s@]+)/i;
        for(const area of form.querySelectorAll("textarea:enabled:not([readonly])")){
            if(sensitive.test(area.value)){
                message("Bitte entferne Links und E-Mail-Adressen aus deinem Feedback.");
                area.focus();
                return;
            }
        }
        const {topic,outcome,perspective,reuse,reason,change}=Object.fromEntries(new FormData(form));
        if(!overall.disabled){
            const lines=["Erneut nutzen: "+reuse];
            if(reason.trim())lines.push("Grund: "+reason.trim());
            if(change.trim())lines.push("Erste Änderung: "+change.trim());
            return {topic:"Gesamteindruck",outcome:reuse,perspective,note:lines.join("\n"),build};
        }
        return {topic,outcome,perspective,note:note.value.trim(),build};
    }
    byId("feedbackCopy").onclick=async()=>{
        const report=read();
        if(!report)return;
        const text=["Pantilist · Build "+build,report.topic+" · "+report.outcome,
            report.perspective==="Offen"?"":"Rolle · "+report.perspective,report.note].filter(Boolean).join("\n");
        const user=owner;
        try{
            await navigator.clipboard.writeText(text);
            if(user===owner)message("Kopiert. Du kannst den Bericht jetzt privat teilen. Es wurde nichts gesendet.");
        }catch{
            if(user!==owner)return;
            manual.value=text;manual.hidden=false;manual.select();
            message("Markierten Bericht über das Gerätemenü kopieren.");
        }
    };
    form.onsubmit=async event=>{
        event.preventDefault();
        if(busy||send.disabled)return;
        const report=read();
        if(!report)return;
        const key=JSON.stringify(report);
        const active=overall.disabled?single:overall;
        const user=owner;
        busy=true;
        fields.disabled=true;
        message("Wird gesendet …");
        try{
            if(pending.get(active)?.key!==key)pending.set(active,{key,operation:crypto.randomUUID()});
            const ok=await api.submitFeedback({...report,operation:pending.get(active).operation});
            if(ok!==true)throw Error("unconfirmed");
            if(user!==owner)return;
            pending.delete(active);
            for(const input of active.querySelectorAll("input"))input.checked=false;
            for(const area of active.querySelectorAll("textarea"))area.value="";
            if(active===single)byId("feedbackTopic").selectedIndex=0;
            clearCopy();
            message(active===overall?"Danke! Dein Gesamteindruck ist angekommen.":
                "Danke! Dein Feedback ist angekommen. Du kannst eine weitere Meldung senden.");
        }catch{
            if(user===owner)message("Empfang nicht bestätigt. Bitte erneut versuchen oder den Text kopieren.");
        }finally{
            busy=false;
            fields.disabled=false;
            refresh();
        }
    };
    refresh();
    return refresh;
}
