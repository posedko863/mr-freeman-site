(async()=>{
 "use strict";
 if(location.origin!=="https://posedko863.github.io")return;
 const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-staff-contact",apikey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
 const by=id=>document.getElementById(id),inbox=by("support-inbox"),dialog=by("support-dialog"),threads=by("support-threads"),
 messages=by("support-messages"),form=by("support-form"),body=by("support-body"),send=by("support-send"),status=by("support-status"),older=by("support-older");
 const date=new Intl.DateTimeFormat("ru-RU",{dateStyle:"short",timeStyle:"short"});
 let current=null,thread=null,isStaff=false,previous=null,version=0,loading=false,posting=false,timer=null;
 const drafts=new Map(),rows=new Map();
 let requestedThread=new URLSearchParams(location.search).get("thread");
 if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(requestedThread||""))requestedThread=null;
 function node(tag,text){const e=document.createElement(tag);if(typeof text==="string")e.textContent=text;return e;}
 function auth(){
  try{
   const owner=sessionStorage.getItem("freeman-owner-admin-window-v1"),member=sessionStorage.getItem("freeman-team-session-v1")||localStorage.getItem("freeman-team-session-v1");
   if(/^[a-f0-9]{64}$/.test(owner||""))return {header:"x-moderator-key",token:owner};
   if(/^[a-f0-9]{64}$/.test(member||""))return {header:"x-team-token",token:member};
  }catch{}
  return null;
 }
 const same=(a,b)=>Boolean(a&&b&&a.header===b.header&&a.token===b.token);
 function when(s){const d=new Date(s);return Number.isFinite(d.getTime())?date.format(d):"";}
 async function req(a,q={},payload=null){
  const headers={apikey,[a.header]:a.token};if(payload)headers["Content-Type"]="application/json";
  const r=await (window.freemanServerFetch||fetch)(endpoint+"?"+new URLSearchParams(q),{method:payload?"POST":"GET",headers,body:payload?JSON.stringify(payload):undefined,cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(9000)});
  const data=await r.json().catch(()=>null);if(!r.ok||!data)throw Object.assign(Error(data?.error||"unavailable"),{status:r.status});return data;
 }
 function schedule(){clearTimeout(timer);if(current&&!document.hidden)timer=setTimeout(()=>void load(),15000);}
 function keepDraft(){drafts.set(thread||"self",body.value);}
 function showInbox(data){
  isStaff=true;by("support-title").textContent="Переписка с участниками";
  dialog.hidden=true;inbox.hidden=false;
  const nodes=data.threads.map(t=>{
   const li=node("li"),b=node("button",(t.display_name||"Участник")+(t.awaiting?" · ждёт ответа":"")+" · "+when(t.updated_at));b.type="button";
   b.onclick=()=>{keepDraft();thread=t.id;version++;loading=false;previous=null;rows.clear();messages.replaceChildren();body.value=drafts.get(thread)||"";void load();};
   li.append(b);return li;
  });
  threads.replaceChildren(...nodes);status.textContent=nodes.length?"":"Обращений пока нет.";
 }
 function merge(data,prepend){
  if(!Array.isArray(data.messages))throw Error("invalid");
  if(!rows.size||prepend)previous=data.before;
  const existing=new Set(rows.keys());for(const m of data.messages)rows.set(m.id,m);
  const sorted=[...rows.values()].sort((a,b)=>a.id.length-b.id.length||a.id.localeCompare(b.id));
  if(sorted.some(m=>!existing.has(m.id))||messages.childElementCount!==sorted.length){
   messages.replaceChildren(...sorted.map(m=>{
    const li=node("li");if(m.from_staff)li.className="from-staff";
    const label=m.from_staff?(m.staff_name||"Администрация"):(data.staff?(data.thread?.display_name||"Участник"):"Ты");
    const sender=node("strong",label+" · ");sender.className="support-sender";
    li.append(sender,node("time",when(m.created_at)),node("p",m.body));return li;
   }));
  }
  older.hidden=!previous;
 }
 async function load(more=false){
  if(!current||loading||posting||document.hidden)return;
  const a=current,g=version,wanted=thread;loading=true;older.disabled=true;
  try{
   const q={};if(wanted)q.thread=wanted;if(more&&previous)q.before=previous;
   const data=await req(a,q);
   if(g!==version||!same(a,auth()))return;
   if(data.staff&&Array.isArray(data.threads)){
    if(requestedThread&&data.threads.some(x=>x.id===requestedThread)){thread=requestedThread;requestedThread=null;loading=false;await load();return;}
    requestedThread=null;showInbox(data);return;
   }
   isStaff=data.staff===true;
   if(isStaff)by("support-dialog-title").textContent=data.thread?.display_name||"Диалог";
   by("support-back").hidden=!isStaff;
   inbox.hidden=true;dialog.hidden=false;merge(data,more);
   status.textContent=rows.size?"":"Сообщений пока нет. Можешь написать первым.";
  }catch(err){
   if(g!==version)return;
   if(err.status===401){dialog.hidden=inbox.hidden=true;by("support-login").hidden=false;status.textContent="Войди в аккаунт, чтобы открыть переписку.";current=null;}
   else if(err.status===404&&isStaff){thread=null;version++;loading=false;void load();}
   else status.textContent="Не удалось загрузить переписку. Попробуй ещё раз.";
  }finally{if(g===version){loading=false;older.disabled=false;schedule();}}
 }
 function start(){
  version++;clearTimeout(timer);const next=auth();if(!same(next,current)){drafts.clear();body.value="";thread=null;isStaff=false;}
  current=next;loading=false;posting=false;previous=null;rows.clear();messages.replaceChildren();threads.replaceChildren();
  dialog.hidden=inbox.hidden=true;by("support-login").hidden=Boolean(current);
  status.textContent=current?"Загружаем переписку…":"Войди в аккаунт, чтобы написать администрации.";
  if(current)void load();
 }
 form.onsubmit=async e=>{
  e.preventDefault();const a=current,g=version,value=body.value.trim();
  if(!a||!value||posting||!same(a,auth())||(isStaff&&!thread))return;
  posting=true;send.disabled=true;status.textContent="Отправляем…";
  try{
   const payload={body:value};if(isStaff)payload.thread=thread;
   await req(a,{},payload);
   if(g!==version||!same(a,auth()))return;
   if(body.value.trim()===value)body.value="";keepDraft();status.textContent="Сообщение отправлено.";
  }catch(err){if(g===version)status.textContent=err.status===429?"Слишком много сообщений. Подожди минуту.":"Не удалось подтвердить отправку. Проверь диалог перед повтором.";}
  finally{if(g===version){posting=false;send.disabled=false;void load();}}
 };
 by("support-back").onclick=()=>{if(posting)return;keepDraft();thread=null;rows.clear();version++;loading=false;void load();};
 older.onclick=()=>{if(previous)void load(true);};
 document.addEventListener("visibilitychange",()=>{if(document.hidden)clearTimeout(timer);else if(!same(current,auth()))start();else void load();});
 window.addEventListener("storage",()=>{if(!same(current,auth()))start();});
 window.addEventListener("freeman-server-restored",()=>{
  if(document.hidden)return;
  if(!current||!same(current,auth()))start();else void load();
 });
 window.addEventListener("freeman-session-invalidated",start);
 await window.FreemanSessionVault?.ready;start();
})();
