-- Family 02 candidate: cloud lists and purchasing requests.
-- Local shopping lists are untouched. All mutations require explicit RPC authorization.
begin;
create table public.family_lists (
 id uuid primary key default gen_random_uuid(),
 household_id uuid not null references public.households(id) on delete cascade,
 name text not null check (char_length(btrim(name)) between 1 and 100),
 created_at timestamptz not null default now(),
 unique(household_id,id)
);
create unique index family_lists_name_idx on public.family_lists(household_id,lower(name));
create table public.family_requests (
 id uuid primary key,
 household_id uuid not null,
 list_id uuid not null,
 requested_by uuid references auth.users(id) on delete set null,
 name text not null check (char_length(btrim(name)) between 1 and 200),
 quantity numeric(9,3) not null check (quantity between 0.001 and 999999),
 unit text not null check (char_length(unit)<=30),
 status text not null default 'open' check (status in ('open','deferred','approved','rejected')),
 created_at timestamptz not null default now(),
 decided_by uuid references auth.users(id) on delete set null,
 decided_at timestamptz,
 foreign key(household_id,list_id) references public.family_lists(household_id,id) on delete cascade,
 unique(household_id,list_id,id),
 check ((status='open' and decided_at is null) or (status<>'open' and decided_at is not null))
);
create index family_requests_household_idx on public.family_requests(household_id,status,created_at);
create index family_requests_user_idx on public.family_requests(requested_by);
create index family_requests_decider_idx on public.family_requests(decided_by);
create index family_requests_list_idx on public.family_requests(household_id,list_id);
create table public.family_list_items (
 id uuid primary key default gen_random_uuid(),
 household_id uuid not null,
 list_id uuid not null,
 request_id uuid not null unique,
 name text not null check (char_length(btrim(name)) between 1 and 200),
 quantity numeric(9,3) not null check (quantity between 0.001 and 999999),
 unit text not null check (char_length(unit)<=30),
 completed boolean not null default false,
 created_at timestamptz not null default now(),
 foreign key(household_id,list_id,request_id) references public.family_requests(household_id,list_id,id) on delete cascade
);
create index family_items_list_idx on public.family_list_items(household_id,list_id,created_at);
alter table public.family_lists enable row level security;
alter table public.family_requests enable row level security;
alter table public.family_list_items enable row level security;
revoke all on public.family_lists,public.family_requests,public.family_list_items from public,anon,authenticated;
grant select on public.family_lists,public.family_requests,public.family_list_items to authenticated;
create function family_private.is_admin(p_household uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.household_members where household_id=p_household
 and user_id=family_private.current_user_id() and role='admin');
$$;
revoke all on function family_private.is_admin(uuid) from public,anon,authenticated;
grant execute on function family_private.is_admin(uuid) to authenticated;
create policy family_lists_read on public.family_lists for select to authenticated
using (family_private.is_member(household_id));
create policy family_items_read on public.family_list_items for select to authenticated
using (family_private.is_member(household_id));
create policy family_requests_read on public.family_requests for select to authenticated
using (family_private.is_member(household_id) and
 (requested_by=family_private.current_user_id() or family_private.is_admin(household_id)));
create function family_private.require_member_locked(p_household uuid)
returns void language plpgsql security definer set search_path='' as $$
begin
 if family_private.current_user_id() is null then raise exception 'authentication required' using errcode='42501';end if;
 perform 1 from public.households where id=p_household for update;
 if not found or not family_private.is_member(p_household) then
  raise exception 'membership required' using errcode='42501';
 end if;
end;
$$;
revoke all on function family_private.require_member_locked(uuid) from public,anon,authenticated;
create function family_private.family_create_list(p_household uuid,p_name text)
returns uuid language plpgsql security definer set search_path='' as $$
declare result uuid;
begin
 perform family_private.require_admin(p_household);
 if p_name is null or char_length(btrim(p_name)) not between 1 and 100 then
  raise exception 'invalid list name' using errcode='22023';end if;
 insert into public.family_lists(household_id,name) values(p_household,btrim(p_name)) returning id into result;
 return result;
end;
$$;
create function family_private.family_submit_request(p_household uuid,p_list uuid,p_request uuid,p_name text,p_quantity numeric,p_unit text)
returns uuid language plpgsql security definer set search_path='' as $$
declare existing public.family_requests%rowtype;
begin
 perform family_private.require_member_locked(p_household);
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
$$;
create function family_private.family_decide_request(p_household uuid,p_request uuid,p_decision text)
returns uuid language plpgsql security definer set search_path='' as $$
declare r public.family_requests%rowtype; item uuid;
begin
 perform family_private.require_admin(p_household);
 if p_decision is null or p_decision not in ('approved','deferred','rejected') then
  raise exception 'invalid decision' using errcode='22023';end if;
 select * into r from public.family_requests where id=p_request and household_id=p_household for update;
 if not found then raise exception 'request unavailable' using errcode='42501';end if;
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
$$;
create function public.family_create_list(p_household uuid,p_name text)
returns uuid language sql security invoker set search_path='' as $$select family_private.family_create_list(p_household,p_name);$$;
create function public.family_submit_request(p_household uuid,p_list uuid,p_request uuid,p_name text,p_quantity numeric,p_unit text)
returns uuid language sql security invoker set search_path='' as $$select family_private.family_submit_request(p_household,p_list,p_request,p_name,p_quantity,p_unit);$$;
create function public.family_decide_request(p_household uuid,p_request uuid,p_decision text)
returns uuid language sql security invoker set search_path='' as $$select family_private.family_decide_request(p_household,p_request,p_decision);$$;
revoke all on function family_private.family_create_list(uuid,text),family_private.family_submit_request(uuid,uuid,uuid,text,numeric,text),family_private.family_decide_request(uuid,uuid,text),public.family_create_list(uuid,text),public.family_submit_request(uuid,uuid,uuid,text,numeric,text),public.family_decide_request(uuid,uuid,text) from public,anon,authenticated;
grant execute on function family_private.family_create_list(uuid,text),family_private.family_submit_request(uuid,uuid,uuid,text,numeric,text),family_private.family_decide_request(uuid,uuid,text),public.family_create_list(uuid,text),public.family_submit_request(uuid,uuid,uuid,text,numeric,text),public.family_decide_request(uuid,uuid,text) to authenticated;
commit;
