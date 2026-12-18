-- Phase 4.2: fast queue drain without increasing the full health-check frequency.
create or replace function freeman_system.pump_push()
returns void language plpgsql set search_path=pg_catalog as $$
begin
 if not freeman_system.push_allowed() then return;end if;
 if exists(select 1 from freeman_system.push_outbox
     where (state='queued' and next_at<=clock_timestamp() and attempts<2)
        or (state in ('leased','sending') and lease_until<=clock_timestamp()))
 or exists(select 1 from freeman_system.events e cross join freeman_system.control c
     where c.singleton and e.kind in ('incident','recovery','warning')
     and e.created_at>=greatest(c.push_enabled_since,clock_timestamp()-interval '30 minutes')
     and not exists(select 1 from freeman_system.push_outbox o where o.event_id=e.id))
 then perform freeman_system.dispatch_push(); end if;
end; $$;
revoke all on function freeman_system.pump_push() from public,anon,authenticated,service_role;
-- Named job upserts instead of duplicating the job or changing the existing five-minute monitor.
select cron.schedule('freeman-system-push-fast','30 seconds','select freeman_system.pump_push()');

create or replace function freeman_system.check_integrity()
returns void language plpgsql set search_path=pg_catalog as $$
declare access_ok boolean; schedule_ok boolean;
begin
 select not exists(
  select 1 from pg_roles r where r.rolname in ('anon','authenticated','service_role')
    and (has_schema_privilege(r.rolname,'freeman_system','USAGE,CREATE')
      or exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
        where n.nspname='freeman_system' and c.relkind='r'
        and has_table_privilege(r.rolname,c.oid,'SELECT,INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER'))
      or exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
        where n.nspname='freeman_system' and has_function_privilege(r.rolname,p.oid,'EXECUTE'))))
 and not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace
  where n.nspname='freeman_system' and c.relkind='r' and not c.relrowsecurity)
 and (select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='freeman_system' and c.relkind='r' and c.relname in
 ('control','events','check_state','samples','pending','auth_failures','recovery_attempts','governance_denials','governance_warnings','push_outbox'))=10
 and not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='freeman_system' and p.prosecdef)
 into access_ok;
 select exists(select 1 from cron.job where jobname='freeman-system-monitor' and active and schedule='*/5 * * * *'
 and command='select freeman_system.tick()' and username='postgres' and database=current_database())
 and exists(select 1 from cron.job where jobname='freeman-system-push-fast' and active and schedule='30 seconds'
 and command='select freeman_system.pump_push()' and username='postgres' and database=current_database()) into schedule_ok;
 perform freeman_system.record_check('system-access',access_ok,case when access_ok then 'Изоляция БД, RLS и права выполнения в норме' else 'Изоляция системных таблиц или функций нарушена; требуется проверка владельцем' end);
 perform freeman_system.record_check('system-schedule',schedule_ok,case when schedule_ok then 'Расписание мониторинга и быстрой доставки соответствует настройке' else 'Расписание мониторинга изменено или отключено' end);
end; $$;


