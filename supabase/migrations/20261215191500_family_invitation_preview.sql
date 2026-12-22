-- Read-only preview. Joining still rechecks the token under lock.
create function family_private.family_invitation_preview(p_token text)
returns table(family_name text, already_member boolean)
language sql stable security definer set search_path = '' as $$
  select h.name::text, family_private.is_member(h.id)
  from public.household_invitations i join public.households h on h.id=i.household_id
  where family_private.current_user_id() is not null
    and p_token ~ '^[0-9a-f]{64}$'
    and i.token_hash=extensions.digest(p_token,'sha256')
    and i.used_at is null and i.revoked_at is null and i.expires_at>statement_timestamp();
$$;

create function public.family_invitation_preview(p_token text)
returns table(family_name text, already_member boolean)
language sql stable security invoker set search_path = '' as $$
  select * from family_private.family_invitation_preview(p_token);
$$;

revoke all on function public.family_invitation_preview(text), family_private.family_invitation_preview(text) from public, anon, authenticated;
grant execute on function public.family_invitation_preview(text), family_private.family_invitation_preview(text) to authenticated;
