import { exportBackup, inspectBackup, importBackup } from "./storage.js";
import { askConfirm, notify } from "./dialogs.js";
import { renderUI } from "./ui.js";

// Fixed versioned parameters. Imported files cannot choose the work factor.
const protectedFormat="Pantilist-Encrypted-v1";
const limit=5*1024*1024;
const utf8=new TextEncoder();
function encode(bytes){
    let binary="";
    for(let i=0;i<bytes.length;i+=16384)binary+=String.fromCharCode(...bytes.subarray(i,i+16384));
    return btoa(binary);
}
const decode=value=>Uint8Array.from(atob(value),c=>c.charCodeAt(0));
async function backupKey(pass,salt){
    const material=await crypto.subtle.importKey("raw",utf8.encode(pass),"PBKDF2",false,["deriveKey"]);
    return crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:600000,hash:"SHA-256"},material,
        {name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
export async function protectBackup(raw,pass){
    if(pass.trim().length<12||pass.length>256)throw Error("Bitte mindestens 12 Zeichen verwenden.");
    const bytes=utf8.encode(raw);
    if(bytes.length>limit)throw Error("Die Sicherung ist größer als 5 MB.");
    const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
    const key=await backupKey(pass,salt);
    const sealed=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:utf8.encode(protectedFormat)},key,bytes);
    return JSON.stringify({format:protectedFormat,salt:encode(salt),iv:encode(iv),data:encode(new Uint8Array(sealed))});
}
export async function openBackup(raw,pass){
    const file=JSON.parse(raw);
    if(file?.format!==protectedFormat){
        if(utf8.encode(raw).length>limit)throw Error("Datei ist größer als 5 MB.");
        return raw;
    }
    if(!pass)throw Error("Gib zuerst das Passwort ein und wähle die Datei erneut aus.");
    try{
        if(typeof file.data!=="string"||file.data.length>Math.ceil((limit+16)/3)*4||
           file.salt?.length!==24||file.iv?.length!==16)throw Error();
        const salt=decode(file.salt),iv=decode(file.iv);
        if(salt.length!==16||iv.length!==12)throw Error();
        const key=await backupKey(pass,salt);
        const bytes=await crypto.subtle.decrypt({name:"AES-GCM",iv,additionalData:utf8.encode(protectedFormat)},key,decode(file.data));
        if(bytes.byteLength>limit)throw Error();
        return new TextDecoder("utf-8",{fatal:true}).decode(bytes);
    }catch{throw Error("Passwort falsch oder Sicherung beschädigt.");}
}

export function bindBackup() {
    const save=document.getElementById("exportBackupBtn"),pick=document.getElementById("importBackupBtn"),file=document.getElementById("backupFile");
    if(!save||!pick||!file)return;
    const pass=document.getElementById("backupPass"),repeat=document.getElementById("backupRepeat");
    const secure=document.getElementById("secureExport"),pane=document.getElementById("prefsBackup");
    const forget=()=>{pass.value="";repeat.value="";};
    document.getElementById("settingsPanel").addEventListener("close",forget);
    new MutationObserver(()=>{if(pane.hidden)forget();}).observe(pane,{attributes:true,attributeFilter:["hidden"]});
    function download(raw,prefix){
        if(utf8.encode(raw).length>limit&&prefix==="")throw Error("Die Sicherung ist größer als 5 MB.");
        const blob=new Blob([raw],{type:"application/json"});
        const url=URL.createObjectURL(blob),a=document.createElement("a");
        a.href=url;a.download="Pantilist-Sicherung-"+prefix+new Date().toISOString().slice(0,10)+".json";
        document.body.appendChild(a);a.click();a.remove();
        setTimeout(()=>URL.revokeObjectURL(url),1000);
    }
    secure.onclick=async()=>{
        if(pass.value!==repeat.value)return notify("Die Passwörter stimmen nicht überein.");
        secure.disabled=true;
        try{
            const pending=protectBackup(exportBackup(),pass.value);
            forget();
            download(await pending,"geschuetzt-");
        }catch(error){await notify(error.message||"Sicherung nicht erstellt.");}
        finally{secure.disabled=false;}
    };
    save.onclick=async()=>{
        forget();
        if(!await askConfirm("Alle privaten Listen sind in der Datei frei lesbar. Ohne Passwort speichern?","Unverschlüsselte Sicherung"))return;
        try{download(exportBackup(),"");}catch(error){await notify(error.message||"Sicherung nicht erstellt.");}
    };
    pick.onclick=()=>file.click();
    file.onchange=async()=>{
        const selected=file.files?.[0];file.value="";
        if(!selected)return;
        const password=pass.value;forget();
        try{
            if(selected.size>7*1024*1024)throw Error("Datei ist zu groß.");
            const raw=await openBackup(await selected.text(),password),summary=inspectBackup(raw);
            if(!await askConfirm(summary.lists+" Listen mit "+summary.items+" Artikeln importieren? Bestehende Listen bleiben erhalten. Bei gleichen Namen werden Kopien mit Zusatz angelegt.","Sicherung importieren"))return;
            const count=importBackup(raw);
            renderUI();
            await notify(count+" Listen importiert. Deine bisherigen Listen sind unverändert.");
        }catch(error){await notify("Import nicht möglich: "+(error.message||"Ungültige Sicherung."));}
    };
}
