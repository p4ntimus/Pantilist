// Small isolated transport for the development prototype. No local shopping-data access.
import { familySession } from "./family-session.js";
export function createFamilyApi(config,fetcher=globalThis.fetch){
    const base=String(config?.url||"").replace(/\/$/,""),key=String(config?.publishableKey||"");
    const configured=/^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(base)&&/^sb_publishable_[A-Za-z0-9_-]+$/.test(key);
    const session = familySession(configured ? base : "", request);
    const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
    const getSession = session.info;
    async function request(path,{method="GET",body,auth=true,token=null}={}){
        if(!configured)throw Error("Familienserver ist noch nicht eingerichtet.");
        if(auth&&!getSession()&&!token)throw Error("Bitte erneut anmelden.");
        const headers={apikey:key,Accept:"application/json"};
        const accessToken = auth ? token || await session.access() : null;
        if(auth)headers.Authorization="Bearer "+accessToken;
        if(body!==undefined)headers["Content-Type"]="application/json";
        let result;
        try{result=await fetcher(base+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),cache:"no-store",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(15000)});}
        catch{const error=Error("Familienserver nicht erreichbar. Bitte Verbindung prüfen.");error.code="network";throw error;}
        if(!result.ok){
            if (path === "/auth/v1/verify" && [400, 403].includes(result.status)) {
                const details = await result.json().catch(() => null);
                if (details?.error_code === "otp_expired" || details?.code === "otp_expired") {
                    throw Error("Der Anmeldecode ist ungültig oder abgelaufen. Verwende den Code aus der neuesten E-Mail oder fordere einen neuen an.");
                }
                throw Error("Anmeldung fehlgeschlagen. Prüfe die E-Mail-Adresse und den sechsstelligen Code.");
            }
            if (auth && result.status === 401 && !token) {
                if (session.token() === accessToken) session.clear();
                throw Error("Sitzung abgelaufen. Bitte erneut anmelden.");
            }
            if (path.startsWith("/auth/v1/token?") && [400, 401, 403].includes(result.status)) {
                const error = Error("Sitzung abgelaufen. Bitte erneut anmelden.");
                error.code = "expired";
                throw error;
            }
            if(result.status===429){const error=Error("Zu viele Anfragen. Bitte später erneut versuchen.");error.code="retry";throw error;}
            if(result.status===403){const error=Error("Keine Berechtigung für diese Aktion.");error.code="forbidden";throw error;}
            if(result.status>=500){const error=Error("Familienserver vorübergehend nicht verfügbar.");error.code="retry";throw error;}
            if(result.status===409&&path.endsWith("/family_place_article")){
                const error=Error("Die Liste wurde inzwischen geändert. Bitte erneut prüfen.");
                error.code="conflict";throw error;
            }
            if(result.status===409&&/family_(step_quantity|remove_items|restore_items)$/.test(path)){
                const error=Error(path.endsWith("restore_items")?"Wiederherstellung nicht mehr möglich.":"Liste inzwischen geändert. Bitte erneut prüfen.");
                error.code="conflict";throw error;
            }
            if(result.status===409&&path.endsWith("/family_save_article"))throw Error("Der Artikel wurde geändert. Bitte schließen und neu öffnen.");
            if(result.status===409&&path.endsWith("/family_set_item_completed")){const error=Error("Artikel wurde inzwischen geändert. Prüfe den aktuellen Stand.");error.code="conflict";throw error;}
            throw Error("Aktion nicht möglich. Prüfe deine Eingaben oder versuche es erneut.");
        }
        if(result.status===204)return null;
        const text=await result.text();
        return text?JSON.parse(text):null;
    }
    function id(value){if(!uuid.test(value))throw Error("Ungültige Kennung.");return value;}
    const pendingKey="pantilist:family:google:"+base;
    const encode=bytes=>btoa(String.fromCharCode(...bytes)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
    const rpc=(name,body)=>request("/rest/v1/rpc/"+name,{method:"POST",body});
    return {
        configured,getSession,onStorageChange:session.onStorageChange,recordActivity:session.recordActivity,
        accountDeletion:action=>rpc("account_deletion",{p_action:action}),
        submitFeedback:({operation,build,topic,outcome,perspective,note})=>rpc("submit_alpha_feedback",{
            p_operation:id(operation),p_build:build,p_topic:topic,p_outcome:outcome,p_perspective:perspective,p_note:note
        }),
        async googleAvailable(){
            return configured && (await request("/auth/v1/settings",{auth:false}))?.external?.google===true;
        },
        async startGoogle(remember,inbox,invite){
            if(!configured||getSession()||!globalThis.crypto?.subtle)throw Error("Google-Anmeldung nicht verfügbar.");
            const verifier=encode(crypto.getRandomValues(new Uint8Array(32)));
            const challenge=encode(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier))));
            const target=new URL(base+"/auth/v1/authorize");
            target.search=new URLSearchParams({provider:"google",redirect_to:location.origin+"/",
                code_challenge:challenge,code_challenge_method:"s256"}).toString();
            try{sessionStorage.setItem(pendingKey,JSON.stringify({verifier,remember,inbox,invite,created:Date.now()}));}
            catch{throw Error("Für die Google-Anmeldung bitte Browserspeicher zulassen.");}
            location.assign(target.href);
        },
        googleReturn(onInvite){
            if(!configured)return null;
            const params=new URLSearchParams(location.search);
            const hash=new URLSearchParams(location.hash.slice(1));
            const failed=params.has("error")||hash.has("error")||hash.has("access_token");
            if(!failed&&!params.has("code")){
                // A normal app start in this tab cannot complete an abandoned redirect.
                try{sessionStorage.removeItem(pendingKey);}catch{}
                return null;
            }
            history.replaceState(history.state,"",location.pathname);
            let pending;
            try{
                const raw=sessionStorage.getItem(pendingKey);
                sessionStorage.removeItem(pendingKey);
                pending=JSON.parse(raw);
            }catch{ /* No valid login in this tab. */ }
            if(getSession())return null;
            const age=Date.now()-pending?.created;
            const valid=Number.isFinite(pending?.created)&&age>=0&&age<=600000&&
                /^[A-Za-z0-9_-]{43}$/.test(pending.verifier);
            if(valid&&/^[0-9a-f]{64}$/.test(pending.invite))onInvite?.(pending.invite);
            const code=params.get("code");
            return async()=>{
                if(failed)throw Error("Google-Anmeldung abgebrochen oder fehlgeschlagen. Bitte erneut versuchen.");
                if(!code||!valid)throw Error("Bitte Google-Anmeldung in diesem Tab neu starten.");
                const data=await request("/auth/v1/token?grant_type=pkce",{auth:false,method:"POST",
                    body:{auth_code:code,code_verifier:pending.verifier}});
                if(getSession())throw Error("Bereits angemeldet.");
                session.save(data,pending.remember===true);
                return pending.inbox===true;
            };
        },
        async sendCode(email){
            email=String(email).trim();
            if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||email.length>254)throw Error("Bitte gültige E-Mail-Adresse eingeben.");
            await request("/auth/v1/otp",{method:"POST",body:{email,create_user:true},auth:false});
        },
        async verifyCode(email,token,remember=false){
            if(!/^\d{6}$/.test(token))throw Error("Bitte sechsstelligen E-Mail-Code eingeben.");
            session.clear();
            const data=await request("/auth/v1/verify",{method:"POST",body:{email,token,type:"email"},auth:false});
            session.save(data, remember);
            return getSession();
        },
        async signOut(){
            const token = session.token();
            session.clear();
            if(token)await request("/auth/v1/logout?scope=local",{method:"POST",token});
        },
        async households(){
            const user=getSession();if(!user)throw Error("Bitte erneut anmelden.");
            const rows=await request("/rest/v1/household_members?select=household_id,role,households(id,name)&user_id=eq."+id(user.userId));
            return rows.map(row=>({id:id(row.household_id),name:String(row.households.name),role:row.role}));
        },
        saveProfile:(household,user,name,photo)=>rpc("family_save_profile",{p_household:id(household),p_user:id(user),p_name:name,p_photo:photo}),
        members:(household,profiles=false)=>request("/rest/v1/household_members?select=user_id,role,permissions"+
            (profiles?",pending_access,access_request_id,profile_name,profile_photo,name_by_member,photo_by_member":"")+"&household_id=eq."+id(household)+"&order=joined_at.asc,user_id.asc"),
        createHousehold:name=>rpc("family_create_household",{p_name:String(name).trim()}),
        createInvitation:(household,access)=>rpc("family_invite_with_access",{p_household:id(household),p_access:access}),
        reviewAccess:(household,user,request,approve)=>rpc("family_review_access",{p_household:id(household),p_user:id(user),p_request:id(request),p_approve:approve}),
        invitationPreview:token=>rpc("family_invitation_preview",{p_token:token}),
        acceptInvitation:token=>{if(!/^[0-9a-f]{64}$/.test(token))throw Error("Ungültiger Einladungscode.");return rpc("family_accept_invitation",{p_token:token});},
        openInvitations:household=>rpc("family_open_invitations",{p_household:id(household)}),
        revokeInvitation:(household,invitation)=>rpc("family_revoke_invitation",{p_household:id(household),p_invitation:id(invitation)}),
        setPermissions:(household,user,permissions)=>rpc("family_set_permissions",{p_household:id(household),p_user:id(user),p_permissions:permissions}),
        sendWish:(household,operation,name,quantity,unit,note)=>rpc("family_send_wish",{p_household:id(household),p_request:id(operation),p_name:name,p_quantity:quantity,p_unit:unit,p_note:note}),
        routeWish:(household,request,list,category,color)=>rpc("family_route_wish",{p_household:id(household),p_request:id(request),p_list:id(list),p_category:category,p_color:color}),
        setRole:(household,user,role)=>rpc("family_set_member_role",{p_household:id(household),p_user:id(user),p_role:role}),
        removeMember:(household,user)=>rpc("family_remove_member",{p_household:id(household),p_user:id(user)}),
        lists:household=>request("/rest/v1/family_lists?select=id,name,category_config,category_revision&household_id=eq."+id(household)+"&order=created_at.asc,id.asc&limit=101"),
        requests:(household,list)=>request("/rest/v1/family_requests?select=id,category,category_color,name,quantity,unit,status,requested_by&household_id=eq."+id(household)+"&list_id=eq."+id(list)+"&status=in.(open,deferred)&order=created_at.desc,id.asc&limit=101"),
        requestHistory:(household,page)=>request("/rest/v1/family_requests?select=id,name,quantity,unit,status,created_at,family_lists(name)&household_id=eq."+
            id(household)+"&status=in.(approved,rejected)&order=created_at.desc,id.desc&limit=6&offset="+(page*5)),
        inboxCounts:()=>rpc("family_inbox_counts",{}),
        inbox:(household,status)=>{
            if(!["open","deferred"].includes(status))throw Error("Ungültiger Anfragefilter.");
            return request("/rest/v1/family_requests?select=id,note,category,category_color,list_id,name,quantity,unit,status,requested_by,family_lists(name)&household_id=eq."+id(household)+"&status=eq."+status+"&order=created_at.asc,id.asc&limit=101");
        },
        items:(household,list)=>request("/rest/v1/family_list_items?select=id,category,category_color,name,quantity,unit,completed,version&household_id=eq."+id(household)+"&list_id=eq."+id(list)+"&order=created_at.asc,id.asc&limit=101"),
        createList:(household,name)=>rpc("family_create_list",{p_household:id(household),p_name:String(name).trim()}),
        placeArticle:(h,l,op,mode,row,choice="check",match=null)=>rpc("family_place_article",{
            p_household:id(h),p_list:id(l),p_operation:id(op),p_mode:mode,p_name:row.name??null,
            p_quantity:row.quantity??null,p_unit:row.unit??null,p_category:row.category??null,
            p_color:row.category_color??null,p_choice:choice,p_target:match?.target??null,p_version:match?.version??null
        }),
        saveArticle:(household,list,operation,name,quantity,unit,category,color,mode,version=null)=>rpc("family_save_article",{
            p_household:id(household),p_list:id(list),p_operation:id(operation),p_name:name,p_quantity:quantity,
            p_unit:unit,p_category:category,p_color:color,p_mode:mode,p_version:version
        }),
        addItem:(household,list,requestId,name,quantity,unit)=>rpc("family_add_item",{p_household:id(household),p_list:id(list),p_request:id(requestId),p_name:String(name).trim(),p_quantity:quantity,p_unit:String(unit).trim()}),
        submitRequest:(household,list,requestId,name,quantity,unit)=>rpc("family_submit_request",{p_household:id(household),p_list:id(list),p_request:id(requestId),p_name:String(name).trim(),p_quantity:quantity,p_unit:String(unit).trim()}),
        decideRequest:(household,requestId,decision)=>rpc("family_decide_request",{p_household:id(household),p_request:id(requestId),p_decision:decision}),
        async appChannels(endpoint,kind=null,enabled=null,keys){
            if(!keys?.p256dh||!keys?.auth)throw Error("Gerätenachweis fehlt.");
            // Identical for signed-in and signed-out browsers. Never send a family JWT.
            const state=await request("/rest/v1/rpc/device_notifications",{auth:false,method:"POST",
                body:{p_endpoint:endpoint,p_kind:kind,p_enabled:enabled,p_key:keys.p256dh,p_auth:keys.auth}});
            if(!state||["family","updates","notices"].some(k=>typeof state[k]!=="boolean"))
                throw Error("Gerätestatus nicht bestätigt.");
            return state;
        },
        pushDeviceStatus:(household,endpoint)=>rpc("family_push_device_status",{p_household:id(household),p_endpoint:endpoint||null}),
        registerPush:(household,subscription)=>rpc("family_register_push",{p_household:id(household),p_endpoint:subscription.endpoint,p_p256dh:subscription.keys.p256dh,p_auth:subscription.keys.auth}),
        unregisterPushEndpoint:endpoint=>rpc("family_unregister_push_endpoint",{p_endpoint:endpoint}),
        moveCategory:(h,l,rev,old,delta)=>rpc("family_move_category",{p_household:id(h),p_list:id(l),p_revision:rev,p_old:old,p_delta:delta}),
        changeCategory:(h,l,rev,action,old,name,color,icon)=>rpc("family_change_category",{p_household:id(h),p_list:id(l),p_revision:rev,p_action:action,p_old:old,p_name:name,p_color:color,p_icon:icon}),
        sources:(h,l)=>rpc("family_article_sources",{p_household:id(h),p_list:id(l)}),
        favorite:(h,l,row,enabled)=>rpc("family_set_favorite",{p_household:id(h),p_list:id(l),p_name:row.name,p_quantity:row.quantity,p_unit:row.unit,p_category:row.category,p_color:row.category_color,p_enabled:enabled}),
        forgetPurchase:(h,l,item)=>rpc("family_forget_purchase",{p_household:id(h),p_list:id(l),p_item:id(item)}),
        stepQuantity:(h,l,row,step)=>rpc("family_step_quantity",{p_household:id(h),p_list:id(l),p_item:id(row.id),p_version:row.version,p_step:step}),
        removeItems:(h,l,rows,done)=>rpc("family_remove_items",{p_household:id(h),p_list:id(l),p_items:rows.map(row=>({id:id(row.id),version:row.version})),p_done_only:done}),
        restoreItems:(h,l,batch)=>rpc("family_restore_items",{p_household:id(h),p_list:id(l),p_batch:id(batch)}),
        setItemCompleted:(household,list,item,completed,version)=>{
            if(typeof completed!=="boolean"||!Number.isInteger(version)||version<1)throw Error("Ungültiger Artikelstatus.");
            return rpc("family_set_item_completed",{p_household:id(household),p_list:id(list),p_item:id(item),p_completed:completed,p_expected_version:version});
        }
    };
}
