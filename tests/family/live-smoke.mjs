// Read-only smoke test against the development API. No OTP requests, no emails,
// no account creation, no user tokens. Never print keys or response bodies.
import assert from "node:assert/strict";
import {getFamilyConfig,developmentHost} from "../../Pantilist/assets/js/family-config.js";
const config=getFamilyConfig(developmentHost);
const req=path=>fetch(config.url+path,{headers:{apikey:config.publishableKey},redirect:"error",signal:AbortSignal.timeout(15000)});
const settings=await req("/auth/v1/settings");
assert.equal(settings.status,200,"Auth settings endpoint unavailable");
const auth=await settings.json();
assert.equal(auth.external?.email,true,"Email sign-in disabled");
assert.equal(auth.disable_signup,false,"Signup is disabled");
if(Object.hasOwn(auth.external||{},"anonymous_users"))assert.equal(auth.external.anonymous_users,false,"Anonymous sign-in enabled");
console.log("Auth: email provider enabled, signup enabled; anonymous provider checked when reported.");
for(const table of ["households","household_members","household_invitations","family_lists","family_requests","family_list_items"]){
 const r=await req("/rest/v1/"+table+"?select="+(table==="household_members"?"household_id":"id")+"&limit=1");
 assert.ok([401,403].includes(r.status),table+": anonymous access not explicitly denied (HTTP "+r.status+")");
 console.log(table+": anonymous read denied (HTTP "+r.status+")");
}
console.log("Development API smoke test passed; SMTP, OTP delivery and authenticated access still require real tests.");
