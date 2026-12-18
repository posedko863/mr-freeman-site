import postgres from "npm:postgres@3.4.7";
const sql=postgres(Deno.env.get("SUPABASE_DB_URL"),{max:1,prepare:false,idle_timeout:10,connect_timeout:8});
const origin="https://posedko863.github.io",apikey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"apikey,content-type,x-moderator-key,x-team-token","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Cache-Control":"no-store","Vary":"Origin","X-Content-Type-Options":"nosniff"};
const reply=(data,status=200)=>Response.json(data,{status,headers});
const fail=(error,status)=>reply({error},status);
const tokenPat=/^[a-f0-9]{64}$/, idPat=/^[1-9][0-9]{0,17}$/;
async function hash(v){return Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(v))),n=>n.toString(16).padStart(2,"0")).join("");}
async function read(req){
 if(req.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json"||!req.body)return null;
 const reader=req.body.getReader(),decoder=new TextDecoder();let n=0,s="";
 for(;;){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>1024){void reader.cancel();return null;}s+=decoder.decode(value,{stream:true});}
 try{const v=JSON.parse(s+decoder.decode());return v&&typeof v==="object"&&!Array.isArray(v)?v:null;}catch{return null;}
}
async function snapshot(db){
 const [control]=await db`select last_tick,recovery_enabled,governance_warning_enabled,system_push_enabled,clock_timestamp() as server_now from freeman_system.control where singleton`;
 const [rule]=await db`select enabled from freeman_modlog.owner_protection_warning_rule where singleton`;
 const checks=await db`select name,last_checked,healthy,detail,consecutive_failures,incident from freeman_system.check_state order by name`;
 const pending=await db`select name,queued_at from freeman_system.pending order by name`;
 const events=await db`select id::text,created_at,kind,name,label,read_at is not null as read from freeman_system.events order by id desc limit 50`;
 const [unread]=await db`select count(*)::int as count from freeman_system.events where read_at is null`;
 const history=await db`select id::text,name,checked_at,healthy,detail from freeman_system.samples order by id desc limit 110`;
 const recoveries=await db`select backup_day::text,attempted_at,outcome,detail from freeman_system.recovery_attempts order by attempted_at desc limit 30`;
 const authFailures=await db`select f.action,f.cause,f.attempts,f.last_seen,a.login from freeman_system.auth_failures f left join freeman_comments.team_accounts a on a.id=f.account_key where f.last_seen>now()-interval '24 hours' order by f.last_seen desc limit 50`;
 const [authTotal]=await db`select coalesce(sum(attempts),0)::text as total from freeman_system.auth_failures where last_seen>now()-interval '24 hours'`;
 const governanceDenials=await db`select d.id::text,d.rule,d.created_at,a.login as actor_login,b.login as target_login from freeman_system.governance_denials d left join freeman_comments.team_accounts a on a.id=d.actor_id left join freeman_comments.team_accounts b on b.id=d.target_id order by d.id desc limit 80`;
 const governanceWarnings=await db`select w.id::text,w.rule,w.created_at,w.read_at is not null as read,a.login from freeman_system.governance_warnings w left join freeman_comments.team_accounts a on a.id=w.account_id order by w.id desc limit 40`;
 const [governanceCounts]=await db`select (select count(*)::int from freeman_system.governance_denials where created_at>=now()-interval '24 hours') as denials,(select count(*)::int from freeman_system.governance_warnings where created_at>=now()-interval '24 hours') as warnings`;
 const pushDeliveries=await db`select id::text,kind,state,created_at,finished_at,attempts,eligible,accepted from freeman_system.push_outbox order by id desc limit 30`;
 const [pushInfo]=await db`select freeman_system.push_allowed() as allowed,(select count(*)::int from freeman_comments.mention_push_subscriptions s join freeman_comments.moderator_sessions m on s.recipient_key='owner' and s.recipient_account_id is null and m.login='mrfreeman' and m.started_at=s.session_started_at and m.expires_at>clock_timestamp() and m.active_seconds<86400 and m.last_active_at>clock_timestamp()-interval '48 hours') as eligible`;
 const [counts]=await db`select
 (select count(*)::int from freeman_modlog.owner_protection_warnings where created_at>=now()-interval '24 hours') as warnings,
 (select count(*)::int from freeman_modlog.command_errors where not actor_is_owner and phase='server' and created_at>=now()-interval '24 hours') as errors,
 (select count(*)::int from freeman_chat.moderation_audit where not actor_is_owner and created_at>=now()-interval '24 hours') as chat_actions,
 (select count(*)::int from freeman_discussion.audit where not actor_is_owner and created_at>=now()-interval '24 hours') as discussion_actions,
 (select count(*)::int from freeman_staff_contact.audit where not actor_is_owner and created_at>=now()-interval '24 hours') as staff_actions,
 (select count(*)::int from freeman_comments.staff_role_delegation_audit where created_at>=now()-interval '24 hours') as role_changes`;
 const warnings=await db`select w.id::text,w.created_at,w.read_at is not null as read,a.login from freeman_modlog.owner_protection_warnings w left join freeman_comments.team_accounts a on a.id=w.account_id order by w.id desc limit 30`;
 const commandErrors=await db`select source,error_code,count(*)::int as count from freeman_modlog.command_errors where not actor_is_owner and phase='server' and created_at>=now()-interval '24 hours' group by source,error_code order by count(*) desc limit 20`;
 return {pushDeliveries,pushInfo,governanceDenials,governanceWarnings,governanceCounts,recoveries,authFailures,auth_total:authTotal.total,warnings,commandErrors,control,warning_enabled:rule?.enabled===true,checks,pending,events,unread:unread.count,history,counts};
}
const protectedSettings=new Set(["warning-rule","recovery-rule","governance-rule","push-rule"]);
async function auditStaffWrite(db,tokenHash,body){
 if(!body||!protectedSettings.has(body.action)||typeof body.enabled!=="boolean")return;
 const [staff]=await db`select a.id from freeman_comments.team_sessions s join freeman_comments.team_accounts a on a.id=s.account_id
  where s.token_hash=${tokenHash} and s.expires_at>clock_timestamp() and s.active_seconds<86400
  and s.last_active_at>clock_timestamp()-interval '48 hours' and a.role<>'blocked'
  and freeman_comments.public_author_level(a.role,a.permissions) in ('3','4') for share of s,a`;
 if(staff)await db`select freeman_system.record_governance_denial(${staff.id}::uuid,'system_write',null::uuid)`;
}
Deno.serve(async req=>{
 if(req.headers.get("origin")!==origin)return fail("origin",403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(!["GET","POST"].includes(req.method))return fail("method",405);
 const token=req.headers.get("x-moderator-key"),team=req.headers.get("x-team-token");
 if(req.headers.get("apikey")!==apikey)return fail("owner_only",401);
 try{
  if(team!==null){
   // A team token can never authorize this endpoint. Valid staff writes are only audited.
   if(req.method==="POST"&&tokenPat.test(team)){
    try{const body=await read(req),digest=await hash(team);await sql.begin(db=>auditStaffWrite(db,digest,body));}catch{}
   }
   return fail("owner_only",401);
  }
  if(!tokenPat.test(token??""))return fail("owner_only",401);
  const body=req.method==="POST"?await read(req):null;
  if(req.method==="POST"&&(!body||!["check","warning-rule","recovery-rule","governance-rule","push-rule","push-test","ack"].includes(body.action)))return fail("input",400);
  const digest=await hash(token);
  let delayedPush=false;
  const response=await sql.begin(async db=>{
   const [owner]=await db`select 1 from freeman_comments.moderator_sessions s where s.login='mrfreeman' and s.token_hash=${digest} and s.expires_at>clock_timestamp() and s.active_seconds<86400 and s.last_active_at>clock_timestamp()-interval '48 hours' for share of s`;
   if(!owner){await auditStaffWrite(db,digest,body);return fail("owner_only",401);}
   let started=null,pushQueued=null;
   if(body?.action==="check"){
    const [r]=await db`select freeman_system.tick() as started`;started=r.started;
   }
   if(body?.action==="warning-rule"){
    if(typeof body.enabled!=="boolean")return fail("input",400);
    const [rule]=await db`select enabled from freeman_modlog.owner_protection_warning_rule where singleton for update`;
    if(!rule)return fail("rule_missing",503);
    if(rule.enabled!==body.enabled){
     await db`update freeman_modlog.owner_protection_warning_rule set enabled=${body.enabled}, enabled_since=case when ${body.enabled} then clock_timestamp() else enabled_since end where singleton`;
     await db`insert into freeman_system.events(kind,name,label,read_at) values('settings','owner-protection',${body.enabled?"Владелец включил автоматические предупреждения":"Владелец выключил автоматические предупреждения"},clock_timestamp())`;
    }
   }
   if(body?.action==="recovery-rule"){
    if(typeof body.enabled!=="boolean")return fail("input",400);
    const [old]=await db`select recovery_enabled from freeman_system.control where singleton for update`;
    if(!old)return fail("unavailable",503);
    if(old.recovery_enabled!==body.enabled){
     await db`update freeman_system.control set recovery_enabled=${body.enabled} where singleton`;
     await db`insert into freeman_system.events(kind,name,label,read_at) values('settings','backup-copy',${body.enabled?"Владелец включил безопасное автовосстановление":"Владелец приостановил автовосстановление"},clock_timestamp())`;
    }
   }
   if(body?.action==="governance-rule"){
    if(typeof body.enabled!=="boolean")return fail("input",400);
    const [prior]=await db`select governance_warning_enabled from freeman_system.control where singleton for update`;
    if(!prior)return fail("unavailable",503);
    if(prior.governance_warning_enabled!==body.enabled){
     await db`update freeman_system.control set governance_warning_enabled=${body.enabled},governance_enabled_since=case when ${body.enabled} then clock_timestamp() else governance_enabled_since end where singleton`;
     await db`insert into freeman_system.events(kind,name,label,read_at) values('settings','governance',${body.enabled?"Владелец включил предупреждения за превышение полномочий":"Владелец выключил предупреждения за превышение полномочий"},clock_timestamp())`;
    }
   }
   if(body?.action==="push-rule"){
    if(typeof body.enabled!=="boolean")return fail("input",400);
    const [prior]=await db`select system_push_enabled from freeman_system.control where singleton for update`;
    if(!prior)return fail("unavailable",503);
    if(prior.system_push_enabled!==body.enabled){
     await db`update freeman_system.control set system_push_enabled=${body.enabled},push_enabled_since=case when ${body.enabled} then clock_timestamp() else push_enabled_since end where singleton`;
     await db`insert into freeman_system.events(kind,name,label,read_at) values('settings','push',${body.enabled?"Владелец включил системные push-уведомления":"Владелец выключил системные push-уведомления"},clock_timestamp())`;
     if(!body.enabled)await db`select freeman_system.dispatch_push()`;
    }
   }
   if(body?.action==="push-test"){
    const delay=body.delay_seconds===undefined?10:body.delay_seconds;
    if(delay!==0&&delay!==10)return fail("input",400);
    const [r]=await db`select freeman_system.queue_push_test() as queued`;pushQueued=r.queued;
    if(pushQueued){
     if(delay===0)await db`select freeman_system.dispatch_push()`;
     else{
      // Let the owner lock the screen; the fast queue pump is the durable fallback.
      await db`update freeman_system.push_outbox set next_at=clock_timestamp()+interval '10 seconds'
       where id=(select id from freeman_system.push_outbox where kind='test' and state='queued' order by id desc limit 1)`;
      delayedPush=true;
     }
    }
   }
   if(body?.action==="ack"){
    if(typeof body.id!=="string"||!idPat.test(body.id))return fail("input",400);
    await db`update freeman_system.events set read_at=coalesce(read_at,clock_timestamp()) where id=${body.id}::bigint`;
   }
   return reply({...await snapshot(db),started,pushQueued,pushDelaySeconds:body?.action==="push-test"?(body.delay_seconds??10):null});
  });
  if(delayedPush&&globalThis.EdgeRuntime?.waitUntil){
   globalThis.EdgeRuntime.waitUntil((async()=>{
    await new Promise(resolve=>setTimeout(resolve,11000));
    await sql`select freeman_system.dispatch_push()`;
   })().catch(()=>console.warn("System push test: deferred dispatch unavailable; monitor will retry")));
  }
  return response;
 }catch(e){console.warn("System monitor error",/^[A-Z0-9]{5}$/.test(e?.code)?e.code:"unknown");return fail("unavailable",503);}
});
