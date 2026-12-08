begin;
-- Strict HTTPS endpoint allowlist, no redirects or arbitrary domains. Only WNS web-push channel URLs.
alter table family_private.push_subscriptions drop constraint push_subscriptions_endpoint_check;
alter table family_private.push_subscriptions add constraint push_subscriptions_endpoint_check check(
 char_length(endpoint)<=2048 and (endpoint ~ '^https://fcm[.]googleapis[.]com/fcm/send/[A-Za-z0-9_:-]+$' or endpoint ~ '^https://wns2-[a-z0-9]{1,20}[.]notify[.]windows[.]com/w/[?]token=([A-Za-z0-9._~+/=-]|%[0-9A-Fa-f]{2})+$') and endpoint !~ '[[:cntrl:]]'
);
create or replace function family_private.family_register_push(p_household uuid,p_endpoint text,p_p256dh text,p_auth text)
returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid; sid uuid;
begin
 perform family_private.require_admin(p_household);
 u:=family_private.current_user_id();
 if not exists(select 1 from family_private.push_settings where singleton and enrollment_enabled) then
  raise exception 'push not configured' using errcode='PT503';end if;
 if p_endpoint is null or char_length(p_endpoint)>2048 or (p_endpoint !~ '^https://fcm[.]googleapis[.]com/fcm/send/[A-Za-z0-9_:-]+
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

 and p_endpoint !~ '^https://wns2-[a-z0-9]{1,20}[.]notify[.]windows[.]com/w/[?]token=([A-Za-z0-9._~+/=-]|%[0-9A-Fa-f]{2})+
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

) or p_endpoint ~ '[[:cntrl:]]'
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


commit;
