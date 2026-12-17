// Session-only shopping view. Use the existing check handlers for storage and permissions.
const byId = id => document.getElementById(id);
const body = document.body;
const bar = byId("tripBar"), options = byId("tripOptions"), undo = byId("tripUndo");
const awake = byId("tripAwake"), buzz = byId("tripBuzz");
const status = byId("tripStatus");
let section, previous, lock, pending = false;
const preferences = ["tripContrast","tripAmount","tripAwake","tripBuzz"].map(byId);
awake.disabled = !navigator.wakeLock?.request;
const duration = byId("buzzDuration"), buzzStatus = byId("buzzStatus");
const durations = [...duration.options].map(option => option.value);
buzz.disabled = typeof navigator.vibrate !== "function";
byId("displayBuzz").disabled = byId("buzzControls").hidden = buzz.disabled;
if (buzz.disabled) {
    buzzStatus.textContent = "Dieser Browser unterstützt keine Vibration.";
} else {
    try {
        const saved = localStorage.getItem("pantilist.buzzDuration");
        if (durations.includes(saved)) duration.value = saved;
    } catch {}
    duration.onchange = () => {
        buzzStatus.textContent = "";
        try { localStorage.setItem("pantilist.buzzDuration", duration.value); } catch {}
    };
    byId("buzzTest").onclick = () => {
        buzzStatus.textContent = vibrate()
            ? "Test angefordert. Nichts gespürt? Prüfe die Vibrationseinstellungen deines Geräts."
            : "Vibration nicht möglich. Prüfe Browser und Geräteeinstellungen.";
    };
    document.addEventListener("pantilist:checked", () => {
        if (buzz.checked) vibrate();
    });
}

function vibrate() {
    try { return navigator.vibrate(Number(duration.value)); }
    catch { return false; }
}
for (const input of preferences) {
    if (input.disabled) input.parentElement.append(" (nicht verfügbar)");
    else {
        try { input.checked = localStorage.getItem("pantilist."+input.id) === "1"; } catch {}
        input.onchange = () => {
            try { localStorage.setItem("pantilist."+input.id, input.checked ? "1" : "0"); } catch {}
            apply();
        };
    }
}

for (const name of ["Amount","Contrast","Buzz"]) {
    const display = byId("display"+name), trip = byId("trip"+name);
    display.checked = trip.checked;
    display.onchange = () => { trip.checked = display.checked; trip.onchange(); };
    trip.addEventListener("change",()=>{ display.checked = trip.checked; });
}
apply();

function needsLock() {
    return section && awake.checked && !document.hidden;
}
async function updateLock() {
    status.textContent = "";
    if (!needsLock()) {
        const old = lock;
        lock = null;
        await old?.release().catch(()=>{});
        return;
    }
    if (pending || lock) return;
    pending = true;
    try {
        const token = await navigator.wakeLock.request("screen");
        if (!needsLock()) { await token.release(); return; }
        lock = token;
        token.addEventListener("release", () => {
            if (lock !== token) return;
            lock = null;
            if (needsLock()) status.textContent = "Bildschirm kann sich ausschalten.";
        });
    } catch {
        if (needsLock()) status.textContent = "Bildschirm kann sich ausschalten.";
    } finally { pending = false; }
}
function apply() {
    body.classList.toggle("trip", !!section);
    body.classList.toggle("trip-contrast", byId("tripContrast").checked);
    body.classList.toggle("trip-amount", byId("tripAmount").checked);
    updateLock();
}
function lastCheck() {
    if (!previous || !section) return;
    return [...section.querySelectorAll(".item-check")].find(button =>
        button.tripKey === previous.key && button.getAttribute("aria-checked") !== previous.before);
}
function refresh() {
    if (!section) return;
    if (section.hidden) { finish(); return; }
    for (const button of section.querySelectorAll("button.item-quantity")) {
        if (button.nextElementSibling?.classList.contains("trip-copy")) continue;
        const copy = document.createElement("span");
        copy.className = "item-quantity trip-copy";
        copy.textContent = button.textContent;
        button.after(copy);
    }
    const check = lastCheck();
    undo.disabled = !check || check.disabled;
    undo.title = check ? check.getAttribute("aria-label") : "";
}
const observer = new MutationObserver(refresh);
function finish() {
    if (!section) return;
    observer.disconnect();
    const current = section;
    for (const copy of current.querySelectorAll(".trip-copy")) copy.remove();
    byId("listSelect").inert = false;
    section = previous = null;
    options.close();
    bar.hidden = true;
    apply();
    current.querySelector(".trip-start").focus({preventScroll:true});
}
for (const start of document.querySelectorAll(".trip-start")) {
    start.onclick = () => {
        section = start.closest(".list-section");
        const search = byId("searchInput");
        search.value = "";
        search.dispatchEvent(new Event("input"));
        search.closest("details").open = false;
        for (const controls of section.querySelectorAll(".item-quantity-controls")) controls.hidden = true;
        for (const button of section.querySelectorAll("button.item-quantity")) button.setAttribute("aria-expanded","false");
        byId("listSelect").inert = true;
        bar.hidden = false;
        apply();
        observer.observe(section,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden","disabled","aria-checked"]});
        refresh();
        byId("tripSettings").focus({preventScroll:true});
    };
}
document.addEventListener("click", event => {
    const button = event.target.closest(".item-check");
    if (!section || !button || !section.contains(button) || button.disabled) return;
    previous = {key:button.tripKey, before:button.getAttribute("aria-checked")};
},true);
undo.onclick = () => {
    const button = lastCheck();
    if (!button || button.disabled) return;
    button.click();
    previous = null;
    refresh();
};
byId("tripSettings").onclick = () => options.showModal();
byId("tripFinish").onclick = finish;
document.addEventListener("visibilitychange",updateLock);
window.addEventListener("pagehide",finish);
