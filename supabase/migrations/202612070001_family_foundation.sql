-- Family 01: household membership and one-time invitations.
-- Supabase Auth supplies auth.users, auth.uid() and the authenticated role.
begin;
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;
create schema if not exists family_private;
revoke all on schema family_private from public, anon, authenticated;
grant usage on schema family_private to authenticated;

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  created_at timestamptz not null default now()
);
create table public.household_members (
  household_id uuid not null references public.households(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete restrict,
  role text not null check (role in ('admin','member')),
  joined_at timestamptz not null default now(),
  primary key (household_id,user_id)
);
create index household_members_user_idx on public.household_members(user_id,household_id);
create table public.household_invitations (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households(id) on delete cascade,
  token_hash bytea not null unique check (octet_length(token_hash)=32),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at timestamptz,
  revoked_at timestamptz
);
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.household_invitations enable row level security;
revoke all on public.households, public.household_members, public.household_invitations from public, anon, authenticated;
grant select on public.households, public.household_members to authenticated;
-- Invitation hashes are never readable through client roles.

create function family_private.is_member(p_household uuid)
returns boolean language sql stable security definer set search_path = ''
as $$
  select exists(select 1 from public.household_members
    where household_id=p_household and user_id=auth.uid());
$$;
revoke all on function family_private.is_member(uuid) from public, anon, authenticated;
grant execute on function family_private.is_member(uuid) to authenticated;
create policy household_read on public.households for select to authenticated
using (family_private.is_member(id));
create policy household_member_read on public.household_members for select to authenticated
using (family_private.is_member(household_id));

-- Every membership/invitation mutation locks the household row first.
-- This serializes changes affecting the last administrator and invitation redemption.
create function family_private.require_admin(p_household uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'authentication required' using errcode='42501'; end if;
  perform 1 from public.households where id=p_household for update;
  if not found or not exists(select 1 from public.household_members
      where household_id=p_household and user_id=auth.uid() and role='admin') then
    raise exception 'administrator required' using errcode='42501';
  end if;
end;
$$;
revoke all on function family_private.require_admin(uuid) from public, anon, authenticated;

create function public.family_create_household(p_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare h uuid;
begin
  if auth.uid() is null then raise exception 'authentication required' using errcode='42501'; end if;
  if p_name is null or char_length(btrim(p_name)) not between 1 and 100 then
    raise exception 'invalid household name' using errcode='22023';
  end if;
  insert into public.households(name) values (btrim(p_name)) returning id into h;
  insert into public.household_members(household_id,user_id,role) values(h,auth.uid(),'admin');
  return h;
end;
$$;

create function public.family_create_invitation(p_household uuid)
returns table(invitation_id uuid, token text, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
declare secret text; expiry timestamptz; inv uuid;
begin
  perform family_private.require_admin(p_household);
  secret := encode(extensions.gen_random_bytes(32),'hex');
  expiry := clock_timestamp() + interval '48 hours';
  insert into public.household_invitations(household_id,token_hash,created_by,expires_at)
    values(p_household,extensions.digest(secret,'sha256'),auth.uid(),expiry)
    returning id into inv;
  return query select inv,secret,expiry;
end;
$$;

create function public.family_accept_invitation(p_token text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare inv public.household_invitations%rowtype; h uuid;
begin
  if auth.uid() is null then raise exception 'authentication required' using errcode='42501'; end if;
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
  if exists(select 1 from public.household_members where household_id=h and user_id=auth.uid()) then
    raise exception 'already a household member' using errcode='22023';
  end if;
  insert into public.household_members(household_id,user_id,role) values(h,auth.uid(),'member');
  update public.household_invitations set used_at=clock_timestamp() where id=inv.id;
  return h;
end;
$$;

create function public.family_revoke_invitation(p_household uuid,p_invitation uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform family_private.require_admin(p_household);
  update public.household_invitations set revoked_at=clock_timestamp()
    where id=p_invitation and household_id=p_household and used_at is null and revoked_at is null;
  if not found then raise exception 'invitation unavailable' using errcode='22023'; end if;
end;
$$;

create function public.family_set_member_role(p_household uuid,p_user uuid,p_role text)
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

create function public.family_remove_member(p_household uuid,p_user uuid)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'authentication required' using errcode='42501'; end if;
  perform 1 from public.households where id=p_household for update;
  if not found or not exists(select 1 from public.household_members
      where household_id=p_household and user_id=auth.uid()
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

-- No direct table mutations or anonymous RPCs.
revoke all on function public.family_create_household(text),public.family_create_invitation(uuid),
 public.family_accept_invitation(text),public.family_revoke_invitation(uuid,uuid),
 public.family_set_member_role(uuid,uuid,text),public.family_remove_member(uuid,uuid) from public,anon,authenticated;
grant execute on function public.family_create_household(text),public.family_create_invitation(uuid),
 public.family_accept_invitation(text),public.family_revoke_invitation(uuid,uuid),
 public.family_set_member_role(uuid,uuid,text),public.family_remove_member(uuid,uuid) to authenticated;
commit;
