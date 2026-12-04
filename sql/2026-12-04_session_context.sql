-- Session Readiness & Context: circumstances today, quick ratings, and how
-- the speller left. See lib/sessionContext.ts.
alter table sessions add column if not exists session_context jsonb;
