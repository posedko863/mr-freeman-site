-- System administrator: private, additive monitoring. No existing account or content changes.
create extension if not exists pg_net;
create schema freeman_system;
revoke all on schema freeman_system from public, anon, authenticated, service_role;
-- pg_net is newly installed for the monitor; only privileged connections may use this namespace.
revoke all on schema net from public, anon, authenticated;
revoke all on all functions in schema net from public, anon, authenticated;
revoke all on all tables in schema net from public, anon, authenticated;
revoke all on all sequences in schema net from public, anon, authenticated;

create table freeman_system.check_state (
  name text primary key,
  last_checked timestamptz not null,
  healthy boolean not null,
  detail text not null,
  consecutive_failures integer not null default 0,
  incident boolean not null default false
);
create table freeman_system.samples (
  id bigint generated always as identity primary key,
  name text not null,
  checked_at timestamptz not null default clock_timestamp(),
  healthy boolean not null,
  detail text not null
);
create index freeman_system_samples_time on freeman_system.samples(checked_at desc);
create table freeman_system.pending (
  name text primary key,
  request_id bigint not null,
  queued_at timestamptz not null default clock_timestamp()
);
create table freeman_system.events (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default clock_timestamp(),
  kind text not null check(kind in ('incident','recovery','warning','settings')),
  name text not null,
  label text not null,
  source_id bigint unique,
  read_at timestamptz
);
create index freeman_system_events_time on freeman_system.events(created_at desc);
create table freeman_system.control (
  singleton boolean primary key default true check(singleton),
  last_tick timestamptz,
  last_warning_id bigint not null default 0
);
insert into freeman_system.control(singleton,last_warning_id)
values(true,coalesce((select max(id) from freeman_modlog.owner_protection_warnings),0));
alter table freeman_system.check_state enable row level security;
alter table freeman_system.samples enable row level security;
alter table freeman_system.pending enable row level security;
alter table freeman_system.events enable row level security;
alter table freeman_system.control enable row level security;
revoke all on all tables in schema freeman_system from public, anon, authenticated, service_role;
revoke all on all sequences in schema freeman_system from public, anon, authenticated, service_role;

create function freeman_system.record_check(p_name text,p_ok boolean,p_detail text)
returns void language plpgsql set search_path=pg_catalog as $$
declare old freeman_system.check_state%rowtype; fails int; opened boolean; caption text;
begin
  select * into old from freeman_system.check_state where name=p_name for update;
  fails:=case when p_ok then 0 else coalesce(old.consecutive_failures,0)+1 end;
  opened:=not p_ok and (coalesce(old.incident,false) or fails>=2);
  caption:=case p_name when 'website' then 'Сайт GitHub Pages' when 'backend' then 'Основной API' when 'backup-api' then 'Резервный API' when 'owner-protection' then 'Защита владельца' when 'database' then 'База данных' when 'freeman-content-backup' then 'Резервное копирование' when 'freeman-discussion-restore' then 'Восстановление обсуждений' when 'freeman-network-prune' then 'Очистка сетевых ограничений' when 'freeman-publish-diary' then 'Публикация дневника' when 'freeman-team-expiry' then 'Истечение сеансов' when 'freeman-team-reset-expiry' then 'Истечение кодов сброса' else p_name end;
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

create function freeman_system.tick()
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
    into job from cron.job j where j.jobname=x.name;
    ok:=coalesce(job.active and job.last_success is not null and job.latest_status='succeeded',false);
    note:=case when not coalesce(job.active,false) then 'Задача отключена или отсутствует' when job.latest_status='failed' then 'Последний завершённый запуск завершился ошибкой' when job.last_success is null then 'Давно не было успешного запуска' else 'Последний запуск успешен' end;
    perform freeman_system.record_check(x.name,ok,note);
  end loop;
  -- Network requests are asynchronous; collect completed responses on a subsequent tick.
  for pending_item in select p.name,p.request_id,p.queued_at,r.id as response_id,r.status_code,r.timed_out,r.error_msg,r.content
    from freeman_system.pending p left join net._http_response r on r.id=p.request_id
    where r.id is not null or p.queued_at<t-interval '2 minutes' loop
    ok:=coalesce(pending_item.status_code=200 and not coalesce(pending_item.timed_out,false) and pending_item.error_msg is null
      and case when pending_item.name='website' then pending_item.content ~ '"build"[[:space:]]*:[[:space:]]*[1-9][0-9]{8,14}'
          else pending_item.content ~ '"publicKey"[[:space:]]*:[[:space:]]*"B[A-Za-z0-9_-]{86}"' end,false);
    note:=case when ok then 'HTTP 200 · корректный ответ' when pending_item.response_id is null then 'Ответ не получен' when pending_item.status_code is null then 'Ошибка соединения' else 'HTTP '||pending_item.status_code::text||' · неверный ответ или ошибка' end;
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
  delete from freeman_system.events where created_at<t-interval '90 days' and read_at is not null;
  return true;
end; $$;
revoke all on all functions in schema freeman_system from public, anon, authenticated, service_role;
select cron.schedule('freeman-system-monitor','*/5 * * * *','select freeman_system.tick()');
select freeman_system.tick();
