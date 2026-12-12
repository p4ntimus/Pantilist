-- Keep approved request links and operation IDs intact after removal.
alter table public.family_list_items add column removed_batch uuid,
 add column removed_at timestamptz, add column removed_by uuid;
alter policy family_items_read on public.family_list_items using
 (removed_batch is null and family_private.allowed(household_id,'read'));

create or replace function family_private.family_set_permissions(p_household uuid,p_user uuid,p_permissions text[]) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform family_private.require_admin(p_household);
 if p_permissions is null or coalesce(array_ndims(p_permissions),1)<>1 or array_position(p_permissions,null) is not null
 or cardinality(p_permissions)>8 or not (p_permissions <@ array['wish','read','check','add','edit','delete','decide','create'])
 or (p_permissions && array['check','add','edit','delete','decide','create'] and not ('read'=any(p_permissions)))
 then raise exception 'invalid permissions' using errcode='22023';end if;
 update public.household_members set permissions=p_permissions
 where household_id=p_household and user_id=p_user and role='member';
 if not found then raise exception 'member unavailable' using errcode='42501';end if;
end;
$$;
CREATE OR REPLACE FUNCTION family_private.family_set_item_completed(p_household uuid, p_list uuid, p_item uuid, p_completed boolean, p_expected_version integer)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r public.family_list_items%rowtype;
begin
 perform family_private.require_right(p_household,'check');
 if p_completed is null or p_expected_version is null or p_expected_version<1 then
  raise exception 'invalid completion operation' using errcode='22023';end if;
 select * into r from public.family_list_items
 where id=p_item and household_id=p_household and list_id=p_list and removed_batch is null for update;
 if not found then raise exception 'item unavailable' using errcode='42501';end if;
 -- An identical desired state never causes another write, even on a replay.
 if r.completed=p_completed then return r.version;end if;
 if r.version<>p_expected_version then
  raise exception 'item changed; reload before retry' using errcode='PT409';end if;
 update public.family_list_items set completed=p_completed,version=version+1,updated_at=clock_timestamp()
 where id=r.id returning version into r.version;
 return r.version;
end;
$function$;
CREATE OR REPLACE FUNCTION family_private.family_save_article(p_household uuid, p_list uuid, p_operation uuid, p_name text, p_quantity numeric, p_unit text, p_category text, p_color text, p_mode text, p_version integer)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result uuid; existing boolean;
begin
 if p_mode='request' then perform family_private.require_member_locked(p_household);
 else perform family_private.require_right(p_household,case when p_mode='add' then 'add' else 'edit' end); end if;
 if p_mode is null or p_mode not in ('add','request','edit') or p_operation is null
 or p_category is null or char_length(btrim(p_category)) not between 1 and 60
 or p_color is null or p_color !~ '^#[0-9a-fA-F]{6}$'
 or p_name is null or char_length(btrim(p_name)) not between 1 and 200
 or p_quantity is null or p_quantity not between 0.001 and 999999 or round(p_quantity,3)<>p_quantity
 or p_unit is null or char_length(btrim(p_unit))>30 then
  raise exception 'invalid article' using errcode='22023';
 end if;
 if p_mode='edit' then
  update public.family_list_items set name=btrim(p_name),quantity=p_quantity,unit=btrim(p_unit),
   category=btrim(p_category),category_color=lower(p_color),version=version+1,updated_at=clock_timestamp()
  where id=p_operation and household_id=p_household and list_id=p_list and removed_batch is null and version=p_version returning id into result;
  if not found then raise exception 'article changed' using errcode='PT409';end if;
  return result;
 end if;
 select exists(select 1 from public.family_requests where id=p_operation) into existing;
 if p_mode='add' then
  result:=family_private.family_add_item(p_household,p_list,p_operation,p_name,p_quantity,p_unit);
 else
  result:=family_private.family_submit_request(p_household,p_list,p_operation,p_name,p_quantity,p_unit);
 end if;
 if existing then
  if not exists(select 1 from public.family_requests where id=p_operation and category=btrim(p_category) and category_color=lower(p_color))
  then raise exception 'different category on retry' using errcode='22023';end if;
  return result;
 end if;
 update public.family_requests set category=btrim(p_category),category_color=lower(p_color) where id=p_operation;
 if p_mode='add' then
  update public.family_list_items set category=btrim(p_category),category_color=lower(p_color) where id=result;
 end if;
 return result;
