import { savedFavorites } from "./favorites.js";
// Local, per-list suggestions; history records completed entries removed by the user.
export const normalizeText = value => String(value ?? "").trim().replace(/\s+/g," ").toLocaleLowerCase("de-DE");
const maxEntries = 200;
const validUnits = ["Stück","kg","g","l","ml","Packung","Flasche","Dose","Bund","Kasten","Beutel"];
export function parseArticle(raw) {
    const text = String(raw ?? "").trim();
    // Require an explicit unit or x, so names such as "7 Up" remain unchanged.
    const m = text.match(/^(\d+(?:[,.]\d+)?)\s*(kg|ml|g|l|liter|stück|stk\.?|packung(?:en)?|flaschen?|dosen?|kasten|bund|beutel|x|×)\s+(.+)$/i);
    if (!m) return {text,count:1,unit:"Stück"};
    const count = Number(m[1].replace(",","."));
    if (!Number.isFinite(count) || count<=0 || count>1000000) return {text,count:1,unit:"Stück"};
    const u = m[2].toLocaleLowerCase("de-DE");
    const unit = /^(x|×|stück|stk\.?)$/.test(u)?"Stück":u==="liter"?"l":u.startsWith("packung")?"Packung":u.startsWith("flasch")?"Flasche":u.startsWith("dose")?"Dose":validUnits.find(v=>v.toLowerCase()===u);
    return {text:m[3].trim(),count,unit:unit || "Stück"};
}
export function normalizeHistory(value,categories) {
    if(!Array.isArray(value)) return [];
    return value.filter(v=>v && typeof v.text==="string" && v.text.trim() && typeof v.category==="string")
        .map(v=>({text:v.text,category:categories.includes(v.category)?v.category:categories[0],
            count:Number.isFinite(v.count)&&v.count>0?v.count:1,unit:validUnits.includes(v.unit)?v.unit:"Stück",
            times:Number.isSafeInteger(v.times)&&v.times>0?v.times:1,
            lastAt:Number.isFinite(v.lastAt)?v.lastAt:0}))
        .sort((a,b)=>b.lastAt-a.lastAt).slice(0,maxEntries);
}
const keyOf = v => JSON.stringify([normalizeText(v.text),v.category,v.unit || "Stück"]);
export function rememberCompleted(list,items,now=Date.now()) {
    const records=normalizeHistory(list.history,list.categories);
    const entries=new Map(records.map(v=>[keyOf(v),v]));
    for(const item of items.filter(v=>v.done)) {
        const key=keyOf(item), prev=entries.get(key);
        entries.set(key,{text:item.text,category:item.category,count:item.count||1,unit:item.unit||"Stück",
            times:Math.min(Number.MAX_SAFE_INTEGER,(prev?.times||0)+1),lastAt:now});
    }
    return normalizeHistory([...entries.values()],list.categories);
}
// Storage keeps each unit separately. The picker shows only the latest
// quantity and unit per article/category and totals purchases across units.
export function suggestions(list, raw) {
    const query = normalizeText(parseArticle(raw).text);
    if (!query || !list) return [];
    const choices = new Map();
    function add(item, source) {
        const name = normalizeText(item.text);
        if (!name.includes(query) || !list.categories.includes(item.category)) return;
        const key = JSON.stringify([name, item.category]);
        const existing = choices.get(key);
        if (existing) {
            if (source === "Historie") {
                existing.times = Math.min(Number.MAX_SAFE_INTEGER, existing.times + item.times);
            }
            return;
        }
        choices.set(key, {
            text: item.text, category: item.category, source,
            count: item.count || 1, unit: item.unit || "Stück",
            times: source === "Historie" ? item.times : 0,
            lastAt: source === "Historie" ? item.lastAt : 0
        });
    }
    for (const item of normalizeHistory(list.history, list.categories)) add(item, "Historie");
    for (const item of savedFavorites(list)) add(item, "Favorit");
    for (const item of list.items || []) add(item, "Liste");

    return rankSuggestions([...choices.values()],query);
}

export function rankSuggestions(entries,query) {
    const match = item => {
        const name = normalizeText(item.text);
        return name === query ? 2 : Number(name.startsWith(query));
    };
    return entries.sort((a,b) =>
        match(b) - match(a) || b.times - a.times || b.lastAt - a.lastAt ||
        Number(b.source === "Favorit") - Number(a.source === "Favorit") ||
        a.text.localeCompare(b.text, "de")
    ).slice(0,5);
}
