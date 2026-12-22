import {starterSuggestions} from "./catalog.js";
import { state } from "./state.js";
import { saveLists } from "./storage.js";
import { askConfirm, notify } from "./dialogs.js";
import { addItem, deleteArticle, updateArticle, getPendingUndo, undoDeletion } from "./list.js";
import { suggestions, normalizeHistory, parseArticle } from "./history.js";
import { editCategory, deleteCategory } from "./categories.js";
import { 
    onCatDragStart, onCatDragOver, onCatDrop, moveCategory, addCategoryGrip
} from "./dragdrop.js";
//
// DOM ELEMENTE CACHEN
//
const els = {
    list: null,
    categoryTabs: null,
    itemInput: null,
    searchInput: null,
    shoppingCount: null,
    shoppingProgress: null,
    shoppingEmpty: null,
    articleSuggestions: null,
    shoppingHistory: null,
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

let doneSectionList;
let doneSectionOpen = false;
let activeItemAction = null;
let itemActionTrigger = null;

function cacheEls() {
    els.list = document.getElementById("list");
    els.categoryTabs = document.getElementById("categoryTabs");
    els.itemInput = document.getElementById("itemInput");
    els.searchInput = document.getElementById("searchInput");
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
        renderList();renderSuggestions();
    };
    els.categoryEditor = document.getElementById("categoryEditor");
    els.settingsPanel = document.getElementById("settingsPanel");
    els.listSelect = document.getElementById("activeListName");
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
        for(const cat of list.categories){const option=document.createElement("option");option.value=cat;option.textContent=categoryLabel(list, cat);category.appendChild(option);}
        category.value=list.categories.includes(preferred)?preferred:list.categories[0];
    };
    target.onchange=()=>fillCategories(category.value);
    els.itemActionClose.onclick=()=>panel.close();
    panel.addEventListener("close",()=>{
        activeItemAction=null;
        if(itemActionTrigger?.isConnected)itemActionTrigger.focus({preventScroll:true});
        else document.getElementById("openAddItem")?.focus({preventScroll:true});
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
    renderCategoryEditor();
    renderList();
    renderSuggestions();
}

//
// LISTEN SELECTOR
//
export function renderListSelector() {
    if (!els.listSelect) return;

    const privateName = state.lists[state.activeList]?.name || "";
    document.getElementById("managedListName").textContent = privateName;
    if (!els.listSelect.dataset.shared) els.listSelect.textContent = privateName;
}

//
// KATEGORIEN ALS TABS
//
// Pick the higher-contrast text color for the user's own background.
export function categoryInk(hex) {
    const [r, g, b] = [1,3,5].map(i => {
        const c = parseInt(hex.slice(i,i+2),16) / 255;
        return c <= .04045 ? c / 12.92 : ((c + .055) / 1.055) ** 2.4;
    });
    return .2126*r + .7152*g + .0722*b > .179 ? "#000" : "#fff";
}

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

        btn.textContent = emoji ? `${emoji} ${categoryLabel(list, cat)}` : categoryLabel(list, cat);

        btn.style.backgroundColor = color;
        btn.style.setProperty("--category-ink", categoryInk(color));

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
export function renderShoppingRows(listEl,list,items,doneCount,shared=false,canEdit=false,canDelete=false) {
    const ordered = items.map((item,index)=>({item,index})).sort((a,b)=>
        Number(a.item.done)-Number(b.item.done) || list.categories.indexOf(a.item.category)-list.categories.indexOf(b.item.category) ||
        a.item.text.localeCompare(b.item.text,"de",{sensitivity:"base"}));
    let previousGroup = null;
    listEl.innerHTML = ordered.map(({item,index}) => {
        const group = item.done ? "done" : "category:" + item.category;
        let heading = "";
        if (group !== previousGroup) {
            heading = item.done
                ? `<li class="shopping-group shopping-done-group"><button id="${shared ? "sharedDoneToggle" : "shoppingDoneToggle"}" type="button" aria-expanded="false">Erledigt (${doneCount})</button></li>`
                : `<li class="shopping-group" role="presentation" data-icon="${escapeHTML(shared ? "" : list.categoryMeta?.[item.category]?.emoji)}">${escapeHTML(shared ? item.category : categoryLabel(list, item.category))}</li>`;
        }
        previousGroup = group;
        const color = safeColor(shared ? item.color : list.categoryMeta?.[item.category]?.color);
        const unit = item.unit || "Stück";
        const quantity = item.count + " " + unit;
        const articleName = escapeHTML(item.text);
        const controlsId=(shared?"sharedQuantity-":"itemQuantity-")+index;
        const amount=shared&&!canEdit
            ? `<span class="item-quantity">${escapeHTML(quantity)}</span>`
            : `<button type="button" class="item-quantity" aria-label="Menge ändern für ${articleName}, ${escapeHTML(quantity)}" aria-expanded="false" aria-controls="${controlsId}">${escapeHTML(quantity)}</button>`;
        const action=shared
            ? (canEdit||canDelete ? `<button type="button" class="item-action-btn" aria-label="${articleName} ${canEdit?"bearbeiten":"löschen"}">⋯</button>` : "")
            : `<button class="item-action-btn" type="button" aria-label="Artikelaktionen öffnen" data-index="${index}">⋯</button>`;
        return `${heading}<li class="${item.done ? "done" : ""}" data-index="${index}" style="--category-color:${color};--category-ink:${categoryInk(color)}">
            <div class="item-row"><button class="item-check" type="button" role="checkbox" aria-checked="${item.done === true}" aria-label="${escapeHTML(item.text)}">
                <span class="check-mark" aria-hidden="true">${item.done ? "✓" : ""}</span>
            </button>
            <div class="item-details"><span class="item-main"><span class="item-text">${articleName}</span>${item.done ? `<span class="item-category">${escapeHTML(shared ? item.category : categoryLabel(list, item.category))}</span>` : ""}</span>
            ${amount}</div>${action}</div>
            ${shared&&!canEdit ? "" : `<div id="${controlsId}" class="item-quantity-controls" hidden>
                <button type="button" class="quantity-minus" aria-label="Menge verringern für ${articleName}">−</button>
                <button type="button" class="quantity-plus" aria-label="Menge erhöhen für ${articleName}">+</button>
            </div>`}
        </li>`;
    }).join("");
}

export function pulse(target) {
    if (target?.animate && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
        target.animate([{opacity:.55},{opacity:1}], {duration:220,easing:"ease-out"});
    }
}

export function renderList() {
    const listEl = els.list;
    if (!listEl) return;
    const list = state.lists[state.activeList];
    const items = list.items || [];
    const undo=getPendingUndo(list),undoBar=document.getElementById("shoppingUndo");
    if(undoBar){undoBar.hidden=!undo;document.getElementById("shoppingUndoText").textContent=undo ? (undo.removed.length===1?"Artikel gelöscht":undo.removed.length+" Artikel entfernt") : "";}
    if (doneSectionList !== state.activeList) {
        if (doneSectionList != null) pulse(listEl);
        doneSectionList = state.activeList;
        doneSectionOpen = false;
    }
    const doneCount = items.filter(item => item.done).length;
    if (els.shoppingCount) els.shoppingCount.textContent = doneCount + " von " + items.length + " erledigt";
    if (els.shoppingProgress) { els.shoppingProgress.max = Math.max(1,items.length); els.shoppingProgress.value = doneCount; }
    renderShoppingRows(listEl,list,items,doneCount);
    const doneToggle = listEl.querySelector("#shoppingDoneToggle");
    if (doneToggle) doneToggle.onclick = () => {
        doneSectionOpen = !doneSectionOpen;
        applyShoppingFilter();
    };
    listEl.querySelectorAll("li[data-index]").forEach(li => {
        const index = Number(li.dataset.index);
        const item = items[index];
        li.querySelector(".item-check").tripKey = item;
        li.querySelector(".item-check").onclick = event => {
            item.done = !item.done;
            try{saveLists();}catch{item.done=!item.done;return;}
            // Undo uses a synthetic click. Only acknowledge a user check after persistence.
            if (item.done && event.isTrusted) document.dispatchEvent(new Event("pantilist:checked"));
            renderList();
            pulse(els.shoppingCount);
            const row = listEl.querySelector('li[data-index="' + index + '"]');
            const focusTarget = row?.hidden ? listEl.querySelector("#shoppingDoneToggle") : row?.querySelector(".item-check");
            focusTarget?.focus({preventScroll:true});
        };
        li.querySelector(".item-action-btn").onclick = () => openItemActionPanel(item,index);
        bindQuantityControls(li, item);
    });
    applyShoppingFilter();
    renderHistory();
}

function bindQuantityControls(row, item) {
    const toggle = row.querySelector(".item-quantity");
    const controls = row.querySelector(".item-quantity-controls");
    const minus = controls.querySelector(".quantity-minus");
    const plus = controls.querySelector(".quantity-plus");
    minus.disabled = item.count <= 1;

    toggle.onclick = () => {
        controls.hidden = !controls.hidden;
        toggle.setAttribute("aria-expanded", String(!controls.hidden));
    };

    function changeQuantity(step) {
        const previous = item.count;
        const count = Number((previous + step).toPrecision(15));
        if (!Number.isFinite(count) || count <= 0 || count === previous) return;

        item.count = count;
        try {
            saveLists();
        } catch {
            item.count = previous;
            notify("Die Menge konnte nicht gespeichert werden.");
            return;
        }
        toggle.textContent = count + " " + (item.unit || "Stück");
        toggle.setAttribute("aria-label", "Menge ändern für " + item.text + ", " + toggle.textContent);
        minus.disabled = count <= 1;
        if (minus.disabled && step < 0) plus.focus({preventScroll:true});
        applyShoppingFilter();
        renderSuggestions();
    }

    minus.onclick = () => changeQuantity(-1);
    plus.onclick = () => changeQuantity(1);
}

export function renderSuggestions() {
    const container=els.articleSuggestions;
    if(!container)return;
    const raw=els.itemInput?.value||"";
    const list=state.lists[state.activeList];
    const matches=suggestions(list,raw);
    const empty=!raw.trim();
    if(list && (!empty || (!list.history?.length && !Object.values(list.favorites||{}).some(rows=>rows.length)))){
        const skip=empty ? list.items.map(row=>row.text) : [];
        matches.push(...starterSuggestions(raw,list.categories,matches,skip,state.activeCategory));
    }
    container.classList.toggle("starter-strip",empty);
    container.scrollLeft=container.scrollTop=0;
    container.replaceChildren();
    container.hidden=matches.length===0;
    const parsed=parseArticle(raw);
    for(const item of matches){
        const button=document.createElement("button");button.type="button";button.className="article-suggestion";
        const text=document.createElement("span");text.textContent=item.text;
        const detail=document.createElement("small");
        const hasQuantity=parsed.text!==raw.trim();
        const count=hasQuantity?parsed.count:item.count, unit=hasQuantity?parsed.unit:item.unit;
        const source = item.times ? item.times + "× gekauft" : item.source;
        detail.textContent = categoryLabel(list, item.category) + " · " + count.toLocaleString("de-DE", {maximumFractionDigits:6}) + " " + unit + " · " + source;
        if(empty){
            text.textContent="+ "+item.text;
            button.setAttribute("aria-label",item.text+" hinzufügen, "+detail.textContent);
            button.append(text);
        }else button.append(text,detail);
        button.onclick=()=>{
            if(addItem(item.text,{category:item.category,count,unit,clearInput:true}))els.itemInput.focus({preventScroll:true});
        };
        container.appendChild(button);
    }
}

function renderHistory(limit = 12) {
    const container = els.shoppingHistory;
    if (!container) return;
    const list = state.lists[state.activeList];
    const records = normalizeHistory(list.history, list.categories);
    container.replaceChildren();
    if (!records.length) {
        const p = document.createElement("p");
        p.textContent = "Nach „Erledigte löschen“ erscheinen deine Einkäufe hier.";
        container.appendChild(p);
    }
    for (const [index, item] of records.slice(0, limit).entries()) {
        const row = document.createElement("div");
        row.className = "history-row";
        const add = document.createElement("button");
        add.type = "button";
        add.className = "history-item";
        const detail = document.createElement("small");
        const amount = item.count.toLocaleString("de-DE", {maximumFractionDigits:6}) + " " + item.unit;
        detail.textContent = amount + " · " + categoryLabel(list, item.category) + " · " + item.times + "× gekauft";
        add.append("+ " + item.text, detail);
        add.onclick = () => addItem(item.text, {category:item.category,count:item.count,unit:item.unit});

        const remove = document.createElement("button");
        remove.type = "button";
        remove.className = "history-remove";
        remove.textContent = "×";
        remove.setAttribute("aria-label", item.text + " (" + amount + ", " + item.category + ") aus der Historie entfernen");
        remove.onclick = async () => {
            if (!await askConfirm("„" + item.text + "“ (" + amount + ", " + item.category + ") aus der Historie entfernen? Die Einkaufsliste und gespeicherte Favoriten bleiben erhalten.")) return;
            const previous = list.history;
            list.history = records.filter((_, i) => i !== index);
            try { saveLists(); } catch { list.history = previous; return; }
            renderList();
            renderSuggestions();
            if (limit > 12) renderHistory(limit);
            const buttons = container.querySelectorAll(".history-remove");
            (buttons[index] || buttons[index-1] || container.parentElement.querySelector("summary")).focus();
        };
        row.append(add, remove);
        container.appendChild(row);
    }
    const more = document.getElementById("moreHistory");
    more.hidden = records.length <= limit;
    more.onclick = () => {
        renderHistory(limit + 12);
        container.querySelectorAll(".history-item")[limit]?.focus();
    };
    document.getElementById("clearHistoryBtn").hidden = !records.length;
}

export function filterShoppingRows(root,query,expanded) {
    const rows = [...root.querySelectorAll("li[data-index]")];
    const showDone = expanded || Boolean(query);
    let matching = 0;
    let matchingDone = 0;
    for (const row of rows) {
        const matches = row.textContent.toLocaleLowerCase("de-DE").includes(query);
        const done = row.classList.contains("done");
        row.hidden = !matches || (done && !showDone);
        if (matches) matching++;
        if (matches && done) matchingDone++;
    }
    for (const heading of root.querySelectorAll(".shopping-group")) {
        const toggle = heading.querySelector("button");
        if (toggle) {
            heading.hidden = matchingDone === 0;
            toggle.setAttribute("aria-expanded", String(showDone));
            toggle.disabled = Boolean(query);
            continue;
        }
        let next = heading.nextElementSibling;
        let any = false;
        while (next && !next.classList.contains("shopping-group")) {
            if (!next.hidden) any = true;
            next = next.nextElementSibling;
        }
        heading.hidden = !any;
    }
    return {rows,matching,matchingDone};
}

export function applyShoppingFilter() {
    if (!els.list) return;
    const query = (els.searchInput?.value || "").trim().toLocaleLowerCase("de-DE");
    const {rows,matching,matchingDone}=filterShoppingRows(els.list,query,doneSectionOpen);
    const clearButton = document.querySelector(".clear-done");
    if (clearButton) clearButton.hidden = !doneSectionOpen || Boolean(query) || matchingDone === 0;
    if (els.shoppingEmpty) {
        els.shoppingEmpty.hidden = matching > 0;
        els.shoppingEmpty.textContent = rows.length ? "Keine passenden Artikel gefunden." : "Noch keine Artikel. Tippe unten auf „Artikel“, um loszulegen.";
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
    document.getElementById("categoryStatus").textContent = "";
    container.replaceChildren();
    categories.forEach((cat, index) => {
        const name = categoryLabel(list, cat);
        const meta = list.categoryMeta[cat] || {};
        const row = document.createElement("div");
        row.className = "cat-editor-item";
        row.dataset.index = index;
        row.draggable = true;
        row.addEventListener("dragstart", onCatDragStart);
        row.addEventListener("dragover", onCatDragOver);
        row.addEventListener("drop", onCatDrop);
        row.innerHTML = `
            <button type="button" class="category-edit" aria-haspopup="dialog">
                <span class="category-symbol" aria-hidden="true"></span>
                <span class="category-name"></span>
            </button>
            <div class="cat-order-actions">
                <button type="button" class="cat-up">↑</button>
                <button type="button" class="cat-down">↓</button>
            </div>`;
        const symbol = row.querySelector(".category-symbol");
        symbol.style.backgroundColor = safeColor(meta.color);
        symbol.style.color = categoryInk(safeColor(meta.color));
        symbol.textContent = meta.emoji || "📦";
        row.querySelector(".category-name").textContent = name;
        const edit = row.querySelector(".category-edit");
        edit.style.backgroundColor=safeColor(meta.color);
        edit.style.color=categoryInk(safeColor(meta.color));
        addCategoryGrip(row,container.closest(".settings-inner"),(from,to)=>{
            if(moveCategory(from,to))document.getElementById("categoryStatus").textContent=name+" · Position "+(to+1)+" von "+categories.length;
        });
        edit.setAttribute("aria-label", name + " bearbeiten");
        edit.onclick = () => openCategoryEditor(list, cat, index);
        for (const [direction, step, label] of [["up",-1,"oben"],["down",1,"unten"]]) {
            const button = row.querySelector(".cat-" + direction);
            const target = index + step;
            button.disabled = target < 0 || target >= categories.length;
            button.setAttribute("aria-label", name + " nach " + label);
            button.onclick = () => {
                if (!moveCategory(index, target)) return;
                const moved = container.children[target];
                const next = moved.querySelector(".cat-" + direction);
                (next.disabled ? moved.querySelector(".category-edit") : next).focus();
                document.getElementById("categoryStatus").textContent =
                    name + " · Position " + (target + 1) + " von " + categories.length;
            };
        }
        container.appendChild(row);
    });
}

// Keep a single submitted color. The inline controls also work without a native picker.
export function bindCategoryTint(color, initial, palette=null) {
    const form=color.form;
    const details=form.querySelector(".custom-tint");
    const code=details.querySelector('input[type="text"]');
    const sliders=[...details.querySelectorAll('input[type="range"]')];
    const sample=form.querySelector(".tint-preview");
    const update=(value,typing=false)=>{
        color.value=safeColor(value);
        const hex=color.value;
        if(!typing)code.value=hex;
        code.setCustomValidity("");
        sample.style.backgroundColor=hex;
        sample.style.color=categoryInk(hex);
        sample.textContent="Aa · "+hex.toUpperCase();
        sliders.forEach((slider,i)=>{
            slider.value=parseInt(hex.slice(1+i*2,3+i*2),16);
            slider.previousElementSibling.textContent=slider.dataset.name+" "+slider.value;
        });
        if(palette)for(const button of palette.children){
            button.setAttribute("aria-pressed",String(button.dataset.color===hex));
            button.onclick=()=>update(button.dataset.color);
        }
    };
    color.oninput=color.onchange=()=>update(color.value);
    code.oninput=()=>{
        const raw=code.value.trim().replace(/^#/,"");
        if(/^[0-9a-f]{6}$/i.test(raw))update("#"+raw,true);
        else code.setCustomValidity("Bitte sechs Zeichen von 0 bis 9 oder A bis F eingeben.");
    };
    code.oninvalid=()=>{details.open=true;};
    for(const slider of sliders)slider.oninput=()=>update("#"+sliders.map(s=>Number(s.value).toString(16).padStart(2,"0")).join(""));
    details.open=false;
    update(initial);
}

function openCategoryEditor(list, cat, index) {
    const el = id => document.getElementById(id);
    const dialog = el("categoryDialog");
    const meta = list.categoryMeta[cat] || {};
    const color = el("categoryColor");
    const emoji = el("categoryEmoji");
    const name = el("categoryName");
    name.value = categoryLabel(list, cat);
    emoji.value = meta.emoji || "📦";
    const palette = el("categoryColors");
    palette.replaceChildren();
    for (const [label, value] of [["Blau","#c9e6ff"],["Grün","#c7edce"],["Gelb","#ffe398"],
        ["Orange","#ffc69f"],["Rosa","#fac4dc"],["Lila","#dbceff"]]) {
        const swatch = document.createElement("button");
        swatch.type = "button";
        swatch.style.backgroundColor = value;
        swatch.setAttribute("aria-label", label);
        palette.appendChild(swatch);
        swatch.dataset.color = value;
    }
    bindCategoryTint(color,meta.color,palette);
    const removal = el("categoryRemoval");
    const destination = el("categoryDestination");
    removal.open = false;
    removal.hidden = list.categories.length === 1;
    el("categoryProtected").hidden = !removal.hidden;
    destination.replaceChildren(...list.categories.filter(c => c !== cat).map(c => new Option(categoryLabel(list, c), c)));
    const finish = () => {
        dialog.close();
        const rows = els.categoryEditor.children;
        rows[Math.min(index, rows.length-1)].querySelector(".category-edit").focus();
    };
    el("categoryCancel").onclick = () => dialog.close();
    el("categoryForm").onsubmit = event => {
        event.preventDefault();
        if (editCategory(cat, name.value, color.value, emoji.value)) finish();
    };
    removal.querySelector(".cat-delete").onclick = async () => {
        const target = destination.value;
        if (!target || !await askConfirm("„" + categoryLabel(list, cat) + "“ löschen? Artikel, frühere Einkäufe und gespeicherte Favoriten wechseln zu „" + categoryLabel(list, target) + "“.", "Kategorie löschen?")) return;
        if (deleteCategory(cat, target)) finish();
    };
    dialog.showModal();
    dialog.scrollTop = 0;
}

//
// HILFSFUNKTION
//
function categoryLabel(list, cat) {
    const label = list.categoryMeta?.[cat]?.label;
    const str = typeof label === "string" && label.toLowerCase() === cat.toLowerCase() ? label : cat;
    return str.charAt(0).toUpperCase() + str.slice(1);
}
