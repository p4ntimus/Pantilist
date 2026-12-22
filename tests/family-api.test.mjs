import test from "node:test";
import assert from "node:assert/strict";
import {createFamilyApi} from "../Pantilist/assets/js/family-api.js";
const user="00000000-0000-4000-8000-000000000001",house="00000000-0000-4000-8000-000000000002";
const config={url:"https://test-project.supabase.co",publishableKey:"sb_publishable_test"};
test("unconfigured or privileged keys never make requests",async()=>{
 for(const c of [{url:"",publishableKey:""},{...config,publishableKey:"sb_secret_test"},{...config,url:"https://evil.example"}]){
  const api=createFamilyApi(c,()=>{throw Error("network must not be used");});assert.equal(api.configured,false);
  await assert.rejects(api.sendCode("test@example.com"),/nicht eingerichtet/);
 }
});
test("OTP and user JWT contract, household RPC and local sign-out",async()=>{
 const calls=[];const api=createFamilyApi(config,async(url,options)=>{
  calls.push({url,options});
  let data=null;
  if(url.endsWith("/verify"))data={access_token:"user-test-jwt",expires_in:3600,user:{id:user}};
  if(url.includes("household_members?"))data=[{household_id:house,role:"admin",households:{id:house,name:"Familie A"}}];
  if(url.endsWith("/family_create_household"))data=house;
  return new Response(JSON.stringify(data),{status:200});
 });
 await assert.rejects(api.households(),/anmelden/);
 await api.sendCode("test@example.com");
 assert.deepEqual(JSON.parse(calls[0].options.body),{email:"test@example.com",create_user:true});
 assert.equal(calls[0].options.headers.Authorization,undefined);
 await api.verifyCode("test@example.com","123456");
 assert.equal(api.getSession().userId,user);
 assert.equal(await api.createHousehold(" Familie A "),house);
 assert.deepEqual(JSON.parse(calls[2].options.body),{p_name:"Familie A"});
 assert.equal(calls[2].options.headers.Authorization,"Bearer user-test-jwt");
 assert.equal(calls[2].options.headers.apikey,config.publishableKey);
 assert.equal(calls[2].options.cache,"no-store");
 assert.deepEqual(await api.households(),[{id:house,name:"Familie A",role:"admin"}]);
 await assert.rejects(async()=>api.acceptInvitation("invalid"),/Ungültiger/);
 await api.signOut();assert.equal(api.getSession(),null);
 await assert.rejects(api.households(),/anmelden/);
});
test("server authorization failure and expired session fail closed",async()=>{
 let status=200;
 const api=createFamilyApi(config,async(url)=>url.endsWith("/verify")?
   new Response(JSON.stringify({access_token:"jwt",expires_in:3600,user:{id:user}})):
   new Response("{}",{status}));
 await api.verifyCode("test@example.com","123456");
 status=403;await assert.rejects(api.createHousehold("A"),/Berechtigung/);
 status=401;await assert.rejects(api.households(),/abgelaufen/);assert.equal(api.getSession(),null);
});

import {getFamilyConfig,developmentHost} from "../Pantilist/assets/js/family-config.js";
test("real cloud configuration is restricted to the designated preview host",()=>{
 assert.equal(createFamilyApi(getFamilyConfig(developmentHost)).configured,true);
 for(const host of ["pantilist.vercel.app","localhost","127.0.0.1","","unrelated.vercel.app",developmentHost+".example"]){
  assert.equal(createFamilyApi(getFamilyConfig(host)).configured,false);
 }
});

test("versioned shared completion sends explicit state and refuses a stale conflict",async()=>{
 const calls=[];let code=200;const api=createFamilyApi(config,async(url,options)=>{
  if(url.endsWith("/verify"))return new Response(JSON.stringify({access_token:"jwt",expires_in:3600,user:{id:user}}));
  calls.push({url,options});return new Response(code===200?"2":"{}",{status:code});
 });
 await api.verifyCode("test@example.com","123456");
 assert.equal(await api.setItemCompleted(house,house,user,true,1),2);
 assert.deepEqual(JSON.parse(calls[0].options.body),{p_household:house,p_list:house,p_item:user,p_completed:true,p_expected_version:1});
 assert.equal(calls[0].options.headers.Authorization,"Bearer jwt");
 assert.throws(()=>api.setItemCompleted(house,house,user,true,0),/Ungültiger/);
 code=409;await assert.rejects(api.setItemCompleted(house,house,user,false,1),e=>e.code==="conflict");
});

