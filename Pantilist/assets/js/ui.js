import { state } from "./state.js";
import { saveLists } from "./storage.js";
import { askConfirm } from "./dialogs.js";
import { addItem, deleteArticle, updateArticle, getPendingUndo, undoDeletion } from "./list.js";
import { suggestions, normalizeHistory, parseArticle } from "./history.js";
import { saveNewCategory, deleteCategory } from "./categories.js";
import { saveNewFavorite, deleteFavorite, addFavoriteToInput } from "./favorites.js";
import { 
    onCatDragStart, onCatDragOver, onCatDrop, moveCategory,
    onFavDragStart, onFavDragOver, onFavDrop
} from "./dragdrop.js";
//
// DOM ELEMENTE CACHEN
//
const els = {
    list: null,
    categoryTabs: null,
    itemInput: null,
    searchInput: null,
    favoritesMain: null,
    shoppingCount: null,
    shoppingProgress: null,
    shoppingEmpty: null,
    articleSuggestions: null,
    shoppingHistory: null,
    favoritesEditor: null,
    categoryEditor: null,
    settingsPanel: null,
    listSelect: null,
    itemActionBackdrop: null,
    itemActionPanel: null,
    itemActionTitle: null,
    itemActionCount: null,
    itemActionUnit: null,
    itemActionList: null,
    itemActionClose: null,
    itemActionMoveBtn: null
};

// Benutzereingaben dürfen weder HTML noch Attribute ausführen.
export function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    })[char]);
}

export function safeColor(value) {
    return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : "#ffd966";
}

let activeItemAction = null;
let itemActionTrigger = null;

function cacheEls() {
    els.list = document.getElementById("list");
    els.categoryTabs = document.getElementById("categoryTabs");
    els.itemInput = document.getElementById("itemInput");
    els.searchInput = document.getElementById("searchInput");
    els.favoritesMain = document.getElementById("favoritesMain");
    els.shoppingCount = document.getElementById("shoppingCount");
    els.shoppingProgress = document.getElementById("shoppingProgress");
    els.shoppingEmpty = document.getElementById("shoppingEmpty");
    els.articleSuggestions = document.getElementById("articleSuggestions");
    els.shoppingHistory = document.getElementById("shoppingHistory");
    if (els.itemInput && !els.itemInput.dataset.suggestionsBound) {
        els.itemInput.dataset.suggestionsBound="true";
        els.itemInput.addEventListener("input",renderSuggestions);
    }
    const clearHistory=document.getElementById("clearHistoryBtn");
    if(clearHistory) clearHistory.onclick=async()=>{
        const list=state.lists[state.activeList];
        if(!await askConfirm("Einkaufshistorie dieser Liste löschen? Die aktuellen Artikel bleiben erhalten."))return;
        const previous=list.history;list.history=[];
        try{saveLists();}catch{list.history=previous;return;}
        renderHistory();renderSuggestions();
    };
    els.favoritesEditor = document.getElementById("favoritesEditor");
    els.categoryEditor = document.getElementById("categoryEditor");
    els.settingsPanel = document.getElementById("settingsPanel");
    els.listSelect = document.getElementById("listSelect");
    const undo=document.getElementById("shoppingUndoBtn");
    if(undo)undo.onclick=undoDeletion;
    els.itemActionPanel = document.getElementById("itemActionPanel");
    els.itemActionTitle = document.getElementById("itemActionTitle");
    els.itemActionCount = document.getElementById("itemActionCount");
    els.itemActionUnit = document.getElementById("itemActionUnit");
    els.itemActionList = document.getElementById("itemActionList");
    els.itemActionClose = document.getElementById("itemActionClose");
    els.itemActionMoveBtn = document.getElementById("itemActionMoveBtn");
    setupItemActionPanel();
}

