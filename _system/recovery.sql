-- Phase 2: diagnostic categories and non-destructive recovery of a missing daily snapshot.
-- Apply once after install.sql. Keep the existing cron schedule unchanged.
alter table freeman_system.control add column recovery_enabled boolean not null default true;
create table freeman_system.recovery_attempts (
  id bigint generated always as identity primary key,
  backup_day date not null,
  attempted_at timestamptz not null default clock_timestamp(),
  outcome text not null check(outcome in ('created','already_exists','failed')),
  detail text not null
);
create index freeman_system_recovery_day on freeman_system.recovery_attempts(backup_day,attempted_at desc);
alter table freeman_system.recovery_attempts enable row level security;
revoke all on freeman_system.recovery_attempts from public,anon,authenticated,service_role;
revoke all on sequence freeman_system.recovery_attempts_id_seq from public,anon,authenticated,service_role;

-- A pure decision gate. Never re-create past dates using current data, overwrite a copy,
-- resume an intentionally disabled job, or retry an unverified/changed job.
create function freeman_system.backup_retry_allowed(
 t timestamptz, expected date, enabled boolean, present boolean, configured boolean,
 running boolean, prior_failures integer, attempts integer, last_attempt timestamptz
) returns boolean language sql stable set search_path=pg_catalog as $$
 select coalesce(enabled and not present and configured and not running
   and expected=(t at time zone 'UTC')::date and (t at time zone 'UTC')::time>=time '18:15'
   and prior_failures>=1 and attempts<2
   and (last_attempt is null or last_attempt<=t-interval '30 minutes'),false);
$$;

create function freeman_system.network_diagnosis(code integer,timed_out boolean,missing boolean,valid boolean)
returns text language sql immutable set search_path=pg_catalog as $$
 select case when valid then 'HTTP 200 · корректный ответ'
 when missing then 'Сетевая проверка не вернула результат'
 when timed_out then 'Истекло время ожидания ответа'
 when code is null then 'Ошибка сетевого соединения (DNS, TLS или транспорт)'
 when code in (401,403) then 'HTTP '||code::text||' · ответ отклонён (доступ или конфигурация)'
 when code=404 then 'HTTP 404 · маршрут недоступен'
 when code=429 then 'HTTP 429 · ограничение частоты запросов'
 when code>=500 then 'HTTP '||code::text||' · ошибка сервера или шлюза'
 when code=200 then 'HTTP 200 · формат ответа не соответствует ожидаемому'
 else 'HTTP '||code::text||' · неожиданный статус' end;
$$;

-- Only this internal function writes a missing current-day backup.
-- It deliberately avoids the existing routine's UPSERT and retention deletion.
create function freeman_system.check_backup_copy(t timestamptz)
returns void language plpgsql set search_path=pg_catalog as $$
declare expected date; today date:=(t at time zone 'UTC')::date;
 present boolean; good boolean; enabled boolean; configured boolean; running boolean;
 failures integer; attempts integer; last_attempt timestamptz; rows_written integer;
 note text; code text;
