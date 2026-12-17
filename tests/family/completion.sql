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
do $$
declare h uuid:=(select v::uuid from f3 where k='h'); l uuid:=(select v::uuid from f3 where k='l'); i uuid:=(select v::uuid from f3 where k='i');
begin
 if exists(select from public.family_lists) or exists(select from public.family_list_items) then raise exception 'wish-only read';end if;
 begin perform public.family_article_sources(h,l);raise exception 'wish-only suggestions';exception when insufficient_privilege then null;end;
 begin perform public.family_set_item_completed(h,l,i,true,1);raise exception 'wish-only completed';exception when insufficient_privilege then null;end;
 begin perform public.family_set_permissions(h,auth.uid(),array['read']);raise exception 'self-grant';exception when insufficient_privilege then null;end;
 begin perform public.family_submit_request(h,l,gen_random_uuid(),'x',1,'');raise exception 'list targeted';exception when insufficient_privilege then null;end;
 insert into f3 values('wish',public.family_send_wish(h,gen_random_uuid(),'Kaffee',2,'Packung','Im Angebot')::text);
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
select public.family_set_permissions((select v::uuid from f3 where k='h'),'00000000-0000-4000-8000-000000000002',array['wish','read','check']);
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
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
do $$
declare h uuid:=(select v::uuid from f3 where k='h'); l uuid:=(select v::uuid from f3 where k='l'); w uuid:=(select v::uuid from f3 where k='wish'); i uuid;
begin
 if not exists(select from public.family_requests where id=w and list_id is null and note='Im Angebot') then raise exception 'wish missing';end if;
 i:=public.family_route_wish(h,w,l,'Trinken','#138de5');
 if public.family_route_wish(h,w,l,'Trinken','#138de5') is distinct from i or not exists(select from public.family_list_items where id=i and category='Trinken') then raise exception 'route failed';end if;
 perform public.family_set_permissions(h,'00000000-0000-4000-8000-000000000002',array['read']);
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000002',true);
do $$declare h uuid:=(select v::uuid from f3 where k='h');begin
 begin perform public.family_set_item_completed(h,(select v::uuid from f3 where k='l'),(select v::uuid from f3 where k='i'),true,3);raise exception 'revoked offline write';exception when insufficient_privilege then null;end;
 begin perform public.family_send_wish(h,gen_random_uuid(),'x',1,'','');raise exception 'revoked wish';exception when insufficient_privilege then null;end;
end$$;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
-- Deletion is separate from edit and check, with atomic batch conflict checks.
do $$
declare h uuid:=(select v::uuid from f3 where k='h'); l uuid:=(select v::uuid from f3 where k='l');
 i uuid:=(select v::uuid from f3 where k='i'); j uuid; batch uuid; u uuid:='00000000-0000-4000-8000-000000000002';
