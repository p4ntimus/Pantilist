begin;
alter table family_private.push_settings add column enrollment_enabled boolean not null default false;
create or replace function family_private.family_register_push(p_household uuid,p_endpoint text,p_p256dh text,p_auth text)
returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid; sid uuid;
begin
 perform family_private.require_admin(p_household);
 u:=family_private.current_user_id();
 if not exists(select 1 from family_private.push_settings where singleton and enrollment_enabled) then
  raise exception 'push not configured' using errcode='PT503';end if;
 if p_endpoint is null or char_length(p_endpoint)>2048 or p_endpoint !~ '^https://fcm[.]googleapis[.]com/fcm/send/[A-Za-z0-9_:-]+$'
 or p_p256dh is null or p_p256dh !~ '^B[A-Za-z0-9_-]{86}$'
 or p_auth is null or p_auth !~ '^[A-Za-z0-9_-]{22}$' then
  raise exception 'invalid push subscription' using errcode='22023';end if;
 select id into sid from family_private.push_subscriptions
  where endpoint=p_endpoint and household_id=p_household and user_id=u;
 if found then
  update family_private.push_subscriptions set p256dh=p_p256dh,auth_secret=p_auth where id=sid;
  return sid;
 end if;
 if (select count(*) from family_private.push_subscriptions where household_id=p_household and user_id=u)>=5 then
  raise exception 'device limit reached' using errcode='22023';end if;
 insert into family_private.push_subscriptions(household_id,user_id,endpoint,p256dh,auth_secret)
  values(p_household,u,p_endpoint,p_p256dh,p_auth)
  on conflict(endpoint) do nothing returning id into sid;
 if sid is null then raise exception 'subscription unavailable' using errcode='42501';end if;
 return sid;
end;
$$;

-- Status and revocation by the current browser endpoint; never reveal another user's subscription.
create function family_private.family_push_device_status(p_household uuid,p_endpoint text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
 perform family_private.require_admin(p_household);
 return jsonb_build_object('enrollment',coalesce((select enrollment_enabled from family_private.push_settings where singleton),false),
 'registered',exists(select 1 from family_private.push_subscriptions where household_id=p_household and user_id=family_private.current_user_id() and endpoint=p_endpoint));
end;
$$;
create function family_private.family_unregister_push_endpoint(p_endpoint text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if family_private.current_user_id() is null then raise exception 'authentication required' using errcode='42501';end if;
 if p_endpoint is null or char_length(p_endpoint)>2048 then raise exception 'invalid endpoint' using errcode='22023';end if;
 delete from family_private.push_subscriptions where endpoint=p_endpoint and user_id=family_private.current_user_id();
end;
$$;
create function public.family_push_device_status(p_household uuid,p_endpoint text)
returns jsonb language sql security invoker set search_path='' as $$select family_private.family_push_device_status(p_household,p_endpoint);$$;
create function public.family_unregister_push_endpoint(p_endpoint text)
returns void language sql security invoker set search_path='' as $$select family_private.family_unregister_push_endpoint(p_endpoint);$$;
revoke all on function family_private.family_push_device_status(uuid,text),family_private.family_unregister_push_endpoint(text),public.family_push_device_status(uuid,text),public.family_unregister_push_endpoint(text) from public,anon,authenticated;
grant execute on function family_private.family_push_device_status(uuid,text),family_private.family_unregister_push_endpoint(text),public.family_push_device_status(uuid,text),public.family_unregister_push_endpoint(text) to authenticated;
commit;
