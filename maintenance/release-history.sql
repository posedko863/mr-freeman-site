-- Observed GitHub Pages builds; private, append-only to client roles.
create table freeman_system.release_history (
 build bigint primary key check (build between 100000000 and 999999999999999),
 first_seen timestamptz not null default clock_timestamp()
);
alter table freeman_system.release_history enable row level security;
revoke all on freeman_system.release_history from public, anon, authenticated, service_role;

-- Read the exact website response already received by the monitor.
create function freeman_system.capture_release() returns trigger
language plpgsql set search_path = pg_catalog as $$
declare observed text;
begin
 if new.name <> 'website' or not new.healthy then return new; end if;
 select substring(r.content from '"build"[[:space:]]*:[[:space:]]*([1-9][0-9]{8,14})')
 into observed
 from freeman_system.pending p join net._http_response r on r.id=p.request_id
 where p.name='website' and r.status_code=200 and not coalesce(r.timed_out,false) and r.error_msg is null;
 if observed is not null then
  insert into freeman_system.release_history(build) values(observed::bigint)
  on conflict (build) do nothing;
 end if;
 return new;
exception when others then
 raise warning 'Release capture failed (SQLSTATE %)', SQLSTATE;
 return new;
end; $$;
revoke all on function freeman_system.capture_release() from public,anon,authenticated,service_role;
create trigger capture_release_after_sample after insert on freeman_system.samples
for each row when (new.name='website' and new.healthy) execute function freeman_system.capture_release();

-- Seed only a verified response, if still present.
insert into freeman_system.release_history(build)
select substring(r.content from '"build"[[:space:]]*:[[:space:]]*([1-9][0-9]{8,14})')::bigint
from freeman_system.pending p join net._http_response r on r.id=p.request_id
where p.name='website' and r.status_code=200 and not coalesce(r.timed_out,false) and r.error_msg is null
and r.content ~ '"build"[[:space:]]*:[[:space:]]*[1-9][0-9]{8,14}'
on conflict (build) do nothing;