begin
 j:=public.family_add_item(h,l,gen_random_uuid(),'Testkaffee',1,'kg');
 if public.family_step_quantity(h,l,i,3,1)<>2 then raise exception 'step failed';end if;
 begin perform public.family_step_quantity(h,l,i,3,-1);raise exception 'stale step';exception when sqlstate 'PT409' then null;end;
 perform public.family_set_item_completed(h,l,i,true,4);
 perform public.family_set_item_completed(h,l,j,true,1);
 perform public.family_set_permissions(h,u,array['read','edit','check']);
 perform set_config('request.jwt.claim.sub',u::text,true);
 begin perform public.family_remove_items(h,l,jsonb_build_array(jsonb_build_object('id',i,'version',5)),false);raise exception 'delete without grant';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
 perform public.family_set_permissions(h,u,array['read','delete']);
 perform set_config('request.jwt.claim.sub',u::text,true);
 begin perform public.family_step_quantity(h,l,i,5,1);raise exception 'delete grants edit';exception when insufficient_privilege then null;end;
 begin perform public.family_remove_items(h,l,jsonb_build_array(jsonb_build_object('id',i,'version',5),jsonb_build_object('id',j,'version',1)),true);
 raise exception 'stale batch';exception when sqlstate 'PT409' then null;end;
 if (select count(*) from public.family_list_items where id in (i,j))<>2 then raise exception 'partial deletion';end if;
 batch:=public.family_remove_items(h,l,jsonb_build_array(jsonb_build_object('id',i,'version',5),jsonb_build_object('id',j,'version',2)),true);
 if exists(select from public.family_list_items where id in (i,j)) then raise exception 'removed visible';end if;
 if jsonb_array_length(public.family_article_sources(h,l)->'history')<>2 then raise exception 'purchase missing';end if;
 begin perform public.family_set_favorite(h,l,'Kaffee',2,'kg','Test','#123456',true);raise exception 'unauthorized favorite';exception when insufficient_privilege then null;end;
 perform public.family_forget_purchase(h,l,i);
 if jsonb_array_length(public.family_article_sources(h,l)->'history')<>1 then raise exception 'forget failed';end if;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
 begin perform public.family_restore_items(h,l,batch);raise exception 'foreign undo';exception when sqlstate 'PT409' then null;end;
 begin perform public.family_set_item_completed(h,l,i,false,6);raise exception 'offline resurrection';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',u::text,true);
 if public.family_restore_items(h,l,batch)<>2 then raise exception 'restore failed';end if;
 if jsonb_array_length(public.family_article_sources(h,l)->'history')<>0 then raise exception 'undo kept history';end if;
 if not exists(select from public.family_list_items where id=i and completed and quantity=2 and version=7) then raise exception 'restore changed values';end if;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000001',true);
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

-- Category order, renaming, fallback, cross-list isolation, history and permissions.
begin;
create temp table t47 as select '00000000-0000-4000-8000-000000000001'::uuid a,'00000000-0000-4000-8000-000000000002'::uuid b;
grant select on t47 to authenticated;
set local role authenticated;
do $$
declare a1 uuid:=(select a from t47); b1 uuid:=(select b from t47); h uuid; l uuid; other uuid; i uuid; tok text; batch uuid; sources jsonb;
begin
 perform set_config('request.jwt.claim.sub',a1::text,true);
 h:=public.family_create_household('Pantilist rollback 047');
 l:=public.family_create_list(h,'Test');other:=public.family_create_list(h,'Other');
 select token into tok from public.family_create_invitation(h);
 perform public.family_set_favorite(h,l,'Reis',2,'kg','Essen','#d9f4d8',true);
 i:=public.family_save_article(h,l,gen_random_uuid(),'Reis',3,'kg','Essen','#d9f4d8','add',null);
 perform public.family_change_category(h,l,0,'add','','Obst','#123456','🍒');
 perform public.family_change_category(h,l,1,'up','Obst','','','');
 perform public.family_change_category(h,l,2,'edit','Essen','Speisen','#113355','🍲');
 if not exists(select from public.family_list_items where id=i and category='Speisen' and category_color='#113355') then raise exception 'rename';end if;
 perform public.family_change_category(h,l,3,'transfer','Speisen','Obst','','');
 if public.family_article_sources(h,l)#>>'{favorites,0,category}' is distinct from 'Obst' then raise exception 'transfer';end if;
 perform public.family_change_category(h,l,4,'delete','Obst','','','');
 if public.family_article_sources(h,l)#>>'{favorites,0,category}' <> 'Sonstiges' then raise exception 'fallback';end if;
 begin perform public.family_change_category(h,l,0,'delete','Obst','','','');raise exception 'stale';exception when sqlstate 'PT409' then null;end;
 perform public.family_set_item_completed(h,l,i,true,4);
 batch:=public.family_remove_items(h,l,jsonb_build_array(jsonb_build_object('id',i,'version',5)),true);
 perform set_config('request.jwt.claim.sub',b1::text,true);
 perform public.family_accept_invitation(tok);
 begin perform public.family_article_sources(h,l);raise exception 'wish-only leak';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',a1::text,true);
 perform public.family_set_permissions(h,b1,array['read','wish']);
 perform set_config('request.jwt.claim.sub',b1::text,true);
 begin perform public.family_change_category(h,l,4,'delete','Obst','','','');raise exception 'member';exception when insufficient_privilege then null;end;
 sources:=public.family_article_sources(h,l);
 if sources#>>'{favorites,0,name}' is distinct from 'Reis' or (sources#>>'{history,0,quantity}')::numeric is distinct from 3 then raise exception 'shared missing';end if;
 if public.family_article_sources(h,other)<>'{"favorites":[],"history":[]}'::jsonb then raise exception 'wrong list';end if;
 begin perform public.family_set_favorite(h,l,'Reis',2,'kg','Sonstiges','#efb925',false);raise exception 'read-only write';exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub',a1::text,true);
 perform public.family_restore_items(h,l,batch);
 if jsonb_array_length(public.family_article_sources(h,l)->'history')<>0 then raise exception 'undo failed';end if;
 perform public.family_set_favorite(h,l,'Reis',2,'kg','Sonstiges','#efb925',false);
 if jsonb_array_length(public.family_article_sources(h,l)->'favorites')<>0 then raise exception 'favorite remains';end if;
