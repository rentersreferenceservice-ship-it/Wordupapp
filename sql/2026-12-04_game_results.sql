-- Games progress: finished games per speller, plus each speller's private
-- family games link. See lib/gameProgress.ts.
create table if not exists game_results (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references students(id) on delete cascade,
  practitioner_id text not null,
  game text not null,
  level int,
  score int,
  total int,
  source text not null default 'session',
  played_at timestamptz not null default now()
);
create index if not exists game_results_student_idx on game_results (student_id, played_at desc);
alter table game_results enable row level security;
alter table students add column if not exists games_token text unique;
