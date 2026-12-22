\set ON_ERROR_STOP on
begin;
create temp table f4(k text primary key,v text);
grant select,insert,update on f4 to authenticated,anon;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
insert into f4 values('h',public.family_create_household('Push A')::text);
insert into f4 values('l',public.family_create_list((select v::uuid from f4 where k='h'),'Liste')::text);
insert into f4 select 'token',token from public.family_create_invitation((select v::uuid from f4 where k='h'));
do $$begin
 begin perform public.family_register_push((select v::uuid from f4 where k='h'),'https://fcm.googleapis.com/fcm/send/test-A','B'||repeat('a',86),repeat('b',22));raise exception 'disabled registration allowed';exception when sqlstate 'PT503' then null;end;
end$$;
reset role;
update family_private.push_settings set enabled=true,enrollment_enabled=true;
set local role authenticated;
do $$declare h uuid:=(select v::uuid from f4 where k='h');begin
 begin perform public.family_register_push(h,'https://fcm.googleapis.com@evil.example/fcm/send/test-A','B'||repeat('a',86),repeat('b',22));raise exception 'unsafe endpoint accepted';exception when invalid_parameter_value then null;end;
 begin perform public.family_register_push(h,'https://fcm.googleapis.com/fcm/send/test-A','invalid',repeat('b',22));raise exception 'bad key accepted';exception when invalid_parameter_value then null;end;
end$$;
insert into f4 values('sub',public.family_register_push((select v::uuid from f4 where k='h'),'https://fcm.googleapis.com/fcm/send/test-A','B'||repeat('a',86),repeat('b',22))::text);
do $$begin
 if public.family_register_push((select v::uuid from f4 where k='h'),'https://fcm.googleapis.com/fcm/send/test-A','B'||repeat('a',86),repeat('b',22)) is distinct from (select v::uuid from f4 where k='sub') then raise exception 'registration replay failed';end if;
 begin perform 1 from family_private.push_subscriptions;raise exception 'subscription leaked';exception when insufficient_privilege then null;end;
 begin perform 1 from family_private.push_pending;raise exception 'queue leaked';exception when insufficient_privilege then null;end;
end$$;
select public.family_submit_request((select v::uuid from f4 where k='h'),(select v::uuid from f4 where k='l'),gen_random_uuid(),'Self',1,'');
reset role;
do $$begin if exists(select 1 from family_private.push_pending) then raise exception 'self notification';end if;end$$;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
select public.family_accept_invitation((select v from f4 where k='token'));
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select public.family_set_permissions((select v::uuid from f4 where k='h'),'00000000-0000-4000-8000-000000000002',array['wish','read','check']);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
do $$begin
 begin perform public.family_register_push((select v::uuid from f4 where k='h'),'https://fcm.googleapis.com/fcm/send/test-B','B'||repeat('a',86),repeat('b',22));raise exception 'member registered as admin';exception when insufficient_privilege then null;end;
end$$;
select public.family_unregister_push((select v::uuid from f4 where k='sub'));
insert into f4 values('r',public.family_submit_request((select v::uuid from f4 where k='h'),(select v::uuid from f4 where k='l'),gen_random_uuid(),'Test',1,'')::text);
reset role;
insert into f4 select 'first',event_id::text from family_private.push_pending where subscription_id=(select v::uuid from f4 where k='sub');
do $$begin if (select count(*) from family_private.push_pending)<>1 then raise exception 'missing admin event';end if;end$$;
set local role authenticated;
select public.family_submit_request((select v::uuid from f4 where k='h'),(select v::uuid from f4 where k='l'),(select v::uuid from f4 where k='r'),'Test',1,'');
reset role;
do $$begin if (select event_id::text from family_private.push_pending where subscription_id=(select v::uuid from f4 where k='sub')) is distinct from (select v from f4 where k='first') then raise exception 'request replay requeued';end if;end$$;
set local role authenticated;
select public.family_submit_request((select v::uuid from f4 where k='h'),(select v::uuid from f4 where k='l'),gen_random_uuid(),'Test2',1,'');
reset role;
do $$begin
 if (select count(*) from family_private.push_pending)<>1 or (select event_id::text from family_private.push_pending)=(select v from f4 where k='first') then raise exception 'coalescing failed';end if;
end$$;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
insert into f4 values('other',public.family_create_household('Push B')::text);
insert into f4 values('ol',public.family_create_list((select v::uuid from f4 where k='other'),'Liste B')::text);
do $$begin
 begin perform public.family_register_push((select v::uuid from f4 where k='other'),'https://fcm.googleapis.com/fcm/send/test-A','B'||repeat('a',86),repeat('b',22));raise exception 'foreign endpoint takeover';exception when insufficient_privilege then null;end;
end$$;
select public.family_submit_request((select v::uuid from f4 where k='other'),(select v::uuid from f4 where k='ol'),gen_random_uuid(),'Other',1,'');
reset role;
do $$begin if (select count(*) from family_private.push_pending)<>1 then raise exception 'cross household notification';end if;end$$;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select public.family_set_member_role((select v::uuid from f4 where k='h'),'00000000-0000-4000-8000-000000000002','admin');
select public.family_unregister_push((select v::uuid from f4 where k='sub'));
reset role;
do $$begin if exists(select 1 from family_private.push_subscriptions) or exists(select 1 from family_private.push_pending) then raise exception 'revoke failed';end if;end$$;
set local role authenticated;
insert into f4 values('sub2',public.family_register_push((select v::uuid from f4 where k='h'),'https://fcm.googleapis.com/fcm/send/test-A','B'||repeat('a',86),repeat('b',22))::text);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
select public.family_submit_request((select v::uuid from f4 where k='h'),(select v::uuid from f4 where k='l'),gen_random_uuid(),'Test3',1,'');
select public.family_set_member_role((select v::uuid from f4 where k='h'),'00000000-0000-4000-8000-000000000001','member');
reset role;
do $$begin if exists(select 1 from family_private.push_subscriptions) or exists(select 1 from family_private.push_pending) then raise exception 'demotion cleanup failed';end if;end$$;
set local role anon;
do $$begin
 begin perform public.family_register_push(null,null,null,null);raise exception 'anonymous registration';exception when insufficient_privilege then null;end;
end$$;
reset role;
rollback;
\echo 'Family 04 push enrollment, coalescing, isolation and revocation scenarios passed.'
