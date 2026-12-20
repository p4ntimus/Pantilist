import { state } from "./state.js";
import { saveTheme, saveSize } from "./storage.js";

//
// SETTINGS PANEL
//
export function openSettings(destination) {
    const panel = document.getElementById("settingsPanel");
    if (panel.open) return;
    const menu = document.getElementById("settingsMenu");
    const back = document.getElementById("settingsBack");
    const title = document.getElementById("settingsTitle");
    const content = panel.querySelector(".settings-inner");
    const fromUpdate = destination === "prefsAbout";
    let trigger = null;
    let scroll = 0;

    const categories=menu.querySelector('[aria-controls="prefsCategories"]');
    const familyCategories=document.getElementById("familyCategories");
    const shared=()=>!document.getElementById("sharedView").hidden;
    function updateOverview() {
        categories.disabled=shared()&&familyCategories.hidden;
        categories.querySelector("small").textContent=shared()
            ? (categories.disabled?"Nur Familienadmins können die Farben ändern":"Farben und Sortierung der Familienliste")
            : "Farben und Sortierung";
        const label = id => document.getElementById(id).selectedOptions[0]?.textContent;
        const theme = label("themeSelect"), size = label("sizeSelect");
        if (theme && size) document.getElementById("displaySummary").textContent = theme + " · " + size;
        const build = document.getElementById("appBuild").textContent.split("·").pop().trim();
        document.getElementById("buildSummary").textContent = build + " · Updates";
    }

    function showPage(button) {
        if (!button) updateOverview();
        const previous = trigger;
        if (button) scroll = content.scrollTop;
        trigger = button;
        menu.hidden = !!button;
        back.hidden = !button;
        title.textContent = button ? button.dataset.title || button.querySelector("strong").textContent : "Einstellungen";
        for (const section of content.querySelectorAll("section")) {
            section.hidden = section.id !== button?.getAttribute("aria-controls");
        }
        content.scrollTop = button ? 0 : scroll;
        (previous || title).focus({preventScroll: true});
    }

    menu.onclick = event => {
        const button = event.target.closest("button");
        if (button===categories && shared()) {
            if(familyCategories.hidden){updateOverview();return;}
            panel.close();
            document.getElementById("familyOpen").click();
            if(familyCategories.hidden||!document.getElementById("familyPanel").open)return;
            document.getElementById("hubLists").click();
            familyCategories.open=true;
            familyCategories.querySelector("summary").focus({preventScroll:true});
            familyCategories.scrollIntoView({block:"start"});
            return;
        }
        if (button) showPage(button);
    };
    back.onclick = () => showPage(null);
    panel.oncancel = event => {
        if (trigger) {
            event.preventDefault();
            showPage(null);
        }
    };
    document.getElementById("settingsFamily").onclick = () => document.getElementById("familyOpen").click();
    panel.onclose = () => {
        const hint = document.getElementById("updateHint");
        const target = fromUpdate && !hint.hidden ? hint : document.querySelector(".settings-btn");
        target.focus({preventScroll: true});
    };
    showPage(fromUpdate ? menu.querySelector('[aria-controls="prefsAbout"]') : null);
    panel.showModal();
    content.scrollTop = 0;
}

export function closeSettings() {
    document.getElementById("settingsPanel").close();
}

//
// THEME WECHSELN
//
export function changeTheme() {
    const select = document.getElementById("themeSelect");
    if (!select) return;

    const theme = select.value;
    state.theme = theme;
    document.body.dataset.theme = theme;

    // Alle Themes deaktivieren
    const themes = ["default", "forest", "diablo", "blackfantasy", "unicorn", "coreblue"];
    themes.forEach(t => {
        const link = document.getElementById("theme-" + t);
        if (link) link.disabled = true;
    });

    // Gewähltes Theme aktivieren
    const active = document.getElementById("theme-" + theme);
    if (active) active.disabled = false;

    // PWA Farbe setzen
    const meta = document.getElementById("theme-color-meta");
    if (meta) {
        meta.setAttribute("content", getComputedStyle(document.body).getPropertyValue("--shop-surface").trim() || "#ffffff");
    }

    saveTheme();
}

//
// LAYOUT-GRÖSSE
//
export function changeSize() {
    const select = document.getElementById("sizeSelect");
    if (!select) return;

    const size = select.value;
    state.size = size;

    // Alte Größe entfernen
    document.body.className = document.body.className
        .replace(/size-\w+/g, "")
        .trim();

    // Neue Größe setzen
    document.body.classList.add(`size-${size}`);

    saveSize();
}

//
// INITIALISIERUNG
//
export function applySavedSettings() {
    const themeSelect = document.getElementById("themeSelect");
    const sizeSelect = document.getElementById("sizeSelect");

    if (themeSelect) themeSelect.value = state.theme;
    if (sizeSelect) sizeSelect.value = state.size;

    // Theme aktivieren
    changeTheme();

    // Größe anwenden
    changeSize();
}
