-- Assertions run with actual PostgreSQL roles and RLS, not mocks of policies.
\set ON_ERROR_STOP on
begin;
create temporary table fixture(k text primary key,v text);
grant select,insert,update on fixture to authenticated,anon;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
insert into fixture values ('a',public.family_create_household('Haushalt A')::text);
do $$begin
 if (select count(*) from public.households)<>1 or
    (select count(*) from public.household_members where role='admin')<>1 then raise exception 'owner setup failed';end if;
 begin
  perform public.family_set_member_role((select v::uuid from fixture where k='a'),auth.uid(),'member');
  raise exception 'last admin demotion allowed';
 exception when invalid_parameter_value then null;end;
 begin
  perform public.family_remove_member((select v::uuid from fixture where k='a'),auth.uid());
  raise exception 'last admin removal allowed';
 exception when invalid_parameter_value then null;end;
end$$;
insert into fixture select 'token',token from public.family_invite_with_access((select v::uuid from fixture where k='a'),'check');
do $$begin
 begin perform public.family_invite_with_access((select v::uuid from fixture where k='a'),'admin');
 raise exception 'admin preset allowed';exception when invalid_parameter_value then null;end;
end$$;
insert into fixture select 'revoke_id',invitation_id::text from public.family_create_invitation((select v::uuid from fixture where k='a'));
-- Save other invitation token only in test harness using a second invite.
with i as (select * from public.family_create_invitation((select v::uuid from fixture where k='a')))
insert into fixture select 'revoked_token',token from i union all select 'revoked_id',invitation_id::text from i;
select public.family_revoke_invitation((select v::uuid from fixture where k='a'),(select v::uuid from fixture where k='revoked_id'));
with i as (select * from public.family_create_invitation((select v::uuid from fixture where k='a')))
insert into fixture select 'expired_token',token from i union all select 'expired_id',invitation_id::text from i;
reset role;
update public.household_invitations set expires_at=clock_timestamp()-interval '1 minute' where id=(select v::uuid from fixture where k='expired_id');
do $$begin
 if exists(select 1 from public.household_invitations where octet_length(token_hash)<>32) then raise exception 'invalid token storage';end if;
end$$;
set local role authenticated;
do $$declare h uuid:=(select v::uuid from fixture where k='a');
begin
 if has_function_privilege('anon','public.family_open_invitations(uuid)','EXECUTE') then raise exception 'anonymous list';end if;
 if (select count(*) from public.family_open_invitations(h))<>2 then raise exception 'unexpected pending invitations';end if;
 perform public.family_revoke_invitation(h,(select v::uuid from fixture where k='revoke_id'));
 if (select count(*) from public.family_open_invitations(h))<>1 then raise exception 'revoked still visible';end if;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
do $$begin
 if (select count(*) from public.households)<>0 then raise exception 'outsider sees household';end if;
 begin perform public.family_create_invitation((select v::uuid from fixture where k='a'));raise exception 'outsider issued invite';exception when insufficient_privilege then null;end;
 begin perform public.family_open_invitations((select v::uuid from fixture where k='a'));raise exception 'outsider listed invites';exception when insufficient_privilege then null;end;
 begin perform public.family_accept_invitation((select v from fixture where k='revoked_token'));raise exception 'revoked invite accepted';exception when invalid_parameter_value then null;end;
 begin perform public.family_accept_invitation((select v from fixture where k='expired_token'));raise exception 'expired invite accepted';exception when invalid_parameter_value then null;end;
end$$;
do $$begin
 begin perform public.family_save_profile((select v::uuid from fixture where k='a'),auth.uid(),'Outsider',null);
 raise exception 'nonmember profile allowed';exception when insufficient_privilege then null;end;
