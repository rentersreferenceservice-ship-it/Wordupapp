-- Anonymous site activity for the Traffic page (no names or emails).
create table if not exists site_events (
  id bigserial primary key,
  created_at timestamptz not null default now(),
  day date not null,
  event text not null,
  visitor text,
  path text,
  detail text,
  referrer text
);
create index if not exists site_events_day on site_events (day);
alter table site_events enable row level security;
