-- Phase 4: private bounded push outbox. Only new system events, never old alerts.
alter table freeman_system.control add column system_push_enabled boolean not null default true,
 add column push_enabled_since timestamptz not null default clock_timestamp();
create table freeman_system.push_outbox (
 id bigint generated always as identity primary key,
 event_id bigint unique,
 kind text not null check(kind in ('incident','recovery','warning','test')),
 created_at timestamptz not null default clock_timestamp(),
 state text not null default 'queued' check(state in ('queued','leased','sending','accepted','no_subscription','failed','paused','expired')),
 attempts integer not null default 0 check(attempts between 0 and 2),
 next_at timestamptz not null default clock_timestamp(),
 claim_token text,
 lease_until timestamptz,
 eligible integer,
 accepted integer,
 finished_at timestamptz
);
create index freeman_system_push_queue on freeman_system.push_outbox(state,next_at);
create index freeman_system_push_time on freeman_system.push_outbox(created_at desc);
alter table freeman_system.push_outbox enable row level security;
revoke all on freeman_system.push_outbox from public,anon,authenticated,service_role;
revoke all on sequence freeman_system.push_outbox_id_seq from public,anon,authenticated,service_role;

create function freeman_system.push_allowed()
returns boolean language sql stable set search_path=pg_catalog as $$
 select coalesce((select system_push_enabled from freeman_system.control where singleton),false)
 and coalesce((select enabled from freeman_staff_contact.notification_policy where singleton),true);
$$;
create function freeman_system.queue_push_test()
returns boolean language plpgsql set search_path=pg_catalog as $$
begin
 if not freeman_system.push_allowed() then return false; end if;
 perform pg_advisory_xact_lock(hashtextextended('freeman-system-push-test',0));
 if exists(select 1 from freeman_system.push_outbox where kind='test' and created_at>clock_timestamp()-interval '5 minutes') then return false;end if;
 insert into freeman_system.push_outbox(kind) values('test');return true;
end; $$;
create function freeman_system.dispatch_push()
returns void language plpgsql set search_path=pg_catalog as $$
declare t timestamptz:=clock_timestamp(); since timestamptz; j record; token text;
begin
 if not pg_try_advisory_xact_lock(hashtextextended('freeman-system-push-dispatch',0)) then return;end if;
 select push_enabled_since into since from freeman_system.control where singleton;
 if not freeman_system.push_allowed() then
  update freeman_system.push_outbox set state='paused',claim_token=null,lease_until=null,finished_at=t where state in ('queued','leased');
  return;
 end if;
 insert into freeman_system.push_outbox(event_id,kind,created_at)
 select id,kind,created_at from freeman_system.events where kind in ('incident','recovery','warning')
 and created_at>=greatest(since,t-interval '30 minutes') on conflict(event_id) do nothing;
 update freeman_system.push_outbox set state='expired',claim_token=null,lease_until=null,finished_at=t
  where state in ('queued','leased','sending') and created_at<t-interval '30 minutes';
 update freeman_system.push_outbox set state=case when attempts>=2 then 'failed' else 'queued' end,
  claim_token=null,lease_until=null,next_at=t,finished_at=case when attempts>=2 then t else null end
  where state in ('leased','sending') and lease_until<=t;
 for j in select id from freeman_system.push_outbox where state='queued' and next_at<=t and attempts<2 and created_at>=t-interval '30 minutes' order by created_at limit 3 for update skip locked loop
  token:=replace(gen_random_uuid()::text,'-','')||replace(gen_random_uuid()::text,'-','');
  begin
   update freeman_system.push_outbox set state='leased',attempts=attempts+1,claim_token=token,lease_until=t+interval '2 minutes' where id=j.id;
   perform net.http_post(url:='https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-system-push',
     body:='{}'::jsonb,headers:=jsonb_build_object('Content-Type','application/json','x-system-job',token,'x-system-event',j.id::text),timeout_milliseconds:=15000);
  exception when others then
   update freeman_system.push_outbox set next_at=t+interval '5 minutes' where id=j.id;
  end;
 end loop;
 delete from freeman_system.push_outbox where created_at<t-interval '30 days' and state not in ('queued','leased','sending');
end; $$;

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
 and command='select freeman_system.tick()' and username='postgres' and database=current_database()) into schedule_ok;
 perform freeman_system.record_check('system-access',access_ok,case when access_ok then 'Изоляция БД, RLS и права выполнения в норме' else 'Изоляция системных таблиц или функций нарушена; требуется проверка владельцем' end);
 perform freeman_system.record_check('system-schedule',schedule_ok,case when schedule_ok then 'Расписание и команда мониторинга соответствуют настройке' else 'Расписание мониторинга изменено или отключено' end);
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
  begin
    perform freeman_system.dispatch_push();
  exception when others then
    null; -- Push dispatch must not interrupt monitoring.
  end;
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