end;
$function$;

create function family_private.family_step_quantity(p_household uuid,p_list uuid,p_item uuid,p_version integer,p_step integer) returns numeric
language plpgsql security definer set search_path='' as $$
declare result numeric;
begin
 perform family_private.require_right(p_household,'edit');
 if p_step is null or p_step not in (-1,1) then raise exception 'invalid step' using errcode='22023';end if;
 update public.family_list_items set quantity=quantity+p_step,version=version+1,updated_at=clock_timestamp()
 where household_id=p_household and list_id=p_list and id=p_item and version=p_version
 and removed_batch is null and quantity+p_step between 0.001 and 999999 returning quantity into result;
 if not found then raise exception 'quantity changed or out of range' using errcode='PT409';end if;
 return result;
end;
$$;
create function public.family_step_quantity(p_household uuid,p_list uuid,p_item uuid,p_version integer,p_step integer) returns numeric
language sql security invoker set search_path='' as $$
 select family_private.family_step_quantity(p_household,p_list,p_item,p_version,p_step);
$$;
revoke all on function public.family_step_quantity(uuid,uuid,uuid,integer,integer),family_private.family_step_quantity(uuid,uuid,uuid,integer,integer) from public,anon;
grant execute on function public.family_step_quantity(uuid,uuid,uuid,integer,integer),family_private.family_step_quantity(uuid,uuid,uuid,integer,integer) to authenticated;

create function family_private.family_remove_items(p_household uuid,p_list uuid,p_items jsonb,p_done_only boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare batch uuid:=gen_random_uuid(); total integer;
begin
 perform family_private.require_right(p_household,'delete');
 if p_done_only is null or jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 100
 or (not p_done_only and jsonb_array_length(p_items)<>1) then raise exception 'invalid selection' using errcode='22023';end if;
 update public.family_list_items i set removed_batch=batch,removed_at=statement_timestamp(),
 removed_by=family_private.current_user_id(),version=i.version+1,updated_at=clock_timestamp()
 from jsonb_to_recordset(p_items) as wanted(id uuid,version integer)
 where i.household_id=p_household and i.list_id=p_list and i.removed_batch is null
 and i.id=wanted.id and i.version=wanted.version and (not p_done_only or i.completed);
 get diagnostics total=row_count;
 if total<>jsonb_array_length(p_items) then raise exception 'selection changed' using errcode='PT409';end if;
 return batch;
end;
$$;
create function public.family_remove_items(p_household uuid,p_list uuid,p_items jsonb,p_done_only boolean) returns uuid
language sql security invoker set search_path='' as $$
 select family_private.family_remove_items(p_household,p_list,p_items,p_done_only);
$$;
revoke all on function public.family_remove_items(uuid,uuid,jsonb,boolean),family_private.family_remove_items(uuid,uuid,jsonb,boolean) from public,anon;
grant execute on function public.family_remove_items(uuid,uuid,jsonb,boolean),family_private.family_remove_items(uuid,uuid,jsonb,boolean) to authenticated;

create function family_private.family_restore_items(p_household uuid,p_list uuid,p_batch uuid) returns integer
language plpgsql security definer set search_path='' as $$
declare total integer;
begin
 perform family_private.require_right(p_household,'delete');
 update public.family_list_items set removed_batch=null,removed_at=null,removed_by=null,
 version=version+1,updated_at=clock_timestamp()
 where household_id=p_household and list_id=p_list and removed_batch=p_batch
 and removed_by=family_private.current_user_id() and removed_at>statement_timestamp()-interval '30 seconds';
 get diagnostics total=row_count;
 if total=0 then raise exception 'undo unavailable' using errcode='PT409';end if;
 return total;
end;
$$;
create function public.family_restore_items(p_household uuid,p_list uuid,p_batch uuid) returns integer
language sql security invoker set search_path='' as $$
 select family_private.family_restore_items(p_household,p_list,p_batch);
$$;
revoke all on function public.family_restore_items(uuid,uuid,uuid),family_private.family_restore_items(uuid,uuid,uuid) from public,anon;
grant execute on function public.family_restore_items(uuid,uuid,uuid),family_private.family_restore_items(uuid,uuid,uuid) to authenticated;
