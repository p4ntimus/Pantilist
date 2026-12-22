import { state } from "./state.js";
import { normalizeHistory } from "./history.js";
import { notify } from "./dialogs.js";

const STORAGE_KEY = "pantilist_lists_v2";
const BACKUP_KEY = "pantilist_lists_v2_backup_before_migration";
const THEME_KEY = "shoppingTheme";
const SIZE_KEY = "shoppingSize";
const LEGACY_KEYS = ["shoppingLists_v5", "shoppingCategories_v5", "shoppingFavorites_v5"];
const isRecord = value => value !== null && typeof value === "object" && !Array.isArray(value);
const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
const safeKey = key => typeof key === "string" && key.trim() !== "" && !(key in Object.prototype);
let writable = false;
let loadedRaw = null;
let recoveryRaw = null;
let recoveryAllowed = false;
let conflictHandler = null;

export function onStorageConflict(handler){conflictHandler=handler;}
export function checkStorageFresh(){
    if(!writable)return false;
    let current;
    try{current=localStorage.getItem(STORAGE_KEY);}catch{current=undefined;}
    if(current===loadedRaw)return true;
    writable=false;recoveryAllowed=false;
    conflictHandler?.();
    return false;
}


function requireData(condition, message) {
    if (!condition) throw new Error(message);
}

function normalizeItem(item, category) {
    const value = typeof item === "string" ? { text: item } : item;
    requireData(isRecord(value), "Ungültiger Artikel");
    return {
        ...value,
        text: typeof value.text === "string" && value.text.trim() ? value.text : "Unbenannt",
        count: Number.isFinite(Number(value.count)) && Number(value.count) > 0 ? Number(value.count) : 1,
        done: value.done === true,
        category,
        unit: typeof value.unit === "string" && value.unit.trim() ? value.unit : "Stück"
    };
}

function normalizeList(list) {
    requireData(isRecord(list), "Ungültige Liste");
    const categories = [];
    function addCategory(cat) {
        requireData(safeKey(cat), "Ungültiger Kategoriename");
        if (!categories.includes(cat)) categories.push(cat);
        return cat;
    }
    if (list.categories !== undefined) {
        requireData(Array.isArray(list.categories), "Ungültige Kategorien");
        list.categories.forEach(addCategory);
    }
    const items = list.items ?? [];
    const favorites = list.favorites ?? {};
    const meta = list.categoryMeta ?? {};
    requireData(Array.isArray(items) || isRecord(items), "Ungültige Artikeldaten");
    requireData(isRecord(favorites) && isRecord(meta), "Ungültige Favoriten oder Metadaten");
    if (isRecord(items)) Object.keys(items).forEach(addCategory);
    Object.keys(favorites).forEach(addCategory);
    Object.keys(meta).forEach(addCategory);
    if (Array.isArray(items)) {
        items.forEach(item => {
            if (isRecord(item) && typeof item.category === "string" && item.category.trim()) addCategory(item.category);
        });
    }
    if (!categories.length) addCategory("sonstiges");
    const normalizedItems = [];
    if (Array.isArray(items)) {
        items.forEach(item => normalizedItems.push(normalizeItem(item, isRecord(item) && categories.includes(item.category) ? item.category : categories[0])));
    } else {
        for (const [cat, entries] of Object.entries(items)) {
            requireData(Array.isArray(entries), "Ungültige Artikelliste");
            entries.forEach(item => normalizedItems.push(normalizeItem(item, cat)));
        }
    }
    const normalizedFavorites = {};
    const categoryMeta = {};
    for (const cat of categories) {
        const entries = own(favorites, cat) ? favorites[cat] : [];
        requireData(Array.isArray(entries), "Ungültige Favoritenliste");
        normalizedFavorites[cat] = entries.map(f => {
            const value = typeof f === "string" ? { text: f } : f;
            requireData(isRecord(value), "Ungültiger Favorit");
            return {...value, text: typeof value.text === "string" && value.text.trim() ? value.text : "Unbenannt", category: cat};
        });
        const m = own(meta, cat) ? meta[cat] : {};
        requireData(isRecord(m), "Ungültige Kategorie-Metadaten");
        categoryMeta[cat] = {...m,
            color: typeof m.color === "string" && /^#[0-9a-f]{6}$/i.test(m.color) ? m.color : "#ffd966",
            emoji: typeof m.emoji === "string" ? m.emoji : "📦"
        };
    }
    return {...list, name: typeof list.name === "string" && list.name.trim() ? list.name : "Unbenannte Liste",
        categories, items: normalizedItems, favorites: normalizedFavorites, categoryMeta,
        ...(list.history === undefined ? {} : {history:normalizeHistory(list.history,categories)})};
}

