import { notify } from "./dialogs.js";
import { state } from "./state.js";
import { saveLists } from "./storage.js";
import { renderSuggestions, renderFavoritesEditor } from "./ui.js";

//
// FAVORIT HINZUFÜGEN
//
export function saveNewFavorite(categoryOverride = null) {
    const input = document.getElementById("favInput");
    const text = input.value.trim();
    if (!text) return;

    const list = state.lists[state.activeList];
    const cat = categoryOverride || state.activeCategory;

    if (!list.favorites[cat]) list.favorites[cat] = [];

    // Prüfen, ob Favorit existiert
    const exists = list.favorites[cat].some(
        f => (f.text || "").toLowerCase() === text.toLowerCase()
    );

    if (exists) {
        notify("Favorit existiert bereits.");
        return;
    }

    // Favorit speichern
    list.favorites[cat].push({
        text,
        category: cat
    });

    saveLists();

    input.value = "";

    renderSuggestions();
    renderFavoritesEditor();
}

//
// FAVORIT LÖSCHEN
//
export function deleteFavorite(index) {
    const list = state.lists[state.activeList];
    const cat = state.activeCategory;

    if (!list.favorites[cat]) return;

    list.favorites[cat].splice(index, 1);

    saveLists();
    renderSuggestions();
    renderFavoritesEditor();
}
