\set ON_ERROR_STOP on
begin;
create temp table f2(k text primary key,v text);
grant select,insert,update on f2 to authenticated,anon;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
insert into f2 values('a',public.family_create_household('Family 02 A')::text);
insert into f2 values('la',public.family_create_list((select v::uuid from f2 where k='a'),'Wocheneinkauf')::text);
insert into f2 select 'token',token from public.family_create_invitation((select v::uuid from f2 where k='a'));
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
insert into f2 values('b',public.family_create_household('Family 02 B')::text);
insert into f2 values('lb',public.family_create_list((select v::uuid from f2 where k='b'),'Other')::text);
do $$begin
 if (select count(*) from public.family_lists)<>1 then raise exception 'list isolation failed';end if;
 begin perform public.family_submit_request((select v::uuid from f2 where k='a'),(select v::uuid from f2 where k='la'),gen_random_uuid(),'Milk',1,'l');raise exception 'outsider submitted';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
select public.family_accept_invitation((select v from f2 where k='token'));
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select public.family_set_permissions((select v::uuid from f2 where k='a'),'00000000-0000-4000-8000-000000000002',array['wish','read','check']);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);

do $$begin
 begin perform public.family_save_article((select v::uuid from f2 where k='a'),(select v::uuid from f2 where k='la'),gen_random_uuid(),'Milch',2,'l','Trinken','#dceefc','edit',1);
 raise exception 'member edited';exception when insufficient_privilege then null;end;
end$$;
do $$begin
 begin perform public.family_add_item((select v::uuid from f2 where k='a'),(select v::uuid from f2 where k='la'),gen_random_uuid(),'Rice',1,'kg');
 raise exception 'member added directly';exception when insufficient_privilege then null;end;
end$$;
insert into f2 values('r1',gen_random_uuid()::text),('r2',gen_random_uuid()::text),('r3',gen_random_uuid()::text);
select public.family_submit_request((select v::uuid from f2 where k='a'),(select v::uuid from f2 where k='la'),(select v::uuid from f2 where k='r1'),'Schokolade',2,'Packung');
select public.family_submit_request((select v::uuid from f2 where k='a'),(select v::uuid from f2 where k='la'),(select v::uuid from f2 where k='r1'),'Schokolade',2,'Packung');
select public.family_submit_request((select v::uuid from f2 where k='a'),(select v::uuid from f2 where k='la'),(select v::uuid from f2 where k='r2'),'Milch',1.5,'l');
select public.family_submit_request((select v::uuid from f2 where k='a'),(select v::uuid from f2 where k='la'),(select v::uuid from f2 where k='r3'),'Brot',1,'');
do $$declare h uuid:=(select v::uuid from f2 where k='a'); l uuid:=(select v::uuid from f2 where k='la'); r uuid:=(select v::uuid from f2 where k='r1');begin
 if (select count(*) from public.family_requests)<>3 or exists(select 1 from public.family_list_items) then raise exception 'duplicate or unapproved item';end if;
 begin perform public.family_decide_request(h,r,'approved');raise exception 'member approved';exception when insufficient_privilege then null;end;
 begin perform public.family_create_list(h,'Unauthorized');raise exception 'member created list';exception when insufficient_privilege then null;end;
 begin update public.family_requests set status='approved';raise exception 'direct update allowed';exception when insufficient_privilege then null;end;
 begin insert into public.family_list_items(household_id,list_id,request_id,name,quantity,unit) values(h,l,r,'x',1,'');raise exception 'direct insert allowed';exception when insufficient_privilege then null;end;
 begin perform public.family_submit_request(h,(select v::uuid from f2 where k='lb'),gen_random_uuid(),'x',1,'');raise exception 'cross-list submission';exception when insufficient_privilege then null;end;
 begin perform public.family_submit_request(h,l,r,'Different',2,'Packung');raise exception 'changed replay accepted';exception when invalid_parameter_value then null;end;
 begin perform public.family_submit_request(h,l,gen_random_uuid(),'x',-1,'');raise exception 'invalid quantity accepted';exception when invalid_parameter_value then null;end;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select public.family_decide_request((select v::uuid from f2 where k='a'),(select v::uuid from f2 where k='r1'),'deferred');
do $$begin
 if (select status from public.family_requests where id=(select v::uuid from f2 where k='r1'))<>'deferred' or exists(select 1 from public.family_list_items) then raise exception 'defer failed';end if;