end$$;
do $$begin
 if has_function_privilege('anon','public.family_invitation_preview(text)','EXECUTE') then raise exception 'anonymous preview';end if;
 if exists(select from fixture f cross join lateral public.family_invitation_preview(f.v) where f.k in ('expired_token','revoked_token')) then raise exception 'invalid preview';end if;
 if not exists(select from public.family_invitation_preview((select v from fixture where k='token')) where family_name='Haushalt A' and not already_member) then raise exception 'missing preview';end if;
end$$;
select public.family_accept_invitation((select v from fixture where k='token'));
do $$begin
 if exists(select from public.family_invitation_preview((select v from fixture where k='token'))) then raise exception 'consumed preview';end if;
end$$;
do $review$
declare h uuid:=(select v::uuid from fixture where k='a'); u uuid:=auth.uid(); r uuid;
begin
 select access_request_id into strict r from public.household_members where household_id=h and user_id=u
   and permissions=array['wish'] and pending_access='check';
 begin perform public.family_review_access(h,u,r,true);raise exception 'self approval';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
 begin perform public.family_review_access(h,u,r,false);
 if not exists(select from public.household_members where household_id=h and user_id=u and permissions=array['wish'] and pending_access is null) then raise exception 'decline failed';end if;
 raise exception 'rollback decline' using errcode='ZX001';exception when sqlstate 'ZX001' then null;end;
 perform public.family_review_access(h,u,r,true);
 if not exists(select from public.household_members where household_id=h and user_id=u and permissions=array['wish','read','check'] and pending_access is null) then raise exception 'approval failed';end if;
 begin perform public.family_review_access(h,u,r,false);raise exception 'stale review';exception when invalid_parameter_value then null;end;
 perform public.family_set_permissions(h,u,array['wish']);
 perform set_config('request.jwt.claim.sub',u::text,true);
end$review$;
do $profile$
declare
 h uuid:=(select v::uuid from fixture where k='a');
 admin_id uuid:='00000000-0000-4000-8000-000000000001';
 member_id uuid:=auth.uid();
begin
 begin perform public.family_save_profile(h,admin_id,'Other',null);
 raise exception 'member edited admin';exception when insufficient_privilege then null;end;
 begin perform public.family_save_profile(h,member_id,'Test','invalid');
 raise exception 'invalid picture';exception when check_violation then null;end;
 perform set_config('request.jwt.claim.sub',admin_id::text,true);
 perform public.family_save_profile(h,member_id,'Einkauf',repeat('A',36864));
 perform set_config('request.jwt.claim.sub',member_id::text,true);
 if not exists(select 1 from public.household_members where user_id=member_id and profile_name='Einkauf' and length(profile_photo)=36864) then raise exception 'admin defaults missing';end if;
 perform public.family_save_profile(h,member_id,'Alex',repeat('B',36864));
 perform set_config('request.jwt.claim.sub',admin_id::text,true);
 begin perform public.family_save_profile(h,member_id,'Name',null);
 raise exception 'admin changed personal name';exception when insufficient_privilege then null;end;
 begin perform public.family_save_profile(h,member_id,null,'');
 raise exception 'admin changed personal photo';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',member_id::text,true);
 perform public.family_save_profile(h,member_id,null,'');
 if not exists(select 1 from public.household_members where user_id=member_id and profile_name='Alex' and profile_photo is null and not photo_by_member) then raise exception 'photo not removed';end if;
end$profile$;
do $$begin
 if (select count(*) from public.households)<>1 or (select count(*) from public.household_members)<>2 then raise exception 'membership missing';end if;
 if (select role from public.household_members where user_id=auth.uid())<>'member' then raise exception 'invite elevated privilege';end if;
 begin perform public.family_set_member_role((select v::uuid from fixture where k='a'),auth.uid(),'admin');raise exception 'member elevated self';exception when insufficient_privilege then null;end;
 begin update public.household_members set role='admin' where user_id=auth.uid();raise exception 'direct membership update allowed';exception when insufficient_privilege then null;end;
 begin perform 1 from public.household_invitations;raise exception 'invitation hashes readable';exception when insufficient_privilege then null;end;
 begin perform public.family_create_invitation((select v::uuid from fixture where k='a'));raise exception 'member issued invite';exception when insufficient_privilege then null;end;
 begin perform public.family_open_invitations((select v::uuid from fixture where k='a'));raise exception 'member listed invites';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
