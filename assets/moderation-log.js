(()=>{
 "use strict";
 if(location.origin!=="https://posedko863.github.io")return;
 const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-moderation-log", apikey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
 const by=id=>document.getElementById(id), section=by("log-section"), items=by("log-items"), status=by("log-status"), more=by("log-more"), refresh=by("log-refresh");
 const rooms={chat:"Чат",comments:"Комментарии"};
 const commands={ban:"Бан",mute:"Мут",unban:"Бан снят",unmute:"Мут снят",remove:"Удаление"};
 const errors={unauthorized:"Войди в аккаунт, чтобы открыть журнал.",denied:"Журнал доступен с уровня редактора.",rate:"Слишком много уточнений подряд. Попробуй через минуту.",limit:"Достигнут предел уточнений к этой записи.",not_found:"Запись больше недоступна.",input:"Введи текст уточнения, до 240 символов."};
 const timeframe=new Intl.DateTimeFormat("ru-RU",{dateStyle:"medium",timeStyle:"medium"});
 const el=(tag,text)=>{const e=document.createElement(tag);if(typeof text==="string")e.textContent=text;return e;};
 function choose(){
  try{
   const owner=sessionStorage.getItem("freeman-owner-admin-window-v1"), team=sessionStorage.getItem("freeman-team-session-v1")||localStorage.getItem("freeman-team-session-v1");
   if(/^[a-f0-9]{64}$/.test(owner||""))return {header:"x-moderator-key",token:owner};
   if(/^[a-f0-9]{64}$/.test(team||""))return {header:"x-team-token",token:team};
  }catch{}
  return null;
 }
 function same(a,b){return Boolean(a&&b&&a.header===b.header&&a.token===b.token);}
 let current=null,next=null,busy=false,generation=0;
 const person=(owner,login)=>owner?"Владелец":typeof login==="string"&&login?"@"+login:"Аккаунт недоступен";
 function when(v){const d=new Date(v);return Number.isFinite(d.getTime())?timeframe.format(d):"Дата не указана";}
 function duration(seconds){
  if(!Number.isSafeInteger(seconds)||seconds<=0)return "";
  const bits=[];let rest=seconds;
  for(const [n,label] of [[86400,"дн."],[3600,"ч."],[60,"мин."],[1,"сек."]]){
   const quantity=Math.floor(rest/n);if(quantity)bits.push(quantity+" "+label);rest%=n;
  }
  return bits.join(" ");
 }
 async function request(auth,offset=0,body=null){
  const headers={apikey,[auth.header]:auth.token};
  if(body)headers["Content-Type"]="application/json";
  const res=await fetch(endpoint+"?"+new URLSearchParams({offset:String(offset)}),{headers,method:body?"POST":"GET",body:body?JSON.stringify(body):undefined,cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(10000)});
  const data=await res.json().catch(()=>null);
  if(!res.ok||!data)throw Object.assign(Error(data?.error||"unavailable"),{status:res.status});
  return data;
 }
 function noteList(record){
  const details=el("details"),summary=el("summary",record.notes.length<10?"Уточнения · "+record.notes.length:"Последние 10 уточнений");details.append(summary);
  if(!record.notes.length){details.append(el("p","Уточнений пока нет."));return details;}
  const list=el("ul");list.className="notes";
  for(const note of record.notes){
   const row=el("li");row.append(el("small",person(note.actor_is_owner,note.actor)+" · "+when(note.created_at)),el("p",String(note.body||"")));list.append(row);
  }
  details.append(list);return details;
 }
 function entry(record,auth){
  const card=el("li");card.className="event";
  const head=el("div"),meta=el("p");head.className="event-head";meta.className="event-meta";
  const label=commands[record.command]||"Действие";
  const command=record.command==="remove"&&record.duration_seconds?"Временное скрытие":label;
  const pill=el("span",rooms[record.source]);pill.className="tag";
  const stamp=el("time",when(record.created_at));stamp.dateTime=String(record.created_at);
  head.append(el("strong",command),pill,stamp);
  meta.append(el("span","Кто: "+person(record.actor_is_owner,record.actor)),el("span",record.target?"Кого: @"+record.target:"Цель: гость или удалённый аккаунт"));
  const span=duration(record.duration_seconds);if(span)meta.append(el("span","Срок: "+span));
  card.append(head,meta);
  if(typeof record.reason==="string"&&record.reason)card.append(el("p","Причина: "+record.reason));
  const notes=noteList(record);if(record.notes.length||record.can_note)card.append(notes);
  if(record.can_note){
   const panel=el("details"),form=el("form"),summary=el("summary","Добавить уточнение"),label=el("label","Уточнение (без личных данных)");
   form.className="note-form";
   const field=el("input");field.type="text";field.className="note-text";field.required=true;field.maxLength=240;
   const submit=el("button","Сохранить");submit.type="submit";
   const info=el("p");info.className="form-status";info.setAttribute("role","status");
   label.append(field);form.append(label,submit,info);panel.append(summary,form);card.append(panel);
   form.onsubmit=async event=>{
    event.preventDefault();const body=field.value.trim();if(!body||submit.disabled||!same(auth,choose()))return;
    submit.disabled=true;info.textContent="Сохраняем…";
    try{
     await request(auth,0,{source:record.source,event_id:record.id,body});
     if(!same(auth,choose())){start();return;}
     field.value="";await load();
     if(same(auth,choose())&&!section.hidden)status.textContent="Уточнение сохранено.";
    }catch(err){if(err.status===401||!same(auth,choose())){start();return;}info.textContent=err.status===403?"Нет права добавлять уточнения к этой записи.":(errors[err.message]||"Не удалось сохранить уточнение.");}
    finally{submit.disabled=false;}
   };
  }
  return card;
 }
 async function load(offset=0){
  const auth=current,turn=generation;if(!auth||busy||!same(auth,choose()))return;
  busy=true;refresh.disabled=more.disabled=true;
  try{
   const data=await request(auth,offset);
   if(turn!==generation)return;
   if(!same(auth,choose())){start();return;}
   if(!Array.isArray(data.records))throw Error("invalid");
   const rendered=data.records.filter(r=>Object.hasOwn(rooms,r.source)&&Array.isArray(r.notes)).map(r=>entry(r,auth));
   if(offset===0)items.replaceChildren(...rendered);else items.append(...rendered);
   next=Number.isSafeInteger(data.next)?data.next:null;more.hidden=next===null;
   section.hidden=false;status.textContent=items.childElementCount?"":"В журнале пока нет действий.";
  }catch(err){
   if(turn!==generation)return;
   if([401,403].includes(err.status)){items.replaceChildren();section.hidden=true;}
   status.textContent=errors[err.message]||"Не удалось открыть журнал. Попробуй обновить страницу.";
  }finally{if(turn===generation){busy=false;refresh.disabled=more.disabled=false;}}
 }
 function start(){
  generation++;current=choose();busy=false;next=null;
  items.replaceChildren();section.hidden=true;more.hidden=true;
  by("log-account").href=current?.header==="x-moderator-key"?"admin.html?mode=owner":"team.html";
  if(current){status.textContent="Проверяем доступ…";void load();}
  else status.textContent=errors.unauthorized;
 }
 refresh.onclick=()=>void load();
 more.onclick=()=>{if(next!==null)void load(next);};
 window.addEventListener("freeman-session-invalidated",()=>start());
 window.addEventListener("storage",()=>{if(!same(current,choose()))start();});
 document.addEventListener("visibilitychange",()=>{if(!document.hidden&&!same(current,choose()))start();});
 void(async()=>{await window.FreemanSessionVault?.ready;start();})();
})();
