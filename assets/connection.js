(()=>{
"use strict";
if(location.origin!=="https://posedko863.github.io")return;
const el=id=>document.getElementById("connection-"+id),summary=el("summary"),test=el("test"),time=el("time");
if(!summary||!test)return;
const apiKey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
const primary="https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-system-heartbeat";
const alternate="https://verbdiztsyltevzshobd.functions.supabase.co/site-system-heartbeat";
const history=[];
const interval=25000,dateFmt=new Intl.DateTimeFormat("ru-RU",{timeStyle:"medium"});
let stamp=0,flight=null,last=0,poll=null,hasSample=false;
const text=(el,value)=>{if(el.textContent!==value)el.textContent=value;};
function cancelPoll(){if(poll!==null){clearTimeout(poll);poll=null;}}
function schedule(){cancelPoll();if(!document.hidden)poll=setTimeout(()=>{poll=null;void run();},interval);}
const display=(part,value,state="")=>{const node=el(part);text(node,value);if(node.dataset.state!==state)node.dataset.state=state;};
async function get(url,root,signal){
 const start=performance.now();
 try{
  const r=await fetch(url,{headers:root?undefined:{apikey:apiKey},credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal});
  const ms=Math.max(1,Math.round(performance.now()-start));
  if(!r.ok)return {up:false,label:"HTTP "+r.status+" · "+ms+" мс",reached:true};
  let d;try{d=await r.json();}catch{if(signal.aborted)return {up:false,label:"Тайм-аут"};return {up:false,label:"HTTP "+r.status+" · неверный JSON",reached:true};}
  const up=root?/^[1-9][0-9]{8,14}$/.test(String(d?.build??"")):d?.ok===true;
  return up?{up,label:"Доступен · "+Math.max(1,Math.round(performance.now()-start))+" мс",reached:true}:{up:false,label:"HTTP "+r.status+" · проверка не пройдена",reached:true};
 }catch{return {up:false,label:signal.aborted?"Тайм-аут":navigator.onLine===false?"Нет сети":"Сеть/CORS (нет доступного ответа)"};}
}
function explain(offline,p,m,b){
 if(m.up&&b.up&&!p.up)return "Сервер отвечает по обоим адресам, но страницы сайта не ответили.";
 if(m.up&&b.up)return "Оба адреса сервера отвечают.";
 if(m.up)return "Основной сервер отвечает. Резервный адрес не ответил.";
 if(b.up)return "Резервный сервер отвечает. Основной адрес не ответил.";
 if(m.reached||b.reached)return "API отвечает по HTTP, но серверная проверка не пройдена. Это не обязательно обрыв интернета.";
 if(p.up)return "Интернет до страниц сайта есть, но оба адреса API не дали доступного ответа.";
 if(offline)return "Браузер не видит подключения к сети, и ни один адрес сайта не ответил.";
 return "Браузер видит сеть, но ни один адрес сайта не ответил. Это не доказывает, что весь интернет недоступен.";
}
async function run(){
 if(document.hidden||flight)return;
 cancelPoll();
 last=Date.now();
 const run=++stamp,ctrl=new AbortController();flight=ctrl;test.disabled=true;
 const offline=navigator.onLine===false;display("device",offline?"Нет подключения":"Сеть подключена",offline?"bad":"");
 if(!hasSample){
  for(const part of ["pages","main","backup"])display(part,"Проверяем…");
  text(summary,"Проверяем доступ к сайту и серверу…");
 }
 const pageURL=new URL("./version.json",location.href);pageURL.searchParams.set("connection",String(Date.now()));
 const expire=setTimeout(()=>ctrl.abort(),15000);
 try{
  const results=await Promise.all([get(pageURL,true,ctrl.signal),get(primary,false,ctrl.signal),get(alternate,false,ctrl.signal)]);
  if(run!==stamp)return;
  const [p,m,b]=results;
  ["pages","main","backup"].forEach((part,i)=>{const result=results[i];display(part,result.label,result.up?"ok":"bad");});
  hasSample=true;
  const nowOffline=navigator.onLine===false;display("device",nowOffline?"Нет подключения":"Сеть подключена",nowOffline?"bad":"");
  text(summary,explain(nowOffline,p,m,b));
  const checked=dateFmt.format(new Date());
  text(time,"Проверено в "+checked+".");
  history.push([checked,...results.map(r=>r.up?"OK":r.label)]);if(history.length>5)history.shift();
  text(el("history"),"Последние проверки (страницы / основной API / резервный API): "+history.map(row=>row[0]+": "+row.slice(1).join(" / ")).join("; "));
 }finally{
  clearTimeout(expire);
  if(run===stamp){flight=null;test.disabled=false;schedule();}
 }
}
function pause(){cancelPoll();if(flight){stamp++;flight.abort();flight=null;test.disabled=false;}}
function restart(){pause();void run();}
test.onclick=run;
window.addEventListener("online",restart);window.addEventListener("offline",restart);
const wake=()=>{if(Date.now()-last>=4500)void run();};
window.addEventListener("focus",wake);
navigator.connection?.addEventListener?.("change",wake);
window.addEventListener("pageshow",e=>{if(e.persisted)void run();});
window.addEventListener("pagehide",pause);
document.addEventListener("visibilitychange",()=>{if(document.hidden)pause();else void run();});
void run();
})();
