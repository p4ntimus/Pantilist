-- An invitation carries a suggestion only. The membership keeps its wish-only default.
alter table public.household_invitations add column suggested_access text not null default 'wish'
  check (suggested_access in ('wish','read','check'));
alter table public.household_members
  add column pending_access text check (pending_access in ('read','check')),
  add column access_request_id uuid,
  add constraint pending_access_pair check ((pending_access is null)=(access_request_id is null));
grant select(pending_access,access_request_id) on public.household_members to authenticated;

create function family_private.family_invite_with_access(p_household uuid,p_access text)
returns table(invitation_id uuid,token text,expires_at timestamptz)
language plpgsql security definer set search_path='' as $$
declare issued record;
begin
  if p_access is null or p_access not in ('wish','read','check') then
    raise exception 'invalid preset' using errcode='22023';
  end if;
  select * into strict issued from family_private.family_create_invitation(p_household);
  update public.household_invitations set suggested_access=p_access where id=issued.invitation_id;
  return query select issued.invitation_id,issued.token,issued.expires_at;
end;$$;

create function public.family_invite_with_access(p_household uuid,p_access text)
returns table(invitation_id uuid,token text,expires_at timestamptz)
language sql security invoker set search_path='' as $$
  select * from family_private.family_invite_with_access(p_household,p_access);
$$;

-- Runs inside the locked acceptance transaction, including for older clients.
create function family_private.note_invitation_access() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  update public.household_members
     set pending_access=new.suggested_access,access_request_id=gen_random_uuid()
   where household_id=new.household_id and user_id=family_private.current_user_id()
     and role='member' and permissions=array['wish'];
  return new;
end;$$;
create trigger note_invitation_access after update of used_at on public.household_invitations
  for each row when (old.used_at is null and new.used_at is not null and new.suggested_access<>'wish')
  execute function family_private.note_invitation_access();

create function family_private.clear_invitation_access() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  new.pending_access:=null;
  new.access_request_id:=null;
  return new;
end;$$;
create trigger clear_invitation_access before update of permissions,role on public.household_members
  for each row execute function family_private.clear_invitation_access();

create function family_private.family_review_access(p_household uuid,p_user uuid,p_request uuid,p_approve boolean)
returns void language plpgsql security definer set search_path='' as $$
declare preset text;
begin
  perform family_private.require_admin(p_household);
  select pending_access into preset from public.household_members
   where household_id=p_household and user_id=p_user and role='member'
     and access_request_id=p_request and permissions=array['wish'] for update;
  if not found or preset is null or p_approve is null then
    raise exception 'suggestion unavailable' using errcode='22023';
  end if;
  perform family_private.family_set_permissions(p_household,p_user,
    case when not p_approve then array['wish']
         when preset='check' then array['wish','read','check']
         else array['wish','read'] end);
end;$$;
create function public.family_review_access(p_household uuid,p_user uuid,p_request uuid,p_approve boolean)
returns void language sql security invoker set search_path='' as $$
  select family_private.family_review_access(p_household,p_user,p_request,p_approve);
$$;

revoke all on function family_private.note_invitation_access(),family_private.clear_invitation_access() from public,anon,authenticated;
revoke all on function public.family_review_access(uuid,uuid,uuid,boolean),family_private.family_review_access(uuid,uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.family_review_access(uuid,uuid,uuid,boolean),family_private.family_review_access(uuid,uuid,uuid,boolean) to authenticated;
revoke all on function public.family_invite_with_access(uuid,text),family_private.family_invite_with_access(uuid,text) from public,anon,authenticated;
grant execute on function public.family_invite_with_access(uuid,text),family_private.family_invite_with_access(uuid,text) to authenticated;
