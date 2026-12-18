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
let chosen=null,selection=null;
// Local, aggregate diagnostics only. Never store URLs, headers, body, tokens or errors.
const metrics={requests:0,completed:0,failed:0,cancelled:0,totalMs:0,backup:0};
const canPoll=()=>!document.hidden&&navigator.onLine!==false;
const delay=(base,spread=1200)=>base+Math.floor(Math.random()*Math.max(0,spread));
window.freemanNetwork=Object.freeze({
 canPoll,delay,
 snapshot:()=>({requests:metrics.requests,completed:metrics.completed,failed:metrics.failed,cancelled:metrics.cancelled,
  averageMs:metrics.completed?Math.round(metrics.totalMs/metrics.completed):null,backup:metrics.backup,
  route:chosen===alternate?"backup":chosen===primary?"primary":"unknown"})
});
const allowed=new Set(["diary-comments","diary-moderation","site-team","site-content","site-live","site-chat","site-staff-contact","site-feedback","site-notification-center","site-presence","site-views","site-profile-contact","site-backup","site-admin","gallery-media","site-journal","site-archive","site-owner-archive","site-discussion","post-video","site-member-dialogs","site-moderation-log","site-chat-reactions","site-chat-edits","site-chat-replies","site-chat-voice","vk-public-feed","site-system"]);
window.freemanServerFetch=async(input,options)=>{
 if(typeof input!=="string"&&!(input instanceof URL))return fetch(input,options);
 let url;try{url=new URL(input,location.href);}catch{return fetch(input,options);}
 if(url.origin!==primary||url.username||url.password||!url.pathname.startsWith(prefix)||!allowed.has(url.pathname.slice(prefix.length)))return fetch(input,options);
 if(!chosen&&selection){
  let cap;try{await Promise.race([selection,new Promise(resolve=>{cap=setTimeout(resolve,1500);})]);}
  finally{clearTimeout(cap);}
 }
 if(options?.signal?.aborted)throw options.signal.reason??new DOMException("Aborted","AbortError");
 const used=chosen??primary;
 const destination=used===alternate?new URL(alternate):null;
 if(destination){destination.pathname="/"+url.pathname.slice(prefix.length);destination.search=url.search;}
 const start=Date.now();
 metrics.requests++;if(destination)metrics.backup++;drawMetrics();
 try{
  // Make the request only once. If a write's response is lost, never resend it automatically.
  const r=await fetch(destination?.href??input,destination?{...options,credentials:"omit",redirect:"error",referrerPolicy:"no-referrer"}:options);
  if(r.status>=500){metrics.failed++;if([502,503,504].includes(r.status))backendFailed(used);}
  else{metrics.completed++;metrics.totalMs+=Date.now()-start;}
  drawMetrics();return r;
 }catch(e){
  const callerAbort=options?.signal?.aborted===true;
  if(callerAbort&&options.signal.reason?.name!=="TimeoutError")metrics.cancelled++;else metrics.failed++;
  if(!callerAbort||options.signal.reason?.name==="TimeoutError"||(!document.hidden&&Date.now()-start>=4000))backendFailed(used);
  drawMetrics();throw e;
 }
};
const headers={apikey:"sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb"};
function drawMetrics(){
 const requests=document.getElementById?.("network-requests");
 if(!requests)return;
 const n=window.freemanNetwork.snapshot();
 requests.textContent=String(n.requests);
 document.getElementById("network-failed").textContent=String(n.failed);
 document.getElementById("network-average").textContent=n.averageMs===null?"—":n.averageMs+" мс";
 document.getElementById("network-route").textContent="Канал: "+({primary:"основной",backup:"резервный",unknown:"проверяется"}[n.route])+". Через резерв: "+n.backup+". Отменено: "+n.cancelled+".";
}
const badge=document.createElement("p");
badge.className="freeman-server-status";
badge.setAttribute("role","status");badge.hidden=true;document.body.append(badge);
let state="unknown",misses=0,timer=0,flight=null,hide=0,freshCheck=0,staticReachable=null;
let lastFaultProbe=-Infinity,lastProbeStarted=0;
function backendFailed(host){
 if(document.hidden||navigator.onLine===false||flight||host!==(chosen??primary))return;
 const now=performance.now();
 if(now-lastFaultProbe<6000)return;
 lastFaultProbe=now;
 void probe(true);
}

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
  show("Сеть подключена, но сервер сайта не отвечает.");
  if(Date.now()-freshCheck>=45000)checkPages();
  else if(staticReachable===true)show("Страницы доступны, но сервер аккаунта и чата не отвечает.");
 }
}
function checkPages(){
 freshCheck=Date.now();
 staticProbe().then(up=>{
  staticReachable=up;
  if(state==="unreachable"&&up===true&&!badge.hidden&&badge.textContent.startsWith("Сеть подключена"))badge.textContent="Страницы доступны, но сервер аккаунта и чата не отвечает.";
 });
}
async function staticProbe(){
 const ctrl=new AbortController(),cap=setTimeout(()=>ctrl.abort(),4000);
 try{
  const url=new URL("/mr-freeman-site/version.json",location.origin);
  url.searchParams.set("connection",String(Date.now()));
  const r=await fetch(url,{cache:"no-store",credentials:"omit",signal:ctrl.signal});
  if(!r.ok)return false;
  const data=await r.json();
  return /^[1-9][0-9]{8,14}$/.test(String(data?.build??""));
 }catch{return null;}finally{clearTimeout(cap);}
}
function plan(ms){clearTimeout(timer);if(canPoll())timer=setTimeout(probe,delay(ms));}
async function checkHost(host,signal,delay){
 if(delay)await new Promise(resolve=>setTimeout(resolve,delay));
 if(signal.aborted)throw Error("cancelled");
 const url=host+(host===primary?prefix:"/")+probePath;
 const r=await fetch(url,{headers,signal,cache:"no-store",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer"});
 if(!r.ok)throw Error("network");
 const d=await r.json();
 if(!/^B[A-Za-z0-9_-]{86}$/.test(d?.publicKey||"")||(host===alternate&&d.publicKey!==expectedKey))throw Error("unexpected");
 if(host===primary)expectedKey=d.publicKey;
 return host;
}
async function probe(afterFailure=false){
 clearTimeout(timer);
 if(document.hidden||flight)return;
 if(navigator.onLine===false){setState("offline");return;}
 if(state==="offline"||state==="unreachable"||afterFailure)show("Переподключаемся к серверу…");
 lastProbeStarted=Date.now();
 const ctrl=new AbortController(),deadline=setTimeout(()=>ctrl.abort(),12000);
 flight=ctrl;
 let wait=30000;
 try{
  const active=chosen??primary;
  const preferred=afterFailure?(active===primary?alternate:primary):active,backup=preferred===primary?alternate:primary;
  const check=Promise.any([checkHost(preferred,ctrl.signal,0),checkHost(backup,ctrl.signal,650)]);
  const settled=check.then(()=>{},()=>{});selection=settled;
  const next=await check;
  if(flight!==ctrl||document.hidden)return;
  const changed=chosen!==next&&(chosen!==null||next===alternate);
  chosen=next;misses=0;setState("online",changed);drawMetrics();
 }catch{
  if(flight!==ctrl||document.hidden)return;
  if(navigator.onLine===false){setState("offline");wait=30000;}
  else{misses++;setState("unreachable");wait=[4000,8000,15000][misses-1]??30000;}
 }finally{
  clearTimeout(deadline);ctrl.abort();
  if(flight===ctrl){flight=null;selection=null;plan(wait);}
 }
}
function suspend(){clearTimeout(timer);const f=flight;flight=null;selection=null;f?.abort();}
window.addEventListener("offline",()=>{suspend();setState("offline");});
window.addEventListener("online",()=>{suspend();void probe();});
const wakeIfStale=()=>{if(!document.hidden&&Date.now()-lastProbeStarted>=4000)void probe();};
window.addEventListener("pageshow",e=>{if(e.persisted)void probe();});
window.addEventListener("focus",wakeIfStale);
let networkChangeTimer;
navigator.connection?.addEventListener?.("change",()=>{
 clearTimeout(networkChangeTimer);
 networkChangeTimer=setTimeout(()=>{if(!document.hidden){suspend();void probe();}},350);
});
document.addEventListener("visibilitychange",()=>{if(document.hidden)suspend();else void probe();});
void probe();
})();

