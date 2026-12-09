-- Pantilist-Dev only. Run as postgres. This script never enables delivery.
create extension if not exists pg_cron;
create schema if not exists pantilist_http;
revoke all on schema pantilist_http from public, anon, authenticated, service_role;
create extension if not exists http with schema pantilist_http;
revoke execute on all functions in schema pantilist_http from public, anon, authenticated, service_role;

create or replace function family_private.dispatch_due_push()
returns text
language plpgsql
security invoker
set search_path = ''
as $function$
declare
    dispatch_token text;
    response_status integer;
begin
    if not exists (select 1 from family_private.push_settings where singleton and enabled) then
        return 'disabled';
    end if;
    if not exists (
        select 1 from family_private.push_pending p
        join family_private.push_subscriptions s on s.id = p.subscription_id
        where (p.lease_until is null or p.lease_until <= now())
          and (p.created_at < now() - interval '1 hour' or p.attempts >= 3
               or (p.next_attempt_at <= now() and s.next_send_at <= now()))
    ) then
        return 'idle';
    end if;

    select decrypted_secret into dispatch_token from vault.decrypted_secrets
    where name = 'PANTILIST_DISPATCH_TOKEN';
    if dispatch_token is null or length(dispatch_token) not between 43 and 256 then
        raise exception 'Pantilist dispatch configuration unavailable';
    end if;
    begin
        select r.status into response_status from pantilist_http.http((
            'POST',
            'https://qnmehyuqbiaeyayyplcp.supabase.co/functions/v1/family-push-dispatch',
            array[
                pantilist_http.http_header('apikey', 'sb_publishable_12-sA_XuH7kOD8Id5LUozA_q0AYZRtA'),
                pantilist_http.http_header('x-pantilist-dispatch', dispatch_token)
            ],
            'application/json',
            '{}'
        )::pantilist_http.http_request) as r;
    exception when others then
        raise exception 'Pantilist dispatch request failed';
    end;
    if response_status is distinct from 200 then
        raise exception 'Pantilist dispatch HTTP %', response_status;
    end if;
    return 'processed';
end;
$function$;
revoke all on function family_private.dispatch_due_push() from public, anon, authenticated, service_role;

-- Keep the named job paused until the separate Vault setup and smoke test are complete.
do $setup$
declare
    job_id bigint;
begin
    if exists (select from family_private.push_settings where enabled) then
        raise exception 'Disable dispatch before installing the scheduler';
    end if;
    job_id := cron.schedule('pantilist-dev-push', '* * * * *',
        'select family_private.dispatch_due_push()');
    perform cron.alter_job(job_id, active := false);
end;
$setup$;