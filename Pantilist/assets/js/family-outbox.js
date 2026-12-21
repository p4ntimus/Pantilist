// Persist only item mutations, never access tokens, names, list contents or local lists.
// One operation per storage key prevents concurrent tabs overwriting unrelated operations.
const prefix="pantilist_family_outbox_v1:";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const validId=x=>typeof x==="string"&&uuid.test(x);
function valid(x){return x&&x.v===1&&[x.user,x.household,x.list,x.item,x.operation].every(validId)&&typeof x.completed==="boolean"&&Number.isInteger(x.version)&&x.version>0&&x.version<=2147483647;}
export function createFamilyOutbox(storage){
    const key=x=>prefix+[x.user,x.household,x.list,x.item].join(":");
    const scope=(u,h,l)=>prefix+[u,h,l].join(":")+":";
    function read(k){
        let raw=storage.getItem(k);
        if(raw===null)return null;
        let x;try{x=JSON.parse(raw);}catch{throw Error("Offline-Speicher beschädigt. Keine Änderung übertragen.");}
        if(!valid(x)||key(x)!==k)throw Error("Offline-Speicher beschädigt. Keine Änderung übertragen.");
        return x;
    }
    function entries(user,household,list){
        if(![user,household,list].every(validId))throw Error("Ungültiger Offline-Bereich.");
        const p=scope(user,household,list),keys=[];
        for(let i=0;i<storage.length;i++){const k=storage.key(i);if(k?.startsWith(p))keys.push(k);}
        return keys.map(read).filter(Boolean);
    }
    function put(x){
        if(!valid(x))throw Error("Ungültige Offline-Änderung.");
        const k=key(x);
        if(read(k))throw Error("Für diesen Artikel wartet bereits eine Änderung auf Bestätigung.");
        storage.setItem(k,JSON.stringify(x));
        if(read(k)?.operation!==x.operation)throw Error("Offline-Speicherung nicht bestätigt.");
    }
    // Never delete a replacement operation created by another tab.
    function remove(x){const k=key(x);if(read(k)?.operation===x.operation)storage.removeItem(k);}
    function countUser(user){
        if(!validId(user))return 0;
        let count=0;for(let i=0;i<storage.length;i++)if(storage.key(i)?.startsWith(prefix+user+":"))count++;
        return count;
    }
    // Only call after a successful membership check. Never infer revocation from a timeout.
    function discardHousehold(user,household){
        if(!validId(user)||!validId(household))throw Error("Ungültiger Offline-Bereich.");
        const start=prefix+user+":"+household+":",keys=[];
        for(let i=0;i<storage.length;i++){
            const k=storage.key(i);
            if(k?.startsWith(start))keys.push(k);
        }
        for(const k of keys)storage.removeItem(k);
        return keys.length;
    }
    return {entries,put,remove,countUser,discardHousehold};
}
