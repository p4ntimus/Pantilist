import { state } from "./state.js";
import { saveLists } from "./storage.js";
import { renderUI, renderFavoritesEditor, renderFavoritesMain } from "./ui.js";

//
// DRAG & DROP – KATEGORIEN (innerhalb der aktiven Liste)
//
let dragCatIndex = null;

export function onCatDragStart(e) {
    dragCatIndex = Number(e.currentTarget.dataset.index);
    e.dataTransfer.effectAllowed = "move";
}

export function onCatDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
}

export function onCatDrop(e) {
    e.preventDefault();
    const targetIndex = Number(e.currentTarget.dataset.index);

    if (dragCatIndex === null) return;
    if (dragCatIndex === targetIndex) {
        dragCatIndex = null;
        return;
    }

    const from=dragCatIndex;dragCatIndex=null;
    moveCategory(from,targetIndex);
}

export function moveCategory(from,to) {
    const list=state.lists[state.activeList],previous=list.categories;
    if(!Number.isInteger(from)||!Number.isInteger(to)||from<0||to<0||from>=previous.length||to>=previous.length||from===to)return false;
    list.categories=[...previous];
    const moved=list.categories.splice(from,1)[0];list.categories.splice(to,0,moved);
    try{saveLists();}catch{list.categories=previous;return false;}
    renderUI();return true;
}

//
// DRAG & DROP – FAVORITEN (innerhalb der aktiven Kategorie)
//
let dragFavIndex = null;

export function onFavDragStart(e) {
    dragFavIndex = Number(e.currentTarget.dataset.index);
    e.dataTransfer.effectAllowed = "move";
}

export function onFavDragOver(e) {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
}

export function onFavDrop(e) {
    e.preventDefault();
    const targetIndex = Number(e.currentTarget.dataset.index);

    if (dragFavIndex === null) return;
    if (dragFavIndex === targetIndex) {
        dragFavIndex = null;
        return;
    }

    const list = state.lists[state.activeList];
    const favs = list.favorites[state.activeCategory] || [];

    const moved = favs.splice(dragFavIndex, 1)[0];
    favs.splice(targetIndex, 0, moved);

    dragFavIndex = null;

    saveLists();
    renderFavoritesEditor();
    renderFavoritesMain();
}
