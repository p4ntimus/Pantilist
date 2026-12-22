import test from "node:test";
import assert from "node:assert/strict";
import {state} from "../Pantilist/assets/js/state.js";
import {loadData,saveLists,exportBackup,inspectBackup,importBackup} from "../Pantilist/assets/js/storage.js";
function setup(){
 const values=new Map();
 globalThis.localStorage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v))};
 assert.equal(loadData(),true);
 state.lists.default.items.push({text:"Milch",count:1.5,unit:"l",category:"trinken",done:false});
 saveLists();return values;
}
test("backup roundtrip adds independent copies without replacing current lists",()=>{
 setup();const raw=exportBackup();
 assert.deepEqual(inspectBackup(raw),{lists:1,items:1});
 state.lists.default.items[0].text="Neu";saveLists();
 assert.equal(importBackup(raw),1);
 assert.equal(state.lists.default.items[0].text,"Neu");
 assert.equal(state.lists[state.activeList].items[0].text,"Milch");
 assert.equal(state.lists[state.activeList].name,"Standardliste (Import)");
 assert.equal(loadData(),true);assert.equal(Object.keys(state.lists).length,2);
});
test("invalid or incompatible backup never mutates current data",()=>{
 const values=setup(),before=values.get("pantilist_lists_v2");
 for(const raw of ["{}","{invalid",exportBackup().replace('"version": 1','"version": 2'),exportBackup().replace('"count": 1.5','"count": -5')]){
  assert.throws(()=>importBackup(raw));assert.equal(values.get("pantilist_lists_v2"),before);assert.equal(Object.keys(state.lists).length,1);
 }
});
test("quota failure rolls back in-memory lists and selection",()=>{
 const values=setup(),raw=exportBackup(),before=values.get("pantilist_lists_v2");
 globalThis.localStorage.setItem=()=>{throw Error("quota");};
 assert.throws(()=>importBackup(raw));assert.equal(state.activeList,"default");assert.equal(Object.keys(state.lists).length,1);assert.equal(values.get("pantilist_lists_v2"),before);
});

import {protectBackup,openBackup} from "../Pantilist/assets/js/backup.js";
test("protected backups use fresh randomness and fail closed before importing",async()=>{
 const values=setup(),before=values.get("pantilist_lists_v2"),pass="Testphrase nur für 052";
 const raw=exportBackup(),a=await protectBackup(raw,pass),b=await protectBackup(raw,pass);
 assert.notEqual(a,b);assert.ok(!a.includes("Milch"));
 assert.equal(await openBackup(a,pass),raw);
 assert.equal(await openBackup(raw,""),raw);
 await assert.rejects(protectBackup(raw,"kurz"));
 await assert.rejects(openBackup(a,"falsches Passwort"));
 const changed=JSON.parse(a);changed.data=(changed.data[0]==="A"?"B":"A")+changed.data.slice(1);
 await assert.rejects(openBackup(JSON.stringify(changed),pass));
 assert.equal(values.get("pantilist_lists_v2"),before);
});
