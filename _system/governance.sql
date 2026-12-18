-- Phase 3: owner-only governance diagnostics and non-punitive warnings.
alter table freeman_system.control add column governance_warning_enabled boolean not null default true,
 add column governance_enabled_since timestamptz not null default clock_timestamp();
create table freeman_system.governance_denials (
 id bigint generated always as identity primary key,
 actor_id uuid not null,
 target_id uuid,
 rule text not null check(rule in ('self_delegation','protected_peer','owner_ceiling','system_write')),
 created_at timestamptz not null default clock_timestamp()
);
create index freeman_system_denials_actor_time on freeman_system.governance_denials(actor_id,rule,created_at desc);
create index freeman_system_denials_time on freeman_system.governance_denials(created_at desc);
create table freeman_system.governance_warnings (
 id bigint generated always as identity primary key,
 account_id uuid not null,
 rule text not null check(rule in ('self_delegation','protected_peer','owner_ceiling','system_write')),
 created_at timestamptz not null default clock_timestamp(),
 read_at timestamptz
);
create index freeman_system_governance_warnings_account on freeman_system.governance_warnings(account_id,rule,created_at desc);
alter table freeman_system.governance_denials enable row level security;
alter table freeman_system.governance_warnings enable row level security;
revoke all on freeman_system.governance_denials,freeman_system.governance_warnings from public,anon,authenticated,service_role;
revoke all on sequence freeman_system.governance_denials_id_seq,freeman_system.governance_warnings_id_seq from public,anon,authenticated,service_role;

create function freeman_system.governance_should_warn(enabled boolean,denials int,prior_warning boolean)
returns boolean language sql immutable set search_path=pg_catalog as $$
 select coalesce(enabled and denials>=3 and not prior_warning,false);
$$;
-- Caller authenticates the staff session and confirms the specific denial; still ensure
-- the actor is a current non-owner staff member. Never use a client-reported violation.
create function freeman_system.record_governance_denial(p_actor uuid,p_rule text,p_target uuid)
returns void language plpgsql set search_path=pg_catalog as $$
declare t timestamptz:=clock_timestamp(); enabled boolean; since timestamptz; n int; recent boolean; caption text;
begin
 if p_actor is null or p_rule is null or p_rule not in ('self_delegation','protected_peer','owner_ceiling','system_write') then return; end if;
 if not exists(select 1 from freeman_comments.team_accounts a where a.id=p_actor and a.role<>'blocked' and a.login not in ('mrfreeman','owner','admin','administrator') and freeman_comments.public_author_level(a.role,a.permissions) in ('3','4')) then return; end if;
 perform pg_advisory_xact_lock(hashtextextended('freeman-governance:'||p_actor::text,0));
 insert into freeman_system.governance_denials(actor_id,target_id,rule,created_at) values(p_actor,p_target,p_rule,t);
 select governance_warning_enabled,governance_enabled_since into enabled,since from freeman_system.control where singleton;
 select count(*)::int into n from freeman_system.governance_denials where actor_id=p_actor and rule=p_rule and created_at>=greatest(t-interval '30 minutes',since);
 select exists(select 1 from freeman_system.governance_warnings where account_id=p_actor and rule=p_rule and created_at>t-interval '24 hours') into recent;
 if freeman_system.governance_should_warn(enabled,n,recent) then
  caption:=case p_rule when 'self_delegation' then 'попытки повысить собственные права' when 'protected_peer' then 'попытки изменить защищённого администратора' when 'owner_ceiling' then 'превышение разрешённого владельцем уровня' else 'попытки изменить настройки системного администратора' end;
  insert into freeman_system.governance_warnings(account_id,rule,created_at) values(p_actor,p_rule,t);
  insert into freeman_system.events(kind,name,label) values('warning','governance','Система: выдано предупреждение за повторные отклонённые сервером действия — '||caption||'. Права не изменены.');
 end if;
exception when others then
 -- Failure to write diagnostics cannot turn a deny into an allow or change account rights.
 return;
end; $$;

create function freeman_system.check_integrity()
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
 ('control','events','check_state','samples','pending','auth_failures','recovery_attempts','governance_denials','governance_warnings'))=9
 and not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='freeman_system' and p.prosecdef)
 into access_ok;
 select exists(select 1 from cron.job where jobname='freeman-system-monitor' and active and schedule='*/5 * * * *'
 and command='select freeman_system.tick()' and username='postgres' and database=current_database()) into schedule_ok;
 perform freeman_system.record_check('system-access',access_ok,case when access_ok then 'Изоляция БД, RLS и права выполнения в норме' else 'Изоляция системных таблиц или функций нарушена; требуется проверка владельцем' end);
 perform freeman_system.record_check('system-schedule',schedule_ok,case when schedule_ok then 'Расписание и команда мониторинга соответствуют настройке' else 'Расписание мониторинга изменено или отключено' end);