begin
 expected:=today-case when (t at time zone 'UTC')::time<time '18:15' then 1 else 0 end;
 select exists(select 1 from freeman_comments.site_backups where backup_day=expected),
  exists(select 1 from freeman_comments.site_backups where backup_day=expected
   and snapshot->>'format'='mr-freeman-content-backup-v1'
   and jsonb_typeof(snapshot->'content')='object'
   and jsonb_typeof(snapshot->'entries')='array'
   and jsonb_typeof(snapshot->'comments')='array'
   and jsonb_typeof(snapshot->'diary_schedule')='array') into present,good;
 if good then
  perform freeman_system.record_check('backup-copy',true,'Ежедневная копия найдена; структура проверена (UTC '||expected::text||')');
  return;
 end if;
 select recovery_enabled into enabled from freeman_system.control where singleton;
 select exists(select 1 from cron.job where jobname='freeman-content-backup' and active
   and schedule='0 18 * * *' and command='select freeman_comments.back_up_site()'
   and username='postgres' and database=current_database()) into configured;
 select exists(select 1 from cron.job j join cron.job_run_details r on r.jobid=j.jobid
   where j.jobname='freeman-content-backup' and r.status in ('starting','connecting','sending','running')
     and r.start_time>t-interval '2 hours') into running;
 select coalesce((select consecutive_failures from freeman_system.check_state where name='backup-copy' and not healthy and detail like '%(UTC '||expected::text||')'),0) into failures;
 select count(*)::int,max(attempted_at) into attempts,last_attempt from freeman_system.recovery_attempts where backup_day=expected;
 if freeman_system.backup_retry_allowed(t,expected,enabled,present,configured,running,failures,attempts,last_attempt) then
  begin
   insert into freeman_comments.site_backups(backup_day,created_at,snapshot)
   select expected,clock_timestamp(),jsonb_build_object(
     'format','mr-freeman-content-backup-v1','site','https://posedko863.github.io/mr-freeman-site/',
     'created_at',clock_timestamp(),
     'content',jsonb_build_object('published',s.published,'draft',s.draft,'previous',s.previous,'version',s.version,'revision',s.revision,'published_at',s.published_at),
     'entries',coalesce((select jsonb_agg(entry order by entry) from freeman_comments.entries),'[]'::jsonb),
     'comments',coalesce((select jsonb_agg(jsonb_build_object('id',id::text,'entry',entry,'nickname',nickname,'body',body,'approved',approved,'created_at',created_at) order by id) from freeman_comments.comments),'[]'::jsonb),
     'diary_schedule',coalesce((select jsonb_agg(jsonb_build_object('entry',entry,'publish_at',publish_at,'item',item,'status',status,'changed_at',changed_at) order by publish_at,entry) from freeman_comments.diary_schedule),'[]'::jsonb))
   from freeman_comments.site_content s where slot='live'
   on conflict(backup_day) do nothing;
   get diagnostics rows_written=row_count;
   if rows_written=0 and not exists(select 1 from freeman_comments.site_backups where backup_day=expected) then
    raise exception using errcode='P0002',message='Site content missing';
   end if;
   insert into freeman_system.recovery_attempts(backup_day,outcome,detail)
   values(expected,case when rows_written=1 then 'created' else 'already_exists' end,
    case when rows_written=1 then 'Создана отсутствовавшая копия; существующие копии не изменены' else 'Копия уже создана параллельным процессом; не перезаписана' end);
   if rows_written=1 then
    insert into freeman_system.events(kind,name,label) values('recovery','backup-copy','Система безопасно восстановила пропущенную резервную копию (UTC '||expected::text||')');
   end if;
  exception when others then
   get stacked diagnostics code=returned_sqlstate;
   insert into freeman_system.recovery_attempts(backup_day,outcome,detail) values(expected,'failed','Попытка не удалась · SQLSTATE '||code);
   insert into freeman_system.events(kind,name,label) values('incident','backup-copy','Система: создание пропущенной копии не удалось; данные не изменены (SQLSTATE '||code||')');
  end;
 end if;
 select exists(select 1 from freeman_comments.site_backups where backup_day=expected),
  exists(select 1 from freeman_comments.site_backups where backup_day=expected and snapshot->>'format'='mr-freeman-content-backup-v1'
   and jsonb_typeof(snapshot->'content')='object' and jsonb_typeof(snapshot->'entries')='array' and jsonb_typeof(snapshot->'comments')='array'
   and jsonb_typeof(snapshot->'diary_schedule')='array') into present,good;
 note:=case when good then 'Ежедневная копия найдена; структура проверена'
  when present then 'Копия есть, но структура не прошла проверку; не перезаписываем'
  when not enabled then 'Копия отсутствует; автовосстановление приостановлено'
  when expected<>today then 'Копия прошлой даты отсутствует; создание задним числом запрещено'
  when not configured then 'Копия отсутствует; штатная задача изменена или выключена'
  when running then 'Копия ещё не создана; штатная задача выполняется'
  when attempts>=2 then 'Копия отсутствует; лимит повторных попыток исчерпан'
  else 'Копия отсутствует; безопасная повторная попытка по лимиту (до двух за день)' end;
 perform freeman_system.record_check('backup-copy',good,note||' (UTC '||expected::text||')');
end; $$;

create or replace function freeman_system.record_check(p_name text,p_ok boolean,p_detail text)
returns void language plpgsql set search_path=pg_catalog as $$
declare old freeman_system.check_state%rowtype; fails int; opened boolean; caption text;
begin
  select * into old from freeman_system.check_state where name=p_name for update;
  fails:=case when p_ok then 0 else coalesce(old.consecutive_failures,0)+1 end;
  opened:=not p_ok and (coalesce(old.incident,false) or fails>=2);
  caption:=case p_name when 'website' then 'Сайт GitHub Pages' when 'backend' then 'Основной API' when 'backup-api' then 'Резервный API' when 'owner-protection' then 'Защита владельца' when 'backup-copy' then 'Наличие и структура резервной копии' when 'database' then 'База данных' when 'freeman-content-backup' then 'Резервное копирование' when 'freeman-discussion-restore' then 'Восстановление обсуждений' when 'freeman-network-prune' then 'Очистка сетевых ограничений' when 'freeman-publish-diary' then 'Публикация дневника' when 'freeman-team-expiry' then 'Истечение сеансов' when 'freeman-team-reset-expiry' then 'Истечение кодов сброса' else p_name end;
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
  delete from freeman_system.events where created_at<t-interval '90 days' and read_at is not null;
  return true;
end; $$;

revoke all on all functions in schema freeman_system from public, anon, authenticated, service_role;
