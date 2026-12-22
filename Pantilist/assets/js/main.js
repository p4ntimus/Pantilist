import { loadData, saveLists } from "./storage.js";
import { state } from "./state.js";
import { askName, askConfirm, notify } from "./dialogs.js";
import { bindBackup } from "./backup.js";
import { bindRecovery, watchStorage } from "./recovery.js";
import { bindFamily } from "./family-ui.js";

import { renderUI, renderListSelector } from "./ui.js";
import { addItem, clearDone, filterList } from "./list.js";
import { saveNewCategory } from "./categories.js";
import { 
    openSettings, closeSettings, applySavedSettings,
    changeTheme, changeSize
} from "./settings.js";

//
// Zufalls‑Pastellfarbe (HEX)
//
function randomPastelColor() {
    const hue = Math.floor(Math.random() * 360);
    const saturation = 80;
    const lightness = 85;

    const a = saturation * Math.min(lightness, 100 - lightness) / 10000;
    const f = n => {
        const k = (n + hue / 30) % 12;
        const color = lightness/100 - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
        return Math.round(255 * color);
    };

    const r = f(0);
    const g = f(8);
    const b = f(4);

    return "#" + [r, g, b]
        .map(x => x.toString(16).padStart(2, "0"))
        .join("");
}

const normalizeName = value => value.trim().replace(/\s+/g, " ").toLocaleLowerCase("de-DE");
const nameExists = (name, exceptId = null) => Object.entries(state.lists)
    .some(([id, list]) => id !== exceptId && normalizeName(list.name) === normalizeName(name));

function initUpdates() {
    if (!("serviceWorker" in navigator)) return;
    const button = document.getElementById("updateAppBtn");
    const status = document.getElementById("updateStatus");
    const hint = document.getElementById("updateHint");
    if (hint) hint.onclick = () => openSettings("prefsAbout");
    let requested = false;
    navigator.serviceWorker.register("./service-worker.js", {updateViaCache:"none"}).then(registration => {
        if (!button || !status) return;
        button.hidden = false;
        const showWaiting = () => {
            const ready = !!(registration.waiting && navigator.serviceWorker.controller);
            if (hint) hint.hidden = !ready;
            button.textContent = ready ? "Update installieren" : "Update prüfen";
            if (ready) status.textContent = "Eine neue Version ist verfügbar.";
        };
        navigator.serviceWorker.addEventListener("controllerchange", () => {
            showWaiting();
            status.textContent = "";
            if (requested) window.location.reload();
        });
        navigator.serviceWorker.addEventListener("message", event => {
            if (event.data?.type === "UPDATE_BLOCKED") {
                requested = false;
                button.disabled = false;
                status.textContent = "Bitte alle anderen Pantilist-Tabs schließen und erneut versuchen.";
            }
        });
        const watchInstall = () => {
            const worker = registration.installing;
            worker?.addEventListener("statechange", () => {
                if (worker.state === "redundant" && !registration.waiting) {
                    status.textContent = "Update konnte nicht geladen werden. Bitte erneut prüfen.";
                }
                showWaiting();
            });
        };
        registration.addEventListener("updatefound", watchInstall);
        watchInstall();
        button.onclick = async () => {
            if (requested || button.disabled) return;
            if (registration.waiting && navigator.serviceWorker.controller) {
                if (!await askConfirm("Update installieren? Bereits gespeicherte Listen bleiben erhalten. Noch nicht hinzugefügte Eingaben können verloren gehen.")) return;
                if (!registration.waiting) return;
                requested = true;
                button.disabled = true;
                status.textContent = "Update wird installiert …";
                registration.waiting.postMessage({type:"ACTIVATE_UPDATE"});
                return;
            }
            button.disabled = true;
            status.textContent = "Suche nach Updates …";
            try {
                await registration.update();
                status.textContent = registration.waiting || registration.installing ? "Update wird vorbereitet …" : "Keine neue Version gefunden.";
                showWaiting();
            } catch {
                status.textContent = "Updateprüfung nicht möglich. Bitte Internetverbindung prüfen.";
            } finally { button.disabled = false; }
        };
        showWaiting();
        const check = () => registration.update().catch(() => {});
        window.addEventListener("focus", check);
    }).catch(error => {
        if (status) status.textContent = "Updateprüfung momentan nicht verfügbar.";
        console.warn("Offline-Funktion konnte nicht aktiviert werden.", error);
    });
}