end$$;
insert into f2 values('item',public.family_decide_request((select v::uuid from f2 where k='a'),(select v::uuid from f2 where k='r1'),'approved')::text);
select public.family_decide_request((select v::uuid from f2 where k='a'),(select v::uuid from f2 where k='r2'),'rejected');
do $$declare h uuid:=(select v::uuid from f2 where k='a'); r uuid:=(select v::uuid from f2 where k='r1');begin
 if public.family_decide_request(h,r,'approved') is distinct from (select v::uuid from f2 where k='item') then raise exception 'approval replay returned different item';end if;
 if (select count(*) from public.family_list_items)<>1 or not exists(select 1 from public.family_list_items where name='Schokolade' and quantity=2 and unit='Packung') then raise exception 'approval item wrong';end if;
 if (select count(*) from public.family_requests where status='approved')<>1 or (select count(*) from public.family_requests where status='rejected')<>1 then raise exception 'decision state wrong';end if;
 begin perform public.family_decide_request(h,r,'rejected');raise exception 'terminal status changed';exception when invalid_parameter_value then null;end;
 begin perform public.family_decide_request(h,(select v::uuid from f2 where k='r2'),'approved');raise exception 'rejected reopened';exception when invalid_parameter_value then null;end;
end$$;
select public.family_submit_request((select v::uuid from f2 where k='a'),(select v::uuid from f2 where k='la'),gen_random_uuid(),'Admin wish',1,'');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
do $$begin
 if (select count(*) from public.family_requests)<>3 or (select count(*) from public.family_list_items)<>1 then raise exception 'member read scope wrong';end if;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
do $$begin
 if exists(select 1 from public.family_requests) or exists(select 1 from public.family_list_items) then raise exception 'cross-household leak';end if;
 begin perform public.family_decide_request((select v::uuid from f2 where k='a'),(select v::uuid from f2 where k='r3'),'approved');raise exception 'outsider approved';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
insert into f2 select 'details',public.family_save_article((select v::uuid from f2 where k='a'),(select v::uuid from f2 where k='la'),gen_random_uuid(),'Milch',2,'l','Trinken','#dceefc','request',null)::text;
select public.family_remove_member((select v::uuid from f2 where k='a'),auth.uid());
do $$begin
 if exists(select 1 from public.family_lists) or exists(select 1 from public.family_requests) or exists(select 1 from public.family_list_items) then raise exception 'former member sees data';end if;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$
declare h uuid:=(select v::uuid from f2 where k='a'); l uuid:=(select v::uuid from f2 where k='la');
 op uuid:=gen_random_uuid(); item uuid;
begin
 item:=public.family_add_item(h,l,op,'Rice',1,'kg');
 if item is null or public.family_add_item(h,l,op,'Rice',1,'kg') is distinct from item
 or (select count(*) from public.family_list_items where request_id=op)<>1
 or not exists(select 1 from public.family_requests where id=op and status='approved')
 then raise exception 'direct addition or retry failed';end if;
 begin perform public.family_add_item(h,l,op,'Tea',1,'kg');raise exception 'changed retry';exception when invalid_parameter_value then null;end;
 begin perform public.family_add_item(h,(select v::uuid from f2 where k='lb'),gen_random_uuid(),'Tea',1,'kg');
 raise exception 'foreign list';exception when insufficient_privilege then null;end;
end$$;

do $$
declare h uuid:=(select v::uuid from f2 where k='a'); l uuid:=(select v::uuid from f2 where k='la'); i uuid; op uuid:=gen_random_uuid();
begin
 i:=public.family_decide_request(h,(select v::uuid from f2 where k='details'),'approved');
 if not exists(select 1 from public.family_list_items where id=i and category='Trinken' and category_color='#dceefc' and unit='l') then raise exception 'category lost';end if;
 perform public.family_save_article(h,l,i,'Milch',1,'Packung','Essen','#d9f4d8','edit',1);
 if not exists(select 1 from public.family_list_items where id=i and category='Essen' and version=2 and unit='Packung') then raise exception 'edit failed';end if;
 begin perform public.family_save_article(h,l,i,'Milch',2,'l','Trinken','#dceefc','edit',1);raise exception 'stale edit';exception when sqlstate 'PT409' then null;end;
 i:=public.family_save_article(h,l,op,'Reis',1,'kg','Essen','#d9f4d8','add',null);
 if not exists(select 1 from public.family_list_items where id=i and category='Essen' and category_color='#d9f4d8') then raise exception 'direct missing';end if;
 begin perform public.family_save_article(h,l,op,'Reis',1,'kg','Essen','red','add',null);raise exception 'invalid color';exception when invalid_parameter_value then null;end;
end$$;
select set_config('request.jwt.claims','{"is_anonymous":true}',true);
do $$begin
 if exists(select 1 from public.family_lists) or exists(select 1 from public.family_requests) or exists(select 1 from public.family_list_items) then raise exception 'anonymous Auth user sees data';end if;
 begin perform public.family_create_list((select v::uuid from f2 where k='a'),'x');raise exception 'anonymous Auth user created list';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role anon;
do $$begin
 begin perform 1 from public.family_requests;raise exception 'anonymous read';exception when insufficient_privilege then null;end;
 begin perform public.family_decide_request(null,null,'approved');raise exception 'anonymous rpc';exception when insufficient_privilege then null;end;
end$$;
reset role;
do $$begin
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'family_%' and p.prosecdef) then raise exception 'privileged public function';end if;
end$$;
rollback;
\echo 'Family 02 request authorization scenarios passed.'
