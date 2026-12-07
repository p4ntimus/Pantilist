// Themed dialogs; fallback for older browsers without HTMLDialogElement.
function openDialog({title,message="",name=null,confirmLabel="Bestätigen",cancel=true}) {
    const dialog=typeof document!=="undefined" ? document.getElementById?.("appDialog") : null;
    if(!dialog?.showModal){
        if(name!==null)return Promise.resolve(globalThis.prompt?.(message||title,name)??null);
        if(cancel)return Promise.resolve(globalThis.confirm?.(message||title)??false);
        globalThis.alert?.(message||title);return Promise.resolve(true);
    }
    if(dialog.open)return Promise.resolve(name!==null?null:false);
    const form=document.getElementById("appDialogForm"),input=document.getElementById("appDialogInput");
    const field=document.getElementById("appDialogField"),yes=document.getElementById("appDialogYes"),no=document.getElementById("appDialogNo");
    document.getElementById("appDialogTitle").textContent=title;
    document.getElementById("appDialogMessage").textContent=message;
    field.hidden=name===null;input.required=name!==null;input.value=name??"";
    no.hidden=!cancel;yes.textContent=confirmLabel;
    return new Promise(resolve=>{
        let result=name!==null?null:false;
        form.onsubmit=event=>{event.preventDefault();result=name!==null?input.value:true;dialog.close();};
        no.onclick=()=>dialog.close();
        dialog.addEventListener("close",()=>{form.onsubmit=null;no.onclick=null;resolve(result);},{once:true});
        dialog.showModal();
        (name!==null?input:cancel?no:yes).focus();
    });
}
export const askName=(title,name="")=>openDialog({title,name,confirmLabel:"Speichern"});
export const askConfirm=(message,title="Bitte bestätigen")=>openDialog({title,message});
export const notify=message=>openDialog({title:"Pantilist",message,confirmLabel:"OK",cancel:false});
