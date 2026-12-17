// Alpha test reports never become shopping-list data. Only an explicit submit sends a report.
export function bindFeedback(api) {
    const byId=id=>document.getElementById(id);
    const form=byId("feedbackForm"),fields=byId("feedbackFields"),status=byId("feedbackStatus");
    const note=byId("feedbackNote"),manual=byId("feedbackManual"),send=byId("feedbackSend");
    const build=byId("appBuild").textContent.split("Build ").pop().trim();
    let owner=api.getSession()?.userId, pending, busy=false;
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
        if(owner && user!==owner){
            form.reset();
            clearCopy();
            status.textContent="";
            pending=null;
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
        note.setCustomValidity(note.value.trim()?"":"Bitte beschreibe kurz deine Erfahrung.");
        if(!form.reportValidity())return;
        const {topic,outcome,perspective}=Object.fromEntries(new FormData(form));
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
        const user=owner;
        busy=true;
        fields.disabled=true;
        message("Wird gesendet …");
        try{
            if(!pending||pending.key!==key)pending={key,operation:crypto.randomUUID()};
            const ok=await api.submitFeedback({...report,operation:pending.operation});
            if(ok!==true)throw Error("unconfirmed");
            if(user!==owner)return;
            pending=null;
            form.reset();
            clearCopy();
            message("Danke! Dein Feedback ist angekommen. Du kannst eine weitere Meldung senden.");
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
