begin;
create schema if not exists freeman_stats;
revoke all on schema freeman_stats from public, anon, authenticated;
create table if not exists freeman_stats.views (
  id smallint primary key check (id = 1),
  total bigint not null default 0 check (total >= 0),
  window_minute timestamptz not null default '-infinity',
  window_count integer not null default 0 check (window_count between 0 and 300)
);
alter table freeman_stats.views enable row level security;
revoke all on freeman_stats.views from public, anon, authenticated;
insert into freeman_stats.views (id) values (1) on conflict (id) do nothing;
commit;
