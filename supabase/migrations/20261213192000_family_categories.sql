-- Ordered [name, color, icon] tuples are read with the existing list RLS.
alter table public.family_lists
 add column category_revision integer not null default 0,
 add column category_config jsonb not null default '[["Haushalt","#df2929","🧽"],["Essen","#36b82e","🍎"],["Trinken","#138de5","🥤"],["Drogerie","#dd579d","🧴"],["Sonstiges","#efb925","📦"]]';
revoke update,insert on public.family_lists from anon,authenticated;

-- Keep previously used names, including archived articles and saved templates.
with existing as (
 select list_id,category,category_color,1 as priority from public.family_list_items
 union all select list_id,category,category_color,2 from family_private.article_favorites
 union all select list_id,category,category_color,3 from public.family_requests
), extra as (
 select distinct on(list_id,lower(category)) list_id,category,category_color from existing
 where category is not null and lower(category) not in ('haushalt','essen','trinken','drogerie','sonstiges')
 order by list_id,lower(category),priority,category_color,category
)
update public.family_lists l set category_config=(l.category_config - 4)||x.entries||jsonb_build_array(l.category_config->4)
from (select list_id,jsonb_agg(jsonb_build_array(category,coalesce(category_color,'#ffd966'),'') order by lower(category)) entries from extra group by list_id) x
where l.id=x.list_id;

create function family_private.check_category() returns trigger
language plpgsql security definer set search_path='' as $$
declare cfg jsonb; rev int; entry jsonb;
begin
 if new.list_id is null or new.category is null then return new; end if;
 select category_config,category_revision into cfg,rev from public.family_lists
 where id=new.list_id and household_id=new.household_id for update;
 if not found then raise exception 'unknown list' using errcode='42501';end if;
 select value into entry from jsonb_array_elements(cfg) where lower(value->>0)=lower(new.category);
 if entry is null then
  -- Support the inline category creator in earlier clients until the first management action.
  if rev<>0 or not family_private.is_admin(new.household_id) then raise exception 'unknown category' using errcode='PT409';end if;
  update public.family_lists set category_config=jsonb_insert(cfg,array[(jsonb_array_length(cfg)-1)::text],jsonb_build_array(new.category,coalesce(new.category_color,'#ffd966'),''))
  where id=new.list_id;
 else
  new.category:=entry->>0;
  if rev>0 or not family_private.is_admin(new.household_id) then new.category_color:=entry->>1;end if;
 end if;
 return new;
end$$;
revoke all on function family_private.check_category() from public,anon,authenticated;
create trigger validate_family_category before insert or update of category,category_color,list_id on public.family_requests for each row execute function family_private.check_category();
create trigger validate_family_category before insert or update of category,category_color on public.family_list_items for each row execute function family_private.check_category();
create trigger validate_family_category before insert or update of category,category_color on family_private.article_favorites for each row execute function family_private.check_category();

create function family_private.family_change_category(p_household uuid,p_list uuid,p_revision integer,p_action text,p_old text,p_name text,p_color text,p_icon text) returns void
language plpgsql security definer set search_path='' as $$
declare cfg jsonb; rev integer; pos integer; dest integer; entry jsonb; fallback jsonb;
begin
 perform family_private.require_admin(p_household);
 select category_config,category_revision into cfg,rev from public.family_lists where id=p_list and household_id=p_household for update;
 if not found or rev is distinct from p_revision then raise exception 'changed list' using errcode='PT409';end if;
 select n-1,value into pos,entry from jsonb_array_elements(cfg) with ordinality t(value,n) where value->>0=p_old;
 if p_action in ('add','edit') then
  p_name:=btrim(p_name);p_icon:=btrim(coalesce(p_icon,''));
  if coalesce(length(p_name),0) not between 1 and 60 or length(p_icon)>16 or coalesce(p_color,'') !~ '^#[0-9a-fA-F]{6}$'
    or exists(select from jsonb_array_elements(cfg) where lower(value->>0)=lower(p_name) and (p_action='add' or value->>0<>p_old))
  then raise exception 'invalid category' using errcode='22023';end if;
 end if;
 if p_action='add' then
  cfg:=jsonb_insert(cfg,array[(jsonb_array_length(cfg)-1)::text],jsonb_build_array(p_name,lower(p_color),p_icon));
 elsif pos is null then raise exception 'missing category' using errcode='PT409';
 elsif p_action='edit' then
  if p_old='Sonstiges' and p_name<>p_old then raise exception 'reserved' using errcode='22023';end if;
  cfg:=jsonb_set(cfg,array[pos::text],jsonb_build_array(p_name,lower(p_color),p_icon));
 elsif p_action='delete' and p_old<>'Sonstiges' then
  cfg:=cfg-pos;
  select value into fallback from jsonb_array_elements(cfg) where value->>0='Sonstiges';
  p_name:=fallback->>0;p_color:=fallback->>1;
  if exists(select from family_private.article_favorites a join family_private.article_favorites b on a.list_id=b.list_id and lower(a.name)=lower(b.name)
    where a.list_id=p_list and lower(a.category)=lower(p_old) and lower(b.category)='sonstiges')
  then raise exception 'duplicate favorite' using errcode='PT409';end if;
 elsif p_action in ('up','down') and p_old<>'Sonstiges' then
  dest:=pos+case when p_action='up' then -1 else 1 end;
  if dest<0 or dest>=jsonb_array_length(cfg)-1 then raise exception 'invalid position' using errcode='22023';end if;
  cfg:=jsonb_set(jsonb_set(cfg,array[pos::text],cfg->dest),array[dest::text],entry);
 else raise exception 'invalid action' using errcode='22023';end if;
 update public.family_lists set category_config=cfg,category_revision=rev+1 where id=p_list;
 if p_action in ('edit','delete') then
  update public.family_requests set category=p_name,category_color=lower(p_color) where list_id=p_list and lower(category)=lower(p_old);
  update public.family_list_items set category=p_name,category_color=lower(p_color),version=version+1,updated_at=clock_timestamp() where list_id=p_list and lower(category)=lower(p_old);
  update family_private.article_favorites set category=p_name,category_color=lower(p_color) where list_id=p_list and lower(category)=lower(p_old);
 end if;
end$$;
create function public.family_change_category(p_household uuid,p_list uuid,p_revision integer,p_action text,p_old text,p_name text,p_color text,p_icon text) returns void
language sql security invoker set search_path='' as $$
 select family_private.family_change_category(p_household,p_list,p_revision,p_action,p_old,p_name,p_color,p_icon);
$$;
revoke all on function public.family_change_category(uuid,uuid,integer,text,text,text,text,text),family_private.family_change_category(uuid,uuid,integer,text,text,text,text,text) from public,anon;
grant execute on function public.family_change_category(uuid,uuid,integer,text,text,text,text,text),family_private.family_change_category(uuid,uuid,integer,text,text,text,text,text) to authenticated;