end; $$;

create or replace function freeman_system.record_check(p_name text,p_ok boolean,p_detail text)
returns void language plpgsql set search_path=pg_catalog as $$
declare old freeman_system.check_state%rowtype; fails int; opened boolean; caption text;
begin
  select * into old from freeman_system.check_state where name=p_name for update;
  fails:=case when p_ok then 0 else coalesce(old.consecutive_failures,0)+1 end;
  opened:=not p_ok and (coalesce(old.incident,false) or fails>=2);
  caption:=case p_name when 'website' then 'Сайт GitHub Pages' when 'backend' then 'Основной API' when 'backup-api' then 'Резервный API' when 'owner-protection' then 'Защита владельца' when 'system-access' then 'Защита системных данных' when 'system-schedule' then 'Расписание мониторинга' when 'backup-copy' then 'Наличие и структура резервной копии' when 'database' then 'База данных' when 'freeman-content-backup' then 'Резервное копирование' when 'freeman-discussion-restore' then 'Восстановление обсуждений' when 'freeman-network-prune' then 'Очистка сетевых ограничений' when 'freeman-publish-diary' then 'Публикация дневника' when 'freeman-team-expiry' then 'Истечение сеансов' when 'freeman-team-reset-expiry' then 'Истечение кодов сброса' else p_name end;
  insert into freeman_system.samples(name,healthy,detail) values(p_name,p_ok,p_detail);
  insert into freeman_system.check_state(name,last_checked,healthy,detail,consecutive_failures,incident)
    values(p_name,clock_timestamp(),p_ok,p_detail,fails,opened)
    on conflict(name) do update set last_checked=excluded.last_checked,healthy=excluded.healthy,detail=excluded.detail,consecutive_failures=excluded.consecutive_failures,incident=excluded.incident;
  if opened and not coalesce(old.incident,false) then
    insert into freeman_system.events(kind,name,label) values('incident',p_name,'Система: сбой — '||caption||'. '||p_detail);
  elsif p_ok and coalesce(old.incident,false) then
    insert into freeman_system.events(kind,name,label) values('recovery',p_name,'Система: восстановлено — '||caption);
  end if;
end; $$;