end$$;
reset role;
rollback;
-- Duplicate handling for new items, list requests and unassigned wishes.
begin;
create temp table t47 as select '00000000-0000-4000-8000-000000000001'::uuid a,'00000000-0000-4000-8000-000000000002'::uuid b;
grant select on t47 to authenticated;
set local role authenticated;
do $$
declare a1 uuid:=(select a from t47); b1 uuid:=(select b from t47); h uuid; l uuid; other uuid; i uuid; tok text; batch uuid; m jsonb; op uuid:=gen_random_uuid(); w uuid:=gen_random_uuid(); r uuid:=gen_random_uuid();
begin
 perform set_config('request.jwt.claim.sub',a1::text,true);
 h:=public.family_create_household('Pantilist rollback 047');
 l:=public.family_create_list(h,'Test');other:=public.family_create_list(h,'Other');
 select token into tok from public.family_create_invitation(h);
 i:=public.family_save_article(h,l,gen_random_uuid(),'Milch',2,'l','Trinken','#dceefc','add',null);
 m:=public.family_place_article(h,l,op,'add','milch',0.5,'l','Trinken','#dceefc','check',null,null);
 if m->>'status' is distinct from 'duplicate' or (m->>'total')::numeric<>2.5 or exists(select from public.family_requests where id=op) then raise exception 'preflight %',m;end if;
 begin perform public.family_place_article(h,l,op,'add','milch',0.5,'l','Trinken','#dceefc','merge',i,2);raise exception 'stale';exception when sqlstate 'PT409' then null;end;
 perform public.family_place_article(h,l,op,'add','milch',0.5,'l','Trinken','#dceefc','merge',i,1);
 perform public.family_place_article(h,l,op,'add','milch',0.5,'l','Trinken','#dceefc','merge',i,1);
 if (select count(*) from public.family_list_items where list_id=l)<>1 or not exists(select from public.family_list_items where id=i and quantity=2.5 and version=2) then raise exception 'repeat failed';end if;
 perform set_config('request.jwt.claim.sub',b1::text,true);
 perform public.family_accept_invitation(tok);
 perform public.family_send_wish(h,w,'Milch',1,'l','');
 perform set_config('request.jwt.claim.sub',a1::text,true);
 perform public.family_set_permissions(h,b1,array['read','wish','add']);
 perform set_config('request.jwt.claim.sub',b1::text,true);
 begin perform public.family_place_article(h,l,gen_random_uuid(),'add','Milch',1,'l','Trinken','#dceefc','merge',i,2);raise exception 'no edit';exception when insufficient_privilege then null;end;
 perform public.family_save_article(h,l,r,'Milch',1,'l','Trinken','#dceefc','request',null);
 perform set_config('request.jwt.claim.sub',a1::text,true);
 m:=public.family_place_article(h,l,w,'route',null,null,null,'Trinken','#dceefc','check',null,null);
 if m->>'status' is distinct from 'duplicate' or not exists(select from public.family_requests where id=w and status='open' and list_id is null) then raise exception 'wish changed';end if;
 perform public.family_place_article(h,l,w,'route',null,null,null,'Trinken','#dceefc','merge',i,2);
 perform public.family_place_article(h,l,w,'route',null,null,null,'Trinken','#dceefc','merge',i,2);
 m:=public.family_place_article(h,l,r,'approve',null,null,null,null,null,'check',null,null);
 if (m->>'total')::numeric is distinct from 4.5 then raise exception 'wrong approval %',m;end if;
 perform public.family_place_article(h,l,r,'approve',null,null,null,null,null,'separate',null,null);
 if (select count(*) from public.family_list_items where list_id=l)<>2 then raise exception 'separate failed';end if;
 if public.family_place_article(h,l,gen_random_uuid(),'add','Milch',1,'ml','Trinken','#dceefc','check',null,null)->>'status'<>'saved' then raise exception 'unit';end if;
 if public.family_place_article(h,l,gen_random_uuid(),'add','Milch',1,'l','Essen','#d9f4d8','check',null,null)->>'status'<>'saved' then raise exception 'category';end if;
 if public.family_place_article(h,other,gen_random_uuid(),'add','Milch',1,'l','Trinken','#dceefc','check',null,null)->>'status'<>'saved' then raise exception 'other';end if;
 perform public.family_set_item_completed(h,l,i,true,3);
 m:=public.family_place_article(h,l,gen_random_uuid(),'add','Milch',1,'l','Trinken','#dceefc','check',null,null);
 if (m->>'quantity')::numeric is distinct from 1 then raise exception 'completed';end if;