function normalizeData(data) {
    requireData(isRecord(data) && isRecord(data.lists) && Object.keys(data.lists).length > 0, "Ungültige Einkaufslistendaten");
    const lists = {};
    for (const [id, list] of Object.entries(data.lists)) {
        requireData(safeKey(id), "Ungültige Listen-ID");
        lists[id] = normalizeList(list);
    }
    const activeList = typeof data.activeList === "string" && own(lists, data.activeList) ? data.activeList : Object.keys(lists)[0];
    const categories = lists[activeList].categories;
    const activeCategory = categories.includes(data.activeCategory) ? data.activeCategory : categories[0];
    return {lists, activeList, activeCategory};
}

function readLegacy() {
    const [listsRaw, categoriesRaw, favoritesRaw] = LEGACY_KEYS.map(key => localStorage.getItem(key));
    if ([listsRaw, categoriesRaw, favoritesRaw].every(value => value === null)) return null;
    const items = listsRaw === null ? {} : JSON.parse(listsRaw);
    const custom = categoriesRaw === null ? [] : JSON.parse(categoriesRaw);
    const favorites = favoritesRaw === null ? [] : JSON.parse(favoritesRaw);
    requireData(isRecord(items) && Array.isArray(custom) && Array.isArray(favorites), "Ungültige ältere Daten");
    const categories = [...new Set(["haushalt", "drogerie", "sonstiges", ...custom])];
    return {lists: {default: {name: "Standardliste", categories, items, favorites: {haushalt: favorites}}}, activeList: "default", activeCategory: "haushalt"};
}

// Bei Lesefehlern keine Standarddaten über bestehende Daten schreiben.
export function loadData() {
    writable = false;
    recoveryAllowed=false;
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        loadedRaw=raw;recoveryRaw=raw;recoveryAllowed=true;
        const source = raw === null ? readLegacy() : JSON.parse(raw);
        if (source === null && raw === null) {
            initializeDefaults();
        } else {
            const normalized = normalizeData(source);
            Object.assign(state, normalized);
            if (raw !== null && JSON.stringify(source) !== JSON.stringify(normalized)) {
                if (localStorage.getItem(BACKUP_KEY) === null) localStorage.setItem(BACKUP_KEY, raw);
            }
            // Alte v5-Schlüssel bleiben als Sicherung erhalten.
        }
        writable = true;
        saveLists();
        recoveryAllowed=false;
    } catch (error) {
        writable = false;
        console.error("Einkaufslisten konnten nicht sicher geladen werden.", error);
        return false;
    }
    try {
        const theme = localStorage.getItem(THEME_KEY);
        const size = localStorage.getItem(SIZE_KEY);
        if (["default", "forest", "diablo", "blackfantasy", "unicorn", "coreblue"].includes(theme)) state.theme = theme;
        state.size = ["compact", "normal", "large", "xlarge"].includes(size) ? size : "normal";
    } catch (error) {
        console.warn("Einstellungen konnten nicht geladen werden.", error);
    }
    return true;
}

function initializeDefaults() {
    state.lists = {
        default: {
            name: "Standardliste",
            categories: ["haushalt", "essen", "trinken", "drogerie", "sonstiges"],
            items: [], // ⭐ GLOBAL
            favorites: {
                haushalt: [],
                essen: [],
                trinken: [],
                drogerie: [],
                sonstiges: []
            },
            categoryMeta: {
                haushalt:  { color: "#e1e9fa", emoji: "🧽" },
                essen:     { color: "#d9f4d8", emoji: "🍎" },
                trinken:   { color: "#dceefc", emoji: "🥤" },
                drogerie:  { color: "#f4d9ee", emoji: "🧴" },
                sonstiges: { color: "#ffd966", emoji: "📦" }
            }
        }
    };

    state.activeList = "default";
    state.activeCategory = "haushalt";
}

export function saveLists() {
    if (!checkStorageFresh()) throw new Error("Speicherung gesperrt: Daten nicht aktuell oder nicht sicher geladen.");
    const data = {lists: state.lists, activeList: state.activeList, activeCategory: state.activeCategory};
    try {
        const next=JSON.stringify(data);
        if(next!==loadedRaw)localStorage.setItem(STORAGE_KEY,next);
        loadedRaw=next;
    } catch (error) {
        notify("Speichern fehlgeschlagen. Die Änderung ist nicht dauerhaft gespeichert.");
        throw error;
    }
}

export function saveTheme() {
    localStorage.setItem(THEME_KEY, state.theme);
}

export function saveSize() {
    localStorage.setItem(SIZE_KEY, state.size);
}

