(()=>{
"use strict";
if(location.origin!=="https://posedko863.github.io")return;
const el=id=>document.getElementById("connection-"+id),summary=el("summary"),test=el("test"),time=el("time");
if(!summary||!test)return;
const apiKey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
const primary="https://verbdiztsyltevzshobd.supabase.co/functions/v1/diary-comments?action=push-key";
const alternate="https://verbdiztsyltevzshobd.functions.supabase.co/diary-comments?action=push-key";
const key=s=>typeof s==="string"&&/^B[A-Za-z0-9_-]{86}$/.test(s);
let stamp=0,flight=null,last=0;
const display=(part,text,state="")=>{const node=el(part);node.textContent=text;node.dataset.state=state;};
async function get(url,root,signal){
 try{
  const r=await fetch(url,{headers:root?undefined:{apikey:apiKey},credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal});
  if(!r.ok)return {up:false};
  const d=await r.json();
  return root?{up:/^[1-9][0-9]{8,14}$/.test(String(d?.build??""))}:{up:key(d?.publicKey)};
 }catch{return {up:false};}
}
function explain(offline,p,m,b){
 if(m.up&&b.up)return "Оба адреса сервера отвечают.";
 if(m.up)return "Основной сервер отвечает. Резервный адрес не ответил.";
 if(b.up)return "Резервный сервер отвечает. Основной адрес не ответил.";
 if(p.up)return "Интернет до страниц сайта есть, но оба адреса сервера аккаунта и чата не ответили.";
 if(offline)return "Браузер не видит подключения к сети, и ни один адрес сайта не ответил.";
 return "Браузер видит сеть, но ни один адрес сайта не ответил. Это не доказывает, что весь интернет недоступен.";
}
async function run(){
 if(document.hidden||flight)return;
 last=Date.now();
 const run=++stamp,ctrl=new AbortController();flight=ctrl;test.disabled=true;
 const offline=navigator.onLine===false;display("device",offline?"Нет подключения":"Сеть подключена",offline?"bad":"");
 for(const part of ["pages","main","backup"])display(part,"Проверяем…");
 summary.textContent="Проверяем доступ к сайту и серверу…";
 const pageURL=new URL("./version.json",location.href);pageURL.searchParams.set("connection",String(Date.now()));
 const expire=setTimeout(()=>ctrl.abort(),12000);
 try{
  const results=await Promise.all([get(pageURL,true,ctrl.signal),get(primary,false,ctrl.signal),get(alternate,false,ctrl.signal)]);
  if(run!==stamp)return;
  const [p,m,b]=results;
  ["pages","main","backup"].forEach((part,i)=>display(part,results[i].up?"Доступен":"Нет ответа",results[i].up?"ok":"bad"));
  const nowOffline=navigator.onLine===false;display("device",nowOffline?"Нет подключения":"Сеть подключена",nowOffline?"bad":"");
  summary.textContent=explain(nowOffline,p,m,b);
  time.textContent="Проверено в "+new Intl.DateTimeFormat("ru-RU",{timeStyle:"medium"}).format(new Date())+".";
 }finally{
  clearTimeout(expire);
  if(run===stamp){flight=null;test.disabled=false;}
 }
}
function restart(){if(flight){stamp++;flight.abort();flight=null;test.disabled=false;}void run();}
test.onclick=run;
window.addEventListener("online",restart);window.addEventListener("offline",restart);
const wake=()=>{if(Date.now()-last>=4500)void run();};
window.addEventListener("focus",wake);
navigator.connection?.addEventListener?.("change",wake);
setInterval(()=>{if(!document.hidden)void run();},25000);
window.addEventListener("pageshow",e=>{if(e.persisted)void run();});
document.addEventListener("visibilitychange",()=>{if(document.hidden){if(flight){stamp++;flight.abort();flight=null;test.disabled=false;}}else void run();});
void run();
})();
