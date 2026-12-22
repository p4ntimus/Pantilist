-- Keep elevated device operations outside exposed schemas. The client contract,
-- per-device credential checks, registration limits and existing opt-ins stay intact.
create schema pantilist_device;
revoke all on schema pantilist_device from public,anon,authenticated;
grant usage on schema pantilist_device to anon,authenticated;
alter function public.device_notifications(text,text,text,text,boolean) set schema pantilist_device;
revoke all on function pantilist_device.device_notifications(text,text,text,text,boolean) from public,anon,authenticated;
grant execute on function pantilist_device.device_notifications(text,text,text,text,boolean) to anon,authenticated;
create function public.device_notifications(p_endpoint text,p_key text,p_auth text,p_kind text,p_enabled boolean)
returns jsonb language sql security invoker set search_path='' as $$
 select pantilist_device.device_notifications(p_endpoint,p_key,p_auth,p_kind,p_enabled)
$$;
revoke all on function public.device_notifications(text,text,text,text,boolean) from public;
grant execute on function public.device_notifications(text,text,text,text,boolean) to anon,authenticated;

-- Manual deletion workflow. Never accept a target account from the browser.
create table family_private.deletion_requests (
 account_id uuid primary key references auth.users(id) on delete cascade,
 requested_at timestamptz not null default now()
);
alter table family_private.deletion_requests enable row level security;
revoke all on family_private.deletion_requests from public,anon,authenticated;
create policy no_direct_access on family_private.deletion_requests for all to anon,authenticated
 using(false) with check(false);
create function family_private.account_deletion(p_action text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare caller uuid:=family_private.current_user_id(); stamp timestamptz;
begin
 if caller is null or coalesce(auth.jwt()->>'is_anonymous','false')<>'false' then raise insufficient_privilege; end if;
 case p_action
  when 'request' then
   insert into family_private.deletion_requests(account_id) values(caller) on conflict(account_id) do nothing;
  when 'cancel' then
   delete from family_private.deletion_requests where account_id=caller;
  when 'status' then null;
  else raise invalid_parameter_value;
 end case;
 select requested_at into stamp from family_private.deletion_requests where account_id=caller;
 return jsonb_build_object('requested_at',stamp);
end $$;
create function public.account_deletion(p_action text) returns jsonb language sql security invoker set search_path='' as $$
 select family_private.account_deletion(p_action)
$$;
revoke all on function public.account_deletion(text),family_private.account_deletion(text) from public,anon,authenticated;
grant execute on function public.account_deletion(text),family_private.account_deletion(text) to authenticated;
