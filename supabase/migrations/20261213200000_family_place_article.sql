-- Reuse the existing write paths and their request IDs. On a match, roll back
-- the provisional write before returning a choice. No lock spans a UI prompt.
create function family_private.family_place_article(
 p_household uuid,p_list uuid,p_operation uuid,p_mode text,p_name text,p_quantity numeric,
 p_unit text,p_category text,p_color text,p_choice text,p_target uuid,p_version integer
) returns jsonb language plpgsql security definer set search_path='' as $$
declare
 fresh public.family_list_items%rowtype;
 candidate public.family_list_items%rowtype;
 item uuid;
 replay boolean;
 prompt jsonb;
begin
 perform family_private.require_right(p_household,'read');
 if p_choice is null or p_choice not in ('check','merge','separate') then
  raise exception 'invalid choice' using errcode='22023';
 end if;
 perform 1 from public.family_lists where household_id=p_household and id=p_list for update;
 if not found then raise exception 'list unavailable' using errcode='42501';end if;
 select status='approved' into replay from public.family_requests
 where id=p_operation and household_id=p_household for update;
 begin
  if p_mode='add' then
   item:=family_private.family_save_article(p_household,p_list,p_operation,p_name,p_quantity,p_unit,p_category,p_color,'add',null);
  elsif p_mode='approve' then
   if not exists(select from public.family_requests where id=p_operation and household_id=p_household and list_id=p_list)
   then raise exception 'request changed' using errcode='PT409';end if;
   item:=family_private.family_decide_request(p_household,p_operation,'approved');
  elsif p_mode='route' then
   item:=family_private.family_route_wish(p_household,p_operation,p_list,p_category,p_color);
  else raise exception 'invalid mode' using errcode='22023';end if;
  if replay then return jsonb_build_object('status','saved');end if;
  select * into strict fresh from public.family_list_items where id=item and list_id=p_list and household_id=p_household;
  if p_choice='separate' then return jsonb_build_object('status','saved');end if;
  select * into candidate from public.family_list_items i
   where i.household_id=p_household and i.list_id=p_list and i.id<>item
   and i.removed_batch is null and not i.completed
   and lower(regexp_replace(btrim(i.name),'[[:space:]]+',' ','g'))=lower(regexp_replace(btrim(fresh.name),'[[:space:]]+',' ','g'))
   and lower(coalesce(nullif(btrim(i.unit),''),'Stück'))=lower(coalesce(nullif(btrim(fresh.unit),''),'Stück'))
   and lower(coalesce(i.category,'Sonstiges'))=lower(coalesce(fresh.category,'Sonstiges'))
   and (p_choice='check' or i.id=p_target)
   order by i.created_at,i.id limit 1 for update;
  if p_choice='check' then
   if not found then return jsonb_build_object('status','saved');end if;
   prompt:=jsonb_build_object('status','duplicate','target',candidate.id,'version',candidate.version,
    'name',candidate.name,'unit',coalesce(nullif(candidate.unit,''),'Stück'),'category',coalesce(candidate.category,'Sonstiges'),
    'quantity',candidate.quantity,'extra',fresh.quantity,'total',candidate.quantity+fresh.quantity,
    'editable',family_private.allowed(p_household,'edit'));
   raise exception 'choice needed' using errcode='P0470';
  end if;
  perform family_private.require_right(p_household,'edit');
  if candidate.id is null or candidate.version is distinct from p_version or candidate.quantity+fresh.quantity>999999
  then raise exception 'target changed or limit exceeded' using errcode='PT409';end if;
  update public.family_list_items set quantity=quantity+fresh.quantity,version=version+1,updated_at=clock_timestamp()
   where id=candidate.id;
  -- Retain the one-to-one request receipt for retries, outside shopping and history.
  -- No removing user, so this receipt cannot be restored via undo.
  update public.family_list_items set removed_batch=gen_random_uuid(),removed_at=clock_timestamp(),removed_by=null,purchased=false
   where id=item;
  return jsonb_build_object('status','merged');
 exception when sqlstate 'P0470' then return prompt;
 end;
end$$;

create function public.family_place_article(
 p_household uuid,p_list uuid,p_operation uuid,p_mode text,p_name text,p_quantity numeric,
 p_unit text,p_category text,p_color text,p_choice text,p_target uuid,p_version integer
) returns jsonb language sql security invoker set search_path='' as $$
 select family_private.family_place_article(p_household,p_list,p_operation,p_mode,p_name,p_quantity,p_unit,p_category,p_color,p_choice,p_target,p_version);
$$;
revoke all on function public.family_place_article(uuid,uuid,uuid,text,text,numeric,text,text,text,text,uuid,integer),family_private.family_place_article(uuid,uuid,uuid,text,text,numeric,text,text,text,text,uuid,integer) from public,anon;
grant execute on function public.family_place_article(uuid,uuid,uuid,text,text,numeric,text,text,text,text,uuid,integer),family_private.family_place_article(uuid,uuid,uuid,text,text,numeric,text,text,text,text,uuid,integer) to authenticated;