create or replace function freeman_system.tick()
returns boolean language plpgsql set search_path=pg_catalog as $$
declare t timestamptz:=clock_timestamp(); last_t timestamptz; cursor_id bigint; x record; job record; pending_item record; req bigint; ok boolean; note text;
begin
  if not pg_try_advisory_xact_lock(hashtextextended('freeman-system-tick',0)) then return false; end if;
  select last_tick,last_warning_id into last_t,cursor_id from freeman_system.control where singleton for update;
  if last_t is not null and last_t>t-interval '60 seconds' then return false; end if;
  update freeman_system.control set last_tick=t where singleton;
  perform freeman_system.record_check('database',true,'Запрос к базе выполнен');
  begin
    perform freeman_system.check_integrity();
  exception when others then
    perform freeman_system.record_check('system-access',false,'Проверка защиты не завершилась');
    perform freeman_system.record_check('system-schedule',false,'Проверка расписания не завершилась');
  end;
  perform freeman_system.record_check('owner-protection',exists(
    select 1 from pg_trigger trg join pg_class c on c.oid=trg.tgrelid join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='freeman_modlog' and c.relname='command_errors'
      and trg.tgname='warn_on_owner_protection' and trg.tgenabled in ('O','A')
    ) and exists(select 1 from freeman_modlog.owner_protection_warning_rule where singleton),'Проверка наличия серверного механизма');
  -- A missing/disabled job or overdue last successful run is an incident candidate.
  for x in select * from (values
    ('freeman-content-backup',interval '26 hours'),
    ('freeman-discussion-restore',interval '5 minutes'),
    ('freeman-network-prune',interval '35 minutes'),
    ('freeman-publish-diary',interval '5 minutes'),
    ('freeman-team-expiry',interval '35 minutes'),
    ('freeman-team-reset-expiry',interval '35 minutes')
  ) as checks(name,max_age) loop
    select j.active, (select max(coalesce(r.end_time,r.start_time)) from cron.job_run_details r where r.jobid=j.jobid and r.status='succeeded' and r.start_time>t-x.max_age) as last_success,
      (select r.status from cron.job_run_details r where r.jobid=j.jobid and r.status in ('succeeded','failed') order by r.runid desc limit 1) as latest_status
      , (select left(r.return_message,500) from cron.job_run_details r where r.jobid=j.jobid and r.status='failed' order by r.runid desc limit 1) as error_message
    into job from cron.job j where j.jobname=x.name;
    ok:=coalesce(job.active and job.last_success is not null and job.latest_status='succeeded',false);
    note:=case when not coalesce(job.active,false) then 'Задача отключена или отсутствует' when job.latest_status='failed' then case
      when job.error_message ilike '%deadlock%' or job.error_message ilike '%lock timeout%' then 'Фоновая задача: конфликт блокировок'
      when job.error_message ilike '%timeout%' or job.error_message ilike '%timed out%' then 'Фоновая задача: превышено время выполнения'
      when job.error_message ilike '%permission denied%' then 'Фоновая задача: недостаточно разрешений'
      when job.error_message ilike '%does not exist%' then 'Фоновая задача: отсутствует зависимость'
      when job.error_message ilike '%connection%' then 'Фоновая задача: проблема подключения'
      else 'Последний запуск завершился ошибкой; точная причина требует проверки владельцем' end when job.last_success is null then 'Давно не было успешного запуска' else 'Последний запуск успешен' end;
    perform freeman_system.record_check(x.name,ok,note);
  end loop;
  begin
    perform freeman_system.check_backup_copy(t);
  exception when others then
    perform freeman_system.record_check('backup-copy',false,'Проверка копии не завершилась; требуется диагностика');
  end;
  -- Network requests are asynchronous; collect completed responses on a subsequent tick.
  for pending_item in select p.name,p.request_id,p.queued_at,r.id as response_id,r.status_code,r.timed_out,r.error_msg,r.content
    from freeman_system.pending p left join net._http_response r on r.id=p.request_id
    where r.id is not null or p.queued_at<t-interval '2 minutes' loop
    ok:=coalesce(pending_item.status_code=200 and not coalesce(pending_item.timed_out,false) and pending_item.error_msg is null
      and case when pending_item.name='website' then pending_item.content ~ '"build"[[:space:]]*:[[:space:]]*[1-9][0-9]{8,14}'
          else pending_item.content ~ '"publicKey"[[:space:]]*:[[:space:]]*"B[A-Za-z0-9_-]{86}"' end,false);
    note:=freeman_system.network_diagnosis(pending_item.status_code,coalesce(pending_item.timed_out,false),pending_item.response_id is null,ok);
    perform freeman_system.record_check(pending_item.name,ok,note);
    delete from freeman_system.pending where name=pending_item.name;
  end loop;
  for x in select * from (values
   ('website','https://posedko863.github.io/mr-freeman-site/version.json','{"Cache-Control":"no-cache"}'::jsonb),
   ('backend','https://verbdiztsyltevzshobd.supabase.co/functions/v1/diary-comments?action=push-key','{"Origin":"https://posedko863.github.io","apikey":"sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb"}'::jsonb),
   ('backup-api','https://verbdiztsyltevzshobd.functions.supabase.co/diary-comments?action=push-key','{"Origin":"https://posedko863.github.io","apikey":"sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb"}'::jsonb)
  ) as checks(name,url,headers) loop
    if not exists(select 1 from freeman_system.pending where name=x.name) then
      begin
        req:=net.http_get(url:=x.url,headers:=x.headers,timeout_milliseconds:=8000);
        insert into freeman_system.pending(name,request_id) values(x.name,req);
      exception when others then
        perform freeman_system.record_check(x.name,false,'Не удалось запустить сетевую проверку');
      end;
    end if;
  end loop;
  -- Only new real warnings, no synthetic penalties or replay of old warnings.
  insert into freeman_system.events(kind,name,label,source_id)
    select 'warning','owner-protection','Система: администратору выдано предупреждение за попытки отменить решение владельца',w.id
    from freeman_modlog.owner_protection_warnings w where w.id>cursor_id on conflict(source_id) do nothing;
  update freeman_system.control set last_warning_id=greatest(cursor_id,coalesce((select max(id) from freeman_modlog.owner_protection_warnings),0)) where singleton;
  -- Bounded technical history; existing moderation journal and accounts are untouched.
  delete from freeman_system.samples where checked_at<t-interval '30 days';
  delete from freeman_system.auth_failures where last_seen<t-interval '14 days';
  delete from freeman_system.recovery_attempts where attempted_at<t-interval '90 days';
  delete from freeman_system.governance_denials where created_at<t-interval '90 days';
  delete from freeman_system.governance_warnings where created_at<t-interval '90 days' and read_at is not null;
  delete from freeman_system.events where created_at<t-interval '90 days' and read_at is not null;
  return true;
end; $$;


revoke all on all functions in schema freeman_system from public,anon,authenticated,service_role;
