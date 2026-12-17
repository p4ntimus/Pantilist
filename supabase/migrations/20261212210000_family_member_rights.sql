-- Existing memberships retain the previous shopping access. New joins start with wishes only.
alter table public.household_members add column permissions text[] not null default array['wish'];
update public.household_members set permissions=array['wish','read','check'] where role='member';
alter table public.family_requests alter column list_id drop not null,
 add column note text check (char_length(note)<=300),
 add constraint approved_has_list check (status<>'approved' or list_id is not null);

create function family_private.allowed(h uuid, capability text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.household_members m where m.household_id=h
 and m.user_id=family_private.current_user_id() and (m.role='admin' or capability=any(m.permissions)));
$$;
revoke all on function family_private.allowed(uuid,text) from public,anon;
grant execute on function family_private.allowed(uuid,text) to authenticated;
create function family_private.require_right(h uuid,capability text) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform family_private.require_member_locked(h);
 if not family_private.allowed(h,capability) then raise exception 'permission required' using errcode='42501';end if;
end;
$$;
revoke all on function family_private.require_right(uuid,text) from public,anon,authenticated;

alter policy family_lists_read on public.family_lists using (family_private.allowed(household_id,'read'));
alter policy family_items_read on public.family_list_items using (family_private.allowed(household_id,'read'));
alter policy family_requests_read on public.family_requests using (family_private.allowed(household_id,'read')
 and (requested_by=family_private.current_user_id() or family_private.allowed(household_id,'decide')));

create function family_private.family_set_permissions(p_household uuid,p_user uuid,p_permissions text[]) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform family_private.require_admin(p_household);
 if p_permissions is null or coalesce(array_ndims(p_permissions),1)<>1 or array_position(p_permissions,null) is not null
 or cardinality(p_permissions)>7 or not (p_permissions <@ array['wish','read','check','add','edit','decide','create'])
 or (p_permissions && array['check','add','edit','decide','create'] and not ('read'=any(p_permissions)))
 then raise exception 'invalid permissions' using errcode='22023';end if;
 update public.household_members set permissions=p_permissions
 where household_id=p_household and user_id=p_user and role='member';
 if not found then raise exception 'member unavailable' using errcode='42501';end if;
end;
$$;
create function public.family_set_permissions(p_household uuid,p_user uuid,p_permissions text[]) returns void
language sql security invoker set search_path='' as $$
 select family_private.family_set_permissions(p_household,p_user,p_permissions);
$$;
revoke all on function public.family_set_permissions(uuid,uuid,text[]),family_private.family_set_permissions(uuid,uuid,text[]) from public,anon;
grant execute on function public.family_set_permissions(uuid,uuid,text[]),family_private.family_set_permissions(uuid,uuid,text[]) to authenticated;

create function family_private.family_send_wish(p_household uuid,p_request uuid,p_name text,p_quantity numeric,p_unit text,p_note text) returns uuid
language plpgsql security definer set search_path='' as $$
begin
 perform family_private.require_right(p_household,'wish');
 if p_request is null or p_name is null or char_length(btrim(p_name)) not between 1 and 200
 or p_quantity is null or p_quantity not between 0.001 and 999999 or round(p_quantity,3)<>p_quantity
 or p_unit is null or char_length(btrim(p_unit))>30 or p_note is null or char_length(p_note)>300 then
 raise exception 'invalid wish' using errcode='22023';end if;
 insert into public.family_requests(id,household_id,requested_by,name,quantity,unit,note)
 values(p_request,p_household,family_private.current_user_id(),btrim(p_name),p_quantity,btrim(p_unit),btrim(p_note))
 on conflict(id) do nothing;
 if not exists(select 1 from public.family_requests where id=p_request and household_id=p_household
 and requested_by=family_private.current_user_id() and name=btrim(p_name) and quantity=p_quantity and unit=btrim(p_unit) and note=btrim(p_note))
 then raise exception 'wish identifier conflict' using errcode='22023';end if;
 return p_request;
end;
$$;
create function public.family_send_wish(p_household uuid,p_request uuid,p_name text,p_quantity numeric,p_unit text,p_note text) returns uuid
language sql security invoker set search_path='' as $$
 select family_private.family_send_wish(p_household,p_request,p_name,p_quantity,p_unit,p_note);
$$;
revoke all on function public.family_send_wish(uuid,uuid,text,numeric,text,text),family_private.family_send_wish(uuid,uuid,text,numeric,text,text) from public,anon;
grant execute on function public.family_send_wish(uuid,uuid,text,numeric,text,text),family_private.family_send_wish(uuid,uuid,text,numeric,text,text) to authenticated;

create function family_private.family_route_wish(p_household uuid,p_request uuid,p_list uuid,p_category text,p_color text) returns uuid
language plpgsql security definer set search_path='' as $$
begin
 perform family_private.require_right(p_household,'decide');
 if p_category is null or char_length(btrim(p_category)) not between 1 and 60 or p_color is null or p_color !~ '^#[0-9a-fA-F]{6}$'
 then raise exception 'invalid category' using errcode='22023';end if;
 if not exists(select 1 from public.family_lists where id=p_list and household_id=p_household)
 then raise exception 'invalid list' using errcode='42501';end if;
 update public.family_requests set list_id=p_list,category=btrim(p_category),category_color=lower(p_color)
 where household_id=p_household and id=p_request and list_id is null and status in ('open','deferred');
 if not found and not exists(select 1 from public.family_requests where id=p_request and household_id=p_household
 and status='approved' and list_id=p_list and category=btrim(p_category) and category_color=lower(p_color) and note is not null)
 then raise exception 'request changed' using errcode='PT409';end if;
 return family_private.family_decide_request(p_household,p_request,'approved');
