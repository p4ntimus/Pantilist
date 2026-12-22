-- Run in an isolated database after migrations. Synthetic data only.
begin;
update family_private.push_settings set enrollment_enabled=true, enabled=true;
set local role anon;
do $$
declare e text:='https://fcm.googleapis.com/fcm/send/synthetic'; k text:='B'||repeat('a',86); a text:=repeat('b',22); s jsonb;
begin
 if has_table_privilege('anon',(select oid from pg_class where relname='app_devices'),'select') then raise exception 'table grant';end if;
 s:=public.device_notifications(e,k,a,'app-update',true);
 if s<> '{"updates":true,"notices":false,"family":false}'::jsonb then raise exception 'guest register';end if;
 begin
  perform public.device_notifications(e,k,repeat('c',22),'app-update',false);
  raise exception 'wrong device';
 exception when insufficient_privilege then null;end;
end $$;
set local role authenticated;
do $$
declare e text:='https://fcm.googleapis.com/fcm/send/synthetic'; k text:='B'||repeat('a',86); a text:=repeat('b',22); s jsonb;
begin
 s:=public.device_notifications(e,k,a,'system-info',true);
 if s<> '{"updates":true,"notices":true,"family":false}'::jsonb then raise exception 'signed in';end if;
end $$;
reset role;
do $$
declare e text:='https://fcm.googleapis.com/fcm/send/synthetic'; k text:='B'||repeat('a',86); a text:=repeat('b',22); s jsonb; r record;
begin
 if has_schema_privilege('anon','family_private','usage') then raise exception 'guest sees private schema'; end if;
 if has_function_privilege('anon','public.pantilist_push_claim(integer)','execute') then raise exception 'dispatch grant';end if;
 perform public.device_notifications(e,k,a,'system-info',false);
 if family_private.enqueue_announcement('system-info')<>0 or family_private.enqueue_announcement('app-update')<>1 then raise exception 'filter';end if;
 select * into strict r from public.pantilist_push_claim(3) where kind='app-update';
 if not public.pantilist_push_validate(r.subscription_id,r.event_id,r.lease_id) then raise exception 'validate';end if;
 perform public.device_notifications(e,k,a,'app-update',false);
 if public.pantilist_push_validate(r.subscription_id,r.event_id,r.lease_id) then raise exception 'revoke';end if;
 if exists(select from family_private.app_devices where endpoint=e) then raise exception 'cleanup';end if;
end $$;
select 'passed' as device_test;
rollback;
