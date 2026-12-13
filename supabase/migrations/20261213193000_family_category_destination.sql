-- Transfer uses an existing destination. Legacy delete always uses Sonstiges.
create or replace function family_private.family_change_category(p_household uuid,p_list uuid,p_revision integer,p_action text,p_old text,p_name text,p_color text,p_icon text) returns void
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
 elsif p_action in ('delete','transfer') and p_old<>'Sonstiges' then
  cfg:=cfg-pos;
  select value into fallback from jsonb_array_elements(cfg) where value->>0=case when p_action='delete' then 'Sonstiges' else p_name end;
  if fallback is null then raise exception 'invalid destination' using errcode='22023';end if;
  p_name:=fallback->>0;p_color:=fallback->>1;
  if exists(select from family_private.article_favorites a join family_private.article_favorites b on a.list_id=b.list_id and lower(a.name)=lower(b.name)
    where a.list_id=p_list and lower(a.category)=lower(p_old) and lower(b.category)=lower(p_name))
  then raise exception 'duplicate favorite' using errcode='PT409';end if;
 elsif p_action in ('up','down') and p_old<>'Sonstiges' then
  dest:=pos+case when p_action='up' then -1 else 1 end;
  if dest<0 or dest>=jsonb_array_length(cfg)-1 then raise exception 'invalid position' using errcode='22023';end if;
  cfg:=jsonb_set(jsonb_set(cfg,array[pos::text],cfg->dest),array[dest::text],entry);
 else raise exception 'invalid action' using errcode='22023';end if;
 update public.family_lists set category_config=cfg,category_revision=rev+1 where id=p_list;
 if p_action in ('edit','delete','transfer') then
  update public.family_requests set category=p_name,category_color=lower(p_color) where list_id=p_list and lower(category)=lower(p_old);
  update public.family_list_items set category=p_name,category_color=lower(p_color),version=version+1,updated_at=clock_timestamp() where list_id=p_list and lower(category)=lower(p_old);
  update family_private.article_favorites set category=p_name,category_color=lower(p_color) where list_id=p_list and lower(category)=lower(p_old);
 end if;
end$$;
