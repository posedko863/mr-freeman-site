import postgres from "npm:postgres@3.4.7";
const sql=postgres(Deno.env.get("SUPABASE_DB_URL"),{max:1,prepare:false,idle_timeout:10,connect_timeout:8});
const origin="https://posedko863.github.io",apikey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
const headers={"Access-Control-Allow-Origin":origin,"Access-Control-Allow-Headers":"apikey,content-type,x-moderator-key","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Cache-Control":"no-store","Vary":"Origin","X-Content-Type-Options":"nosniff"};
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
 const [control]=await db`select last_tick,recovery_enabled,clock_timestamp() as server_now from freeman_system.control where singleton`;
 const [rule]=await db`select enabled from freeman_modlog.owner_protection_warning_rule where singleton`;
 const checks=await db`select name,last_checked,healthy,detail,consecutive_failures,incident from freeman_system.check_state order by name`;
 const pending=await db`select name,queued_at from freeman_system.pending order by name`;
 const events=await db`select id::text,created_at,kind,name,label,read_at is not null as read from freeman_system.events order by id desc limit 50`;
 const [unread]=await db`select count(*)::int as count from freeman_system.events where read_at is null`;
 const history=await db`select id::text,name,checked_at,healthy,detail from freeman_system.samples order by id desc limit 110`;
 const recoveries=await db`select backup_day::text,attempted_at,outcome,detail from freeman_system.recovery_attempts order by attempted_at desc limit 30`;
 const authFailures=await db`select f.action,f.cause,f.attempts,f.last_seen,a.login from freeman_system.auth_failures f left join freeman_comments.team_accounts a on a.id=f.account_key where f.last_seen>now()-interval '24 hours' order by f.last_seen desc limit 50`;
 const [authTotal]=await db`select coalesce(sum(attempts),0)::text as total from freeman_system.auth_failures where last_seen>now()-interval '24 hours'`;
 const [counts]=await db`select
 (select count(*)::int from freeman_modlog.owner_protection_warnings where created_at>=now()-interval '24 hours') as warnings,
 (select count(*)::int from freeman_modlog.command_errors where not actor_is_owner and phase='server' and created_at>=now()-interval '24 hours') as errors,
 (select count(*)::int from freeman_chat.moderation_audit where not actor_is_owner and created_at>=now()-interval '24 hours') as chat_actions,
 (select count(*)::int from freeman_discussion.audit where not actor_is_owner and created_at>=now()-interval '24 hours') as discussion_actions,
 (select count(*)::int from freeman_staff_contact.audit where not actor_is_owner and created_at>=now()-interval '24 hours') as staff_actions,
 (select count(*)::int from freeman_comments.staff_role_delegation_audit where created_at>=now()-interval '24 hours') as role_changes`;
 const warnings=await db`select w.id::text,w.created_at,w.read_at is not null as read,a.login from freeman_modlog.owner_protection_warnings w left join freeman_comments.team_accounts a on a.id=w.account_id order by w.id desc limit 30`;
 const commandErrors=await db`select source,error_code,count(*)::int as count from freeman_modlog.command_errors where not actor_is_owner and phase='server' and created_at>=now()-interval '24 hours' group by source,error_code order by count(*) desc limit 20`;
 return {recoveries,authFailures,auth_total:authTotal.total,warnings,commandErrors,control,warning_enabled:rule?.enabled===true,checks,pending,events,unread:unread.count,history,counts};
}
Deno.serve(async req=>{
 if(req.headers.get("origin")!==origin)return fail("origin",403);
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 if(!["GET","POST"].includes(req.method))return fail("method",405);
 const token=req.headers.get("x-moderator-key");
 if(req.headers.get("apikey")!==apikey||req.headers.has("x-team-token")||!tokenPat.test(token??""))return fail("owner_only",401);
 try{
  const body=req.method==="POST"?await read(req):null;
  if(req.method==="POST"&&(!body||!["check","warning-rule","recovery-rule","ack"].includes(body.action)))return fail("input",400);
  const digest=await hash(token);
  return await sql.begin(async db=>{
   const [owner]=await db`select 1 from freeman_comments.moderator_sessions s where s.login='mrfreeman' and s.token_hash=${digest} and s.expires_at>clock_timestamp() and s.active_seconds<86400 and s.last_active_at>clock_timestamp()-interval '48 hours' for share of s`;
   if(!owner)return fail("owner_only",401);
   let started=null;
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
   if(body?.action==="ack"){
    if(typeof body.id!=="string"||!idPat.test(body.id))return fail("input",400);
    await db`update freeman_system.events set read_at=coalesce(read_at,clock_timestamp()) where id=${body.id}::bigint`;
   }
   return reply({...await snapshot(db),started});
  });
 }catch(e){console.warn("System monitor error",/^[A-Z0-9]{5}$/.test(e?.code)?e.code:"unknown");return fail("unavailable",503);}
});