function setupItemActionPanel() {
    const panel=els.itemActionPanel;
    if(!panel||panel.dataset.bound==="true")return;
    panel.dataset.bound="true";
    const form=document.getElementById("itemActionForm");
    const error=document.getElementById("itemActionError");
    const category=document.getElementById("itemActionCategory");
    const target=els.itemActionList;
    const fillCategories=(preferred)=>{
        const list=state.lists[target.value];
        category.replaceChildren();
        for(const cat of list.categories){const option=document.createElement("option");option.value=cat;option.textContent=capitalize(cat);category.appendChild(option);}
        category.value=list.categories.includes(preferred)?preferred:list.categories[0];
    };
    target.onchange=()=>fillCategories(category.value);
    els.itemActionClose.onclick=()=>panel.close();
    panel.addEventListener("close",()=>{
        activeItemAction=null;
        if(itemActionTrigger?.isConnected)itemActionTrigger.focus({preventScroll:true});
        else document.getElementById("itemInput")?.focus({preventScroll:true});
        itemActionTrigger=null;
    });
    form.onsubmit=event=>{
        event.preventDefault();
        if(!activeItemAction)return;
        const ok=updateArticle(activeItemAction.item,{text:document.getElementById("itemActionName").value,count:els.itemActionCount.value,unit:els.itemActionUnit.value,category:category.value},target.value);
        if(ok)panel.close();
        else {error.textContent="Änderung konnte nicht gespeichert werden. Prüfe Name und Menge.";error.hidden=false;}
    };
    document.getElementById("itemActionDelete").onclick=()=>{
        if(activeItemAction&&deleteArticle(activeItemAction.item))panel.close();
        else {error.textContent="Artikel konnte nicht gelöscht werden.";error.hidden=false;}
    };
    panel.addEventListener("open-item",()=>fillCategories(activeItemAction.item.category));
}

function openItemActionPanel(item,index) {
    activeItemAction={item,index};
    itemActionTrigger=document.activeElement;
    const panel=els.itemActionPanel;
    document.getElementById("itemActionError").hidden=true;
    document.getElementById("itemActionName").value=item.text;
    els.itemActionCount.value=String(item.count||1);
    const units=[...new Set(["Stück","kg","g","l","ml","Packung","Flasche","Dose","Bund","Kasten","Beutel",item.unit||"Stück"])];
    els.itemActionUnit.replaceChildren();
    for(const unit of units){const option=document.createElement("option");option.value=unit;option.textContent=unit;els.itemActionUnit.appendChild(option);}
    els.itemActionUnit.value=item.unit||"Stück";
    els.itemActionList.replaceChildren();
    for(const [id,list] of Object.entries(state.lists)){const option=document.createElement("option");option.value=id;option.textContent=list.name;els.itemActionList.appendChild(option);}
    els.itemActionList.value=state.activeList;
    panel.dispatchEvent(new Event("open-item"));
    panel.showModal();
}

//
// UI INITIALISIEREN
//
export function renderUI() {
    cacheEls();
    renderListSelector();
    renderCategoryTabs();
    renderFavoritesMain();
    renderFavoritesEditor();
    renderCategoryEditor();
    renderList();
    renderSuggestions();
}

//
// LISTEN SELECTOR
//
export function renderListSelector() {
    if (!els.listSelect) return;

    els.listSelect.innerHTML = Object.entries(state.lists)
        .map(([id, list]) => `
            <option value="${escapeHTML(id)}" ${id === state.activeList ? "selected" : ""}>
                ${escapeHTML(list.name)}
            </option>
        `)
        .join("");
}

//
// KATEGORIEN ALS TABS
//
export function renderCategoryTabs() {
    const container = els.categoryTabs;
    if (!container) return;

    const list = state.lists[state.activeList];
    const categories = list.categories;
    const meta = list.categoryMeta || {};

    container.innerHTML = "";

    categories.forEach(cat => {
        const btn = document.createElement("button");

        const m = meta[cat] || {};
        const emoji = m.emoji || "";
        const color = safeColor(m.color);

        btn.textContent = emoji ? `${emoji} ${capitalize(cat)}` : capitalize(cat);

        btn.style.backgroundColor = color;

        btn.setAttribute("aria-pressed", String(cat === state.activeCategory));
        if (cat === state.activeCategory) {
            btn.classList.add("active");
            btn.style.boxShadow = "0 0 0 3px rgba(0,0,0,0.15)";
        }

        btn.addEventListener("click", () => {
            state.activeCategory = cat;
            saveLists();
            renderUI();
        });

        container.appendChild(btn);
    });
}

