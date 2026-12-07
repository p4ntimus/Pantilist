import { exportBackup, inspectBackup, importBackup } from "./storage.js";
import { askConfirm, notify } from "./dialogs.js";
import { renderUI } from "./ui.js";

export function bindBackup() {
    const save=document.getElementById("exportBackupBtn"),pick=document.getElementById("importBackupBtn"),file=document.getElementById("backupFile");
    if(!save||!pick||!file)return;
    save.onclick=()=>{
        try {
            const blob=new Blob([exportBackup()],{type:"application/json"});
            const url=URL.createObjectURL(blob),a=document.createElement("a");
            a.href=url;a.download="Pantilist-Sicherung-"+new Date().toISOString().slice(0,10)+".json";
            document.body.appendChild(a);a.click();a.remove();
            setTimeout(()=>URL.revokeObjectURL(url),1000);
        }catch{notify("Sicherung konnte nicht erstellt werden.");}
    };
    pick.onclick=()=>file.click();
    file.onchange=async()=>{
        const selected=file.files?.[0];file.value="";
        if(!selected)return;
        try{
            if(selected.size>5*1024*1024)throw Error("Datei ist größer als 5 MB.");
            const raw=await selected.text(),summary=inspectBackup(raw);
            if(!await askConfirm(summary.lists+" Listen mit "+summary.items+" Artikeln importieren? Bestehende Listen bleiben erhalten. Bei gleichen Namen werden Kopien mit Zusatz angelegt.","Sicherung importieren"))return;
            const count=importBackup(raw);
            renderUI();
            await notify(count+" Listen importiert. Deine bisherigen Listen sind unverändert.");
        }catch(error){await notify("Import nicht möglich: "+(error.message||"Ungültige Sicherung."));}
    };
}
