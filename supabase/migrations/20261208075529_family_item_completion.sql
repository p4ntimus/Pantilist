-- Family 03a: version-checked completion writes for approved shared items.
begin;
alter table public.family_list_items add column version integer not null default 1 check(version>=1);
alter table public.family_list_items add column updated_at timestamptz not null default now();
create function family_private.family_set_item_completed(p_household uuid,p_list uuid,p_item uuid,p_completed boolean,p_expected_version integer)
returns integer language plpgsql security definer set search_path='' as $$
declare r public.family_list_items%rowtype;
begin
 perform family_private.require_member_locked(p_household);
 if p_completed is null or p_expected_version is null or p_expected_version<1 then
  raise exception 'invalid completion operation' using errcode='22023';end if;
 select * into r from public.family_list_items
 where id=p_item and household_id=p_household and list_id=p_list for update;
 if not found then raise exception 'item unavailable' using errcode='42501';end if;
 -- An identical desired state never causes another write, even on a replay.
 if r.completed=p_completed then return r.version;end if;
 if r.version<>p_expected_version then
  raise exception 'item changed; reload before retry' using errcode='PT409';end if;
 update public.family_list_items set completed=p_completed,version=version+1,updated_at=clock_timestamp()
 where id=r.id returning version into r.version;
 return r.version;
end;
$$;
create function public.family_set_item_completed(p_household uuid,p_list uuid,p_item uuid,p_completed boolean,p_expected_version integer)
returns integer language sql security invoker set search_path='' as $$
 select family_private.family_set_item_completed(p_household,p_list,p_item,p_completed,p_expected_version);
$$;
revoke all on function public.family_set_item_completed(uuid,uuid,uuid,boolean,integer),family_private.family_set_item_completed(uuid,uuid,uuid,boolean,integer) from public,anon,authenticated;
grant execute on function public.family_set_item_completed(uuid,uuid,uuid,boolean,integer),family_private.family_set_item_completed(uuid,uuid,uuid,boolean,integer) to authenticated;
commit;
