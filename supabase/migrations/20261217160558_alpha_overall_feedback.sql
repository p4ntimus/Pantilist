-- Keep existing feedback valid, including reports from older clients.
alter table family_private.alpha_feedback
  drop constraint alpha_feedback_outcome_check,
  add constraint alpha_feedback_outcome_check check (
    outcome in ('Gut','Unklar','Fehler','Idee')
    or (topic='Gesamteindruck' and outcome in ('Ja','Vielleicht','Nein'))
  );