test("central inbox filters by household and actionable status, not selected list",async()=>{
 const calls=[];const api=createFamilyApi(config,async(url,options)=>{
  if(url.endsWith("/verify"))return new Response(JSON.stringify({access_token:"jwt",expires_in:3600,user:{id:user}}));
  calls.push({url:new URL(url),options});return new Response("[]");
 });
 await api.verifyCode("test@example.com","123456");
 await api.inbox(house,"open");await api.inbox(house,"deferred");
 assert.deepEqual(calls.map(c=>c.url.searchParams.get("status")),["eq.open","eq.deferred"]);
 assert.ok(calls.every(c=>c.url.searchParams.get("household_id")==="eq."+house&&!c.url.searchParams.has("list_id")&&c.options.headers.Authorization==="Bearer jwt"));
 assert.throws(()=>api.inbox(house,"approved"),/Ungültiger/);
 assert.throws(()=>api.inbox("invalid","open"),/Ungültige Kennung/);
});

import {familySession} from "../Pantilist/assets/js/family-session.js";

function browserStorage() {
    const data = new Map();
    return {
        getItem: key => data.get(key) ?? null,
        setItem: (key, value) => data.set(key, value),
        removeItem: key => data.delete(key),
        values: () => [...data.values()]
    };
}
const credentials = {access_token:"access-example", refresh_token:"refresh-example", expires_in:3600, user:{id:user}};

test("tab login survives reload, excludes refresh data and clears on logout", async () => {
    const env = {sessionStorage:browserStorage(), localStorage:browserStorage()};
    familySession(config.url, null, env).save(credentials, false);
    assert.deepEqual(env.localStorage.values(), []);
    assert.equal(env.sessionStorage.values()[0].includes("refresh-example"), false);
    const restored = familySession(config.url, null, env);
    assert.equal(await restored.access(), credentials.access_token);
    restored.clear();
    assert.equal(familySession(config.url, null, env).info(), null);
});

test("remembered login rotates once on concurrent requests and handles a rejected refresh", async () => {
    const env = {localStorage:browserStorage()};
    let calls = 0;
    async function renew(path, options) {
        calls++;
        assert.equal(path, "/auth/v1/token?grant_type=refresh_token");
        assert.equal(options.body.refresh_token, credentials.refresh_token);
        return {...credentials, access_token:"renewed", refresh_token:"rotated"};
    }
    const original = familySession(config.url, renew, env);
    original.save({...credentials, expires_in:1}, true);
    const restored = familySession(config.url, renew, env);
    assert.deepEqual(await Promise.all([restored.access(),restored.access()]), ["renewed","renewed"]);
    assert.equal(calls, 1);
    assert.equal(await familySession(config.url, renew, env).access(), "renewed");
    restored.save({...credentials, expires_in:1}, true);
    const rejected = familySession(config.url, async()=>{throw Object.assign(Error("expired"),{code:"expired"});}, env);
    await assert.rejects(rejected.access(), /expired/);
    assert.deepEqual(env.localStorage.values(), []);
});

test("expired email code allows a fresh login and keeps permission errors distinct", async () => {
    let expired = true;
    const api = createFamilyApi(config, async url => {
        if (!url.endsWith("/verify")) return new Response("{}", {status:403});
        if (expired) return Response.json({error_code:"otp_expired"}, {status:403});
        return Response.json(credentials);
    });
    await assert.rejects(api.verifyCode("test@example.com", "123456"), /ungültig oder abgelaufen/);
    assert.equal(api.getSession(), null);
    expired = false;
    await api.verifyCode("test@example.com", "654321");
    assert.equal(api.getSession().userId, user);
    await assert.rejects(api.households(), /Keine Berechtigung/);
});

test("device notifications work without user credentials and reject incomplete status",async()=>{
 const state={updates:true,notices:false,family:false};
 const keys={auth:"a".repeat(22),p256dh:"B"+"b".repeat(86)};
 let fail=false;
 const api=createFamilyApi(config,async(url,options)=>{
  assert.equal(url,config.url+"/rest/v1/rpc/device_notifications");
  assert.equal(options.headers.Authorization,undefined);
  assert.equal(options.credentials,"omit");
  assert.equal(JSON.parse(options.body).p_auth,keys.auth);
  return Response.json(fail?{}:state);
 });
 assert.equal(api.getSession(),null);
 assert.deepEqual(await api.appChannels("test","app-update",true,keys),state);
 fail=true;
 await assert.rejects(api.appChannels("test",null,null,keys),/nicht bestätigt/);
});