//
// START
//
window.addEventListener("DOMContentLoaded", () => {
    initUpdates();
    const news=document.getElementById("releaseNews");
    const initialHash=window.location?.hash;
    const direct=["#neu","#system"].includes(initialHash)&&!location.search;
    if(direct)history.replaceState(history.state,"",location.pathname);
    const build=document.getElementById("appBuild").textContent;
    const seen="pantilist:release";
    function showNews(system=false){
        document.getElementById("releaseNotes").hidden=system;
        document.getElementById("systemNotes").hidden=!system;
        document.getElementById("newsHeadline").textContent=system?"Systemhinweis":"Was ist neu?";
        if(!news.open)news.showModal();
        news.scrollTop=0;
        if(!system)try{localStorage.setItem(seen,build);}catch{}
    }
    document.getElementById("releaseOpen").onclick=()=>showNews();
    document.getElementById("systemOpen").onclick=()=>showNews(true);
    navigator.serviceWorker?.addEventListener("message",e=>{
        if(e.data?.type==="OPEN_RELEASE")showNews();
        if(e.data?.type==="OPEN_SYSTEM")showNews(true);
    });
    let updated=false,firstVisit=false;
    try{
        const previous=localStorage.getItem(seen);
        updated=previous?previous!==build:!!localStorage.getItem("pantilist_lists_v2");
        if(!updated&&!previous){
            firstVisit=!initialHash&&!window.location?.search;
            localStorage.setItem(seen,build);
        }
    }catch{}
    const logo = document.getElementById("brandLogo");
    const choice = document.getElementById("brandChoice");
    if (logo && choice) {
        const logoKey = "pantilist_header_logo";
        try {
            if (localStorage.getItem(logoKey) === "bag") choice.value = "bag";
        } catch { /* Use the original logo when storage is unavailable. */ }
        logo.dataset.logo = choice.value;
        choice.addEventListener("change", () => {
            logo.dataset.logo = choice.value;
            try {
                localStorage.setItem(logoKey, choice.value);
            } catch {
                notify("Die Logoauswahl gilt nur bis zum Neuladen.");
            }
        });
    }


    //
    // 1. Daten laden + Migration
    //
    if (!loadData()) {
        const message = document.createElement("p");
        message.setAttribute("role", "alert");
        message.textContent = "Deine gespeicherten Listen konnten nicht sicher geladen werden. Die vorhandenen Daten wurden nicht absichtlich gelöscht. Bitte lösche keine Browserdaten und starte die App erneut, wenn der Speicher wieder verfügbar ist.";
        document.querySelector("main").replaceChildren(message);
        document.querySelectorAll("button, input, select").forEach(element => {
            element.disabled = true;
        });
        bindRecovery();
        return;
    }
    watchStorage();
    if(direct)showNews(initialHash==="#system");
    else if(updated&&!initialHash&&!location.search){
        queueMicrotask(()=>{
            if(!document.querySelector("dialog[open]")&&localStorage.getItem(seen)!==build)showNews();
        });
    }

    //
    // 2. UI aufbauen
    //
    renderUI();
    const welcome=document.getElementById("firstPrivacy");
    if(firstVisit&&welcome){
        welcome.hidden=false;
        const hide=()=>{welcome.hidden=true;};
        document.getElementById("dismissPrivacy").addEventListener("click",()=>{
            hide();
            document.getElementById("activeListName")?.focus();
        });
        document.querySelector(".shopping-nav")?.addEventListener("click",hide,{once:true});
        document.querySelector("header")?.addEventListener("click",hide,{once:true});
    }

    //
    // 3. gespeicherte Settings anwenden
    //
    applySavedSettings();

    //
    // 4. Events verbinden
    //

    // --- LISTEN AUSWAHL ---
    const family = bindFamily();
    const listSelect = document.getElementById("listSelect");
    const addListBtn = document.getElementById("addListBtn");

    const picker = document.getElementById("listPicker");
    const management = document.getElementById("listManagement");
    const listOptions = document.getElementById("listPickerOptions");
    function closeListPicker(focus = true) {
        picker.hidden = true;
        management.open = false;
        listSelect.setAttribute("aria-expanded", "false");
        if (focus) listSelect.focus();
    }
    function dismissListPicker(event) {
        if (event.key === "Escape" && !picker.hidden) {
            event.preventDefault();
            closeListPicker();
        }
    }
    listSelect.addEventListener("keydown", dismissListPicker);
    picker.addEventListener("keydown", dismissListPicker);
    // A modal makes its siblings inert. Keep one live navigation inside the top section.
    const nav = document.querySelector(".shopping-nav");
    const navHome = document.createComment("Main navigation");
    nav.before(navHome);
    const familyPanel = document.getElementById("familyPanel");
    const settingsPanel = document.getElementById("settingsPanel");
    const sections = new Map([
        [familyPanel, nav.querySelector("#familyOpen")],
        [settingsPanel, nav.querySelector(".settings-btn")]
    ]);
    const listsButton = nav.querySelector("#openShoppingList");
    function placeNav() {
        const panel = familyPanel.open ? familyPanel : settingsPanel.open ? settingsPanel : null;
        const previous = nav.parentElement;
        if (panel && previous !== panel) panel.append(nav);
        if (!panel && previous !== navHome.parentElement) navHome.after(nav);
        const current = sections.get(panel) || listsButton;
        for (const button of nav.querySelectorAll("button")) {
            if (button === current) button.setAttribute("aria-current", "page");
            else button.removeAttribute("aria-current");
        }
        if (!panel && sections.has(previous) && !document.querySelector("dialog[open]")) {
            sections.get(previous).focus({preventScroll:true});
        }
    }
    const navObserver = new MutationObserver(placeNav);
    for (const panel of sections.keys()) navObserver.observe(panel, {attributes:true, attributeFilter:["open"]});
    placeNav();
    nav.addEventListener("click", event => {
        if (!picker.hidden) closeListPicker(false);
        const button = event.target.closest("button");
        if (!button) return;
        for (const [panel, trigger] of sections) {
            if (!panel.open) continue;
            if (button === trigger) {
                event.stopPropagation();
                break;
            }
            panel.close();
        }
        placeNav();
    }, true);
    listSelect.onclick = () => {
        if (!picker.hidden) {
            closeListPicker();
            return;
        }
        listOptions.replaceChildren();
        for (const [id, list] of Object.entries(state.lists)) {
            const option = document.createElement("button");
            option.type = "button";
            option.textContent = list.name;
            if (id === state.activeList && !family?.active()) {
                option.setAttribute("aria-current", "true");
            }
            option.onclick = () => {
                if (id !== state.activeList) {
                    const previousList = state.activeList;
                    const previousCategory = state.activeCategory;
                    state.activeList = id;
                    state.activeCategory = list.categories[0];
                    try {
                        saveLists();
                    } catch {
                        state.activeList = previousList;
                        state.activeCategory = previousCategory;
                        notify("Die Listenauswahl konnte nicht gespeichert werden.");
                        return;
                    }
                    renderUI();
                }
                family?.leave();
                closeListPicker();
            };
            listOptions.append(option);
        }
        picker.hidden = false;
        family?.options(listOptions,closeListPicker);
        listOptions.scrollTop = 0;
        listSelect.setAttribute("aria-expanded", "true");
    };

    if (addListBtn) {
        addListBtn.onclick = async () => {
            closeListPicker();
            const name = (await askName("Name der neuen Liste?"))?.trim();
            if (!name) return;

            const normalizedName = normalizeName(name);
            const baseId = normalizedName.replace(/\s+/g, "_");
            const duplicateName = nameExists(name);

            // Namen prüfen; IDs bleiben beim Umbenennen erhalten.
            if (baseId in Object.prototype || duplicateName) {
                notify("Eine Liste mit diesem Namen existiert bereits oder der Name ist reserviert.");
                return;
            }

            let id = baseId;
            for (let suffix = 2; Object.hasOwn(state.lists, id); suffix++) {
                id = baseId + "_" + suffix;
            }
            const previousList=state.activeList,previousCategory=state.activeCategory;
            state.lists[id] = {
                name,
                categories: ["allgemein"],
                items: [], // ⭐ GLOBAL
                favorites: { allgemein: [] },
                categoryMeta: {
                    allgemein: {
                        color: randomPastelColor(),
                        emoji: "📦"
                    }
                }
            };

            state.activeList = id;
            state.activeCategory = "allgemein";

            try{saveLists();}catch{delete state.lists[id];state.activeList=previousList;state.activeCategory=previousCategory;return;}
            family?.leave();
            renderUI();
        };
    }

    // Listen-ID beim Umbenennen beibehalten, damit keine Referenzen verloren gehen.
    const renameListBtn = document.getElementById("renameListBtn");
    if (renameListBtn) renameListBtn.onclick = async () => {
        closeListPicker();
        const list = state.lists[state.activeList];
        const name = (await askName("Neuer Listenname?", list.name))?.trim();
        if (!name || name === list.name) return;
        if (nameExists(name, state.activeList)) {
            notify("Eine Liste mit diesem Namen existiert bereits.");
            return;
        }
        const previousName = list.name;
        list.name = name;
        try { saveLists(); } catch { list.name = previousName; return; }
        renderUI();
    };

    const deleteListBtn = document.getElementById("deleteListBtn");
    if (deleteListBtn) deleteListBtn.onclick = async () => {
        closeListPicker();
        const ids = Object.keys(state.lists);
        if (ids.length <= 1) {
            notify("Mindestens eine Einkaufsliste muss erhalten bleiben.");
            return;
        }
        const id = state.activeList;
        const list = state.lists[id];
        if (!await askConfirm('Liste "' + list.name + '" mit allen Artikeln, Favoriten und Historie endgültig löschen?')) return;
        const previousLists = state.lists;
        const previousCategory = state.activeCategory;
        state.lists = Object.fromEntries(Object.entries(previousLists).filter(([key]) => key !== id));
        state.activeList = ids.find(key => key !== id);
        state.activeCategory = state.lists[state.activeList].categories[0];
        try { saveLists(); } catch {
            state.lists = previousLists;
            state.activeList = id;
            state.activeCategory = previousCategory;
            return;
        }
        family?.leave();
        renderUI();
    };

    // --- Settings Button ---
    const settingsBtn   = document.querySelector(".settings-btn");
    const closeBtn      = document.querySelector(".close-btn");

    if (settingsBtn) settingsBtn.addEventListener("click", openSettings);
    if (closeBtn) closeBtn.addEventListener("click", () => {
        closeSettings();
        // Return the trigger before the native close event fires on the next frame.
        placeNav();
        settingsBtn.focus({preventScroll:true});
    });

    // --- Items ---
    const itemInput = document.getElementById("itemInput");
    document.getElementById("openShoppingList").addEventListener("click", () => {
        listSelect.scrollIntoView({block: "start"});
    });
    const addPanel = document.getElementById("addItemPanel");
    const openAddItem = document.getElementById("openAddItem");
    openAddItem.addEventListener("click", () => {
        if (family?.active()) return family.compose();
        const list = state.lists[state.activeList];
        document.getElementById("addItemListName").textContent = list.name;
        addPanel.showModal();
        itemInput.focus();
    });
    document.getElementById("closeAddItem").addEventListener("click", () => addPanel.close());
    itemInput.addEventListener("keydown", e => {
        if (e.key === "Enter" && !e.isComposing) addItem();
    });

    
    const addBtn = document.querySelector(".add-btn");
    if (addBtn) addBtn.onclick = () => addItem();
    // --- Kategorien ---
    const catInput = document.getElementById("catInput");
    catInput.addEventListener("keydown", e => {
        if (e.key === "Enter" && !e.isComposing) saveNewCategory();
    });

    document.getElementById("catAddBtn").onclick = saveNewCategory;

    // --- Suche ---
    document.getElementById("searchInput").addEventListener("input", () => family?.active() ? family.filter() : filterList());

    // --- Settings ---
    document.getElementById("themeSelect").addEventListener("change", changeTheme);
    document.getElementById("sizeSelect").addEventListener("change", changeSize);

    // --- Liste ---
    document.querySelector(".clear-done").onclick = clearDone;
    bindBackup();
});