//
// LISTE – GLOBAL
//
export function renderList() {
    const listEl = els.list;
    if (!listEl) return;
    const list = state.lists[state.activeList];
    const items = list.items || [];
    const undo=getPendingUndo(list),undoBar=document.getElementById("shoppingUndo");
    if(undoBar){undoBar.hidden=!undo;document.getElementById("shoppingUndoText").textContent=undo ? (undo.removed.length===1?"Artikel gelöscht":undo.removed.length+" Artikel entfernt") : "";}
    const doneCount = items.filter(item => item.done).length;
    if (els.shoppingCount) els.shoppingCount.textContent = doneCount + " von " + items.length + " erledigt";
    if (els.shoppingProgress) { els.shoppingProgress.max = Math.max(1,items.length); els.shoppingProgress.value = doneCount; }
    const clearButton = document.querySelector(".clear-done");
    if (clearButton) clearButton.hidden = doneCount === 0;
    const ordered = items.map((item,index)=>({item,index})).sort((a,b)=>
        Number(a.item.done)-Number(b.item.done) || list.categories.indexOf(a.item.category)-list.categories.indexOf(b.item.category) ||
        a.item.text.localeCompare(b.item.text,"de",{sensitivity:"base"}));
    let previousGroup = null;
    listEl.innerHTML = ordered.map(({item,index}) => {
        const group = item.done ? "done" : "category:" + item.category;
        const heading = group !== previousGroup ? `<li class="shopping-group" role="presentation">${escapeHTML(item.done ? "Erledigt" : capitalize(item.category))}</li>` : "";
        previousGroup = group;
        const color = safeColor(list.categoryMeta?.[item.category]?.color);
        const unit = item.unit || "Stück";
        const quantity = item.count > 1 || unit !== "Stück" ? item.count + " " + unit : "";
        return `${heading}<li class="${item.done ? "done" : ""}" data-index="${index}" style="--category-color:${color}">
            <div class="item-row"><button class="item-check" type="button" role="checkbox" aria-checked="${item.done === true}" aria-label="${escapeHTML(item.text)}">
                <span class="check-mark" aria-hidden="true">${item.done ? "✓" : ""}</span>
                <span class="item-main"><span class="item-text">${escapeHTML(item.text)}</span><span class="item-category">${escapeHTML(capitalize(item.category))}</span></span>
                ${quantity ? `<span class="item-quantity">${escapeHTML(quantity)}</span>` : ""}
            </button><button class="item-action-btn" type="button" aria-label="Artikelaktionen öffnen" data-index="${index}">⋯</button></div>
        </li>`;
    }).join("");
    listEl.querySelectorAll("li[data-index]").forEach(li => {
        const index = Number(li.dataset.index);
        const item = items[index];
        li.querySelector(".item-check").onclick = () => {
            item.done = !item.done;
            try{saveLists();}catch{item.done=!item.done;return;}
            renderList();
            listEl.querySelector('li[data-index="' + index + '"] .item-check')?.focus({preventScroll:true});
        };
        li.querySelector(".item-action-btn").onclick = () => openItemActionPanel(item,index);
    });
    applyShoppingFilter();
    renderHistory();
}

export function renderSuggestions() {
    const container=els.articleSuggestions;
    if(!container)return;
    const raw=els.itemInput?.value||"";
    const matches=suggestions(state.lists[state.activeList],raw);
    container.replaceChildren();
    container.hidden=matches.length===0;
    const parsed=parseArticle(raw);
    for(const item of matches){
        const button=document.createElement("button");button.type="button";button.className="article-suggestion";
        const text=document.createElement("span");text.textContent=item.text;
        const detail=document.createElement("small");
        const hasQuantity=parsed.text!==raw.trim();
        const count=hasQuantity?parsed.count:item.count, unit=hasQuantity?parsed.unit:item.unit;
        detail.textContent=capitalize(item.category)+" · "+count+" "+unit+" · "+item.source;
        button.append(text,detail);
        button.onclick=()=>addItem(item.text,{category:item.category,count,unit,clearInput:true});
        container.appendChild(button);
    }
}