end$$;
reset role;
select 'ok' as result;
rollback;
-- Header counts include unassigned wishes but never deferred requests.
begin;
create temp table t47 as select '00000000-0000-4000-8000-000000000001'::uuid a,'00000000-0000-4000-8000-000000000002'::uuid b;
grant select on t47 to authenticated;
set local role authenticated;
do $$
declare a1 uuid:=(select a from t47); b1 uuid:=(select b from t47); h uuid; l uuid; other uuid; i uuid; tok text; batch uuid; m jsonb; op uuid:=gen_random_uuid(); w uuid:=gen_random_uuid(); r uuid:=gen_random_uuid();
begin
 perform set_config('request.jwt.claim.sub',a1::text,true);
 h:=public.family_create_household('Pantilist rollback 047');
 l:=public.family_create_list(h,'Test');other:=public.family_create_list(h,'Other');
 select token into tok from public.family_create_invitation(h);
 perform set_config('request.jwt.claim.sub',b1::text,true);
 perform public.family_accept_invitation(tok);
 perform public.family_send_wish(h,w,'Milch',1,'l','');
 if exists(select from public.family_inbox_counts()) then raise exception 'wish only';end if;
 perform set_config('request.jwt.claim.sub',a1::text,true);
 perform public.family_submit_request(h,l,r,'Salz',1,'kg');
 if (select open_count from public.family_inbox_counts() where household_id=h) is distinct from 2::bigint then raise exception 'missing count';end if;
 perform public.family_decide_request(h,r,'deferred');
 perform public.family_set_permissions(h,b1,array['read','decide','wish']);
 perform set_config('request.jwt.claim.sub',b1::text,true);
 if (select open_count from public.family_inbox_counts() where household_id=h) is distinct from 1::bigint then raise exception 'deferred counted';end if;
 perform public.family_decide_request(h,w,'rejected');
 if (select open_count from public.family_inbox_counts() where household_id=h) is distinct from 0::bigint then raise exception 'wrong zero';end if;
 perform set_config('request.jwt.claim.sub',a1::text,true);
 perform public.family_set_permissions(h,b1,array['read','wish']);
 perform set_config('request.jwt.claim.sub',b1::text,true);
 if exists(select from public.family_inbox_counts()) then raise exception 'revoked';end if;
end$$;
reset role;
select 'ok' as result;
rollback;
\echo 'Family 03 item completion, replay, version conflicts and permission scenarios passed.'