insert into fixture values('b',public.family_create_household('Haushalt B')::text);
do $$begin
 if (select count(*) from public.households)<>1 or exists(select 1 from public.households where id=(select v::uuid from fixture where k='a')) then raise exception 'cross-household leak';end if;
 if exists(select 1 from public.household_members where household_id=(select v::uuid from fixture where k='a')) then raise exception 'cross-household member leak';end if;
 begin perform public.family_accept_invitation((select v from fixture where k='token'));raise exception 'invite replay accepted';exception when invalid_parameter_value then null;end;
 begin perform public.family_remove_member((select v::uuid from fixture where k='a'),'00000000-0000-4000-8000-000000000002');raise exception 'outsider removed member';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
-- 055. Only in the isolated CI database with synthetic auth.users and rollback.
select public.account_deletion('request');
do $$declare h uuid:=(select v::uuid from fixture where k='a'); l uuid; r uuid:=gen_random_uuid();
begin
 l:=public.family_create_list(h,'Test 055');
 perform public.family_submit_request(h,l,r,'Testbrot',1,'Stück');
 perform public.family_decide_request(h,r,'approved');
 insert into fixture values('r55',r::text);
 perform public.family_create_invitation(h);
end$$;
reset role;
do $$declare a uuid:='00000000-0000-4000-8000-000000000001'; h uuid:=(select v::uuid from fixture where k='a'); s uuid;
begin
 if current_database()<>'pantilist_test' then raise exception 'test DB only';end if;
 begin
  delete from auth.users where id=a;
  raise exception 'active membership did not block deletion';
 exception when foreign_key_violation then null;end;
 update public.family_list_items set removed_by=a,removed_at=now(),removed_batch=gen_random_uuid()
 where request_id=(select v::uuid from fixture where k='r55');
 if not found then raise exception 'missing shared article';end if;
 insert into family_private.push_subscriptions(household_id,user_id,endpoint,p256dh,auth_secret)
 values(h,a,'https://fcm.googleapis.com/fcm/send/synthetic055','B'||repeat('a',86),repeat('b',22)) returning id into s;
 insert into family_private.push_pending(subscription_id) values(s);
 insert into fixture values('sub55',s::text);
end$$;
set local role authenticated;
select public.family_set_member_role((select v::uuid from fixture where k='a'),'00000000-0000-4000-8000-000000000002','admin');
select public.family_remove_member((select v::uuid from fixture where k='a'),auth.uid());
do $$begin
 if (select count(*) from public.households)<>0 then raise exception 'departed admin still has access';end if;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
do $$begin
 if (select count(*) from public.household_members where role='admin')<>1 then raise exception 'admin transfer failed';end if;
end$$;
reset role;
set local role anon;
select set_config('request.jwt.claim.sub','',true);
do $$begin
 begin perform public.family_create_household('anonymous');raise exception 'anonymous RPC allowed';exception when insufficient_privilege then null;end;
 begin perform 1 from public.households;raise exception 'anonymous data read allowed';exception when insufficient_privilege then null;end;
end$$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
select set_config('request.jwt.claims','{"is_anonymous":true}',true);
do $assert$begin
 if (select count(*) from public.households)<>0 then raise exception 'anonymous Auth user sees household';end if;
 begin perform public.family_create_household('anonymous auth');raise exception 'anonymous Auth user created household';exception when insufficient_privilege then null;end;
 begin perform family_private.family_create_household('anonymous direct');raise exception 'anonymous Auth user called private function';exception when insufficient_privilege then null;end;
end$assert$;
reset role;
do $assert$begin
 if exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'family_%' and p.prosecdef) then raise exception 'privileged public function remains';end if;
