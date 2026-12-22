import { checkStorageFresh,onStorageConflict,exportRecoveryRaw,inspectBackup,restoreRecoveryBackup } from "./storage.js";
import {openBackup} from "./backup.js";
const key="pantilist_lists_v2";
function showPanel(mode){
    const panel=document.getElementById("recoveryPanel");
    if(!panel)return;
    const recovery=mode==="recovery";
    for(const node of document.querySelectorAll("header, main, #settingsPanel, #settingsBackdrop"))node.inert=true;
    document.getElementById("recoveryTitle").textContent=recovery?"Einkaufsdaten konnten nicht geladen werden":"Daten in anderem Fenster geändert";
    document.getElementById("recoveryMessage").textContent=recovery?"Bitte lösche keine Browserdaten. Du kannst einen vorhandenen Export wiederherstellen.":"Dieses Fenster hat einen veralteten Datenstand. Änderungen wurden gesperrt, damit neuere Daten nicht überschrieben werden. Lade die App neu; nicht gespeicherte Eingaben können verloren gehen.";
    document.getElementById("recoveryOptions").hidden=!recovery;
    const reload=document.getElementById("recoveryReload");reload.disabled=false;reload.onclick=()=>location.reload();
    panel.oncancel=event=>event.preventDefault();
    if(panel.showModal){if(!panel.open)panel.showModal();}
    else{panel.setAttribute("open","");panel.classList.add("recovery-fallback");}
    if(!recovery)return;
    const file=document.getElementById("recoveryFile"),restore=document.getElementById("recoveryRestore"),save=document.getElementById("recoveryExport"),status=document.getElementById("recoveryStatus"),summary=document.getElementById("recoverySummary");
    // A failed startup disables all inputs. Re-enable only the recovery controls.
    document.getElementById("recoveryPass").disabled=false;
    file.disabled=false;save.disabled=false;restore.disabled=true;
    let raw=null,selection=0;
    save.onclick=()=>{
        try{
            const url=URL.createObjectURL(new Blob([exportRecoveryRaw()],{type:"application/json"})),a=document.createElement("a");
            a.href=url;a.download="Pantilist-Originaldaten-"+new Date().toISOString().slice(0,10)+".json";document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
            status.textContent="Originaldaten wurden für den Download bereitgestellt.";
        }catch{status.textContent="Originaldaten konnten nicht exportiert werden. Bitte Browserdaten nicht löschen.";}
    };
    file.onchange=async()=>{
        const token=++selection;raw=null;restore.disabled=true;summary.textContent="";status.textContent="";
        try{
            const selected=file.files?.[0];if(!selected)return;
            const field=document.getElementById("recoveryPass"),password=field.value;
            field.value="";file.value="";
            if(selected.size>7*1024*1024)throw Error("Datei ist zu groß.");
            const value=await openBackup(await selected.text(),password),info=inspectBackup(value);
            if(token!==selection)return;
            raw=value;summary.textContent=info.lists+" Listen, "+info.items+" Artikel. Prüfe, ob dies deine gewünschte Sicherung ist.";restore.disabled=false;
        }catch(error){if(token===selection)status.textContent="Ungültige Sicherung: "+error.message;}
    };
    restore.onclick=()=>{
        if(raw===null)return;
        restore.disabled=true;
        try{restoreRecoveryBackup(raw);location.reload();}
        catch(error){status.textContent="Wiederherstellung abgebrochen: "+error.message;restore.disabled=false;}
    };
}
export function bindRecovery(){showPanel("recovery");}
export function watchStorage(){
    onStorageConflict(()=>showPanel("conflict"));
    window.addEventListener("storage",event=>{if(event.storageArea===localStorage&&(event.key===key||event.key===null))checkStorageFresh();});
    window.addEventListener("focus",()=>checkStorageFresh());
}
