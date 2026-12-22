create or replace function family_private.submit_alpha_feedback(p_operation uuid,p_build text,p_topic text,p_outcome text,p_perspective text,p_note text)
returns boolean language plpgsql security definer set search_path='' as $$
declare
    caller uuid := family_private.current_user_id();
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