function renderHistory(){
    const container=els.shoppingHistory;
    if(!container)return;
    const list=state.lists[state.activeList];
    const records=normalizeHistory(list.history,list.categories);
    container.replaceChildren();
    if(!records.length){const p=document.createElement("p");p.textContent="Erledigte und entfernte Artikel erscheinen hier.";container.appendChild(p);}
    for(const item of records.slice(0,12)){
        const button=document.createElement("button");button.type="button";button.className="history-item";
        button.textContent=item.text+" · "+item.count+" "+item.unit+" · "+capitalize(item.category)+" +";
        button.onclick=()=>addItem(item.text,{category:item.category,count:item.count,unit:item.unit});container.appendChild(button);
    }
    const clear=document.getElementById("clearHistoryBtn");if(clear)clear.hidden=!records.length;
}

export function applyShoppingFilter() {
    if (!els.list) return;
    const query = (els.searchInput?.value || "").trim().toLocaleLowerCase("de-DE");
    const rows = [...els.list.querySelectorAll("li[data-index]")];
    let visible = 0;
    for (const row of rows) {
        row.hidden = !row.textContent.toLocaleLowerCase("de-DE").includes(query);
        if (!row.hidden) visible++;
    }
    for(const heading of els.list.querySelectorAll(".shopping-group")){
        let next=heading.nextElementSibling, any=false;
        while(next && !next.classList.contains("shopping-group")){if(!next.hidden)any=true;next=next.nextElementSibling;}
        heading.hidden=!any;
    }
    if (els.shoppingEmpty) {
        els.shoppingEmpty.hidden = visible > 0;
        els.shoppingEmpty.textContent = rows.length ? "Keine passenden Artikel gefunden." : "Noch keine Artikel. Füge oben etwas hinzu.";
    }
}

//
// FAVORITEN (MAIN)
//
export function renderFavoritesMain() {
    const container = els.favoritesMain;
    if (!container) return;

    const list = state.lists[state.activeList];
    let favs = list.favorites[state.activeCategory] || [];

    // ⭐ Reparatur alter Favoriten
    favs = favs.map(f => {
        if (typeof f === "string") return { text: f, category: state.activeCategory };
        if (!f.text) f.text = "Unbenannt";
        return f;
    });

    const section = container.closest(".favorites-section");
    if (section) section.hidden = favs.length === 0;
    const meta = list.categoryMeta?.[state.activeCategory] || {};
    const favColor = safeColor(meta.color);

    container.innerHTML = favs
        .map(f => `
            <button>
                ${meta.emoji ? `<span class="fav-icon">${escapeHTML(meta.emoji)}</span>` : ""}
                ${escapeHTML(f.text)}
            </button>
        `)
        .join("");

    container.querySelectorAll("button").forEach((btn, i) => {
        btn.style.backgroundColor = favColor;
        btn.onclick = () => addFavoriteToInput(favs[i]);
    });
    renderSuggestions();
}

