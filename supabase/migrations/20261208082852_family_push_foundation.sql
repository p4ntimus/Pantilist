-- Family 04b: disabled-by-default Web Push registration and coalescing delivery queue.
-- No network requests, secret keys or automatic dispatch in this migration.
begin;
create table family_private.push_settings (
 singleton boolean primary key default true check(singleton),
 enabled boolean not null default false
);
insert into family_private.push_settings(singleton,enabled) values(true,false);
create table family_private.push_subscriptions (
 id uuid primary key default gen_random_uuid(),
 household_id uuid not null,
 user_id uuid not null,
 endpoint text not null unique check(char_length(endpoint)<=2048 and endpoint ~ '^https://fcm[.]googleapis[.]com/fcm/send/[A-Za-z0-9_:-]+$'),
 p256dh text not null check(p256dh ~ '^B[A-Za-z0-9_-]{86}$'),
 auth_secret text not null check(auth_secret ~ '^[A-Za-z0-9_-]{22}$'),
 created_at timestamptz not null default now(),
 foreign key(household_id,user_id) references public.household_members(household_id,user_id) on delete cascade
);
create index push_subscription_member_idx on family_private.push_subscriptions(household_id,user_id);
create table family_private.push_pending (
 subscription_id uuid primary key references family_private.push_subscriptions(id) on delete cascade,
 event_id uuid not null default gen_random_uuid(),
 created_at timestamptz not null default clock_timestamp()
);
alter table family_private.push_settings enable row level security;
alter table family_private.push_subscriptions enable row level security;
alter table family_private.push_pending enable row level security;
revoke all on family_private.push_settings,family_private.push_subscriptions,family_private.push_pending from public,anon,authenticated;
-- Only a current administrator can opt in, once server configuration is enabled.
create function family_private.family_register_push(p_household uuid,p_endpoint text,p_p256dh text,p_auth text)
returns uuid language plpgsql security definer set search_path='' as $$
declare u uuid; sid uuid;
begin
 perform family_private.require_admin(p_household);
 u:=family_private.current_user_id();
 if not exists(select 1 from family_private.push_settings where singleton and enabled) then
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
-- A user may revoke their own subscription even while delivery is disabled.
create function family_private.family_unregister_push(p_subscription uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if family_private.current_user_id() is null then raise exception 'authentication required' using errcode='42501';end if;
 delete from family_private.push_subscriptions where id=p_subscription and user_id=family_private.current_user_id();
end;
$$;
create function public.family_register_push(p_household uuid,p_endpoint text,p_p256dh text,p_auth text)
returns uuid language sql security invoker set search_path='' as $$
 select family_private.family_register_push(p_household,p_endpoint,p_p256dh,p_auth);
$$;
create function public.family_unregister_push(p_subscription uuid)
returns void language sql security invoker set search_path='' as $$
 select family_private.family_unregister_push(p_subscription);
$$;
revoke all on function family_private.family_register_push(uuid,text,text,text),family_private.family_unregister_push(uuid),public.family_register_push(uuid,text,text,text),public.family_unregister_push(uuid) from public,anon,authenticated;
grant execute on function family_private.family_register_push(uuid,text,text,text),family_private.family_unregister_push(uuid),public.family_register_push(uuid,text,text,text),public.family_unregister_push(uuid) to authenticated;
-- Coalesce multiple new requests into one generic pending notification per device.
create function family_private.enqueue_request_push()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from family_private.push_settings where singleton and enabled) then
  insert into family_private.push_pending(subscription_id)
  select s.id from family_private.push_subscriptions s
  join public.household_members m on m.household_id=s.household_id and m.user_id=s.user_id and m.role='admin'
  where s.household_id=new.household_id and s.user_id is distinct from new.requested_by
  on conflict(subscription_id) do update set event_id=gen_random_uuid(),created_at=clock_timestamp();
 end if;
 return new;
end;
$$;
revoke all on function family_private.enqueue_request_push() from public,anon,authenticated;
create trigger family_request_push after insert on public.family_requests
for each row execute function family_private.enqueue_request_push();
create function family_private.revoke_demoted_push()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.role<>'admin' then
  delete from family_private.push_subscriptions where household_id=new.household_id and user_id=new.user_id;
 end if;
 return new;
end;
$$;
revoke all on function family_private.revoke_demoted_push() from public,anon,authenticated;
create trigger family_member_push_revoke after update of role on public.household_members
for each row when (old.role is distinct from new.role) execute function family_private.revoke_demoted_push();
commit;
