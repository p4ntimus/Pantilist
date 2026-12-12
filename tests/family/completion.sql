\set ON_ERROR_STOP on
begin;
create temp table f3(k text primary key,v text);
grant select,insert,update on f3 to authenticated,anon;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
insert into f3 values('h',public.family_create_household('Family 03 A')::text);
insert into f3 values('l',public.family_create_list((select v::uuid from f3 where k='h'),'Liste')::text);
insert into f3 values('otherlist',public.family_create_list((select v::uuid from f3 where k='h'),'Andere')::text);
insert into f3 select 'token',token from public.family_create_invitation((select v::uuid from f3 where k='h'));
insert into f3 values('r',public.family_submit_request((select v::uuid from f3 where k='h'),(select v::uuid from f3 where k='l'),gen_random_uuid(),'Testbrot',1,'')::text);
insert into f3 values('i',public.family_decide_request((select v::uuid from f3 where k='h'),(select v::uuid from f3 where k='r'),'approved')::text);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
select public.family_accept_invitation((select v from f3 where k='token'));
do $$declare h uuid:=(select v::uuid from f3 where k='h');l uuid:=(select v::uuid from f3 where k='l');i uuid:=(select v::uuid from f3 where k='i');begin
 if not exists(select 1 from public.family_list_items where id=i and version=1 and not completed) then raise exception 'initial state wrong';end if;
 if public.family_set_item_completed(h,l,i,true,1)<>2 then raise exception 'member completion failed';end if;
 if public.family_set_item_completed(h,l,i,true,1)<>2 then raise exception 'idempotent repeat failed';end if;
 begin perform public.family_set_item_completed(h,l,i,false,1);raise exception 'stale conflicting write succeeded';exception when sqlstate 'PT409' then null;end;
 if not exists(select 1 from public.family_list_items where id=i and version=2 and completed) then raise exception 'conflicting state changed';end if;
 begin perform public.family_set_item_completed(h,(select v::uuid from f3 where k='otherlist'),i,false,2);raise exception 'wrong list accepted';exception when insufficient_privilege then null;end;
 begin perform public.family_set_item_completed(h,l,i,null,2);raise exception 'null accepted';exception when invalid_parameter_value then null;end;
 begin update public.family_list_items set completed=false;raise exception 'direct update allowed';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
insert into f3 values('foreign',public.family_create_household('Family 03 B')::text);
do $$begin
 begin perform public.family_set_item_completed((select v::uuid from f3 where k='h'),(select v::uuid from f3 where k='l'),(select v::uuid from f3 where k='i'),false,2);raise exception 'outsider write allowed';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
do $$declare h uuid:=(select v::uuid from f3 where k='h');l uuid:=(select v::uuid from f3 where k='l');i uuid:=(select v::uuid from f3 where k='i');begin
 if public.family_set_item_completed(h,l,i,false,2)<>3 then raise exception 'admin reopen failed';end if;
 if not exists(select 1 from public.family_list_items where id=i and version=3 and not completed) then raise exception 'reopen not persisted';end if;
 begin perform public.family_set_item_completed(h,l,i,true,1);raise exception 'old replay overwrote newer state';exception when sqlstate 'PT409' then null;end;
end$$;
select public.family_remove_member((select v::uuid from f3 where k='h'),'00000000-0000-4000-8000-000000000002');
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
do $$begin
 begin perform public.family_set_item_completed((select v::uuid from f3 where k='h'),(select v::uuid from f3 where k='l'),(select v::uuid from f3 where k='i'),true,3);raise exception 'former member write allowed';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select set_config('request.jwt.claims','{"is_anonymous":true}',true);
do $$begin
 begin perform public.family_set_item_completed((select v::uuid from f3 where k='h'),(select v::uuid from f3 where k='l'),(select v::uuid from f3 where k='i'),true,3);raise exception 'anonymous Auth write allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role anon;
do $$begin
 begin perform public.family_set_item_completed(null,null,null,true,1);raise exception 'anon RPC allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
do $$begin
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'family_%' and p.prosecdef) then raise exception 'privileged public function';end if;
end$$;
rollback;
\echo 'Family 03 item completion, replay, version conflicts and permission scenarios passed.'
