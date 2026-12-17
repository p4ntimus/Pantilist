// Generic, read-only suggestions. Nothing is written to a list until the user selects it.
import {normalizeText,parseArticle} from "./history.js";

const articles=[];
function group(category, unit, names) {
    for(const text of names.split("|")) articles.push({text,category,unit});
}
group("Essen","Stück","Brot|Butter|Äpfel|Bananen|Brötchen|Gurke|Tomaten|Paprika|Zwiebeln|Knoblauch|Zitrone|Orange|Avocado|Salat|Eisbergsalat|Blumenkohl|Brokkoli|Zucchini|Aubergine|Lauch|Kürbis|Birnen|Kiwi|Wassermelone|Ananas|Mango|Ingwer|Joghurt|Naturjoghurt|Quark|Skyr|Sahne|Schmand|Frischkäse|Mozzarella|Feta|Marmelade|Honig|Senf|Ketchup|Mayonnaise|Pizza|Schokolade|Hefe|Vollkornbrot|Baguette|Brezeln");
group("Essen","Packung","Eier|Käse|Nudeln|Reis|Spaghetti|Toastbrot|Haferflocken|Müsli|Cornflakes|Mehl|Zucker|Salz|Pfeffer|Backpulver|Vanillezucker|Speisestärke|Kakao|Gouda|Emmentaler|Parmesan|Margarine|Wurst|Salami|Schinken|Fleischwurst|Würstchen|Hackfleisch|Hähnchenbrust|Lachs|Fischstäbchen|Erbsen|Spinat|Champignons|Erdbeeren|Heidelbeeren|Weintrauben|Kekse|Chips|Nüsse|Eis|Linsen|Couscous|Tofu|Tortillas|Tomatenmark|Pudding|Gummibärchen");
group("Essen","kg","Kartoffeln|Karotten|Möhren|Süßkartoffeln");
group("Essen","Bund","Petersilie|Schnittlauch|Frühlingszwiebeln|Radieschen");
group("Essen","Dose","Mais|Thunfisch|Kidneybohnen|Kichererbsen|Gehackte Tomaten|Kokosmilch");
group("Essen","Flasche","Öl|Olivenöl|Rapsöl|Sonnenblumenöl|Essig|Sojasauce");
group("Trinken","l","Milch|Hafermilch|Haferdrink|Vollmilch|H-Milch|Buttermilch|Saft|Apfelsaft|Orangensaft|Multivitaminsaft");
group("Trinken","Flasche","Wasser|Mineralwasser|Sprudelwasser|Cola|Fanta|Limonade|Eistee|Apfelschorle|Bier|Wein");
group("Trinken","Packung","Kaffee|Kaffeebohnen|Tee|Früchtetee|Kamillentee");
group("Haushalt","Packung","Toilettenpapier|Küchenrolle|Küchenpapier|Müllbeutel|Müllsäcke|Gefrierbeutel|Schwämme|Spülmaschinentabs|Spültücher|Servietten|Kaffeefilter|Batterien");
group("Haushalt","Stück","Spülmittel|Waschmittel|Weichspüler|Glasreiniger|Allzweckreiniger|Badreiniger|WC-Reiniger|Backpapier|Alufolie|Frischhaltefolie|Handseife");
group("Drogerie","Stück","Zahnpasta|Zahnbürste|Shampoo|Duschgel|Seife|Deo|Deodorant|Sonnencreme|Bodylotion|Handcreme|Haarspülung|Rasierschaum|Mundspülung");
group("Drogerie","Packung","Windeln|Feuchttücher|Taschentücher|Wattepads|Wattestäbchen|Tampons|Binden|Rasierklingen|Klopapier");
group("Sonstiges","Packung","Katzenfutter|Hundefutter|Katzenstreu");

const fold=value=>normalizeText(value).replace(/ß/g,"ss").replace(/ae/g,"ä").replace(/oe/g,"ö").replace(/ue/g,"ü").normalize("NFD").replace(/\p{M}/gu,"");

const starters=["Milch","Brot","Eier","Butter","Äpfel","Kaffee","Wasser","Nudeln","Käse","Tomaten"];

const index=articles.map(item=>({...item,key:fold(item.text)}));
const quickPicks=starters.map(name=>index.find(item=>item.text===name));

// Fill unused slots after list-specific matches. Resolve only categories that actually exist.
export function starterSuggestions(raw,categories,personal=[],skip=[],fallback="") {
    if(!categories.length||personal.length>=5)return [];
    const parsed=parseArticle(raw),query=fold(parsed.text);
    const taken=new Set([...personal.map(item=>fold(item.text)),...skip.map(fold)]);
    const names=new Map(categories.map(name=>[normalizeText(name),name]));
    const other=names.get("sonstiges")||names.get("allgemein")||categories[0];
    const candidates=query
        ? index.filter(item=>item.key.startsWith(query)).sort((a,b)=>
            Number(b.key===query)-Number(a.key===query) ||
            Number(quickPicks.includes(b))-Number(quickPicks.includes(a)))
        : quickPicks;
    return candidates.filter(item=>!taken.has(item.key)).slice(0,5-personal.length).map(item=>({
        text:item.text, category:names.get(normalizeText(item.category))||(categories.includes(fallback)?fallback:other),
        count:parsed.count, unit:parsed.text!==raw.trim()?parsed.unit:item.unit, source:"Vorschlag"
    }));
}
