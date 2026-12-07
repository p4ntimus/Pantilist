-- Restrict exposed RPCs to invoker wrappers; privileged code stays in family_private.
begin;
create function family_private.current_user_id()
returns uuid language sql stable security invoker set search_path = '' as $$
 select case when coalesce(auth.jwt()->>'is_anonymous','false')='true' then null else auth.uid() end;
$$;
revoke all on function family_private.current_user_id() from public,anon,authenticated;
grant execute on function family_private.current_user_id() to authenticated;
create or replace function family_private.is_member(p_household uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists(select 1 from public.household_members
    where household_id=p_household and user_id=family_private.current_user_id());
$$;
create or replace function family_private.require_admin(p_household uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if family_private.current_user_id() is null then raise exception 'authentication required' using errcode='42501'; end if;
  perform 1 from public.households where id=p_household for update;
  if not found or not exists(select 1 from public.household_members
      where household_id=p_household and user_id=family_private.current_user_id() and role='admin') then
    raise exception 'administrator required' using errcode='42501';
  end if;
end;
$$;
alter function public.family_create_household(text) set schema family_private;
create or replace function family_private.family_create_household(p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare h uuid;
begin
  if family_private.current_user_id() is null then raise exception 'authentication required' using errcode='42501'; end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 100 then
    raise exception 'invalid household name' using errcode='22023';
  end if;
  insert into public.households(name) values (btrim(p_name)) returning id into h;
  insert into public.household_members(household_id,user_id,role) values(h,family_private.current_user_id(),'admin');
  return h;
end;
$$;
revoke all on function family_private.family_create_household(text) from public,anon,authenticated;
grant execute on function family_private.family_create_household(text) to authenticated;
create function public.family_create_household(p_name text) returns uuid language sql security invoker set search_path = '' as $$ select family_private.family_create_household(p_name); $$;
revoke all on function public.family_create_household(text) from public,anon,authenticated;
grant execute on function public.family_create_household(text) to authenticated;
alter function public.family_create_invitation(uuid) set schema family_private;
create or replace function family_private.family_create_invitation(p_household uuid)
returns table(invitation_id uuid, token text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare secret text; expiry timestamptz; inv uuid;
begin
  perform family_private.require_admin(p_household);
  secret := encode(extensions.gen_random_bytes(32),'hex');
  expiry := clock_timestamp() + interval '48 hours';
  insert into public.household_invitations(household_id,token_hash,created_by,expires_at)
    values(p_household,extensions.digest(secret,'sha256'),family_private.current_user_id(),expiry)
    returning id into inv;
  return query select inv,secret,expiry;
end;
$$;
revoke all on function family_private.family_create_invitation(uuid) from public,anon,authenticated;
grant execute on function family_private.family_create_invitation(uuid) to authenticated;
create function public.family_create_invitation(p_household uuid) returns table(invitation_id uuid, token text, expires_at timestamptz) language sql security invoker set search_path = '' as $$ select * from family_private.family_create_invitation(p_household); $$;
revoke all on function public.family_create_invitation(uuid) from public,anon,authenticated;
grant execute on function public.family_create_invitation(uuid) to authenticated;
alter function public.family_accept_invitation(text) set schema family_private;
create or replace function family_private.family_accept_invitation(p_token text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare inv public.household_invitations%rowtype; h uuid;
begin
  if family_private.current_user_id() is null then raise exception 'authentication required' using errcode='42501'; end if;
  if p_token is null or p_token !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid or expired invitation' using errcode='22023';
  end if;
  select household_id into h from public.household_invitations
    where token_hash=extensions.digest(p_token,'sha256');
  if not found then raise exception 'invalid or expired invitation' using errcode='22023'; end if;
  perform 1 from public.households where id=h for update;
  if not found then raise exception 'invalid or expired invitation' using errcode='22023'; end if;
  select * into inv from public.household_invitations
    where token_hash=extensions.digest(p_token,'sha256') for update;
  if not found or inv.used_at is not null or inv.revoked_at is not null or inv.expires_at<=clock_timestamp() then
    raise exception 'invalid or expired invitation' using errcode='22023';
  end if;
  if exists(select 1 from public.household_members where household_id=h and user_id=family_private.current_user_id()) then
    raise exception 'already a household member' using errcode='22023';
  end if;
  insert into public.household_members(household_id,user_id,role) values(h,family_private.current_user_id(),'member');
  update public.household_invitations set used_at=clock_timestamp() where id=inv.id;
  return h;
end;
$$;
revoke all on function family_private.family_accept_invitation(text) from public,anon,authenticated;
grant execute on function family_private.family_accept_invitation(text) to authenticated;
create function public.family_accept_invitation(p_token text) returns uuid language sql security invoker set search_path = '' as $$ select family_private.family_accept_invitation(p_token); $$;
revoke all on function public.family_accept_invitation(text) from public,anon,authenticated;
grant execute on function public.family_accept_invitation(text) to authenticated;
alter function public.family_revoke_invitation(uuid,uuid) set schema family_private;
create or replace function family_private.family_revoke_invitation(p_household uuid,p_invitation uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform family_private.require_admin(p_household);
  update public.household_invitations set revoked_at=clock_timestamp()
    where id=p_invitation and household_id=p_household and used_at is null and revoked_at is null;
  if not found then raise exception 'invitation unavailable' using errcode='22023'; end if;
end;
$$;
revoke all on function family_private.family_revoke_invitation(uuid,uuid) from public,anon,authenticated;
grant execute on function family_private.family_revoke_invitation(uuid,uuid) to authenticated;
create function public.family_revoke_invitation(p_household uuid,p_invitation uuid) returns void language sql security invoker set search_path = '' as $$ select family_private.family_revoke_invitation(p_household,p_invitation); $$;
revoke all on function public.family_revoke_invitation(uuid,uuid) from public,anon,authenticated;
grant execute on function public.family_revoke_invitation(uuid,uuid) to authenticated;
alter function public.family_set_member_role(uuid,uuid,text) set schema family_private;
create or replace function family_private.family_set_member_role(p_household uuid,p_user uuid,p_role text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform family_private.require_admin(p_household);
  if p_role is null or p_role not in ('admin','member') then raise exception 'invalid role' using errcode='22023'; end if;
  if p_role='member' and exists(select 1 from public.household_members
    where household_id=p_household and user_id=p_user and role='admin')
    and not exists(select 1 from public.household_members
      where household_id=p_household and user_id<>p_user and role='admin') then
    raise exception 'last administrator must remain' using errcode='22023';
  end if;
  update public.household_members set role=p_role where household_id=p_household and user_id=p_user;
  if not found then raise exception 'member unavailable' using errcode='22023'; end if;
end;
$$;
revoke all on function family_private.family_set_member_role(uuid,uuid,text) from public,anon,authenticated;
grant execute on function family_private.family_set_member_role(uuid,uuid,text) to authenticated;
create function public.family_set_member_role(p_household uuid,p_user uuid,p_role text) returns void language sql security invoker set search_path = '' as $$ select family_private.family_set_member_role(p_household,p_user,p_role); $$;
revoke all on function public.family_set_member_role(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.family_set_member_role(uuid,uuid,text) to authenticated;
alter function public.family_remove_member(uuid,uuid) set schema family_private;
create or replace function family_private.family_remove_member(p_household uuid,p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if family_private.current_user_id() is null then raise exception 'authentication required' using errcode='42501'; end if;
  perform 1 from public.households where id=p_household for update;
  if not found or not exists(select 1 from public.household_members
      where household_id=p_household and user_id=family_private.current_user_id()
        and (role='admin' or user_id=p_user)) then
    raise exception 'not permitted' using errcode='42501';
  end if;
  if exists(select 1 from public.household_members where household_id=p_household and user_id=p_user and role='admin')
    and not exists(select 1 from public.household_members where household_id=p_household and user_id<>p_user and role='admin') then
    raise exception 'last administrator must remain' using errcode='22023';
  end if;
  delete from public.household_members where household_id=p_household and user_id=p_user;
  if not found then raise exception 'member unavailable' using errcode='22023'; end if;
end;
$$;
revoke all on function family_private.family_remove_member(uuid,uuid) from public,anon,authenticated;
grant execute on function family_private.family_remove_member(uuid,uuid) to authenticated;
create function public.family_remove_member(p_household uuid,p_user uuid) returns void language sql security invoker set search_path = '' as $$ select family_private.family_remove_member(p_household,p_user); $$;
revoke all on function public.family_remove_member(uuid,uuid) from public,anon,authenticated;
grant execute on function public.family_remove_member(uuid,uuid) to authenticated;
-- Explicit deny policy: even an accidental future table grant cannot expose invitation hashes.
create policy invitation_client_deny on public.household_invitations as restrictive for all to anon,authenticated using (false) with check (false);
commit;