end;
$$;
create function public.family_route_wish(p_household uuid,p_request uuid,p_list uuid,p_category text,p_color text) returns uuid
language sql security invoker set search_path='' as $$
 select family_private.family_route_wish(p_household,p_request,p_list,p_category,p_color);
$$;
revoke all on function public.family_route_wish(uuid,uuid,uuid,text,text),family_private.family_route_wish(uuid,uuid,uuid,text,text) from public,anon;
grant execute on function public.family_route_wish(uuid,uuid,uuid,text,text),family_private.family_route_wish(uuid,uuid,uuid,text,text) to authenticated;

CREATE OR REPLACE FUNCTION family_private.family_add_item(p_household uuid, p_list uuid, p_request uuid, p_name text, p_quantity numeric, p_unit text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare actor uuid := family_private.current_user_id(); result uuid;
begin
 perform family_private.require_right(p_household,'add');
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
$function$;

CREATE OR REPLACE FUNCTION family_private.family_decide_request(p_household uuid, p_request uuid, p_decision text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare r public.family_requests%rowtype; item uuid;
begin
 perform family_private.require_right(p_household,'decide');
 if p_decision is null or p_decision not in ('approved','deferred','rejected') then
  raise exception 'invalid decision' using errcode='22023';end if;
 select * into r from public.family_requests where id=p_request and household_id=p_household for update;
 if not found then raise exception 'request unavailable' using errcode='42501';end if;
 if r.list_id is null and p_decision='approved' then raise exception 'list required' using errcode='22023';end if;
 if r.status=p_decision then
  if p_decision='approved' then
   select id into strict item from public.family_list_items where request_id=r.id;
  end if;
  return item;
 end if;
 if r.status not in ('open','deferred') then raise exception 'request already resolved' using errcode='22023';end if;
 if p_decision='approved' then
  insert into public.family_list_items(household_id,list_id,request_id,name,quantity,unit)
   values(r.household_id,r.list_id,r.id,r.name,r.quantity,r.unit) returning id into item;
 end if;
 update public.family_requests set status=p_decision,decided_by=family_private.current_user_id(),decided_at=clock_timestamp()
 where id=r.id;
 return item;
end;
$function$;

CREATE OR REPLACE FUNCTION family_private.family_create_list(p_household uuid, p_name text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare result uuid;
begin
 perform family_private.require_right(p_household,'create');
 if p_name is null or char_length(btrim(p_name)) not between 1 and 100 then
  raise exception 'invalid list name' using errcode='22023';end if;
 insert into public.family_lists(household_id,name) values(p_household,btrim(p_name)) returning id into result;
 return result;
end;
$function$;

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
$function$;

CREATE OR REPLACE FUNCTION family_private.family_submit_request(p_household uuid, p_list uuid, p_request uuid, p_name text, p_quantity numeric, p_unit text)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare existing public.family_requests%rowtype;
begin
 perform family_private.require_right(p_household,'wish');
 perform family_private.require_right(p_household,'read');
 if p_request is null or p_name is null or char_length(btrim(p_name)) not between 1 and 200
 or p_quantity is null or p_quantity not between 0.001 and 999999 or round(p_quantity,3)<>p_quantity
 or p_unit is null or char_length(btrim(p_unit))>30 then
  raise exception 'invalid request' using errcode='22023';end if;
 if not exists(select 1 from public.family_lists where id=p_list and household_id=p_household) then
  raise exception 'list unavailable' using errcode='42501';end if;
 insert into public.family_requests(id,household_id,list_id,requested_by,name,quantity,unit)
 values(p_request,p_household,p_list,family_private.current_user_id(),btrim(p_name),p_quantity,btrim(p_unit))
 on conflict(id) do nothing;
 select * into existing from public.family_requests where id=p_request;
 if not found or existing.household_id is distinct from p_household
 or existing.list_id is distinct from p_list or existing.requested_by is distinct from family_private.current_user_id()
 or existing.name is distinct from btrim(p_name) or existing.quantity is distinct from p_quantity
 or existing.unit is distinct from btrim(p_unit) then
  raise exception 'request identifier conflict' using errcode='22023';end if;
 return p_request;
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
  where id=p_operation and household_id=p_household and list_id=p_list and version=p_version returning id into result;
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

CREATE OR REPLACE FUNCTION family_private.family_set_member_role(p_household uuid, p_user uuid, p_role text)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  perform family_private.require_admin(p_household);
  if p_role is null or p_role not in ('admin','member') then raise exception 'invalid role' using errcode='22023'; end if;
  if p_role='member' and exists(select 1 from public.household_members
    where household_id=p_household and user_id=p_user and role='admin')
    and not exists(select 1 from public.household_members
      where household_id=p_household and user_id<>p_user and role='admin') then
    raise exception 'last administrator must remain' using errcode='22023';
  end if;
  update public.household_members set role=p_role,permissions=case when role<>p_role then array['wish'] else permissions end where household_id=p_household and user_id=p_user;
  if not found then raise exception 'member unavailable' using errcode='22023'; end if;
end;
$function$;
