-- Operational only. No account IDs, dates, counts or recipient addresses leave these functions.
alter table family_private.deletion_requests
 add column notice_sent boolean not null default false,
 add column notice_batch uuid,
 add column notice_lease_until timestamptz;
create function family_private.claim_deletion_notice()
returns uuid language plpgsql security invoker set search_path='' as $$
declare ticket uuid:=gen_random_uuid();
begin
 if not pg_try_advisory_xact_lock(53022026) then return null; end if;
 if exists(select from family_private.deletion_requests where notice_lease_until>now()) then return null;end if;
 update family_private.deletion_requests set notice_batch=ticket,notice_lease_until=now()+interval '20 minutes'
 where not notice_sent and (notice_lease_until is null or notice_lease_until<=now());
 if found then return ticket;end if;
 return null;
end $$;
create function family_private.deletion_notice_pending(ticket uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select from family_private.deletion_requests
 where notice_batch=ticket and not notice_sent and notice_lease_until>now())
$$;
create function family_private.confirm_deletion_notice(ticket uuid)
returns boolean language plpgsql security invoker set search_path='' as $$
begin
 update family_private.deletion_requests set notice_sent=true,notice_batch=null,notice_lease_until=null
 where notice_batch=ticket and not notice_sent;
 return found;
end $$;
revoke all on function family_private.claim_deletion_notice(),
 family_private.deletion_notice_pending(uuid),family_private.confirm_deletion_notice(uuid)
 from public,anon,authenticated,service_role;
