-- Existing clients can still use the original RPCs and uncategorized rows.
alter table public.family_requests
 add column category text check (char_length(btrim(category)) between 1 and 60),
 add column category_color text check (category_color ~ '^#[0-9a-fA-F]{6}$');
alter table public.family_list_items
 add column category text check (char_length(btrim(category)) between 1 and 60),
 add column category_color text check (category_color ~ '^#[0-9a-fA-F]{6}$');

create function family_private.copy_article_details() returns trigger
language plpgsql set search_path='' as $$
begin
 select category,category_color into new.category,new.category_color
 from public.family_requests where id=new.request_id and household_id=new.household_id and list_id=new.list_id;
 return new;
end;
$$;
revoke all on function family_private.copy_article_details() from public,anon,authenticated;
create trigger family_copy_article_details before insert on public.family_list_items
 for each row execute function family_private.copy_article_details();

create function family_private.family_save_article(p_household uuid,p_list uuid,p_operation uuid,p_name text,p_quantity numeric,p_unit text,p_category text,p_color text,p_mode text,p_version integer)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid; existing boolean;
begin
 if p_mode='request' then perform family_private.require_member_locked(p_household);
 else perform family_private.require_admin(p_household); end if;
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
$$;
create function public.family_save_article(p_household uuid,p_list uuid,p_operation uuid,p_name text,p_quantity numeric,p_unit text,p_category text,p_color text,p_mode text,p_version integer)
returns uuid language sql security invoker set search_path='' as $$
 select family_private.family_save_article(p_household,p_list,p_operation,p_name,p_quantity,p_unit,p_category,p_color,p_mode,p_version);
$$;
revoke all on function public.family_save_article(uuid,uuid,uuid,text,numeric,text,text,text,text,integer),family_private.family_save_article(uuid,uuid,uuid,text,numeric,text,text,text,text,integer) from public,anon;
grant execute on function public.family_save_article(uuid,uuid,uuid,text,numeric,text,text,text,text,integer),family_private.family_save_article(uuid,uuid,uuid,text,numeric,text,text,text,text,integer) to authenticated;
