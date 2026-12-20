-- A single drag commits all adjacent moves or none. Keep existing admin checks,
-- revision checks, list locking and the reserved last position in one place.
create function public.family_move_category(p_household uuid,p_list uuid,p_revision integer,p_old text,p_delta integer)
returns void language plpgsql security invoker set search_path='' as $$
begin
  if p_delta is null or p_delta=0 or p_delta not between -100 and 100 or p_revision is null then
    raise exception 'invalid move' using errcode='22023';
  end if;
  for i in 1..abs(p_delta) loop
    perform public.family_change_category(p_household,p_list,p_revision+i-1,
      case when p_delta<0 then 'up' else 'down' end,p_old,'','','');
  end loop;
end;
$$;
revoke all on function public.family_move_category(uuid,uuid,integer,text,integer) from public,anon;
grant execute on function public.family_move_category(uuid,uuid,integer,text,integer) to authenticated;