end$assert$;
do $$declare a uuid:='00000000-0000-4000-8000-000000000001';
 s uuid:=(select v::uuid from fixture where k='sub55'); r uuid:=(select v::uuid from fixture where k='r55');
begin
 if current_database()<>'pantilist_test' then raise exception 'test DB only';end if;
 if exists(select from family_private.push_subscriptions where id=s)
 or exists(select from family_private.push_pending where subscription_id=s)
 or exists(select from public.household_members where user_id=a)
 or not exists(select from family_private.deletion_requests where account_id=a)
 then raise exception 'unexpected state after exit';end if;
 -- Manual operator steps, no production delete function.
 update public.household_invitations set revoked_at=now()
 where created_by=a and revoked_at is null and used_at is null and expires_at>now();
 update public.family_list_items set removed_by=null where removed_by=a;
 delete from auth.users where id=a;
 if not found then raise exception 'test account missing';end if;
 if exists(select from family_private.deletion_requests where account_id=a)
 or exists(select from public.household_invitations where created_by=a)
 or not exists(select from public.family_requests where id=r and requested_by is null and decided_by is null)
 or not exists(select from public.family_list_items where request_id=r and removed_by is null)
 then raise exception 'shared data or account cleanup failed';end if;
end$$;
rollback;
\echo 'Family authorization scenarios passed (household isolation, invitations, roles, departure, anonymous access).'

-- Test 049: feedback stays private even from household admins.
begin;
do $$
begin
 if has_function_privilege('anon','public.submit_alpha_feedback(uuid,text,text,text,text,text)','execute')
 or has_table_privilege('authenticated','family_private.alpha_feedback','select,update,insert,delete')
 or has_table_privilege('anon','family_private.alpha_feedback','select,update,insert,delete')
 then raise exception 'unexpected feedback access'; end if;
end $$;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
do $$
declare op uuid:=gen_random_uuid();
begin
 for i in 1..2 loop
   if public.submit_alpha_feedback(op,'048o5','Einkauf','Gut','Mitglied','Testlauf') is not true then raise exception 'submission failed'; end if;
 end loop;
 if public.submit_alpha_feedback(op,'048o5','Einkauf','Gut','Mitglied','Anderer Text') then raise exception 'conflicting retry'; end if;
 begin
   perform public.submit_alpha_feedback(gen_random_uuid(),'048o5','Einkauf','Gut','Admin','  ');
   raise exception 'accepted blank report';
 exception when check_violation then null; end;
 begin
   perform 1 from family_private.alpha_feedback;
   raise exception 'client read possible';
 exception when insufficient_privilege then null; end;
end $$;
set local request.jwt.claims='{"is_anonymous":true}';
do $$
begin
 perform public.submit_alpha_feedback(gen_random_uuid(),'048o5','Einkauf','Gut','Admin','Test');
 raise exception 'anonymous user submitted';
exception when insufficient_privilege then null;
end $$;
reset role;
rollback;

begin;
set local role authenticated;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
do $$
declare answer text;
begin
 foreach answer in array array['Ja','Vielleicht','Nein'] loop
  if public.submit_alpha_feedback(gen_random_uuid(),'048o6','Gesamteindruck',answer,'Offen','Prüflauf') is not true then
    raise exception 'missing overall response';
  end if;
 end loop;
 begin
   perform public.submit_alpha_feedback(gen_random_uuid(),'048o6','Einkauf','Ja','Offen','Prüflauf');
   raise exception 'accepted invalid response for ordinary feedback';
 exception when check_violation then null; end;
end $$;
reset role;
rollback;


-- No real accounts or deliveries. All records from this test roll back.
begin;
do $$begin
 if has_function_privilege('anon','public.account_deletion(text)','execute') or
    has_table_privilege('authenticated','family_private.deletion_requests','select,insert,update,delete')
 then raise exception 'request privileges';end if;
 if (select prosecdef from pg_proc where oid='public.device_notifications(text,text,text,text,boolean)'::regprocedure)
 then raise exception 'privileged public wrapper';end if;