test("background rotation does not extend the 90-day inactivity limit",async()=>{
 const env={localStorage:browserStorage(),sessionStorage:browserStorage()};
 const key="pantilist:family:session:"+config.url;
 const session=familySession(config.url,async()=>({...credentials,access_token:"new"}),env);
 session.save({...credentials,expires_in:1},true);
 const prior=JSON.parse(env.localStorage.getItem(key));
 assert.ok(prior.until>Date.now()&&prior.until<=Date.now()+90*86400000);
 assert.equal(await session.access(),"new");
 assert.equal(JSON.parse(env.localStorage.getItem(key)).until,prior.until);
 env.localStorage.setItem(key,JSON.stringify({...prior,until:Date.now()-1}));
 assert.equal(familySession(config.url,null,env).info(),null);
 assert.deepEqual(env.localStorage.values(),[]);
});
test("switching to a tab session leaves no remembered login behind",()=>{
 const env={localStorage:browserStorage(),sessionStorage:browserStorage()};
 const a=familySession(config.url,null,env);
 a.save(credentials,true);a.save(credentials,false);
 assert.deepEqual(env.localStorage.values(),[]);
 assert.equal(env.sessionStorage.values()[0].includes("refresh-example"),false);
});

const day = 86400000;
const sessionKey = "pantilist:family:session:"+config.url;
function clockProfile(){
    let time=Date.now();
    return {localStorage:browserStorage(),sessionStorage:browserStorage(),Date:{now:()=>time},advance:ms=>{time+=ms;}};
}
test("offline activity on day 89 survives reload, expiry is exact and cannot be revived",()=>{
    const env=clockProfile(),a=familySession(config.url,null,env);
    a.save(credentials,true);
    const start=env.Date.now();
    env.advance(89*day);
    a.recordActivity();
    const b=familySession(config.url,null,env);
    assert.equal(b.info().expiresAt,start+179*day);
    env.advance(90*day-1);
    assert.ok(b.info());
    env.advance(1);
    b.recordActivity();
    assert.equal(b.info(),null);
    assert.deepEqual(env.localStorage.values(),[]);
    a.recordActivity();
    assert.equal(a.info(),null);
});
test("migration retains the start of valid old sessions, not expired ones",()=>{
    for(const remaining of [0,day]){
        const env=clockProfile(),start=env.Date.now();
        env.localStorage.setItem(sessionKey,JSON.stringify({userId:user,accessToken:"old",refreshToken:"old-refresh",expiresAt:start-1,until:start+remaining}));
        const a=familySession(config.url,null,env);
        if(!remaining){assert.equal(a.info(),null);continue;}
        assert.equal(a.info().expiresAt,start+77*day);
        env.advance(2*day);
        assert.equal(familySession(config.url,null,env).info().expiresAt,start+77*day);
    }
});
test("activity in another tab during a token rotation keeps the latest deadline",async()=>{
    const env=clockProfile();
    let done;
    const a=familySession(config.url,()=>new Promise(resolve=>{done=resolve;}),env);
    a.save(credentials,true);
    const b=familySession(config.url,null,env);
    env.advance(10*day);
    const pending=a.access();
    b.recordActivity();
    a.onStorageChange({key:sessionKey+":activity",storageArea:env.localStorage});
    done({...credentials,access_token:"new"});
    assert.equal(await pending,"new");
    assert.equal(b.onStorageChange({key:sessionKey,storageArea:env.localStorage}),false);
    assert.equal(await b.access(),"new");
    env.advance(89*day);
    assert.ok(a.info());
    env.advance(day);
    assert.equal(b.info(),null);
});
test("tab-only sessions do not extend on activity or store activity",()=>{
    const env=clockProfile(),a=familySession(config.url,null,env);
    a.save(credentials,false);
    env.advance(1000);a.recordActivity();
    assert.deepEqual(env.localStorage.values(),[]);
    env.advance(3600000);
    assert.equal(a.info(),null);
});
