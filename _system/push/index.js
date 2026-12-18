import postgres from "npm:postgres@3.4.7";
import webpush from "npm:web-push@3.6.7";
const sql=postgres(Deno.env.get("SUPABASE_DB_URL"),{max:1,prepare:false,idle_timeout:10,connect_timeout:8});
const site="https://posedko863.github.io/mr-freeman-site/";
const tokenPat=/^[a-f0-9]{64}$/,idPat=/^[1-9][0-9]{0,17}$/;
const reply=(body,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
function normalizedEndpoint(value){
 if(typeof value!=="string"||value.length>1500||/[\s\x00-\x1f]/.test(value))return null;
 try{
  const u=new URL(value),h=u.hostname;
  if(u.protocol!=="https:"||u.port||u.username||u.password||u.hash||u.pathname.length<10)return null;
  if(h==="fcm.googleapis.com"&&/^\/(?:fcm\/send|wp)\/[A-Za-z0-9:_-]+$/.test(u.pathname))return u.href;
  if(h==="updates.push.services.mozilla.com"&&/^\/wpush\/v[12]\/[A-Za-z0-9_-]+$/.test(u.pathname))return u.href;
  if(h==="web.push.apple.com"||/^[a-z0-9-]+\.push\.apple\.com$/.test(h))return u.href;
  if(/^[a-z0-9-]+\.notify\.windows\.com$/.test(h))return u.href;
 }catch{}
 return null;
}
async function send(row,keys,job){
 if(normalizedEndpoint(row.endpoint)!==row.endpoint)return "invalid_endpoint";
 const ttl=Math.min(300,Math.floor((new Date(row.session_ends_at).getTime()-Date.now())/1000));
 if(!Number.isFinite(ttl)||ttl<1)return "session_expired";
 try{
  // No account name, error details or other private data appears on the lock screen.
  await webpush.sendNotification({endpoint:row.endpoint,keys:{p256dh:row.p256dh,auth:row.auth_key}},
   JSON.stringify({type:"system_"+job.kind,id:job.id,url:site+"system-admin.html",expires_at:Date.now()+ttl*1000}),
   {vapidDetails:{subject:site,publicKey:keys.public_key,privateKey:keys.private_key},TTL:ttl,urgency:"high",timeout:5500});
  return "accepted";
 }catch(e){
  const code=Number(e?.statusCode);
  return code===404||code===410?"subscription_gone":code===429?"rate_limit":code===401||code===403?"provider_auth":code>=400&&code<500?"provider_4xx":code>=500&&code<600?"provider_5xx":"transport_or_payload";
 }
}
Deno.serve(async req=>{
 if(req.method!=="POST")return reply({error:"method"},405);
 const id=req.headers.get("x-system-event"),token=req.headers.get("x-system-job");
 if(!idPat.test(id??"")||!tokenPat.test(token??""))return reply({error:"job"},401);
 try{
  const [job]=await sql`update freeman_system.push_outbox set state='sending'
   where id=${id}::bigint and state='leased' and claim_token=${token}
   and lease_until>clock_timestamp() and freeman_system.push_allowed()
   returning id::text,kind,attempts`;
  if(!job)return reply({error:"job"},401);
  const rows=await sql`select s.endpoint,s.p256dh,s.auth_key,least(m.expires_at,m.last_active_at+interval '48 hours') as session_ends_at
   from freeman_comments.mention_push_subscriptions s join freeman_comments.moderator_sessions m
   on s.recipient_key='owner' and s.recipient_account_id is null and m.login='mrfreeman' and m.started_at=s.session_started_at
   and m.expires_at>clock_timestamp() and m.active_seconds<86400 and m.last_active_at>clock_timestamp()-interval '48 hours'
   where freeman_system.push_allowed() order by s.updated_at desc limit 4`;
  let accepted=0;const failures={};
  if(rows.length){
   const [keys]=await sql`select c.public_key,s.decrypted_secret as private_key from freeman_comments.mention_push_key c join vault.decrypted_secrets s on s.id=c.vault_id where c.singleton`;
   if(keys){
    for(const outcome of await Promise.all(rows.map(row=>send(row,keys,job)))){
     if(outcome==="accepted")accepted++;
     else failures[outcome]=(failures[outcome]||0)+1;
    }
   }else failures.keys_missing=rows.length;
  }
  console.info("freeman_system_push_delivery "+JSON.stringify({job:job.id,eligible:rows.length,accepted,failures}));
  const state=accepted>0?"accepted":!rows.length?"no_subscription":job.attempts>=2?"failed":"queued";
  // Keep provider throttling/auth failures on the slower backoff; retry a total transient failure sooner.
  const retrySeconds=failures.rate_limit||failures.provider_auth?300:45;
  await sql`update freeman_system.push_outbox set state=${state},eligible=${rows.length},accepted=${accepted},
   next_at=clock_timestamp()+(${retrySeconds}::integer*interval '1 second'),finished_at=case when ${state}='queued' then null else clock_timestamp() end,
   claim_token=null,lease_until=null where id=${id}::bigint and state='sending' and claim_token=${token}`;
  return reply({ok:true});
 }catch{return reply({error:"unavailable"},503);}
});
