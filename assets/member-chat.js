(async()=>{
 "use strict";
 if(location.origin!=="https://posedko863.github.io")return;
 const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-member-dialogs",key="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
 const el=id=>document.getElementById("member-"+id);
 const tokenPattern=/^[a-f0-9]{64}$/,uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/,login=/^[a-z0-9][a-z0-9_]{2,23}$/,messageId=/^[1-9][0-9]{0,17}$/;
 const guestKey="freeman-member-dialog-guest-v1";
 const parseHandle=v=>typeof v==="string"?v.trim().replace(/^@/,"").toLowerCase():"";
 const query=new URLSearchParams(location.search),initialId=query.get("id"),initialHandle=parseHandle(query.get("to"));
 let deep=uuid.test(initialId||"")?{id:initialId}:login.test(initialHandle)?{to:initialHandle}:null;
 const date=new Intl.DateTimeFormat("ru-RU",{dateStyle:"short",timeStyle:"short"});
 let route=null,auth=null,epoch=0,timer=null,loading=false,sending=false,available=false,threadId=null,listStamp="",msgStamp="",lastSend=null;
 let prior=null,seenOlder=false;
 const historyRows=new Map();
 const make=(tag,text)=>{const node=document.createElement(tag);if(typeof text==="string")node.textContent=text;return node;};
 function readAuth(){
  try{
   const owner=sessionStorage.getItem("freeman-owner-admin-window-v1"),team=sessionStorage.getItem("freeman-team-session-v1")||localStorage.getItem("freeman-team-session-v1");
   if(tokenPattern.test(owner||""))return {header:"x-moderator-key",token:owner};
   if(tokenPattern.test(team||""))return {header:"x-team-token",token:team};
   const guest=localStorage.getItem(guestKey);if(tokenPattern.test(guest||""))return {header:"x-guest-token",token:guest};
  }catch{}
  return null;
 }
 function same(a,b){return (a?.header??null)===(b?.header??null)&&(a?.token??null)===(b?.token??null);}
 const freshGuest=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,"0")).join("");
 function formatted(v){if(!v)return "";const d=new Date(v);return Number.isFinite(d.getTime())?date.format(d):"";}
 function label(row,fallback){if(!row)return fallback;const name=typeof row.name==="string"&&row.name.trim()?row.name.trim():fallback;
  return login.test(row.handle||"")?name+" (@"+row.handle+")":name;}
 function status(text){if(el("message-status").textContent!==text)el("message-status").textContent=text;}
 function active(a,g){return g===epoch&&same(a,readAuth());}
 async function req(a,q,body){
  const headers={apikey:key,[a.header]:a.token};if(body)headers["Content-Type"]="application/json";
  const r=await (window.freemanServerFetch||fetch)(endpoint+"?"+new URLSearchParams(q),{method:body?"POST":"GET",headers,body:body?JSON.stringify(body):undefined,
   credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(9000)});
  if(!r.ok){const e=new Error("Request failed");e.status=r.status;throw e;}
  return await r.json();
 }
 function clearViews(){
  listStamp=msgStamp="";el("message-list").replaceChildren();el("thread-list").replaceChildren();el("text").value="";
  threadId=null;lastSend=null;available=false;el("compose").hidden=true;el("send").disabled=true;el("conversation-title").textContent="Диалог";
  historyRows.clear();prior=null;seenOlder=false;el("older").hidden=true;
 }
 function showThreads(rows){
  const fingerprint=JSON.stringify(rows);if(fingerprint===listStamp)return;listStamp=fingerprint;
  el("thread-list").replaceChildren(...rows.filter(row=>row&&uuid.test(row.id||"")).map(row=>{
   const li=make("li"),button=make("button",label(row,"Собеседник")+(formatted(row.updated_at)?" · "+formatted(row.updated_at):""));
   button.type="button";button.onclick=()=>open({id:row.id},true);li.append(button);return li;
  }));
 }
 function showConversation(data,older){
  const person=data.target??data.thread,title=label(person,"Личный диалог");
  if(el("conversation-title").textContent!==title)el("conversation-title").textContent=title;
  threadId=uuid.test(data.thread?.id||"")?data.thread.id:route?.id??null;
  available=data.can_send===true;
  el("compose").hidden=!available;el("send").disabled=!available||sending;
  if(older||!seenOlder)prior=messageId.test(data.before||"")?data.before:null;if(older)seenOlder=true;
  el("older").hidden=!prior;
  const batch=Array.isArray(data.messages)?data.messages:[];
  for(const row of batch)if(row&&messageId.test(row.id||"")&&typeof row.text==="string")historyRows.set(row.id,row);
  const rows=[...historyRows.values()].sort((a,b)=>a.id.length-b.id.length||a.id.localeCompare(b.id));
  const fingerprint=JSON.stringify(rows);if(fingerprint!==msgStamp){
   msgStamp=fingerprint;
   el("message-list").replaceChildren(...rows.map(row=>{
    const li=make("li");li.className=row.mine===true?"member-message mine":"member-message";
    const time=make("time",formatted(row.created_at));li.append(make("strong",row.mine===true?"Ты":title),make("p",row.text),time);return li;
   }));
  }
  if(!available)status("Собеседник не принимает сообщения в этом режиме. Историю, если она есть, можно читать.");
  else status(rows.length?"":"Сообщений пока нет. Можешь написать первым.");
 }
 function schedule(){clearTimeout(timer);if(auth&&!document.hidden&&navigator.onLine!==false)timer=setTimeout(()=>void load(),15000);}
 async function load(older=false){
  if(!auth||loading||sending||document.hidden||navigator.onLine===false)return;
  const a=auth,g=epoch,selected=route,snapshot=older?prior:null;
  if(older&&!snapshot)return;
  loading=true;el("older").disabled=true;
  try{
   const data=await req(a,selected?{view:"conversation",...selected,...(snapshot?{before:snapshot}:{})}:{view:"threads"});
   if(!active(a,g))return;
   if(selected){showConversation(data,older);el("conversation").hidden=false;el("inbox").hidden=true;}
   else{const rows=Array.isArray(data.threads)?data.threads:[];showThreads(rows);
    el("inbox").hidden=false;el("conversation").hidden=true;status(rows.length?"":"У тебя пока нет диалогов.");}
  }catch(e){
   if(!active(a,g))return;
   if(e.status===401){
    epoch++;clearTimeout(timer);auth=null;clearViews();el("conversation").hidden=true;el("inbox").hidden=true;
    status(a.header==="x-guest-token"?"Гостевой доступ не подтверждён. Забудь его и начни заново.":"Сеанс закончился. Войди в аккаунт заново.");
   }else if(selected&&(e.status===404||e.status===403)){
    clearViews();el("conversation").hidden=false;el("inbox").hidden=true;status("Диалог недоступен.");
   }else status(e.status===429?"Слишком много запросов. Подожди немного.":"Не удалось загрузить личные сообщения. Повторим через несколько секунд.");
  }finally{if(g===epoch){loading=false;el("older").disabled=false;schedule();}}
 }
 function open(next,focus=false){
  if(sending)return;route=next;epoch++;loading=false;clearTimeout(timer);clearViews();
  if(focus){
   const q=new URLSearchParams(next??{});try{history.replaceState(null,"",location.pathname+(q.size?"?"+q:""));}catch{}
  }
  el("conversation").hidden=!next;el("inbox").hidden=Boolean(next);status("Загружаем…");
  if(focus&&next)el("conversation-title").focus();
  if(focus&&!next)el("handle").focus();
  void load();
 }
 function sync(){
  const a=readAuth();if(same(a,auth)&&auth){void load();return;}
  epoch++;clearTimeout(timer);auth=a;loading=sending=false;route=null;clearViews();
  const isGuest=a?.header==="x-guest-token";
  el("guest").hidden=Boolean(a)&&!isGuest;el("guest-on").hidden=Boolean(a);el("guest-off").hidden=!isGuest;
  el("inbox").hidden=el("conversation").hidden=true;
  if(a){const initial=deep;deep=null;open(initial);}
  else status("Войди в аккаунт или продолжи как гость.");
 }
 el("guest-on").onclick=()=>{
  if(readAuth())return;
  try{localStorage.setItem(guestKey,freshGuest());sync();}catch{status("Браузер не разрешает сохранить гостевой доступ.");}
 };
 el("guest-off").onclick=()=>{
  if(sending||!confirm("Забыть гостевой доступ? В этом браузере нельзя будет снова открыть прежние гостевые диалоги."))return;
  try{localStorage.removeItem(guestKey);sync();}catch{status("Не удалось забыть гостевой доступ.");}
 };
 el("find").onsubmit=e=>{
  e.preventDefault();if(!auth||sending)return;
  const to=parseHandle(el("handle").value);if(!login.test(to)){status("Введи логин от 3 до 24 латинских букв, цифр или знаков подчёркивания.");return;}
  open({to},true);
 };
 el("back").onclick=()=>open(null,true);
 el("older").onclick=()=>void load(true);
 el("compose").onsubmit=async e=>{
  e.preventDefault();const a=auth,selected=route,text=el("text").value.trim();
  if(!a||!selected||!available||sending||!same(a,readAuth())||!text||Array.from(text).length>1000)return;
  const stamp=JSON.stringify([selected,text]);
  const payload=lastSend?.stamp===stamp?lastSend.payload:{operation:"send",...(threadId?{id:threadId}:selected),text,nonce:crypto.randomUUID()};
  const g=++epoch;clearTimeout(timer);
  lastSend={stamp,payload};sending=true;loading=false;el("send").disabled=true;status("Отправляем…");
  try{
   await req(a,{},payload);
   if(!active(a,g))return;
   lastSend=null;if(el("text").value.trim()===text)el("text").value="";
   status("Сообщение отправлено.");
  }catch(e){
   if(active(a,g)){
    if(e.status===403){available=false;el("compose").hidden=true;}
    status(e.status===429?"Слишком много сообщений. Попробуй позже.":e.status===403?"Собеседник не принимает сообщения в этом режиме.":"Доставка не подтверждена. Повтор использует тот же номер сообщения.");
   }
   return;
  }finally{if(g===epoch){sending=false;el("send").disabled=!available;schedule();}}
  if(active(a,g))void load();
 };
 document.addEventListener("visibilitychange",()=>{if(document.hidden)clearTimeout(timer);else sync();});
 for(const event of ["storage","online","freeman-session-invalidated","freeman-server-restored"])window.addEventListener(event,sync);
 await window.FreemanSessionVault?.ready;sync();
})();