end$$;
set local role authenticated;
set local request.jwt.claims='{}';
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
do $$declare first_request jsonb;begin
 first_request:=public.account_deletion('request');
 if first_request->>'requested_at' is null or public.account_deletion('request')<>first_request then raise exception 'request';end if;
end$$;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000002';
do $$begin
 if public.account_deletion('status')->>'requested_at' is not null or public.account_deletion('cancel')->>'requested_at' is not null then raise exception 'cross account';end if;
end$$;
set local request.jwt.claim.sub='00000000-0000-4000-8000-000000000001';
do $$begin
 if public.account_deletion('status')->>'requested_at' is null then raise exception 'request lost';end if;
 if public.account_deletion('cancel')->>'requested_at' is not null then raise exception 'cancel';end if;
end$$;
set local request.jwt.claims='{"is_anonymous":true}';
do $$begin
 perform public.account_deletion('request');
 raise exception 'anonymous deletion accepted';
exception when insufficient_privilege then null;end$$;
rollback;

-- The CI job streams this file directly to psql. Exercise both callers of the new wrapper.
begin;
update family_private.push_settings set enrollment_enabled=true, enabled=true;
set local role anon;
do $$declare s jsonb;begin
 s:=public.device_notifications('https://fcm.googleapis.com/fcm/send/synthetic','B'||repeat('a',86),repeat('b',22),'system-info',true);
 if s is distinct from '{"updates":false,"notices":true,"family":false}'::jsonb then raise exception 'guest notice';end if;
end$$;
set local role authenticated;
do $$declare s jsonb;begin
 s:=public.device_notifications('https://fcm.googleapis.com/fcm/send/synthetic','B'||repeat('a',86),repeat('b',22),'system-info',false);
 if s is distinct from '{"updates":false,"notices":false,"family":false}'::jsonb then raise exception 'notice cancellation';end if;
end$$;
reset role;
do $$begin
 if exists(select from family_private.app_devices where endpoint='https://fcm.googleapis.com/fcm/send/synthetic') then raise exception 'device remains';end if;
end$$;
rollback;

-- No outbound transport. Test operator-only notification state in isolation.
begin;
do $$declare t uuid;u uuid; a uuid:='00000000-0000-4000-8000-000000000001';b uuid:='00000000-0000-4000-8000-000000000002';
begin
 if has_function_privilege('authenticated','family_private.claim_deletion_notice()','execute') or
    has_function_privilege('anon','family_private.confirm_deletion_notice(uuid)','execute')
 then raise exception 'notice grants';end if;
 if family_private.claim_deletion_notice() is not null then raise exception 'unexpected notice';end if;
 insert into family_private.deletion_requests(account_id) values(a),(b);
 t:=family_private.claim_deletion_notice();
 if t is null or not family_private.deletion_notice_pending(t) or family_private.claim_deletion_notice() is not null then raise exception 'duplicate claim';end if;
 delete from family_private.deletion_requests where account_id in (a,b);
 if family_private.deletion_notice_pending(t) then raise exception 'cancelled';end if;
 insert into family_private.deletion_requests(account_id) values(a);
 t:=family_private.claim_deletion_notice();
 update family_private.deletion_requests set notice_lease_until=now()-interval '1 minute';
 u:=family_private.claim_deletion_notice();
 if u is null or t=u or family_private.confirm_deletion_notice(t) then raise exception 'retry';end if;
 insert into family_private.deletion_requests(account_id) values(b);
 if not family_private.confirm_deletion_notice(u) then raise exception 'ack';end if;
 if (select notice_sent from family_private.deletion_requests where account_id=b) then raise exception 'late arrival';end if;
 t:=family_private.claim_deletion_notice();
 if t is null or not family_private.confirm_deletion_notice(t) then raise exception 'next batch';end if;
 if family_private.claim_deletion_notice() is not null then raise exception 'repeat notice';end if;
end$$;
rollback;
