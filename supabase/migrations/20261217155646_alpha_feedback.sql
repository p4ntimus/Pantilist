-- Alpha 049. Only the project team can read submissions. No household or profile link.
create table family_private.alpha_feedback (
    receipt bytea primary key,
    created_at timestamptz not null default now(),
    build text not null check (build ~ '^[0-9]{3}[a-z]?[0-9]{0,3}$'),
    topic text not null check (topic in ('Einstieg','Familie','Artikel','Anfragen','Benachrichtigungen','Einkauf','Darstellung','Gesamteindruck','Sonstiges')),
    outcome text not null check (outcome in ('Gut','Unklar','Fehler','Idee')),
    perspective text not null check (perspective in ('Offen','Admin','Mitglied','Privat')),
    note text not null check (char_length(note) between 1 and 1500 and note ~ '[^[:space:]]')
);
alter table family_private.alpha_feedback enable row level security;
revoke all on family_private.alpha_feedback from public, anon, authenticated;

create function family_private.submit_alpha_feedback(p_operation uuid,p_build text,p_topic text,p_outcome text,p_perspective text,p_note text)
returns boolean language plpgsql security definer set search_path='' as $$
declare
    caller uuid := auth.uid();
    key_hash bytea;
begin
    if caller is null or p_operation is null then raise insufficient_privilege; end if;
    -- One random operation per submission. Retries reuse it, unrelated reports cannot be joined by user.
    key_hash := sha256(uuid_send(caller) || uuid_send(p_operation));
    insert into family_private.alpha_feedback(receipt,build,topic,outcome,perspective,note)
      values(key_hash,p_build,p_topic,p_outcome,p_perspective,btrim(p_note))
      on conflict (receipt) do nothing;
    return found or exists(select 1 from family_private.alpha_feedback
        where receipt=key_hash and build=p_build and topic=p_topic and outcome=p_outcome
          and perspective=p_perspective and note=btrim(p_note));
end;
$$;
create function public.submit_alpha_feedback(p_operation uuid,p_build text,p_topic text,p_outcome text,p_perspective text,p_note text)
returns boolean language sql security invoker set search_path='' as $$
    select family_private.submit_alpha_feedback(p_operation,p_build,p_topic,p_outcome,p_perspective,p_note);
$$;
revoke all on function public.submit_alpha_feedback(uuid,text,text,text,text,text), family_private.submit_alpha_feedback(uuid,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.submit_alpha_feedback(uuid,text,text,text,text,text), family_private.submit_alpha_feedback(uuid,text,text,text,text,text) to authenticated;
