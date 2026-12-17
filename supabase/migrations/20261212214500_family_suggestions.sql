-- Purchases start with explicit bulk completion. No inference from past deletions.
alter table public.family_list_items add column purchased boolean not null default false;
create index family_purchase_history on public.family_list_items(household_id,list_id,removed_at desc) where purchased;
create table family_private.article_favorites(
 household_id uuid not null, list_id uuid not null, name text not null, quantity numeric not null,
 unit text not null, category text not null, category_color text not null,
 saved_at timestamptz not null default clock_timestamp(),
 foreign key(household_id,list_id) references public.family_lists(household_id,id) on delete cascade
);
create unique index article_favorite_key on family_private.article_favorites(list_id,lower(name),lower(category));
revoke all on family_private.article_favorites from public,anon,authenticated;
alter table family_private.article_favorites enable row level security;

create or replace function family_private.family_remove_items(p_household uuid,p_list uuid,p_items jsonb,p_done_only boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare batch uuid:=gen_random_uuid(); total integer;
begin
 perform family_private.require_right(p_household,'delete');
 if p_done_only is null or jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 100
 or (not p_done_only and jsonb_array_length(p_items)<>1) then raise exception 'invalid selection' using errcode='22023';end if;
 update public.family_list_items i set purchased=p_done_only,removed_batch=batch,removed_at=statement_timestamp(),
 removed_by=family_private.current_user_id(),version=i.version+1,updated_at=clock_timestamp()
 from jsonb_to_recordset(p_items) as wanted(id uuid,version integer)
 where i.household_id=p_household and i.list_id=p_list and i.removed_batch is null
 and i.id=wanted.id and i.version=wanted.version and (not p_done_only or i.completed);
 get diagnostics total=row_count;
 if total<>jsonb_array_length(p_items) then raise exception 'selection changed' using errcode='PT409';end if;
 return batch;
end;
$$;

create or replace function family_private.family_restore_items(p_household uuid,p_list uuid,p_batch uuid) returns integer
language plpgsql security definer set search_path='' as $$
declare total integer;
begin
 perform family_private.require_right(p_household,'delete');
 update public.family_list_items set purchased=false,removed_batch=null,removed_at=null,removed_by=null,
 version=version+1,updated_at=clock_timestamp()
 where household_id=p_household and list_id=p_list and removed_batch=p_batch
 and removed_by=family_private.current_user_id() and removed_at>statement_timestamp()-interval '30 seconds';
 get diagnostics total=row_count;
 if total=0 then raise exception 'undo unavailable' using errcode='PT409';end if;
 return total;
end;
$$;

create function family_private.family_article_sources(p_household uuid,p_list uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare result jsonb;
begin
 if not family_private.allowed(p_household,'read') then raise exception 'permission required' using errcode='42501';end if;
 select jsonb_build_object(
 'favorites',coalesce((select jsonb_agg(to_jsonb(f) order by f.saved_at desc) from (
 select name,quantity,unit,category,category_color,saved_at from family_private.article_favorites
 where household_id=p_household and list_id=p_list order by saved_at desc limit 200) f),'[]'::jsonb),
 'history',coalesce((select jsonb_agg(to_jsonb(h) order by h.last_at desc) from (
 select * from (
  select id,name,quantity,unit,coalesce(category,'Sonstiges') category,category_color,removed_at last_at,
   count(*) over (partition by lower(name),lower(coalesce(category,'Sonstiges')),unit) as times,
   row_number() over (partition by lower(name),lower(coalesce(category,'Sonstiges')),unit order by removed_at desc,id) as pos
  from public.family_list_items where household_id=p_household and list_id=p_list and purchased and removed_batch is not null
 ) purchases where pos=1 order by last_at desc,id limit 200) h),'[]'::jsonb)
 ) into result;
 return result;
end;
$$;
create function public.family_article_sources(p_household uuid,p_list uuid) returns jsonb
language sql security invoker set search_path='' as $$
 select family_private.family_article_sources(p_household,p_list);
$$;
revoke all on function public.family_article_sources(uuid,uuid),family_private.family_article_sources(uuid,uuid) from public,anon;
grant execute on function public.family_article_sources(uuid,uuid),family_private.family_article_sources(uuid,uuid) to authenticated;

create function family_private.family_set_favorite(p_household uuid,p_list uuid,p_name text,p_quantity numeric,p_unit text,p_category text,p_color text,p_enabled boolean) returns void
language plpgsql security definer set search_path='' as $$
begin
 perform family_private.require_right(p_household,'edit');
 if not exists(select from public.family_lists where id=p_list and household_id=p_household) then raise exception 'list unavailable' using errcode='42501';end if;
 if p_enabled is null or p_name is null or char_length(btrim(p_name)) not between 1 and 200
 or p_quantity is null or p_quantity not between 0.001 and 999999 or round(p_quantity,3)<>p_quantity
 or p_unit is null or char_length(btrim(p_unit))>30 or p_category is null or char_length(btrim(p_category)) not between 1 and 60
 or p_color is null or p_color !~ '^#[0-9a-fA-F]{6}$' then raise exception 'invalid favorite' using errcode='22023';end if;
 delete from family_private.article_favorites where household_id=p_household and list_id=p_list
 and lower(name)=lower(btrim(p_name)) and lower(category)=lower(btrim(p_category));
 if p_enabled then
  if (select count(*) from family_private.article_favorites where list_id=p_list)>=200 then raise exception 'favorite limit' using errcode='22023';end if;
  insert into family_private.article_favorites(household_id,list_id,name,quantity,unit,category,category_color)
  values(p_household,p_list,btrim(p_name),p_quantity,btrim(p_unit),btrim(p_category),lower(p_color));
 end if;
end;
$$;
create function public.family_set_favorite(p_household uuid,p_list uuid,p_name text,p_quantity numeric,p_unit text,p_category text,p_color text,p_enabled boolean) returns void
language sql security invoker set search_path='' as $$
 select family_private.family_set_favorite(p_household,p_list,p_name,p_quantity,p_unit,p_category,p_color,p_enabled);
$$;
revoke all on function public.family_set_favorite(uuid,uuid,text,numeric,text,text,text,boolean),family_private.family_set_favorite(uuid,uuid,text,numeric,text,text,text,boolean) from public,anon;
grant execute on function public.family_set_favorite(uuid,uuid,text,numeric,text,text,text,boolean),family_private.family_set_favorite(uuid,uuid,text,numeric,text,text,text,boolean) to authenticated;

create function family_private.family_forget_purchase(p_household uuid,p_list uuid,p_item uuid) returns void
language plpgsql security definer set search_path='' as $$
declare r public.family_list_items%rowtype;
begin
 perform family_private.require_right(p_household,'delete');
 select * into r from public.family_list_items where household_id=p_household and list_id=p_list and id=p_item and purchased;
 if not found then raise exception 'purchase unavailable' using errcode='PT409';end if;
 update public.family_list_items set purchased=false where household_id=p_household and list_id=p_list and purchased
 and lower(name)=lower(r.name) and lower(coalesce(category,'Sonstiges'))=lower(coalesce(r.category,'Sonstiges'))
 and unit=r.unit and removed_at<=r.removed_at;
end;
$$;
create function public.family_forget_purchase(p_household uuid,p_list uuid,p_item uuid) returns void
language sql security invoker set search_path='' as $$
 select family_private.family_forget_purchase(p_household,p_list,p_item);
$$;
revoke all on function public.family_forget_purchase(uuid,uuid,uuid),family_private.family_forget_purchase(uuid,uuid,uuid) from public,anon;
grant execute on function public.family_forget_purchase(uuid,uuid,uuid),family_private.family_forget_purchase(uuid,uuid,uuid) to authenticated;
