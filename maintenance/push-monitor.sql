-- Extend existing incident detection; preserve the original function and ACL.
do $migration$
declare def text; modified text;
begin
 select pg_get_functiondef('freeman_system.tick()'::regprocedure) into def;
 if strpos(def, '(''freeman-system-push-fast'',interval ''3 minutes'')') <> 0 then return; end if;
 if strpos(def, '(''freeman-team-reset-expiry'',interval ''35 minutes'')') = 0 then
  raise exception 'Unexpected tick definition; manual review required';
 end if;
 modified:=replace(def, '(''freeman-team-reset-expiry'',interval ''35 minutes'')',
 '(''freeman-team-reset-expiry'',interval ''35 minutes''), (''freeman-system-push-fast'',interval ''3 minutes'')');
 if strpos(modified, '  -- Network requests are asynchronous;')=0 then raise exception 'Missing monitor anchor'; end if;
 modified:=replace(modified, '  -- Network requests are asynchronous;', $check$
  -- Detect overdue work, not a missing device receipt.
  perform freeman_system.record_check('push-backlog',not exists(
    select 1 from freeman_system.push_outbox
    where (state='queued' and next_at<t-interval '3 minutes')
      or (state in ('leased','sending') and lease_until<t-interval '3 minutes')
  ),'Проверка просроченных системных push-задач');
  -- Network requests are asynchronous;$check$);
 execute modified;
end $migration$;
