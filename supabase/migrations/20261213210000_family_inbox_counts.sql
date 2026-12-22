-- Small summary for the header, never include request text or member details.
create function family_private.family_inbox_counts()
returns table(household_id uuid, name text, open_count bigint)
language sql stable security definer set search_path='' as $$
 select h.id,h.name,count(r.id)
 from public.household_members m
 join public.households h on h.id=m.household_id
 left join public.family_requests r on r.household_id=h.id and r.status='open'
 where m.user_id=family_private.current_user_id()
 and (m.role='admin' or ('read'=any(m.permissions) and 'decide'=any(m.permissions)))
 group by h.id,h.name order by count(r.id) desc,h.name,h.id;
$$;
create function public.family_inbox_counts()
returns table(household_id uuid, name text, open_count bigint)
language sql stable security invoker set search_path='' as $$
 select * from family_private.family_inbox_counts();
$$;
revoke all on function public.family_inbox_counts(),family_private.family_inbox_counts() from public,anon;
grant execute on function public.family_inbox_counts(),family_private.family_inbox_counts() to authenticated;
