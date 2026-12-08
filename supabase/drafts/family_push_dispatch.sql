-- Family 04b: service-role-only delivery lease and acknowledgement.
begin;
alter table family_private.push_subscriptions add column next_send_at timestamptz not null default '-infinity';
alter table family_private.push_pending add column attempts integer not null default 0 check(attempts between 0 and 3);
alter table family_private.push_pending add column next_attempt_at timestamptz not null default clock_timestamp();
alter table family_private.push_pending add column lease_id uuid;
alter table family_private.push_pending add column lease_until timestamptz;
alter table family_private.push_pending add constraint push_lease_pair check((lease_id is null)=(lease_until is null));
create index push_pending_ready_idx on family_private.push_pending(next_attempt_at);
create or replace function family_private.enqueue_request_push()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from family_private.push_settings where singleton and enabled) then
  insert into family_private.push_pending(subscription_id)
  select s.id from family_private.push_subscriptions s
  join public.household_members m on m.household_id=s.household_id and m.user_id=s.user_id and m.role='admin'
  where s.household_id=new.household_id and s.user_id is distinct from new.requested_by
  on conflict(subscription_id) do update set event_id=gen_random_uuid(),created_at=clock_timestamp(),
   attempts=0,next_attempt_at=clock_timestamp();
 end if;
 return new;
end;
$$;
-- Claim at most ten events, with a 90-second lease and device cooldown.
-- An event replaced during a lease cannot be removed by the old worker.
create function family_private.push_claim(p_limit integer)
returns table(subscription_id uuid,event_id uuid,lease_id uuid,endpoint text,p256dh text,auth_secret text)
language plpgsql security definer set search_path='' as $$
declare r record; t timestamptz:=clock_timestamp(); token uuid;
begin
 if p_limit is null or p_limit not between 1 and 10 then raise exception 'invalid batch size' using errcode='22023';end if;
 if not exists(select 1 from family_private.push_settings where singleton and enabled) then return;end if;
 delete from family_private.push_pending p where (p.lease_until is null or p.lease_until<=t)
 and (p.created_at<t-interval '1 hour' or p.attempts>=3);
 for r in
  select p.subscription_id,p.event_id,s.endpoint,s.p256dh,s.auth_secret
  from family_private.push_pending p
  join family_private.push_subscriptions s on s.id=p.subscription_id
  join public.household_members m on m.household_id=s.household_id and m.user_id=s.user_id and m.role='admin'
  where p.created_at>=t-interval '1 hour' and p.attempts<3 and p.next_attempt_at<=t
   and s.next_send_at<=t and (p.lease_until is null or p.lease_until<=t)
  order by p.created_at,p.subscription_id limit p_limit for update of p,s skip locked
 loop
  token:=gen_random_uuid();
  update family_private.push_pending p set attempts=p.attempts+1,lease_id=token,lease_until=t+interval '90 seconds' where p.subscription_id=r.subscription_id;
  update family_private.push_subscriptions s set next_send_at=t+interval '60 seconds' where s.id=r.subscription_id;
  return query select r.subscription_id,r.event_id,token,r.endpoint,r.p256dh,r.auth_secret;
 end loop;
end;
$$;
-- Recheck settings, role, event and lease immediately before contacting a provider.
create function family_private.push_validate(p_subscription uuid,p_event uuid,p_lease uuid)
returns boolean language sql security definer set search_path='' as $$
 select exists(select 1 from family_private.push_pending p
 join family_private.push_subscriptions s on s.id=p.subscription_id
 join public.household_members m on m.household_id=s.household_id and m.user_id=s.user_id and m.role='admin'
 cross join family_private.push_settings cfg
 where cfg.singleton and cfg.enabled and p.subscription_id=p_subscription and p.event_id=p_event
 and p.lease_id=p_lease and p.lease_until>clock_timestamp() and p.created_at>=clock_timestamp()-interval '1 hour');
$$;
create function family_private.push_ack(p_subscription uuid,p_event uuid,p_lease uuid,p_result text)
returns boolean language plpgsql security definer set search_path='' as $$
declare r family_private.push_pending%rowtype;
begin
 if p_result is null or p_result not in ('sent','retry','gone','invalid') then raise exception 'invalid result' using errcode='22023';end if;
 select * into r from family_private.push_pending p where p.subscription_id=p_subscription and p.lease_id=p_lease and p.lease_until>clock_timestamp() for update;
 if not found then return false;end if;
 if r.event_id<>p_event then
  update family_private.push_pending set lease_id=null,lease_until=null where subscription_id=p_subscription;
  return false;
 end if;
 if p_result='gone' then
  delete from family_private.push_subscriptions where id=p_subscription;
 elsif p_result in ('sent','invalid') or r.attempts>=3 then
  delete from family_private.push_pending where subscription_id=p_subscription;
 else
  update family_private.push_pending set lease_id=null,lease_until=null,
   next_attempt_at=clock_timestamp()+make_interval(secs=>60*r.attempts) where subscription_id=p_subscription;
 end if;
 return true;
end;
$$;
create function public.family_push_claim(p_limit integer)
returns table(subscription_id uuid,event_id uuid,lease_id uuid,endpoint text,p256dh text,auth_secret text)
language sql security invoker set search_path='' as $$select * from family_private.push_claim(p_limit);$$;
create function public.family_push_validate(p_subscription uuid,p_event uuid,p_lease uuid)
returns boolean language sql security invoker set search_path='' as $$select family_private.push_validate(p_subscription,p_event,p_lease);$$;
create function public.family_push_ack(p_subscription uuid,p_event uuid,p_lease uuid,p_result text)
returns boolean language sql security invoker set search_path='' as $$select family_private.push_ack(p_subscription,p_event,p_lease,p_result);$$;
revoke all on function family_private.push_claim(integer),family_private.push_validate(uuid,uuid,uuid),family_private.push_ack(uuid,uuid,uuid,text),
 public.family_push_claim(integer),public.family_push_validate(uuid,uuid,uuid),public.family_push_ack(uuid,uuid,uuid,text) from public,anon,authenticated,service_role;
grant usage on schema family_private to service_role;
grant execute on function family_private.push_claim(integer),family_private.push_validate(uuid,uuid,uuid),family_private.push_ack(uuid,uuid,uuid,text),
 public.family_push_claim(integer),public.family_push_validate(uuid,uuid,uuid),public.family_push_ack(uuid,uuid,uuid,text) to service_role;
commit;
