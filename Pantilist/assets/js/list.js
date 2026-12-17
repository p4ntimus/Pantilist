import { state } from "./state.js";
import { saveLists } from "./storage.js";
import { pulse, renderList, applyShoppingFilter, renderSuggestions, renderUI } from "./ui.js";
import { parseArticle, rememberCompleted, normalizeText } from "./history.js";
import { askConfirm } from "./dialogs.js";

const undoByList = new WeakMap();

//
// ITEM HINZUFÜGEN (mit Stacking, GLOBAL)
//
export function addItem(textOverride = null, options = {}) {
    const input = document.getElementById("itemInput");
    const manualInput = typeof textOverride !== "string";
    const raw = String(manualInput ? input?.value ?? "" : textOverride).trim();
    if (!raw) return;
    const parsed = manualInput ? parseArticle(raw) : {text:raw,count:options.count || 1,unit:options.unit || "Stück"};
    const list = state.lists[state.activeList];
    const cat = list.categories.includes(options.category) ? options.category : state.activeCategory;
    const previous = list.items;
    list.items = (previous || []).map(item=>({...item}));
    const existing = list.items.find(i=>i.category===cat && (i.unit||"Stück")===parsed.unit && normalizeText(i.text)===normalizeText(parsed.text));
    if(existing) {
        existing.count = Math.round(((existing.done?0:existing.count||1)+parsed.count)*1000000)/1000000;
        existing.done = false;
    } else list.items.push({...parsed,done:false,category:cat});
    sortCurrentList();
    try { saveLists(); } catch {list.items=previous;return false;}
    if ((manualInput || options.clearInput) && input) input.value="";
    renderList();
    renderSuggestions();
    const composer=document.getElementById("addItemPanel");
    pulse(composer?.open ? composer.querySelector(".add-btn") : document.getElementById("shoppingCount"));
    return true;
}

//
// EINTRÄGE LÖSCHEN (DONE, GLOBAL)
//
export async function clearDone() {
    const list = state.lists[state.activeList];
    const items = list.items || [];

    const doneCount = items.filter(i => i.done).length;
    if (doneCount === 0) return;

    if (doneCount > 3) {
        const ok = await askConfirm(`Es sind ${doneCount} erledigte Einträge. Wirklich löschen?`);
        if (!ok) return;
    }

    const previousHistory = list.history;
    list.history = rememberCompleted(list,items);
    list.items = items.filter(i => !i.done);
    try {saveLists();} catch {list.items=items;list.history=previousHistory;return;}
    undoByList.set(list,{removed:items.filter(i=>i.done).map(i=>({...i})),previousHistory,expectedHistory:list.history,bulk:true});
    renderList();
    renderSuggestions();
}

//
// SUCHE (bleibt gleich)
//
export function filterList() {
    applyShoppingFilter();
}

//
// SORTIEREN (offen oben, erledigt unten, dann nach Kategorie, GLOBAL)
//
export function sortCurrentList() {
    const list = state.lists[state.activeList];
    const items = list.items || [];

    const getCategoryOrder = item => {
        const categories = list.categories || [];
        const index = categories.indexOf(item.category);
        return index >= 0 ? index : Number.MAX_SAFE_INTEGER;
    };

    const open = items.filter(i => !i.done);
    const done = items.filter(i => i.done);

    const sortItems = arr => arr.sort((a, b) => {
        const categoryDiff = getCategoryOrder(a) - getCategoryOrder(b);
        if (categoryDiff !== 0) return categoryDiff;

        const textDiff = (a.text || "").localeCompare(b.text || "", undefined, { sensitivity: "base" });
        if (textDiff !== 0) return textDiff;

        return (a.count || 1) - (b.count || 1);
    });

    sortItems(open);
    sortItems(done);

    list.items = [...open, ...done];
}

//
// FAVORITEN DIREKT HINZUFÜGEN
//
export function addItemDirect(text) {
    addItem(text);
}

// One undo per list and page session. Restore only removed records, never an old entire list.
export function getPendingUndo(list) {
    const entry=undoByList.get(list);
    if(entry?.bulk && list.history!==entry.expectedHistory){undoByList.delete(list);return null;}
    return entry || null;
}
export function deleteArticle(item) {
    const list=state.lists[state.activeList];
    if(!list.items.includes(item))return false;
    const previous=list.items;
    list.items=previous.filter(i=>i!==item);
    try{saveLists();}catch{list.items=previous;return false;}
    undoByList.set(list,{removed:[{...item}],bulk:false});
    renderList();renderSuggestions();return true;
}
export function undoDeletion() {
    const list=state.lists[state.activeList],entry=getPendingUndo(list);
    if(!entry)return false;
    const previous=list.items,history=list.history;
    list.items=[...previous,...entry.removed.map(item=>({...item,category:list.categories.includes(item.category)?item.category:list.categories[0]}))];
    if(entry.bulk)list.history=entry.previousHistory;
    sortCurrentList();
    try{saveLists();}catch{list.items=previous;list.history=history;return false;}
    undoByList.delete(list);
    renderList();renderSuggestions();return true;
}
export function updateArticle(item,changes,targetId) {
    const sourceId=state.activeList,source=state.lists[sourceId],target=state.lists[targetId];
    if(!source?.items.includes(item)||!Object.hasOwn(state.lists,targetId)||!target)return false;
    const text=String(changes.text??"").trim(),count=Number(changes.count);
    if(!text||!Number.isFinite(count)||count<=0||!target.categories.includes(changes.category))return false;
    const replacement={...item,text,count,unit:changes.unit,category:changes.category};
    const oldSource=source.items,oldTarget=target.items,oldCategory=state.activeCategory;
    if(source===target)source.items=oldSource.map(i=>i===item?replacement:i);
    else {source.items=oldSource.filter(i=>i!==item);target.items=[...oldTarget,replacement];}
    state.activeList=targetId;state.activeCategory=changes.category;
    try{saveLists();}catch{source.items=oldSource;target.items=oldTarget;state.activeList=sourceId;state.activeCategory=oldCategory;return false;}
    renderUI();return true;
}
