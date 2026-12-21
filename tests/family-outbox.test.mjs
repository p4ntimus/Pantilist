import test from "node:test";
import assert from "node:assert/strict";
import {createFamilyOutbox} from "../Pantilist/assets/js/family-outbox.js";
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const op={v:1,user:id(1),household:id(2),list:id(3),item:id(4),operation:id(5),completed:true,version:1};
function memory(){const m=new Map();return {get length(){return m.size;},key:i=>[...m.keys()][i]??null,getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)};}
test("durable queue reload and account/household/list isolation",()=>{
 const storage=memory(),q=createFamilyOutbox(storage);q.put(op);
 const reloaded=createFamilyOutbox(storage);
 assert.deepEqual(reloaded.entries(op.user,op.household,op.list),[op]);
 assert.deepEqual(reloaded.entries(id(9),op.household,op.list),[]);
 assert.deepEqual(reloaded.entries(op.user,id(9),op.list),[]);
 assert.deepEqual(reloaded.entries(op.user,op.household,id(9)),[]);
 assert.equal(reloaded.countUser(op.user),1);
 assert.throws(()=>q.put({...op,operation:id(6)}),/bereits/);
 reloaded.remove({...op,operation:id(6)});assert.equal(q.countUser(op.user),1);
 reloaded.remove(op);assert.equal(q.countUser(op.user),0);
});
test("storage failure or corrupt queue fails closed",()=>{
 const s=memory(),q=createFamilyOutbox(s);
 assert.throws(()=>q.put({...op,version:0}),/Ungültige/);
 q.put(op);s.setItem(s.key(0),"{");assert.throws(()=>q.entries(op.user,op.household,op.list),/beschädigt/);
 const broken=memory();broken.setItem=()=>{throw Error("quota");};
 assert.throws(()=>createFamilyOutbox(broken).put(op),/quota/);
});

test("confirmed revocation clears all lists of only that account and household",()=>{
 const storage=memory(),q=createFamilyOutbox(storage);
 for(const x of [op,{...op,list:id(6)},{...op,user:id(7)},{...op,household:id(8)}])q.put(x);
 storage.setItem("private","untouched");
 assert.throws(()=>q.discardHousehold(op.user,""));
 assert.equal(q.discardHousehold(op.user,op.household),2);
 assert.equal(q.discardHousehold(op.user,op.household),0);
 assert.equal(q.countUser(id(7)),1);
 assert.equal(q.entries(op.user,id(8),op.list).length,1);
 assert.equal(storage.getItem("private"),"untouched");
});
