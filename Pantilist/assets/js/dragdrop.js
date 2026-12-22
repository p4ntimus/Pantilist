import { state } from "./state.js";
import { saveLists } from "./storage.js";
import { renderUI } from "./ui.js";

//
// DRAG & DROP – KATEGORIEN (innerhalb der aktiven Liste)
//
const categoryType="application/x-pantilist-category";
let drag=null;

export function onCatDragStart(e) {
    const source=e.currentTarget,list=state.lists[state.activeList];
    const from=Number(source.dataset.index);
    const session={source,list,from,order:list.categories.slice()};
    drag=session;
    source.addEventListener("dragend",()=>{if(drag===session)drag=null;},{once:true});
    e.dataTransfer.setData(categoryType,String(from));
    e.dataTransfer.effectAllowed="move";
}

function ownDrag(e) {
    if(!drag||!e.dataTransfer?.types.includes(categoryType))return false;
    const {source,list,order}=drag;
    return source.isConnected && source.parentElement===e.currentTarget.parentElement &&
        list===state.lists[state.activeList] && list.categories.length===order.length &&
        order.every((name,i)=>name===list.categories[i]);
}

export function onCatDragOver(e) {
    if(!ownDrag(e))return;
    e.preventDefault();
    e.dataTransfer.dropEffect="move";
}

export function onCatDrop(e) {
    const session=drag,valid=ownDrag(e);
    drag=null;
    if(!valid||e.dataTransfer.getData(categoryType)!==String(session.from))return;
    e.preventDefault();
    moveCategory(session.from,Number(e.currentTarget.dataset.index));
}

export function moveCategory(from,to) {
    const list=state.lists[state.activeList],previous=list.categories;
    if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=previous.length||to>=previous.length||from===to)return false;
    list.categories=[...previous];
    const moved=list.categories.splice(from,1)[0];list.categories.splice(to,0,moved);
    try{saveLists();}catch{list.categories=previous;return false;}
    renderUI();return true;
}

// Capture only the grip, so a swipe on the rest of the row still scrolls.
export function addCategoryGrip(row,scrollBox,move) {
    const grip=document.createElement("span");
    grip.className="category-grip";
    grip.setAttribute("aria-hidden","true"); // Adjacent arrow buttons provide keyboard access.
    grip.textContent="⠿";
    grip.title="Zum Verschieben ziehen";
    row.prepend(grip);
    grip.onpointerdown=e=>{
        if(!e.isPrimary||e.button!==0||row.parentElement.querySelector(".category-dragging"))return;
        e.preventDefault();
        const rows=[...row.parentElement.children].filter(r=>r.querySelector(".category-grip"));
        const from=rows.indexOf(row),id=e.pointerId;
        const origin=row.getBoundingClientRect();
        const offset=e.clientY-origin.top;
        let y=e.clientY,target=from,frame,ended=false;
        grip.setPointerCapture(id);
        row.classList.add("category-dragging");
        function draw(){
            // Match the whole row under the pointer. In the gap use the nearest edge.
            row.style.translate="none";
            const top=row.getBoundingClientRect().top;
            let next=from,distance=Infinity;
            for(const [index,other] of rows.entries()){
                const rect=other.getBoundingClientRect();
                const gap=Math.max(rect.top-y,y-rect.bottom,0);
                if(gap<distance){next=index;distance=gap;}
            }
            rows[target].classList.remove("drop-before","drop-after");
            target=next;
            if(target!==from)rows[target].classList.add(target<from?"drop-before":"drop-after");
            row.style.translate="0 "+(y-offset-top)+"px";
        }
        function tick(){
            if(!row.isConnected||!row.getClientRects().length){finish(false);return;}
            const bounds=scrollBox.getBoundingClientRect();
            const top=bounds.top+(scrollBox.id==="familyPanel"?72:0);
            const dy=y<top+32&&target>0?-7:y>bounds.bottom-32&&target<rows.length-1?7:0;
            if(dy&&Math.abs(y-e.clientY)>4){scrollBox.scrollTop+=dy;draw();}
            frame=requestAnimationFrame(tick);
        }
        function finish(save){
            if(ended)return;
            ended=true;cancelAnimationFrame(frame);
            grip.onpointermove=grip.onpointerup=grip.onpointercancel=grip.onlostpointercapture=null;
            if(grip.hasPointerCapture(id))grip.releasePointerCapture(id);
            row.style.removeProperty("translate");
            row.classList.remove("category-dragging");
            rows[target].classList.remove("drop-before","drop-after");
            if(save&&row.isConnected&&target!==from)move(from,target);
        }
        grip.onpointermove=event=>{if(event.pointerId===id){y=event.clientY;draw();}};
        grip.onpointerup=event=>{if(event.pointerId===id){y=event.clientY;draw();finish(true);}};
        grip.onpointercancel=grip.onlostpointercapture=event=>{if(event.pointerId===id)finish(false);};
        frame=requestAnimationFrame(tick);
    };
}
