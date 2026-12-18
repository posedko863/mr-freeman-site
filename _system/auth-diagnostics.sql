-- Private failure-only authentication diagnostics. No password, recovery key, email address,
-- CAPTCHA answer, IP, session token or challenge identifier is persisted.
create table freeman_system.auth_failures (
 bucket timestamptz not null,
 account_key uuid not null,
 action text not null check(action in ('login','reset-password','login-email-verify','register')),
 cause text not null,
 attempts integer not null default 1,
 last_seen timestamptz not null default clock_timestamp(),
 primary key(bucket,account_key,action,cause)
);
create index freeman_system_auth_last_seen on freeman_system.auth_failures(last_seen desc);
alter table freeman_system.auth_failures enable row level security;
revoke all on freeman_system.auth_failures from public,anon,authenticated,service_role;
create function freeman_system.record_auth_failure(p_action text,p_code text,p_login text,p_challenge uuid)
returns void language plpgsql set search_path=pg_catalog as $$
declare a record; key uuid:='00000000-0000-0000-0000-000000000000'; reason text; t timestamptz:=clock_timestamp();
begin
 if p_action not in ('login','reset-password','login-email-verify','register') or p_code not in
 ('input','weak_password','verification','reset_code','unauthorized','password_upgrade','session_active','network_blocked','rate','mail_rate','email_unverified','mail_not_configured','email_code_device','mail_not_sent','email_code_invalid','email_code_expired','login_taken','unavailable') then return; end if;
 if p_action='login-email-verify' then
   select x.id,x.role,x.attempts,x.attempt_window,x.reset_hash is not null as has_reset,x.reset_expires_at,x.reset_attempts into a
   from freeman_comments.staff_login_email_challenges q join freeman_comments.team_accounts x on x.id=q.account_id where q.nonce=p_challenge;
 else
   select x.id,x.role,x.attempts,x.attempt_window,x.reset_hash is not null as has_reset,x.reset_expires_at,x.reset_attempts into a
   from freeman_comments.team_accounts x where x.login=p_login and p_login~'^[a-z0-9][a-z0-9_]{2,23}$';
 end if;
 if found then key:=a.id; end if;
 reason:=case
  when p_code in ('unauthorized','reset_code') and key='00000000-0000-0000-0000-000000000000'::uuid then 'account_not_matched'
  when p_code in ('unauthorized','reset_code') and a.role='blocked' then 'account_blocked'
  when p_code='reset_code' and not a.has_reset then 'no_active_reset'
  when p_code='reset_code' and a.reset_expires_at<=t then 'reset_expired'
  when p_code='reset_code' and a.reset_attempts>=5 then 'reset_attempt_limit'
  when p_code='reset_code' then 'reset_rejected'
  when p_code='unauthorized' and a.attempts>=8 and a.attempt_window>t-interval '10 minutes' then 'login_attempt_limit'
  when p_code='unauthorized' then 'credentials_rejected'
  else p_code end;
 insert into freeman_system.auth_failures(bucket,account_key,action,cause,attempts,last_seen)
 values(date_bin(interval '5 minutes',t,timestamptz '2000-01-01 UTC'),key,p_action,reason,1,t)
 on conflict(bucket,account_key,action,cause) do update
 set attempts=least(freeman_system.auth_failures.attempts::bigint+1,2147483647)::int,last_seen=greatest(freeman_system.auth_failures.last_seen,excluded.last_seen);
end; $$;
revoke all on function freeman_system.record_auth_failure(text,text,text,uuid) from public,anon,authenticated,service_role;
