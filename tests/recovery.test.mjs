import test from "node:test";
import assert from "node:assert/strict";
import {state} from "../Pantilist/assets/js/state.js";
import {loadData,saveLists,exportBackup,checkStorageFresh,onStorageConflict,restoreRecoveryBackup,exportRecoveryRaw} from "../Pantilist/assets/js/storage.js";
const key="pantilist_lists_v2",archive="pantilist_recovery_original_v1";
function setup(){
 const values=new Map();
 globalThis.localStorage={getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,String(v)),get length(){return values.size;},key:i=>[...values.keys()][i]};
 onStorageConflict(null);assert.equal(loadData(),true);
 state.lists.default.items.push({text:"Brot",count:1,unit:"Stück",category:"essen",done:false});saveLists();
 return {values,raw:exportBackup()};
}
test("stale writer cannot overwrite a newer stored value",()=>{
 const {values}=setup();let conflicts=0;onStorageConflict(()=>conflicts++);
 const newer=JSON.parse(values.get(key));newer.lists.default.items[0].text="Neu";values.set(key,JSON.stringify(newer));
 assert.throws(()=>saveLists());assert.equal(conflicts,1);assert.equal(checkStorageFresh(),false);
 assert.equal(JSON.parse(values.get(key)).lists.default.items[0].text,"Neu");
});
test("failed startup preserves original and recovery archives it before restore",()=>{
 const {values,raw}=setup();values.set(key,"{broken");assert.equal(loadData(),false);
 assert.equal(JSON.parse(exportRecoveryRaw()).raw[key],"{broken");
 assert.throws(()=>restoreRecoveryBackup("{}"));assert.equal(values.get(key),"{broken");
 assert.equal(restoreRecoveryBackup(raw),1);assert.equal(values.get(archive),"{broken");
 assert.equal(loadData(),true);assert.equal(state.lists.default.items[0].text,"Brot");
 assert.throws(()=>restoreRecoveryBackup(raw));
});
test("recovery rejects changed data or inability to archive",()=>{
 const {values,raw}=setup();values.set(key,"{broken");assert.equal(loadData(),false);
 values.set(key,"{changed");assert.throws(()=>restoreRecoveryBackup(raw));assert.equal(values.get(key),"{changed");
 assert.equal(loadData(),false);globalThis.localStorage.setItem=()=>{throw Error("quota");};
 assert.throws(()=>restoreRecoveryBackup(raw));assert.equal(values.get(key),"{changed");
});
