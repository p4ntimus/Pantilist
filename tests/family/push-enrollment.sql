\set ON_ERROR_STOP on
begin;
create temp table e(k text primary key,v text);
grant select,insert,update on e to authenticated,anon;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
insert into e values('h',public.family_create_household('Enroll A')::text);
insert into e values('l',public.family_create_list((select v::uuid from e where k='h'),'Liste')::text);
insert into e select 'token',token from public.family_create_invitation((select v::uuid from e where k='h'));
do $$begin
 if (public.family_push_device_status((select v::uuid from e where k='h'),null)->>'enrollment')::boolean then raise exception 'enrollment enabled by default';end if;
end$$;
reset role;
update family_private.push_settings set enrollment_enabled=true,enabled=false;
set local role authenticated;
select public.family_register_push((select v::uuid from e where k='h'),'https://fcm.googleapis.com/fcm/send/enroll-test','B'||repeat('a',86),repeat('b',22));
do $$begin
 if public.family_push_device_status((select v::uuid from e where k='h'),'https://fcm.googleapis.com/fcm/send/enroll-test') is distinct from '{"enrollment":true,"registered":true}'::jsonb then raise exception 'owner status wrong';end if;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
select public.family_accept_invitation((select v from e where k='token'));
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select public.family_set_permissions((select v::uuid from e where k='h'),'00000000-0000-4000-8000-000000000002',array['wish','read','check']);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
select public.family_submit_request((select v::uuid from e where k='h'),(select v::uuid from e where k='l'),gen_random_uuid(),'Test',1,'');
select public.family_unregister_push_endpoint('https://fcm.googleapis.com/fcm/send/enroll-test');
do $$begin
 begin perform public.family_push_device_status((select v::uuid from e where k='h'),'https://fcm.googleapis.com/fcm/send/enroll-test');raise exception 'member status allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
do $$begin
 if (select count(*) from family_private.push_subscriptions where endpoint='https://fcm.googleapis.com/fcm/send/enroll-test')<>1 then raise exception 'foreign revoke';end if;
 if exists(select 1 from family_private.push_pending) then raise exception 'queue active during enrollment only';end if;
end$$;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select public.family_unregister_push_endpoint('https://fcm.googleapis.com/fcm/send/enroll-test');
select public.family_register_push((select v::uuid from e where k='h'),'https://wns2-db5p.notify.windows.com/w/?token=synthetic%2Ftest%3D','B'||repeat('a',86),repeat('b',22));
do $$declare bad text;begin
 foreach bad in array array['https://wns2-db5p.notify.windows.com.evil.example/w/?token=x','https://wns2-db5p.notify.windows.com@evil.example/w/?token=x','https://wns2-db5p.notify.windows.com:444/w/?token=x','https://wns2-db5p.notify.windows.com/other?token=x','https://wns2-db5p.notify.windows.com/w/?token=x&other=y','https://wns2-db5p.notify.windows.com/w/?token=%ZZ'] loop
  begin perform public.family_register_push((select v::uuid from e where k='h'),bad,'B'||repeat('a',86),repeat('b',22));raise exception 'unsafe WNS accepted';exception when invalid_parameter_value then null;end;
 end loop;
 if not (public.family_push_device_status((select v::uuid from e where k='h'),'https://wns2-db5p.notify.windows.com/w/?token=synthetic%2Ftest%3D')->>'registered')::boolean then raise exception 'WNS status failed';end if;
end$$;
select public.family_unregister_push_endpoint('https://wns2-db5p.notify.windows.com/w/?token=synthetic%2Ftest%3D');
do $$begin
 if (public.family_push_device_status((select v::uuid from e where k='h'),'https://fcm.googleapis.com/fcm/send/enroll-test')->>'registered')::boolean then raise exception 'revocation failed';end if;
end$$;
reset role;
set local role anon;
do $$begin
 begin perform public.family_push_device_status(null,null);raise exception 'anonymous status';exception when insufficient_privilege then null;end;
 begin perform public.family_unregister_push_endpoint('https://fcm.googleapis.com/fcm/send/enroll-test');raise exception 'anonymous revoke';exception when insufficient_privilege then null;end;
end$$;
reset role;
rollback;
\echo 'Family push enrollment separated from dispatch and endpoint ownership passed.'
