-- Device notices are independent of Auth. Keep family permissions and tables private.
-- Retire the old account-bound API before allowing account-free rows.
revoke execute on function public.app_channels(text,text,text,text,boolean),
 family_private.app_channels(text,text,text,text,boolean) from public,anon,authenticated;
alter table family_private.app_devices alter column user_id drop not null;
-- No conversion of previous account opt-ins without a new choice.
do $$ begin
 if exists(select from family_private.app_devices where user_id is not null) then
  raise exception 'account subscriptions require explicit migration';
 end if;
end $$;
alter table family_private.app_devices add constraint device_only check(user_id is null);

-- Only accept the subscription held by this browser. Never expose endpoint lists,
-- account identities or any family content. No anon access to the private schema.
create function public.device_notifications(p_endpoint text,p_key text,p_auth text,p_kind text,p_enabled boolean)
returns jsonb language plpgsql security definer set search_path='' as $$
declare d family_private.app_devices; shared boolean;
begin
 if p_endpoint is null or length(p_endpoint)>2048 or p_endpoint ~ '[[:cntrl:]]' or
    (p_endpoint !~ '^https://fcm[.]googleapis[.]com/fcm/send/[A-Za-z0-9_:-]+$' and
     p_endpoint !~ '^https://wns2-[a-z0-9]{1,20}[.]notify[.]windows[.]com/w/[?]token=([A-Za-z0-9._~+/=-]|%[0-9A-Fa-f]{2})+$')
    or p_key is null or p_key !~ '^B[A-Za-z0-9_-]{86}$' or p_auth is null or p_auth !~ '^[A-Za-z0-9_-]{22}$'
    or (p_kind is null)<>(p_enabled is null) or p_kind not in ('app-update','system-info')
 then raise invalid_parameter_value; end if;
 if p_enabled then perform pg_advisory_xact_lock(5000501); end if;
 select * into d from family_private.app_devices where endpoint=p_endpoint for update;
 if d.auth_secret<>p_auth or d.p256dh<>p_key or exists(
    select from family_private.push_subscriptions where endpoint=p_endpoint and
       (auth_secret<>p_auth or p256dh<>p_key)) then raise insufficient_privilege; end if;
 shared:=exists(select from family_private.push_subscriptions where endpoint=p_endpoint);
 if p_enabled then
  if not exists(select from family_private.push_settings where singleton and enrollment_enabled)
   then raise exception 'registration paused' using errcode='PT503';end if;
  if d.id is null then
   -- Limit unauthenticated registration volume in the closed alpha.
   if (select count(*) from family_private.app_devices)>=100 or
      (select count(*) from family_private.app_devices where changed_at>now()-interval '1 minute')>=12
    then raise exception 'registration limit' using errcode='PT429';end if;
   insert into family_private.app_devices(endpoint,p256dh,auth_secret,updates,notices)
    values(p_endpoint,p_key,p_auth,p_kind='app-update',p_kind='system-info') returning * into d;
  else
   update family_private.app_devices set updates=updates or p_kind='app-update',
    notices=notices or p_kind='system-info',changed_at=now() where id=d.id returning * into d;
  end if;
 elsif p_enabled=false and d.id is not null then
  delete from family_private.app_delivery where device_id=d.id and kind=p_kind;
  d.updates:=d.updates and p_kind<>'app-update';
  d.notices:=d.notices and p_kind<>'system-info';
  if d.updates or d.notices then
   update family_private.app_devices set updates=d.updates,notices=d.notices,changed_at=now() where id=d.id;
  else delete from family_private.app_devices where id=d.id; end if;
 end if;
 return jsonb_build_object('updates',coalesce(d.updates,false),'notices',coalesce(d.notices,false),'family',shared);
end $$;
revoke all on function public.device_notifications(text,text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.device_notifications(text,text,text,text,boolean) to anon,authenticated;
notify pgrst,'reload schema';

-- Cached v96/v97 clients can still check family status and sign out during the transition.
-- They cannot read or change the device-only preferences.
create or replace function public.app_channels(p_endpoint text,p_key text,p_auth text,p_kind text,p_enabled boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
begin
 if p_kind is null or (p_kind='all-off' and p_enabled=false) then
  return jsonb_build_object('updates',false,'notices',false,'family',true);
 end if;
 raise exception 'update required' using errcode='PT409';
end $$;
grant execute on function public.app_channels(text,text,text,text,boolean) to authenticated;
