-- A family profile belongs to one membership. Existing member SELECT policy applies.
-- A 96x96 RGB thumbnail contains only pixels (no EXIF, original files or URLs).
alter table public.household_members
  add column profile_name text check (char_length(profile_name) between 1 and 32 and profile_name !~ '[[:cntrl:]]'),
  add column profile_photo text check (octet_length(profile_photo)=36864 and profile_photo !~ '[^A-Za-z0-9+/]'),
  add column name_by_member boolean not null default false,
  add column photo_by_member boolean not null default false;

create function family_private.family_save_profile(p_household uuid, p_user uuid, p_name text, p_photo text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  actor uuid := family_private.current_user_id();
  own_profile boolean := actor = p_user;
begin
  if actor is null or p_user is null or p_household is null then
    raise exception 'missing membership' using errcode='42501';
  end if;
  if not own_profile then
    perform family_private.require_admin(p_household);
  end if;
  if p_name is not null then
    p_name := btrim(p_name);
    if p_name ~ U&'[\202A-\202E\2066-\2069]' then
      raise exception 'invalid profile name' using errcode='22023';
    end if;
  end if;
  -- Null preserves a field. Empty text removes it. Recheck ownership in the write.
  update public.household_members
  set profile_name=case when p_name is null then profile_name else nullif(p_name,'') end,
      name_by_member=case when p_name is null then name_by_member else own_profile and p_name<>'' end,
      profile_photo=case when p_photo is null then profile_photo else nullif(p_photo,'') end,
      photo_by_member=case when p_photo is null then photo_by_member else own_profile and p_photo<>'' end
  where household_id=p_household and user_id=p_user
    and (own_profile or ((p_name is null or not name_by_member)
                         and (p_photo is null or not photo_by_member)));
  if not found then raise exception 'profile unavailable' using errcode='42501';end if;
end;
$$;
create function public.family_save_profile(p_household uuid, p_user uuid, p_name text, p_photo text)
returns void language sql security invoker set search_path = '' as $$
  select family_private.family_save_profile(p_household,p_user,p_name,p_photo);
$$;
revoke all on function family_private.family_save_profile(uuid,uuid,text,text) from public,anon,authenticated;
revoke all on function public.family_save_profile(uuid,uuid,text,text) from public,anon,authenticated;
grant execute on function family_private.family_save_profile(uuid,uuid,text,text) to authenticated;
grant execute on function public.family_save_profile(uuid,uuid,text,text) to authenticated;
