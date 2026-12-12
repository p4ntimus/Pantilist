-- Direct entries keep the request/item foreign key, without entering the inbox.
create or replace trigger family_request_push after insert on public.family_requests
for each row when (new.status = 'open') execute function family_private.enqueue_request_push();

create function family_private.family_add_item(p_household uuid,p_list uuid,p_request uuid,p_name text,p_quantity numeric,p_unit text)
returns uuid language plpgsql security definer set search_path='' as $$
declare actor uuid := family_private.current_user_id(); result uuid;
begin
 perform family_private.require_admin(p_household);
 if p_request is null or p_name is null or char_length(btrim(p_name)) not between 1 and 200
 or p_quantity is null or p_quantity not between 0.001 and 999999 or round(p_quantity,3)<>p_quantity
 or p_unit is null or char_length(btrim(p_unit))>30 then
  raise exception 'invalid item' using errcode='22023';
 end if;
 if not exists(select 1 from public.family_lists where id=p_list and household_id=p_household) then
  raise exception 'list unavailable' using errcode='42501';
 end if;
 insert into public.family_requests(id,household_id,list_id,requested_by,name,quantity,unit,status,decided_by,decided_at)
 values(p_request,p_household,p_list,actor,btrim(p_name),p_quantity,btrim(p_unit),'approved',actor,clock_timestamp())
 on conflict(id) do nothing;
 if found then
  insert into public.family_list_items(household_id,list_id,request_id,name,quantity,unit)
  values(p_household,p_list,p_request,btrim(p_name),p_quantity,btrim(p_unit)) returning id into result;
 else
  select i.id into result from public.family_requests r join public.family_list_items i on i.request_id=r.id
  where r.id=p_request and r.household_id=p_household and r.list_id=p_list and r.requested_by=actor
  and r.decided_by=actor and r.status='approved' and r.name=btrim(p_name) and r.quantity=p_quantity and r.unit=btrim(p_unit);
  if not found then raise exception 'item identifier conflict' using errcode='22023';end if;
 end if;
 return result;
end;
$$;

create function public.family_add_item(p_household uuid,p_list uuid,p_request uuid,p_name text,p_quantity numeric,p_unit text)
returns uuid language sql security invoker set search_path='' as $$
 select family_private.family_add_item(p_household,p_list,p_request,p_name,p_quantity,p_unit);
$$;
revoke all on function public.family_add_item(uuid,uuid,uuid,text,numeric,text), family_private.family_add_item(uuid,uuid,uuid,text,numeric,text) from public,anon;
grant execute on function public.family_add_item(uuid,uuid,uuid,text,numeric,text), family_private.family_add_item(uuid,uuid,uuid,text,numeric,text) to authenticated;
