import test from "node:test";
import assert from "node:assert/strict";
import {parseArticle,normalizeHistory,rememberCompleted,suggestions} from "../Pantilist/assets/js/history.js";
test("explicit quantity and unit parsing preserves ordinary product names",()=>{
 assert.deepEqual(parseArticle("1,5 l Milch"),{text:"Milch",count:1.5,unit:"l"});
 assert.deepEqual(parseArticle("500 g Gouda"),{text:"Gouda",count:500,unit:"g"});
 assert.deepEqual(parseArticle("2 x Brot"),{text:"Brot",count:2,unit:"Stück"});
 assert.deepEqual(parseArticle("7 Up"),{text:"7 Up",count:1,unit:"Stück"});
 assert.deepEqual(parseArticle("0 kg Äpfel"),{text:"0 kg Äpfel",count:1,unit:"Stück"});
});
test("history only remembers completed entries and merges matching units",()=>{
 const list={categories:["essen"],history:[]};
 const milk={text:"Milch",category:"essen",unit:"l",count:2,done:true};
 list.history=rememberCompleted(list,[milk,{...milk,text:"Brot",done:false}],10);
 assert.equal(list.history.length,1);
 list.history=rememberCompleted(list,[{...milk,count:3}],20);
 assert.equal(list.history[0].times,2);
 assert.equal(list.history[0].count,3);
 assert.equal(list.history[0].lastAt,20);
});
test("suggestions combine local history favorites and list without duplicate keys",()=>{
 const milk={text:"Milch",category:"essen",unit:"l",count:2,times:3,lastAt:2};
 const list={categories:["essen"],history:[milk],favorites:{essen:[{text:"Milchreis"}]},items:[milk]};
 assert.deepEqual(suggestions(list,"Mil").map(v=>[v.text,v.source]),[["Milch","Historie"],["Milchreis","Favorit"]]);
 assert.deepEqual(suggestions(list,""),[]);
});
test("history is bounded and invalid category references repaired",()=>{
 const values=Array.from({length:250},(_,i)=>({text:"Artikel "+i,category:"alt",count:2,unit:"kg",lastAt:i}));
 const normalized=normalizeHistory(values,["essen"]);
 assert.equal(normalized.length,200);
 assert.equal(normalized[0].text,"Artikel 249");
 assert.equal(normalized[0].category,"essen");
 assert.deepEqual(normalizeHistory({},["essen"]),[]);
});
