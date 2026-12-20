-- Isolated CI only, run after auth-shim and all migrations.
begin;
select set_config('request.jwt.claim.sub','a0000000-0000-4000-8000-00000000500d',true);
insert into auth.users(id) values('a0000000-0000-4000-8000-00000000500d');
update family_private.push_settings set enrollment_enabled=true, enabled=true;
set local role authenticated;
select public.app_channels('https://fcm.googleapis.com/fcm/send/synthetic','B'||repeat('a',86),repeat('a',22),'app-update',true);
reset role;
do $$
declare r record;
begin
 if has_function_privilege('authenticated','public.pantilist_push_claim(integer)','execute') then raise exception 'grant';end if;
 if family_private.enqueue_announcement('system-info')<>0 or family_private.enqueue_announcement('app-update')<>1 then raise exception 'filter';end if;
 select * into strict r from public.pantilist_push_claim(3) where kind='app-update';
 if not public.pantilist_push_validate(r.subscription_id,r.event_id,r.lease_id) then raise exception 'validate';end if;
 perform public.app_channels('https://fcm.googleapis.com/fcm/send/synthetic',null,null,'app-update',false);
 if public.pantilist_push_validate(r.subscription_id,r.event_id,r.lease_id) then raise exception 'revoke';end if;
end $$;
rollback;
