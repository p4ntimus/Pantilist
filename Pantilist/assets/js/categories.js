import { notify } from "./dialogs.js";
import { normalizeText } from "./history.js";
import { state } from "./state.js";
import { saveLists } from "./storage.js";
import { 
    renderCategoryTabs, 
    renderCategoryEditor, 
    renderList, 
    renderSuggestions
} from "./ui.js";

//
// ZUFALLS-PASTELLFARBE (HEX)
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


// Keep the list object stable for undo. Replace only fields that actually change.
function commitCategory(changes, active) {
    const list = state.lists[state.activeList];
    const previous = {...list};
    const previousActive = state.activeCategory;
    Object.assign(list, changes);
    state.activeCategory = active;
    try {
        saveLists();
    } catch {
        Object.assign(list, previous);
        state.activeCategory = previousActive;
        return false;
    }
    renderCategoryTabs();
    renderCategoryEditor();
    renderSuggestions();
    renderList();
    return true;
}

function validName(name, list, except) {
    if (!name || name in Object.prototype) {
        notify(name ? "Dieser Kategoriename ist reserviert." : "Bitte einen Namen eingeben.");
        return false;
    }
    if (list.categories.some(cat => cat !== except && cat.toLowerCase() === name)) {
        notify("Kategorie existiert bereits.");
        return false;
    }
    return true;
}

export function saveNewCategory() {
    const input = document.getElementById("catInput");
    const name = input.value.trim().toLowerCase();
    const list = state.lists[state.activeList];
    if (!validName(name, list)) return;
    if (commitCategory({
        categories: [...list.categories, name],
        favorites: {...list.favorites, [name]: []},
        categoryMeta: {...list.categoryMeta, [name]: {color: randomPastelColor(), emoji: "📦", label: input.value.trim()}}
    }, name)) {
        input.value = "";
        document.querySelector("#categoryEditor .cat-editor-item:last-child .category-edit")?.focus();
    }
}

function transfer(list, from, to) {
    const replace = item => item.category === from ? {...item, category: to} : item;
    const favorites = {...list.favorites};
    favorites[to] = [...(favorites[to] || []), ...(favorites[from] || []).map(replace)];
    delete favorites[from];
    const changes = {favorites, items: list.items.map(replace)};
    if (list.history) {
        // History is newest first. Keep its latest quantity when two records meet.
        const merged = new Map();
        for (const record of list.history.map(replace)) {
            const key = JSON.stringify([normalizeText(record.text), record.category, record.unit]);
            const previous = merged.get(key);
            merged.set(key, previous ? {
                ...previous, times: Math.min(Number.MAX_SAFE_INTEGER, previous.times + record.times)
            } : record);
        }
        changes.history = [...merged.values()];
    }
    return changes;
}

export function editCategory(cat, raw, color, emoji) {
    const list = state.lists[state.activeList];
    const name = raw.trim() === cat ? cat : raw.trim().toLowerCase();
    if (!list.categories.includes(cat) || !validName(name.toLowerCase(), list, cat)) return false;
    const categoryMeta = {...list.categoryMeta};
    delete categoryMeta[cat];
    categoryMeta[name] = {...list.categoryMeta[cat], label: raw.trim(), color, emoji: emoji.trim() || "📦"};
    const changes = {categoryMeta};
    if (name !== cat) {
        changes.categories = list.categories.map(c => c === cat ? name : c);
        Object.assign(changes, transfer(list, cat, name));
    }
    return commitCategory(changes, state.activeCategory === cat ? name : state.activeCategory);
}

export function deleteCategory(cat, destination) {
    const list = state.lists[state.activeList];
    if (!list.categories.includes(cat)) return false;
    const categories = list.categories.filter(c => c !== cat);
    if (!categories.length) {
        notify("Mindestens eine Kategorie muss erhalten bleiben.");
        return false;
    }
    const target = destination ?? categories[0];
    if (!categories.includes(target)) return false;
    const categoryMeta = {...list.categoryMeta};
    delete categoryMeta[cat];
    return commitCategory({categories, categoryMeta, ...transfer(list, cat, target)},
        state.activeCategory === cat ? target : state.activeCategory);
}