const BACKUP_FORMAT="pantilist-backup";
export function exportBackup(){
    if(!checkStorageFresh())throw Error("Daten nicht aktuell oder nicht sicher geladen.");
    return JSON.stringify({format:BACKUP_FORMAT,version:1,exportedAt:new Date().toISOString(),
        data:{lists:state.lists,activeList:state.activeList,activeCategory:state.activeCategory}},null,2);
}
function decodeBackup(raw){
    requireData(typeof raw==="string"&&raw.length<=5*1024*1024,"Sicherung ist zu groß.");
    const value=JSON.parse(raw);
    requireData(isRecord(value)&&value.format===BACKUP_FORMAT&&value.version===1,"Unbekanntes Sicherungsformat.");
    const data=value.data;
    requireData(isRecord(data)&&isRecord(data.lists)&&Object.keys(data.lists).length>0,"Sicherung enthält keine Listen.");
    for(const entry of Object.values(data.lists)){
        requireData(isRecord(entry)&&typeof entry.name==="string"&&entry.name.trim()&&Array.isArray(entry.categories)&&entry.categories.length&&Array.isArray(entry.items)&&isRecord(entry.favorites)&&isRecord(entry.categoryMeta),"Unvollständige Liste in Sicherung.");
        for(const item of entry.items)requireData(isRecord(item)&&typeof item.text==="string"&&item.text.trim()&&Number.isFinite(item.count)&&item.count>0&&entry.categories.includes(item.category)&&typeof item.unit==="string"&&typeof item.done==="boolean","Ungültiger Artikel in Sicherung.");
        if(entry.history!==undefined)requireData(Array.isArray(entry.history),"Ungültige Historie.");
    }
    return normalizeData(data);
}
export function inspectBackup(raw){
    const data=decodeBackup(raw),lists=Object.values(data.lists);
    return {lists:lists.length,items:lists.reduce((n,list)=>n+list.items.length,0)};
}
export function importBackup(raw){
    if(!writable)throw Error("Daten nicht sicher geladen.");
    const data=decodeBackup(raw),previous={lists:state.lists,activeList:state.activeList,activeCategory:state.activeCategory};
    const combined={...state.lists};
    const keyOf=name=>name.trim().replace(/\s+/g," ").toLocaleLowerCase("de-DE");
    const names=new Set(Object.values(combined).map(list=>keyOf(list.name)));
    let first=null;
    for(const [originalId,list] of Object.entries(data.lists)){
        let id=originalId;
        for(let i=2;Object.hasOwn(combined,id);i++)id=originalId+"_import_"+i;
        let name=list.name;
        for(let i=1;names.has(keyOf(name));i++)name=list.name+" (Import"+(i===1?"":" "+i)+")";
        names.add(keyOf(name));combined[id]={...list,name};if(first===null)first=id;
    }
    state.lists=combined;state.activeList=first;state.activeCategory=combined[first].categories[0];
    try{saveLists();}catch(error){Object.assign(state,previous);throw error;}
    return Object.keys(data.lists).length;
}

/* Raw recovery is a diagnostic export, not a regular import file. */
export function exportRecoveryRaw(){
    const keys=[STORAGE_KEY,BACKUP_KEY,...LEGACY_KEYS];
    const raw=Object.fromEntries(keys.map(key=>[key,localStorage.getItem(key)]));
    for(let i=0;i<localStorage.length;i++){
        const key=localStorage.key(i);
        if(key?.startsWith("pantilist_recovery_original_v1"))raw[key]=localStorage.getItem(key);
    }
    return JSON.stringify({format:"pantilist-recovery-raw",version:1,exportedAt:new Date().toISOString(),raw},null,2);
}
export function restoreRecoveryBackup(raw){
    if(writable||!recoveryAllowed)throw Error("Wiederherstellung nur nach fehlgeschlagenem Start möglich.");
    const data=decodeBackup(raw);
    if(localStorage.getItem(STORAGE_KEY)!==recoveryRaw)throw Error("Daten wurden inzwischen geändert. Bitte neu laden.");
    if(recoveryRaw!==null){
        const base="pantilist_recovery_original_v1";
        let key=base;
        for(let i=2;localStorage.getItem(key)!==null&&localStorage.getItem(key)!==recoveryRaw;i++)key=base+"_"+i;
        if(localStorage.getItem(key)!==recoveryRaw)localStorage.setItem(key,recoveryRaw);
    }
    if(localStorage.getItem(STORAGE_KEY)!==recoveryRaw)throw Error("Daten wurden inzwischen geändert. Bitte neu laden.");
    localStorage.setItem(STORAGE_KEY,JSON.stringify(data));
    recoveryAllowed=false;
    return Object.keys(data.lists).length;
}
