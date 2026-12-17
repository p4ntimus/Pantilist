-- No token, digest, recipient data or membership changes.
create function family_private.family_open_invitations(p_household uuid)
returns table(invitation_id uuid, created_at timestamptz, expires_at timestamptz)
language plpgsql security definer set search_path = '' as $$
begin
  perform family_private.require_admin(p_household);
  return query
    select i.id, i.created_at, i.expires_at
    from public.household_invitations i
    where i.household_id=p_household and i.used_at is null
      and i.revoked_at is null and i.expires_at>clock_timestamp()
    order by i.created_at desc, i.id;
end;
$$;

create function public.family_open_invitations(p_household uuid)
returns table(invitation_id uuid, created_at timestamptz, expires_at timestamptz)
language sql security invoker set search_path = '' as $$
  select * from family_private.family_open_invitations(p_household);
$$;

revoke all on function public.family_open_invitations(uuid), family_private.family_open_invitations(uuid) from public, anon, authenticated;
grant execute on function public.family_open_invitations(uuid), family_private.family_open_invitations(uuid) to authenticated;