//
// FAVORITEN EDITOR
//
export function renderFavoritesEditor() {
    const container = els.favoritesEditor;
    if (!container) return;

    const list = state.lists[state.activeList];
    let favs = list.favorites[state.activeCategory] || [];

    // ⭐ Reparatur alter Favoriten
    favs = favs.map(f => {
        if (typeof f === "string") return { text: f, category: state.activeCategory };
        if (!f.text) f.text = "Unbenannt";
        return f;
    });

    const meta = list.categoryMeta?.[state.activeCategory] || {};
    const favColor = safeColor(meta.color);

    container.innerHTML = favs
        .map((f, index) => `
            <div class="fav-editor-item" draggable="true" data-index="${index}">
                <span class="fav-drag-handle">☰</span>
                ${meta.emoji ? `<span class="fav-icon">${escapeHTML(meta.emoji)}</span>` : ""}
                <span class="fav-text">${escapeHTML(f.text)}</span>
                <button class="fav-delete">
                    <svg viewBox="0 0 24 24" class="trash-icon" fill="none" stroke="currentColor">
                        <path d="M3 6h18" stroke-width="2" stroke-linecap="round"/>
                        <path d="M9 6V4h6v2" stroke-width="2" stroke-linecap="round"/>
                        <path d="M10 10v8" stroke-width="2" stroke-linecap="round"/>
                        <path d="M14 10v8" stroke-width="2" stroke-linecap="round"/>
                        <path d="M5 6l1 14h12l1-14" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                    </svg>
                </button>
            </div>
        `)
        .join("");

    container.querySelectorAll(".fav-editor-item").forEach((row, index) => {
        row.addEventListener("dragstart", onFavDragStart);
        row.addEventListener("dragover", onFavDragOver);
        row.addEventListener("drop", onFavDrop);
        row.style.backgroundColor = favColor;

        row.querySelector(".fav-delete").onclick = () => deleteFavorite(index);
    });

    const favSelect = document.getElementById("favCategorySelect");
    if (favSelect) {
        favSelect.innerHTML = list.categories
            .map(cat => `<option value="${escapeHTML(cat)}">${escapeHTML(cat)}</option>`)
            .join("");
    }
}

//
// KATEGORIEN EDITOR
//
export function renderCategoryEditor() {
    const container = els.categoryEditor;
    if (!container) return;

    const list = state.lists[state.activeList];
    const categories = list.categories;
    const meta = list.categoryMeta || {};

    container.innerHTML = categories
        .map((cat, index) => {
            const m = meta[cat] || {};
            const color = safeColor(m.color);
            const emoji = m.emoji || "📦";

            return `
                <div class="cat-editor-item" draggable="true" data-index="${index}">
                    <span class="cat-drag-handle">☰</span>

                    <input type="color" class="cat-color-input" value="${color}">
                    <input type="text" class="cat-emoji-input" value="${escapeHTML(emoji)}" maxlength="4">

                    <span class="cat-text">${escapeHTML(capitalize(cat))}</span>
                    <div class="cat-order-actions"><button type="button" class="cat-up" aria-label="${escapeHTML(capitalize(cat))} nach oben" ${index===0?"disabled":""}>↑</button><button type="button" class="cat-down" aria-label="${escapeHTML(capitalize(cat))} nach unten" ${index===categories.length-1?"disabled":""}>↓</button></div>

                    <button class="cat-delete">
                        <svg viewBox="0 0 24 24" class="trash-icon" fill="none" stroke="currentColor">
                            <path d="M3 6h18" stroke-width="2" stroke-linecap="round"/>
                            <path d="M9 6V4h6v2" stroke-width="2" stroke-linecap="round"/>
                            <path d="M10 10v8" stroke-width="2" stroke-linecap="round"/>
                            <path d="M14 10v8" stroke-width="2" stroke-linecap="round"/>
                            <path d="M5 6l1 14h12l1-14" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
                        </svg>
                    </button>
                </div>
            `;
        })
        .join("");

    container.querySelectorAll(".cat-editor-item").forEach((row, index) => {
        const cat = categories[index];

        row.addEventListener("dragstart", onCatDragStart);
        row.addEventListener("dragover", onCatDragOver);
        row.addEventListener("drop", onCatDrop);

        const colorInput = row.querySelector(".cat-color-input");
        colorInput.addEventListener("input", () => {
            list.categoryMeta[cat].color = colorInput.value;
            saveLists();
            renderCategoryTabs();
            renderList();
            renderFavoritesMain();
        });

        const emojiInput = row.querySelector(".cat-emoji-input");
        emojiInput.addEventListener("input", () => {
            list.categoryMeta[cat].emoji = emojiInput.value;
            saveLists();
            renderCategoryTabs();
            renderList();
            renderFavoritesMain();
        });

        row.querySelector(".cat-up").onclick=()=>moveCategory(index,index-1);
        row.querySelector(".cat-down").onclick=()=>moveCategory(index,index+1);
        row.querySelector(".cat-delete").onclick = () => deleteCategory(cat);
    });
}

//
// HILFSFUNKTION
//
function capitalize(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
}
