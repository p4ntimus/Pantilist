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
test("purchase frequency wins, with most recent purchase breaking ties",()=>{
 const list={categories:["essen"],history:[
  {text:"Milchreis",category:"essen",times:3,lastAt:1},
  {text:"Milch",category:"essen",times:2,lastAt:2},
  {text:"Milchbrot",category:"essen",times:2,lastAt:3}
 ]};
 assert.deepEqual(suggestions(list,"mi").map(v=>v.text),["Milchreis","Milchbrot","Milch"]);
 assert.equal(suggestions(list,"Milch")[0].text,"Milch");
});
test("latest unit and quantity win across purchases without changing stored favorites",()=>{
 const list={categories:["essen","trinken"],favorites:{trinken:["Milch"],essen:["Milch"]},history:[
  {text:"Milch",category:"trinken",unit:"Flasche",count:3,times:5,lastAt:1},
  {text:"milch",category:"trinken",unit:"l",count:1.5,times:1,lastAt:2}
 ]};
 const before=structuredClone(list);
 assert.deepEqual(suggestions(list,"Mi").map(v=>[v.category,v.times,v.count,v.unit]),[["trinken",6,1.5,"l"],["essen",0,1,"Stück"]]);
 assert.deepEqual(list,before);
 assert.equal(parseArticle("1 Packung Milch").unit,"Packung");
});

import {starterSuggestions} from "../Pantilist/assets/js/catalog.js";
test("catalog starts empty lists without seeding purchases and respects typed quantities",()=>{
 const cats=["essen","trinken","haushalt"];
 const start=starterSuggestions("",cats);
 assert.deepEqual(start.map(x=>x.text),["Milch","Brot","Eier","Butter","Äpfel"]);
 assert.ok(!starterSuggestions("",cats,[],["MILCH"]).some(x=>x.text==="Milch"));
 const milk=starterSuggestions("2,5 l Mi",cats)[0];
 assert.deepEqual(milk,{text:"Milch",count:2.5,unit:"l",category:"trinken",source:"Vorschlag"});
 assert.equal(starterSuggestions("Aepf",cats)[0].text,"Äpfel");
 assert.equal(starterSuggestions("Zahn",["Pflege","Eigene"],[],[],"Pflege")[0].category,"Pflege");
 assert.equal(starterSuggestions("Br",["Allgemein"])[0].category,"Allgemein");
 assert.deepEqual(starterSuggestions("Nonexistent",cats),[]);
});
test("catalog fills only unused places and never duplicates known names",()=>{
 const known=[{text:"milch"},{text:"Miso"},{text:"Miete"},{text:"Minze"}];
 assert.deepEqual(starterSuggestions("mi",["Trinken"],known).map(x=>x.text),["Mineralwasser"]);
 assert.deepEqual(starterSuggestions("mi",["Trinken"],[...known,{text:"Mikado"}]),[]);
 assert.deepEqual(starterSuggestions("Mil",["Trinken"],known),[]);
});
