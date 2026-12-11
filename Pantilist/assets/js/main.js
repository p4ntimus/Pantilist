import { loadData, saveLists } from "./storage.js";
import { state } from "./state.js";
import { askName, askConfirm, notify } from "./dialogs.js";
import { bindBackup } from "./backup.js";
import { bindRecovery, watchStorage } from "./recovery.js";
import { bindFamily } from "./family-ui.js";

import { renderUI, renderListSelector } from "./ui.js";
import { addItem, clearDone, filterList } from "./list.js";
import { saveNewFavorite } from "./favorites.js";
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
    let requested = false;
    navigator.serviceWorker.register("./service-worker.js", {updateViaCache:"none"}).then(registration => {
        if (!button || !status) return;
        button.hidden = false;
        const showWaiting = () => {
            if (registration.waiting && navigator.serviceWorker.controller) {
                button.textContent = "Update installieren";
                status.textContent = "Eine neue Version ist verfügbar.";
            }
        };
        navigator.serviceWorker.addEventListener("controllerchange", () => {
            if (requested) window.location.reload();
        });
        navigator.serviceWorker.addEventListener("message", event => {
            if (event.data?.type === "UPDATE_BLOCKED") {
                requested = false;
                button.disabled = false;
                status.textContent = "Bitte alle anderen Pantilist-Tabs schließen und erneut versuchen.";
            }
        });
        registration.addEventListener("updatefound", () => {
            const worker = registration.installing;
            worker?.addEventListener("statechange", showWaiting);
        });
        button.onclick = async () => {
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
    }).catch(error => console.warn("Offline-Funktion konnte nicht aktiviert werden.", error));
}

//
// START
//
window.addEventListener("DOMContentLoaded", () => {
    initUpdates();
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

    //
    // 2. UI aufbauen
    //
    renderUI();

    //
    // 3. gespeicherte Settings anwenden
    //
    applySavedSettings();

    //
    // 4. Events verbinden
    //

    // --- LISTEN AUSWAHL ---
    const listSelect = document.getElementById("listSelect");
    const addListBtn = document.getElementById("addListBtn");

    const listOptions = document.getElementById("listPickerOptions");
    function closeListPicker() {
        listOptions.hidden = true;
        listSelect.setAttribute("aria-expanded", "false");
        listSelect.focus({preventScroll: true});
    }
    function dismissListPicker(event) {
        if (event.key === "Escape" && !listOptions.hidden) {
            event.preventDefault();
            closeListPicker();
        }
    }
    listSelect.addEventListener("keydown", dismissListPicker);
    listOptions.addEventListener("keydown", dismissListPicker);
    listSelect.onclick = () => {
        if (!listOptions.hidden) {
            closeListPicker();
            return;
        }
        listOptions.replaceChildren();
        for (const [id, list] of Object.entries(state.lists)) {
            const option = document.createElement("button");
            option.type = "button";
            option.textContent = list.name;
            if (id === state.activeList) {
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
                closeListPicker();
            };
            listOptions.append(option);
        }
        listOptions.hidden = false;
        listSelect.setAttribute("aria-expanded", "true");
    };

    if (addListBtn) {
        addListBtn.onclick = async () => {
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
            renderUI();
        };
    }

    // Listen-ID beim Umbenennen beibehalten, damit keine Referenzen verloren gehen.
    const renameListBtn = document.getElementById("renameListBtn");
    if (renameListBtn) renameListBtn.onclick = async () => {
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
        renderUI();
    };

    // --- Settings Button ---
    const settingsBtn   = document.querySelector(".settings-btn");
    const closeBtn      = document.querySelector(".close-btn");

    if (settingsBtn) settingsBtn.addEventListener("click", openSettings);
    if (closeBtn)    closeBtn.addEventListener("click", closeSettings);
    // Backdrop click should also close settings
    const settingsBackdrop = document.getElementById("settingsBackdrop");
    if (settingsBackdrop) settingsBackdrop.addEventListener("click", closeSettings);

    // --- Items ---
    const itemInput = document.getElementById("itemInput");
    document.getElementById("openShoppingList").addEventListener("click", () => {
        document.getElementById("shoppingList").scrollIntoView({block: "start"});
    });
    const addPanel = document.getElementById("addItemPanel");
    const openAddItem = document.getElementById("openAddItem");
    openAddItem.addEventListener("click", () => {
        const list = state.lists[state.activeList];
        document.getElementById("addItemListName").textContent = list.name;
        addPanel.showModal();
        itemInput.focus();
    });
    document.getElementById("closeAddItem").addEventListener("click", () => addPanel.close());
    itemInput.addEventListener("keydown", e => {
        if (e.key === "Enter" && !e.isComposing) addItem();
    });

    
    // --- Favoriten ---
    const addBtn = document.querySelector(".add-btn");
    if (addBtn) addBtn.onclick = () => addItem();
    const favInput = document.getElementById("favInput");
    const favCategorySelect = document.getElementById("favCategorySelect");

    favInput.addEventListener("keydown", e => {
        if (e.key === "Enter") saveNewFavorite(favCategorySelect.value);
    });

    document.getElementById("favAddBtn").onclick = () => {
        saveNewFavorite(favCategorySelect.value);
    };

    // --- Kategorien ---
    const catInput = document.getElementById("catInput");
    catInput.addEventListener("keydown", e => {
        if (e.key === "Enter") saveNewCategory();
    });

    document.getElementById("catAddBtn").onclick = saveNewCategory;

    // --- Suche ---
    document.getElementById("searchInput").addEventListener("input", filterList);

    // --- Settings ---
    document.getElementById("themeSelect").addEventListener("change", changeTheme);
    document.getElementById("sizeSelect").addEventListener("change", changeSize);

    // --- Liste ---
    document.querySelector(".clear-done").onclick = clearDone;
    bindBackup();
    bindFamily();
});
