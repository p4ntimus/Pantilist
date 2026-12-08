// Safe read-only gateway test: no credentials, no dispatch token, no delivery.
import assert from "node:assert/strict";
const url="https://qnmehyuqbiaeyayyplcp.supabase.co/functions/v1/family-push-dispatch";
for(const method of ["GET","POST"]){
 const r=await fetch(url,{method,redirect:"error",cache:"no-store",signal:AbortSignal.timeout(10000)});
 assert.ok([401,403].includes(r.status),"unauthenticated "+method+" unexpectedly returned "+r.status);
 await r.body?.cancel();
 console.log("Unauthenticated "+method+" rejected: HTTP "+r.status);
}
