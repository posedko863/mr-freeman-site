(()=>{
"use strict";
if(location.origin!=="https://posedko863.github.io"||!location.pathname.startsWith("/mr-freeman-site/"))return;
// This prepares only the public offline notice. Push permission remains opt-in.
if("serviceWorker" in navigator){
 void navigator.serviceWorker.register(new URL("/mr-freeman-site/push-worker.js",location.origin),{scope:"/mr-freeman-site/",updateViaCache:"none"}).catch(()=>{});
}

const primary="https://verbdiztsyltevzshobd.supabase.co";
const alternate="https://verbdiztsyltevzshobd.functions.supabase.co";
const prefix="/functions/v1/";
const probePath="diary-comments?action=push-key";
let expectedKey="BLYVW1s6---_D1SlSfIPHVxyENOvjW8P6cxpYXpQ5T1gnjIr415uFR2ekPxvYJ5RJ98yFtMSByVYbT6aLApeVI8";
const headers={apikey:"sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb"};
const hintKey="freeman-api-route-v2";
const other=host=>host===alternate?primary:alternate;
let chosen=null,routeEpoch=0;
try{
 const hint=JSON.parse(sessionStorage.getItem(hintKey)||"null");
 if(hint&&["primary","backup"].includes(hint.route)&&Number.isFinite(hint.at)&&Date.now()-hint.at>=0&&Date.now()-hint.at<600000)chosen=hint.route==="backup"?alternate:primary;
}catch{}
let state="unknown",misses=0,timer=0,flight=null,selection=null,hide=0,freshCheck=0,staticReachable=null;
let lastFaultProbe=-Infinity,lastProbeStarted=0;
// Only local aggregate counters. No URLs, bodies, tokens, or error text.
const metrics={requests:0,completed:0,failed:0,cancelled:0,totalMs:0,backup:0,retries:0,switches:0};
const canPoll=()=>!document.hidden&&navigator.onLine!==false;
const delay=(base,spread=1200)=>base+Math.floor(Math.random()*Math.max(0,spread));
window.freemanNetwork=Object.freeze({
 canPoll,delay,
 snapshot:()=>({requests:metrics.requests,completed:metrics.completed,failed:metrics.failed,cancelled:metrics.cancelled,
  averageMs:metrics.completed?Math.round(metrics.totalMs/metrics.completed):null,backup:metrics.backup,
  retries:metrics.retries,switches:metrics.switches,state,
  route:chosen===alternate?"backup":chosen===primary?"primary":"unknown"})
});
const allowed=new Set(["diary-comments","diary-moderation","site-team","site-content","site-live","site-chat","site-staff-contact","site-feedback","site-notification-center","site-presence","site-views","site-profile-contact","site-backup","site-admin","gallery-media","site-journal","site-archive","site-owner-archive","site-discussion","post-video","site-member-dialogs","site-moderation-log","site-chat-reactions","site-chat-edits","site-chat-replies","site-chat-voice","vk-public-feed","site-system"]);
const transientStatus=status=>[502,503,504,520,521,522,523,524].includes(status);
const optionalFeed=name=>name==="vk-public-feed";
// Only explicitly reviewed read operations, never challenges, writes, view counters, or unknown GETs.
function canReplay(name,url,options){
 if(String(options?.method??"GET").toUpperCase()!=="GET"||options?.body!=null||options?.keepalive)return false;
 const action=url.searchParams.get("action");
 if(name==="site-team")return ["me","session-clock","public-participants"].includes(action);
 if(name==="diary-moderation")return action==="session-status";
 if(name==="site-content")return action===null||action==="public";
 if(name==="diary-comments")return action===null||["account","mine","push-key"].includes(action);
 return ["site-chat","site-live","site-notification-center","site-staff-contact","site-discussion","site-system"].includes(name);
}
function target(host,url,name){
 const dest=new URL(host===alternate?"/"+name:prefix+name,host);
 dest.search=url.search;
 return dest.href;
}
function persistRoute(host){
 try{sessionStorage.setItem(hintKey,JSON.stringify({route:host===alternate?"backup":"primary",at:Date.now()}));}catch{}
}
function choose(host){
 const before=chosen,changed=before!==host;
 if(changed){routeEpoch++;if(before)metrics.switches++;}
 chosen=host;misses=0;persistRoute(host);setState("online",changed&&(before!==null||host===alternate));drawMetrics();
}
function maybeFault(host,name){
 if(optionalFeed(name)||!canPoll()||flight||host!==(chosen??primary))return;
 const now=performance.now();
 if(now-lastFaultProbe<6000)return;
 lastFaultProbe=now;void probe(true);
}
async function attempt(host,url,name,options,cap){
 const start=Date.now();
 const caller=options?.signal;
 let timer=null,signal=caller;
 // Separate the first-read timeout from the caller's full budget. The signal
 // continues to follow the caller when the response body is being consumed.
 if(cap&&typeof AbortSignal!=="undefined"&&typeof AbortSignal.any==="function"){
  const limit=new AbortController();
  signal=caller?AbortSignal.any([caller,limit.signal]):limit.signal;
  timer=setTimeout(()=>limit.abort(new DOMException("Чтение не ответило вовремя","TimeoutError")),cap);
 }
 metrics.requests++;if(host===alternate)metrics.backup++;drawMetrics();
 try{
  const r=await fetch(target(host,url,name),{...options,signal,credentials:"omit",redirect:"error",referrerPolicy:"no-referrer"});
  if(r.status>=500)metrics.failed++;
  else{metrics.completed++;metrics.totalMs+=Date.now()-start;}
  drawMetrics();return r;
 }catch(e){
  if(caller?.aborted&&caller.reason?.name!=="TimeoutError")metrics.cancelled++;else metrics.failed++;
  drawMetrics();throw e;
 }finally{if(timer!==null)clearTimeout(timer);}
}
window.freemanServerFetch=async(input,options)=>{
 if(typeof input!=="string"&&!(input instanceof URL))return fetch(input,options);
 let url;try{url=new URL(input,location.href);}catch{return fetch(input,options);}
 const name=url.pathname.slice(prefix.length);
 if(url.origin!==primary||url.username||url.password||!url.pathname.startsWith(prefix)||!allowed.has(name))return fetch(input,options);
 const caller=options?.signal;
 if(!chosen&&selection){
  let cap;try{await Promise.race([selection,new Promise(resolve=>{cap=setTimeout(resolve,1800);})]);}finally{clearTimeout(cap);}
 }
 if(caller?.aborted)throw caller.reason??new DOMException("Aborted","AbortError");
 const used=chosen??primary,replay=canReplay(name,url,options)&&!optionalFeed(name);
 // Long polling intentionally holds an open connection; no short timeout.
 const cap=replay&&name!=="site-live"?8000:0;
 let first=null,failure=null;
 try{first=await attempt(used,url,name,options,cap);}
 catch(e){failure=e;}
 const failed=Boolean(failure||first&&transientStatus(first.status));
 if(!failed){if(first.ok&& !caller?.aborted && !optionalFeed(name) && (state==="unreachable"||state==="offline"||!chosen))choose(used);return first;}
 // A user cancellation or an expired total deadline is never a route failure.
 if(caller?.aborted){if(first)return first;throw failure??caller.reason;}
 // Do not let VK availability spoil the rest of the site's connection, and
 // do not resend writes or one-time challenges, even if the response was lost.
 if(!replay||!canPoll()){
  maybeFault(used,name);
  if(first)return first;throw failure;
 }
 const next=other(used);metrics.retries++;drawMetrics();
 // One retry only, using exactly the same read-only operation and credentials.
 try{
  const second=await attempt(next,url,name,options,name==="site-live"?0:12000);
  if(second.status<500){
   // Switch the route only on transport failure + successful alternate HTTP
   // response. A single endpoint's 5xx is not proof that its host is down.
   if(failure&&!caller?.aborted)choose(next);else maybeFault(used,name);
   if(first?.body)void first.body.cancel().catch(()=>{});
   return second;
  }
  maybeFault(used,name);return first??second;
 }catch(e){if(!caller?.aborted)maybeFault(used,name);if(first)return first;throw failure??e;}
};
function drawMetrics(){
 const requests=document.getElementById?.("network-requests");
 if(!requests)return;
 const n=window.freemanNetwork.snapshot();
 requests.textContent=String(n.requests);
 document.getElementById("network-failed").textContent=String(n.failed);
 document.getElementById("network-average").textContent=n.averageMs===null?"—":n.averageMs+" мс";
 document.getElementById("network-route").textContent="Канал: "+({primary:"основной",backup:"резервный",unknown:"проверяется"}[n.route])+". Через резерв: "+n.backup+". Повторные чтения: "+n.retries+". Смены канала: "+n.switches+". Отменено: "+n.cancelled+".";
}
const badge=document.createElement("p");
badge.className="freeman-server-status";badge.setAttribute("role","status");badge.hidden=true;document.body.append(badge);
function show(text,ms=3000){
 clearTimeout(hide);badge.hidden=!text;badge.textContent=text;
 if(text)hide=setTimeout(()=>show(""),ms);
}
function setState(next,routeChanged=false){
 if(state===next&&!routeChanged){if(next==="unreachable"&&Date.now()-freshCheck>=45000)checkPages();return;}
 const old=state;state=next;
 if(next==="online"){
  if(old==="offline"||old==="unreachable"||routeChanged){
   show(chosen===alternate?"Подключились через запасной адрес. Обновляем данные…":"Связь с сервером восстановлена. Обновляем данные…");
   window.dispatchEvent(new Event("freeman-server-restored"));
  }else show("");
 }
 if(next==="offline")show("Браузер не видит подключения. Попробуем снова, когда сеть вернётся.");
 if(next==="unreachable"){
  show("Не удалось получить ответ от обоих адресов API. Проверяем снова.");
  if(Date.now()-freshCheck>=45000)checkPages();
  else if(staticReachable===true)show("Страницы доступны, но сервер аккаунта и чата пока не отвечает.");
 }
}
function checkPages(){
 freshCheck=Date.now();
 staticProbe().then(up=>{
  staticReachable=up;
  if(state==="unreachable"&&up===true&&!badge.hidden)badge.textContent="Страницы доступны, но сервер аккаунта и чата пока не отвечает.";
 });
}
async function staticProbe(){
 const ctrl=new AbortController(),cap=setTimeout(()=>ctrl.abort(),6000);
 try{
  const url=new URL("/mr-freeman-site/version.json",location.origin);
  url.searchParams.set("connection",String(Date.now()));
  const r=await fetch(url,{cache:"no-store",credentials:"omit",signal:ctrl.signal});
  if(!r.ok)return false;
  const data=await r.json();
  return /^[1-9][0-9]{8,14}$/.test(String(data?.build??""));
 }catch{return null;}finally{clearTimeout(cap);}
}
function plan(ms){clearTimeout(timer);if(canPoll())timer=setTimeout(()=>void probe(),delay(ms));}
async function checkHost(host,parent){
 const ctrl=new AbortController();
 const abort=()=>ctrl.abort();parent.addEventListener("abort",abort,{once:true});if(parent.aborted)abort();
 const cap=setTimeout(()=>ctrl.abort(),9000);
 try{
  const url=host+(host===primary?prefix:"/")+probePath;
  const r=await fetch(url,{headers,signal:ctrl.signal,cache:"no-store",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer"});
  if(!r.ok||ctrl.signal.aborted)return null;
  const d=await r.json();
  if(ctrl.signal.aborted||!/^B[A-Za-z0-9_-]{86}$/.test(d?.publicKey||"")||(host===alternate&&d.publicKey!==expectedKey))return null;
  if(host===primary)expectedKey=d.publicKey;
  return host;
 }catch{return null;}
 finally{clearTimeout(cap);parent.removeEventListener("abort",abort);}
}
async function probe(afterFailure=false){
 clearTimeout(timer);
 if(document.hidden||flight)return;
 if(navigator.onLine===false){setState("offline");return;}
 lastProbeStarted=Date.now();
 const ctrl=new AbortController(),epoch=routeEpoch;
 flight=ctrl;
 let wait=45000;
 try{
  const active=chosen??primary,backup=other(active);
  // In normal operation keep the current route unless it actually fails.
  // On start or suspected failure check both, without switching simply
  // because the other route answered slightly faster.
  const preferred=checkHost(active,ctrl.signal);
  const reserve=!chosen||afterFailure?checkHost(backup,ctrl.signal):null;
  const work=(async()=>await preferred??await (reserve??checkHost(backup,ctrl.signal)))();
  selection=work;
  const next=await work;
  if(flight!==ctrl||document.hidden||epoch!==routeEpoch)return;
  if(next){choose(next);}
  else{misses++;setState(navigator.onLine===false?"offline":"unreachable");wait=[4000,8000,15000][misses-1]??30000;}
 }finally{
  ctrl.abort();
  if(flight===ctrl){flight=null;selection=null;plan(wait);}
 }
}
function suspend(){clearTimeout(timer);const f=flight;flight=null;selection=null;f?.abort();}
window.addEventListener("offline",()=>{suspend();setState("offline");});
window.addEventListener("online",()=>{if(!flight)void probe(true);});
const wakeIfStale=()=>{if(canPoll()&&!flight&&(state==="unreachable"||Date.now()-lastProbeStarted>=8000))void probe(true);};
window.addEventListener("pageshow",e=>{if(e.persisted)wakeIfStale();});
window.addEventListener("focus",wakeIfStale);
let networkChangeTimer;
navigator.connection?.addEventListener?.("change",()=>{
 // Chromium emits change even for throughput/RTT estimates. Do not abort
 // healthy checks every time these estimates fluctuate.
 clearTimeout(networkChangeTimer);networkChangeTimer=setTimeout(wakeIfStale,1200);
});
document.addEventListener("visibilitychange",()=>{if(document.hidden)suspend();else if(!flight)void probe(true);});
void probe();
})();
