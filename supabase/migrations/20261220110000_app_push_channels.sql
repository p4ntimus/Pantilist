-- Separate, explicit opt-in per browser. Never copy family consent.
create table family_private.app_devices (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 endpoint text unique not null, p256dh text not null, auth_secret text not null,
 updates boolean not null default false, notices boolean not null default false,
 changed_at timestamptz not null default now(), check (updates or notices)
);
create table family_private.app_delivery (
 device_id uuid references family_private.app_devices(id) on delete cascade,
 kind text check(kind in ('app-update','system-info')),
 event_id uuid not null default gen_random_uuid(), created_at timestamptz not null default now(),
 attempts integer not null default 0, lease uuid, due timestamptz not null default now(),
 primary key(device_id,kind)
);
alter table family_private.app_devices enable row level security;
alter table family_private.app_delivery enable row level security;
revoke all on family_private.app_devices,family_private.app_delivery from public,anon,authenticated;

create function family_private.app_channels(p_endpoint text,p_key text,p_auth text,p_kind text,p_enabled boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=family_private.current_user_id(); d family_private.app_devices; family boolean; available boolean;
begin
 if u is null then raise insufficient_privilege; end if;
 if p_endpoint is null or length(p_endpoint)>2048 or p_endpoint ~ '[[:cntrl:]]' or
    (p_endpoint !~ '^https://fcm[.]googleapis[.]com/fcm/send/[A-Za-z0-9_:-]+$' and
     p_endpoint !~ '^https://wns2-[a-z0-9]{1,20}[.]notify[.]windows[.]com/w/[?]token=([A-Za-z0-9._~+/=-]|%[0-9A-Fa-f]{2})+$')
 then raise invalid_parameter_value; end if;
 perform pg_advisory_xact_lock(hashtext(u::text));
 select * into d from family_private.app_devices where endpoint=p_endpoint for update;
 if d.user_id<>u or exists(select from family_private.push_subscriptions where endpoint=p_endpoint and user_id<>u)
 then raise insufficient_privilege; end if;
 family:=exists(select from family_private.push_subscriptions where endpoint=p_endpoint and user_id=u);
 available:=exists(select from family_private.push_settings where singleton and enrollment_enabled);
 if p_kind is not null then
  if p_kind not in ('app-update','system-info','all-off') or p_enabled is null then raise invalid_parameter_value; end if;
  if p_enabled then
   if not available or p_kind='all-off' or p_key is null or p_auth is null or
      p_key !~ '^B[A-Za-z0-9_-]{86}$' or p_auth !~ '^[A-Za-z0-9_-]{22}$' then raise invalid_parameter_value; end if;
   if d.id is null and (select count(*) from family_private.app_devices where user_id=u)>=5 then raise exception 'device limit'; end if;
   insert into family_private.app_devices as a(user_id,endpoint,p256dh,auth_secret,updates,notices)
    values(u,p_endpoint,p_key,p_auth,p_kind='app-update',p_kind='system-info')
   on conflict(endpoint) do update set updates=a.updates or excluded.updates, notices=a.notices or excluded.notices,
    p256dh=excluded.p256dh,auth_secret=excluded.auth_secret,changed_at=now() where a.user_id=u returning * into d;
   if not found then raise insufficient_privilege;end if;
  elsif d.id is not null then
   delete from family_private.app_delivery where device_id=d.id and (kind=p_kind or p_kind='all-off');
   d.updates:=d.updates and p_kind='system-info';
   d.notices:=d.notices and p_kind='app-update';
   if d.updates or d.notices then
    update family_private.app_devices set updates=d.updates,notices=d.notices,changed_at=now() where id=d.id;
   else delete from family_private.app_devices where id=d.id; end if;
  end if;
 end if;
 return jsonb_build_object('updates',coalesce(d.updates,false),'notices',coalesce(d.notices,false),'family',family);
end $$;
create function public.app_channels(p_endpoint text,p_key text,p_auth text,p_kind text,p_enabled boolean)
returns jsonb language sql security invoker set search_path='' as $$
 select family_private.app_channels(p_endpoint,p_key,p_auth,p_kind,p_enabled)
$$;
revoke all on function public.app_channels(text,text,text,text,boolean),family_private.app_channels(text,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.app_channels(text,text,text,text,boolean),family_private.app_channels(text,text,text,text,boolean) to authenticated;

-- Manual, privileged one-shot broadcast. No free text, URLs or caller-selected recipients.
create function family_private.enqueue_announcement(p_kind text) returns integer
language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if p_kind is null or p_kind not in ('app-update','system-info') then raise invalid_parameter_value; end if;
 insert into family_private.app_delivery(device_id,kind)
 select id,p_kind from family_private.app_devices where case p_kind when 'app-update' then updates else notices end
 on conflict do nothing;
 get diagnostics n=row_count;
 return n;
end $$;
revoke all on function family_private.enqueue_announcement(text) from public,anon,authenticated;

create function public.pantilist_push_claim(p_limit integer)
returns table(subscription_id uuid,event_id uuid,lease_id uuid,endpoint text,p256dh text,auth_secret text,kind text)
language plpgsql security definer set search_path='' as $$
declare n integer;
begin
 if p_limit is null or p_limit not between 1 and 3 then raise invalid_parameter_value; end if;
 if not exists(select from family_private.push_settings where singleton and enabled) then return;end if;
 return query select c.*, 'family-request'::text from family_private.push_claim(p_limit) c;
 get diagnostics n=row_count;
 delete from family_private.app_delivery q where q.due<=now() and (q.attempts>=3 or q.created_at<now()-interval '1 hour');
 return query with chosen as (
  select q.event_id from family_private.app_delivery q where q.due<=now() order by q.created_at limit (p_limit-n) for update skip locked
 ), claimed as (
  update family_private.app_delivery q set attempts=attempts+1,lease=gen_random_uuid(),due=now()+interval '90 seconds'
  from chosen c where q.event_id=c.event_id returning q.*
 )
 select a.id,q.event_id,q.lease,a.endpoint,a.p256dh,a.auth_secret,q.kind
 from claimed q join family_private.app_devices a on a.id=q.device_id;
end $$;
create function public.pantilist_push_validate(p_subscription uuid,p_event uuid,p_lease uuid)
returns boolean language sql security definer set search_path='' as $$
 select exists(select from family_private.app_delivery q join family_private.app_devices a on a.id=q.device_id
 where a.id=p_subscription and q.event_id=p_event and q.lease=p_lease and q.due>now()
 and exists(select from family_private.push_settings where singleton and enabled)
 and case q.kind when 'app-update' then a.updates else a.notices end)
$$;
create function public.pantilist_push_ack(p_subscription uuid,p_event uuid,p_lease uuid,p_result text)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform 1 from family_private.app_devices where id=p_subscription for update;
 perform 1 from family_private.app_delivery where device_id=p_subscription and event_id=p_event and lease=p_lease for update;
 if not found then return false;end if;
 if p_result='gone' then delete from family_private.app_devices where id=p_subscription;
 elsif p_result in ('sent','invalid') then delete from family_private.app_delivery where event_id=p_event;
 elsif p_result='retry' then update family_private.app_delivery set lease=null,due=now()+interval '1 minute' where event_id=p_event;
 else return false;end if;
 return true;
end $$;
revoke all on function public.pantilist_push_claim(integer),public.pantilist_push_validate(uuid,uuid,uuid),public.pantilist_push_ack(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.pantilist_push_claim(integer),public.pantilist_push_validate(uuid,uuid,uuid),public.pantilist_push_ack(uuid,uuid,uuid,text) to service_role;
-- Reuse the installed scheduler without copying deployment credentials into source.
do $$
declare src text; updated text;
begin
 if to_regprocedure('family_private.dispatch_due_push()') is not null then
  src:=pg_get_functiondef('family_private.dispatch_due_push()'::regprocedure);
  updated:=replace(src,'if not exists (
        select 1 from family_private.push_pending p','if not exists(select from family_private.app_delivery where due<=now()) and not exists (
        select 1 from family_private.push_pending p');
  if updated=src then raise exception 'unexpected scheduler definition';end if;
  execute updated;
 end if;
end $$;
