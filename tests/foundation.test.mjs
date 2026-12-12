import test from "node:test";
import assert from "node:assert/strict";
import { state } from "../Pantilist/assets/js/state.js";
import { loadData, saveLists } from "../Pantilist/assets/js/storage.js";
import { deleteCategory, saveNewCategory, editCategory } from "../Pantilist/assets/js/categories.js";
import { escapeHTML, safeColor } from "../Pantilist/assets/js/ui.js";
import { addItem } from "../Pantilist/assets/js/list.js";

const key = "pantilist_lists_v2";
const backup = key + "_backup_before_migration";
function setup(entries = {}) {
    const data = new Map(Object.entries(entries));
    const alerts = [];
    globalThis.localStorage = {
        getItem: k => data.has(k) ? data.get(k) : null,
        setItem: (k, v) => data.set(k, String(v))
    };
    globalThis.alert = msg => alerts.push(msg);
    return { data, alerts };
}
function payload(items, extra = {}) {
    return {lists: {default: {name: "Einkauf", categories: ["essen", "trinken"], items,
        favorites: {essen: [], trinken: []}, ...extra}}, activeList: "default", activeCategory: "essen"};
}

test("fresh install and reload", () => {
    const {data} = setup();
    assert.equal(loadData(), true);
    assert.equal(state.activeList, "default");
    assert.ok(data.has(key));
    assert.equal(loadData(), true);
    assert.equal(state.size, "normal");
});

test("current items, quantities and completion survive reload", () => {
    const raw = JSON.stringify(payload([{text:"Milch",count:2,unit:"l",done:true,category:"trinken"}]));
    setup({[key]:raw});
    assert.equal(loadData(), true);
    assert.deepEqual(state.lists.default.items, [{text:"Milch",count:2,unit:"l",done:true,category:"trinken"}]);
    assert.equal(loadData(), true);
    assert.equal(state.lists.default.items.length, 1);
});

test("old category arrays migrate including unlisted categories and favorites", () => {
    const raw = JSON.stringify(payload({essen:["Brot"], extra:[{text:"Seife",count:3,done:true}]},
        {favorites:{essen:["Milch"], trinken:[{text:"Wasser",category:"essen"}]}}));
    const {data} = setup({[key]:raw});
    assert.equal(loadData(), true);
    assert.equal(state.lists.default.items.length, 2);
    assert.ok(state.lists.default.categories.includes("extra"));
    assert.equal(state.lists.default.items[1].category, "extra");
    assert.equal(state.lists.default.favorites.trinken[0].category, "trinken");
    assert.equal(data.get(backup), raw);
    assert.equal(loadData(), true);
    assert.equal(data.get(backup), raw);
});

test("older v5 data migrates without removing source keys", () => {
    const raw = JSON.stringify({haushalt:[{text:"Seife",done:true}], obst:["Apfel"]});
    const {data} = setup({shoppingLists_v5:raw,shoppingCategories_v5:'["obst"]',shoppingFavorites_v5:'["Brot"]'});
    assert.equal(loadData(), true);
    assert.equal(state.lists.default.items.length, 2);
    assert.equal(state.lists.default.favorites.haushalt[0].text, "Brot");
    assert.equal(data.get("shoppingLists_v5"), raw);
});

test("invalid saved data stays unchanged and blocks subsequent writes", () => {
    for (const raw of ["{broken", "null", '{"lists":{}}', JSON.stringify(payload({essen:42}))]) {
        const {data} = setup({[key]:raw});
        assert.equal(loadData(), false);
        assert.equal(data.get(key), raw);
        assert.throws(() => saveLists());
        assert.equal(data.get(key), raw);
    }
});

test("migration backup failure does not overwrite existing data", () => {
    const raw = JSON.stringify(payload({essen:["Brot"]}));
    const {data} = setup({[key]:raw});
    globalThis.localStorage.setItem = () => {throw new Error("quota");};
    assert.equal(loadData(), false);
    assert.equal(data.get(key), raw);
    assert.throws(() => saveLists());
});

test("last category cannot be deleted", () => {
    const {alerts} = setup({[key]:JSON.stringify(payload([], {categories:["essen"],favorites:{essen:[]}}))});
    assert.equal(loadData(), true);
    deleteCategory("essen");
    assert.deepEqual(state.lists.default.categories, ["essen"]);
    assert.equal(alerts.length, 1);
});

