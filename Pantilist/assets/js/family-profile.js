// Family photos never leave the browser as original files. The wire format is fixed RGB.
const size=96;
function node(tag,text){
    const n=document.createElement(tag);
    if(text)n.textContent=text;
    return n;
}
export function displayName(member,index){
    return member.profile_name||"Familienmitglied "+(index+1);
}
function avatar(title,photo,seed){
    const icon=node("div");icon.className="profile-picture";icon.setAttribute("aria-hidden","true");
    const palette=["#903463","#35638d","#296955","#86471f","#694299"];
    icon.style.backgroundColor=palette[Array.from(seed).reduce((s,c)=>s+c.charCodeAt(0),0)%palette.length];
    if(photo?.length===36864&&/^[a-zA-Z0-9+/]+$/.test(photo)){
        const canvas=node("canvas");canvas.width=canvas.height=size;
        const ctx=canvas.getContext("2d"),pixels=ctx.createImageData(size,size),rgb=atob(photo);
        for(let i=0,k=0;i<rgb.length;){
            for(let c=0;c<3;c++)pixels.data[k++]=rgb.charCodeAt(i++);
            pixels.data[k++]=255;
        }
        ctx.putImageData(pixels,0,0);icon.append(canvas);
    }else{
        icon.textContent=title.trim().split(/\s+/).slice(0,2).map(s=>Array.from(s)[0]).join("").toLocaleUpperCase("de-DE");
    }
    return icon;
}
async function thumbnail(file){
    if(!/^image\/(jpeg|png|webp)$/i.test(file.type)||file.size>12*1024*1024)
        throw Error("Bitte JPG, PNG oder WebP bis 12 MB wählen.");
    let bitmap;
    try{
        bitmap=await createImageBitmap(file,{imageOrientation:"from-image"});
        const side=Math.min(bitmap.width,bitmap.height);
        const canvas=node("canvas");canvas.width=canvas.height=size;
        const ctx=canvas.getContext("2d");
        ctx.fillStyle="#fff";ctx.fillRect(0,0,size,size);
        ctx.imageSmoothingQuality="high";
        ctx.drawImage(bitmap,(bitmap.width-side)/2,(bitmap.height-side)/2,side,side,0,0,size,size);
        const data=ctx.getImageData(0,0,size,size).data;
        let rgb="";
        for(let i=0;i<data.length;i+=4)rgb+=String.fromCharCode(data[i],data[i+1],data[i+2]);
        return btoa(rgb);
    }catch{throw Error("Bild konnte nicht geladen werden. Bitte ein anderes Foto wählen.");}
    finally{bitmap?.close();}
}
export function profileHead({member,index,self,admin,access}){
    const interactive=self||admin;
    const title=member.profile_name||(self?"Du":displayName(member,index));
    const info=node("div"),name=node("strong",title+(self&&member.profile_name?" (Du)":""));
    name.dir="auto";
    const role=node("small",access);
    role.className="profile-role";
    if(member.role==="admin")role.classList.add("is-admin");
    info.append(name,role);
    const head=node(interactive?"summary":"div");head.className="profile-head";
    head.append(avatar(title,member.profile_photo,member.user_id),info);
    return head;
}
export function profileEditor({member,index,self,admin,save}){
    const title=member.profile_name||(self?"Du":displayName(member,index));
    const changeName=self||!member.name_by_member,changePhoto=self||!member.photo_by_member;
    if(!self&&(!admin||(!changeName&&!changePhoto)))return null;
    const editor=node(self?"div":"details"),form=node("form");
    editor.className="profile-editor";
    editor.append(node(self?"strong":"summary",self?"Mein Profil bearbeiten":"Familienprofil ergänzen"),form);
    const hint=node("small",self?"Wähle einen Spitznamen. Deine Familie sieht diesen Namen. Bitte im Test kein persönliches Foto verwenden.":"Eigene Angaben des Mitglieds haben Vorrang. Verwende Fotos nur mit Zustimmung.");
    const label=node("label","Anzeigename"),input=node("input");
    input.type="text";input.maxLength=32;input.autocomplete="off";input.placeholder="z. B. Papa";
    input.value=member.profile_name||"";input.disabled=!changeName;
    label.append(input);
    const preview=node("div"),file=node("input"),pick=node("button","Foto wählen"),remove=node("button","Bild entfernen");
    const actions=node("div");actions.className="profile-actions";
    file.type="file";file.accept="image/jpeg,image/png,image/webp";file.hidden=true;
    pick.type=remove.type="button";pick.onclick=()=>file.click();
    actions.append(file,pick,remove);actions.hidden=!changePhoto;
    const note=node("small");note.setAttribute("role","status");
    const submit=node("button","Profil speichern");submit.type="submit";
    form.append(hint,label,preview,actions,note,submit);
    let photo=member.profile_photo||"",version=0;
    function draw(){
        preview.replaceChildren(avatar(input.value.trim()||title,photo,member.user_id));
        remove.hidden=!photo;
    }
    input.oninput=draw;
    remove.onclick=()=>{version++;photo="";file.value="";note.textContent="";draw();};
    file.onchange=async()=>{
        const selected=file.files[0];if(!selected)return;
        const v=++version;
        submit.disabled=pick.disabled=remove.disabled=true;
        note.textContent="Vorschau wird erstellt …";
        try{
            const result=await thumbnail(selected);
            if(v===version){photo=result;draw();note.textContent="Nur der runde Bildausschnitt wird angezeigt.";}
        }catch(error){note.textContent=error.message;}
        finally{file.value="";submit.disabled=pick.disabled=remove.disabled=false;}
    };
    form.onsubmit=async event=>{
        event.preventDefault();
        if(submit.disabled)return;
        const value=input.value.trim();
        if(changeName&&/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(value)){
            note.textContent="Bitte einen Namen ohne Steuerzeichen wählen.";return;
        }
        const nextName=changeName&&value!==(member.profile_name||"")?value:null;
        const nextPhoto=changePhoto&&photo!==(member.profile_photo||"")?photo:null;
        if(nextName===null&&nextPhoto===null){note.textContent="Keine Änderungen.";return;}
        submit.disabled=true;
        note.textContent="Wird gespeichert …";
        try{await save(nextName,nextPhoto);if(editor.isConnected)note.textContent="Bitte erneut versuchen oder Familie aktualisieren.";}
        finally{submit.disabled=false;}
    };
    if(self)draw();
    else editor.ontoggle=()=>{if(editor.open)draw();else preview.replaceChildren();};
    return editor;
}