test("deleting category transfers items and fixes favorite references", () => {
    setup({[key]:JSON.stringify(payload([{text:"Apfel",category:"essen"}], {favorites:{essen:[{text:"Brot",category:"essen"}],trinken:[]}}))});
    assert.equal(loadData(), true);
    deleteCategory("essen");
    assert.equal(state.lists.default.items[0].category, "trinken");
    assert.equal(state.lists.default.favorites.trinken[0].category, "trinken");
    assert.equal(state.activeCategory, "trinken");
    assert.equal(loadData(), true);
    assert.deepEqual(state.lists.default.categories, ["trinken"]);
});

test("reserved category names are rejected", () => {
    const {alerts} = setup();
    assert.equal(loadData(), true);
    globalThis.document = {getElementById: () => ({value:"__proto__"})};
    saveNewCategory();
    assert.equal(alerts.length, 1);
    assert.equal(state.lists.default.categories.includes("__proto__"), false);
});

test("user text and quoted attributes are escaped", () => {
    assert.equal(escapeHTML('<img src=x onerror="x"> & \'test\''), '&lt;img src=x onerror=&quot;x&quot;&gt; &amp; &#39;test&#39;');
    assert.equal(escapeHTML("Äpfel & Milch"), "Äpfel &amp; Milch");
    assert.equal(escapeHTML(null), "");
});

test("only six-digit hex colors can enter generated markup", () => {
    assert.equal(safeColor("#12aBcF"), "#12aBcF");
    assert.equal(safeColor('red" onclick="x'), "#ffd966");
    assert.equal(safeColor("url(example)"), "#ffd966");
});

test("manual article input clears after adding, including click event", () => {
    setup();
    assert.equal(loadData(), true);
    const input = {value:"Kakao"};
    globalThis.document = {getElementById: () => input};
    addItem({target:{}});
    assert.equal(input.value,"");
    assert.equal(state.lists.default.items[0].text,"Kakao");
    input.value = "Brot";
    addItem();
    assert.equal(input.value,"");
    assert.equal(state.lists.default.items.length,2);
});

test("adding a favorite preserves unfinished manual text", () => {
    setup();
    assert.equal(loadData(), true);
    const input = {value:"Entwurf"};
    globalThis.document = {getElementById: () => input};
    addItem("Milch");
    assert.equal(input.value,"Entwurf");
    assert.equal(state.lists.default.items[0].text,"Milch");
});

test("category edits and selected transfers persist without losing purchase data",()=>{
    const item={text:"Brot",category:"essen",unit:"Stück",count:2};
    setup({[key]:JSON.stringify(payload([item],{
        categories:["essen","trinken","sonstiges"], favorites:{essen:[item]},
        history:[{...item,times:4,lastAt:100},{...item,category:"sonstiges",count:1,times:2,lastAt:50}]
    }))});
    assert.ok(loadData());
    assert.equal(editCategory("essen","TRINKEN","#123456","🥖"),false);
    assert.ok(editCategory("essen","Backwaren","#123456","🥖"));
    assert.equal(state.activeCategory,"backwaren");
    assert.equal(state.lists.default.history[0].category,"backwaren");
    assert.equal(deleteCategory("backwaren","unbekannt"),false);
    assert.ok(deleteCategory("backwaren","sonstiges"));
    assert.ok(loadData());
    const list=state.lists.default;
    assert.equal(state.activeCategory,"sonstiges");
    assert.equal(list.favorites.sonstiges[0].category,"sonstiges");
    assert.equal(list.history.length,1);
    assert.equal(list.history[0].times,6);
    assert.equal(list.history[0].count,2);
    assert.equal(list.history[0].category,"sonstiges");
    assert.equal(list.items[0].category,"sonstiges");
    assert.deepEqual(list.categories,["trinken","sonstiges"]);
});
test("failed category save leaves list and active category unchanged",()=>{
    setup({[key]:JSON.stringify(payload([{text:"Brot",category:"essen"}]))});
    assert.ok(loadData());
    const before=JSON.stringify(state.lists);
    localStorage.setItem=()=>{throw Error("quota");};
    assert.equal(deleteCategory("essen"),false);
    assert.equal(state.activeCategory,"essen");
    assert.equal(JSON.stringify(state.lists),before);
});
