(()=>{
 "use strict";
 if(location.origin!=="https://posedko863.github.io")return;
 const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-moderation-log", apikey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
 const by=id=>document.getElementById(id), section=by("log-section"), items=by("log-items"), status=by("log-status"), more=by("log-more"), refresh=by("log-refresh"),clear=by("log-clear");
 const rooms={chat:"Чат",comments:"Комментарии",chat_error:"Чат",comments_error:"Комментарии",support:"Обратная связь",governance:"Доступ команды",delegation:"Доступ команды"};
 const commandErrors={input:"Неверные параметры",denied:"Недостаточно прав",reason_required:"Не указана причина",not_found:"Профиль или сообщение не найдены",already_hidden:"Комментарий уже скрыт",banned:"Аккаунт заблокирован в чате",unavailable:"Не удалось выполнить команду",syntax:"Неверный формат команды",duration:"Срок вне допустимого диапазона"};
 const commands={ban:"Бан",mute:"Мут",unban:"Бан снят",unmute:"Мут снят",remove:"Удаление",restore:"Сообщение возвращено",support_message:"Новое обращение",support_reply:"Ответ администрации",revoke_staff_access:"Снят административный доступ",delegate_role:"Назначены младшие права"};
 const errors={not_own_action:"Можно изменять или снимать только своё наказание.",owner_protected:"Ограничение или скрытие владельца может отменить только владелец.",unauthorized:"Войди в аккаунт, чтобы открыть журнал.",denied:"Журнал доступен с уровня редактора.",rate:"Слишком много уточнений подряд. Попробуй через минуту.",limit:"Достигнут предел уточнений к этой записи.",not_found:"Запись больше недоступна.",input:"Укажи причину или уточнение, до 240 символов.",reason_required:"Укажи причину отмены.",superseded:"Есть более новое действие. Эту запись отменять нельзя.",inactive:"Наказание уже не действует.",not_reversible:"Это действие нельзя отменить."};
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
 let current=null,next=null,busy=false,clearing=false,generation=0;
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
  const res=await (window.freemanServerFetch||fetch)(endpoint+"?"+new URLSearchParams({offset:String(offset)}),{headers,method:body?"POST":"GET",body:body?JSON.stringify(body):undefined,cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",signal:AbortSignal.timeout(10000)});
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
  const card=el("li");card.className="event";card.dataset.logKey=record.source+":"+record.id;
  const head=el("span"),meta=el("p");head.className="event-head";meta.className="event-meta";
  const label=commands[record.command]||"Действие";
  const command=record.command==="remove"&&record.duration_seconds?"Временное скрытие":label;
  const pill=el("span",rooms[record.source]);pill.className="tag";
  const stamp=el("time",when(record.created_at));stamp.dateTime=String(record.created_at);
  head.append(el("strong",command),pill,stamp);
  meta.append(el("span","Кто: "+(record.command==="support_message"?"Участник":person(record.actor_is_owner,record.actor))));
  if(record.error_code){
   const flag=el("span","Не выполнено");flag.className="tag";head.insertBefore(flag,stamp);
   meta.append(el("span",commandErrors[record.error_code]||"Ошибка команды"));
   if(record.phase==="form")meta.append(el("span","Проверка формы"));
  }else if(record.source!=="support")meta.append(el("span",record.target?"Кого: @"+record.target:"Цель: гость или удалённый аккаунт"));
  const span=duration(record.duration_seconds);if(span)meta.append(el("span","Срок: "+span));
  const view=el("details"), title=el("summary"), body=el("div");
  view.className="event-details";title.className="event-summary";body.className="event-detail-body";title.append(head);
  const info=el("p");info.className="form-status";info.setAttribute("role","status");
  view.append(title,body);card.append(view);body.append(meta);
  const ref=record.item_id?" · "+(record.source==="chat"?"сообщение":"комментарий")+" №"+record.item_id:"";
  body.append(el("p","Запись №"+record.id+ref));
  if(record.reversed)body.append(el("p","Действие отменено."));
  if(record.reversal_of)body.append(el("p","Отмена записи №"+record.reversal_of+"."));
  if(typeof record.reason==="string"&&record.reason)body.append(el("p","Причина: "+record.reason));
  const notes=noteList(record);if(record.notes.length||record.can_note)body.append(notes);
  if(record.can_note){
   const panel=el("details"),form=el("form"),summary=el("summary","Добавить уточнение"),label=el("label","Уточнение (без личных данных)");
   form.className="note-form";
   const field=el("input");field.type="text";field.className="note-text";field.required=true;field.maxLength=240;
   const submit=el("button","Сохранить");submit.type="submit";
   const info=el("p");info.className="form-status";info.setAttribute("role","status");
   label.append(field);form.append(label,submit,info);panel.append(summary,form);body.append(panel);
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
  if(record.can_undo){
   const d=el("details"),toggle=el("summary","Отменить действие"),form=el("form"),label=el("label","Причина отмены");
   const input=el("input");input.type="text";input.maxLength=240;input.required=true;input.className="note-text";label.append(input);
   const button=el("button","Подтвердить отмену");button.type="submit";button.className="log-danger";
   form.className="note-form";form.append(label,button);d.append(toggle,form);body.append(d);
   form.onsubmit=async event=>{
    event.preventDefault();const reason=input.value.trim();if(!reason||button.disabled||!same(auth,choose()))return;
    if(!confirm("Отменить это действие модерации?"))return;
    button.disabled=true;
    try{await request(auth,0,{operation:"undo",source:record.source,event_id:record.id,body:reason});await load();if(same(auth,choose())&&!section.hidden)status.textContent="Действие отменено. Отмена добавлена в журнал.";}
    catch(err){info.textContent=errors[err.message]||"Не удалось отменить действие.";}finally{button.disabled=false;}
   };
  }
  if(record.can_delete){
   const button=el("button","Удалить из журнала");button.type="button";button.className="log-danger hide-entry";
   button.onclick=async()=>{
    if(button.disabled||!same(auth,choose())||!confirm("Убрать эту запись из журнала? Наказание останется без изменений."))return;
    button.disabled=true;
    try{await request(auth,0,{operation:"delete-entry",source:record.source,event_id:record.id});await load();if(same(auth,choose())&&!section.hidden)status.textContent="Запись убрана из журнала. Наказание не изменилось.";}
    catch(err){info.textContent=errors[err.message]||"Не удалось убрать запись.";}finally{button.disabled=false;}
   };
   body.append(button);
  }
  body.append(info);
  return card;
 }
 async function load(offset=0){
  const auth=current,turn=generation;if(!auth||busy||clearing||!same(auth,choose()))return;
  busy=true;refresh.disabled=more.disabled=clear.disabled=true;
  try{
   const data=await request(auth,offset);
   if(turn!==generation)return;
   if(!same(auth,choose())){start();return;}
   if(!Array.isArray(data.records))throw Error("invalid");
   const rendered=data.records.filter(r=>Object.hasOwn(rooms,r.source)&&Array.isArray(r.notes)).map(r=>entry(r,auth));
   if(offset===0){
    const opened=new Set(Array.from(items.querySelectorAll(".event-details[open]"),n=>n.parentElement.dataset.logKey));
    for(const item of rendered)if(opened.has(item.dataset.logKey))item.firstChild.open=true;
    items.replaceChildren(...rendered);
   }else items.append(...rendered);
   next=Number.isSafeInteger(data.next)?data.next:null;more.hidden=next===null;
   clear.hidden=data.owner!==true;section.hidden=false;status.textContent=items.childElementCount?"":"В журнале пока нет действий.";return true;
  }catch(err){
   if(turn!==generation)return;
   if([401,403].includes(err.status)){items.replaceChildren();section.hidden=true;}
   status.textContent=errors[err.message]||"Не удалось открыть журнал. Попробуй обновить страницу.";
  }finally{if(turn===generation){busy=false;refresh.disabled=more.disabled=clear.disabled=false;}}
 }
 function start(){
  generation++;current=choose();busy=false;clearing=false;next=null;clear.hidden=true;
  items.replaceChildren();section.hidden=true;more.hidden=true;
  by("log-account").href=current?.header==="x-moderator-key"?"admin.html?mode=owner":"team.html";
  if(current){status.textContent="Проверяем доступ…";void load();}
  else status.textContent=errors.unauthorized;
 }
 clear.onclick=async()=>{
  const auth=current,turn=generation;
  if(clear.hidden||clear.disabled||busy||clearing||auth?.header!=="x-moderator-key"||!same(auth,choose()))return;
  if(!window.confirm("Очистить весь журнал для всех, кто его видит? Это скроет прежние записи. Действующие наказания и техническая история сохранятся."))return;
  clearing=true;clear.disabled=refresh.disabled=more.disabled=true;
  status.textContent="Очищаем журнал…";
  try{
   const data=await request(auth,0,{operation:"clear-journal",confirm:true});
   if(turn!==generation||!same(auth,choose()))return;
   if(data.ok!==true)throw Error("invalid");
   items.replaceChildren();next=null;more.hidden=true;clearing=false;
   const loaded=await load();
   if(loaded&&turn===generation)status.textContent="Журнал очищен. Действующие наказания не изменились.";
  }catch(err){if(turn===generation)status.textContent=err.status===403?"Очистить журнал может только владелец.":"Не удалось подтвердить очистку. Обнови журнал.";}
  finally{if(turn===generation){clearing=false;clear.disabled=refresh.disabled=more.disabled=false;}}
 };
 refresh.onclick=()=>void load();
 window.addEventListener("freeman-server-restored",()=>{if(current&&!busy&&!clearing)void load();});
 more.onclick=()=>{if(next!==null)void load(next);};
 window.addEventListener("freeman-session-invalidated",()=>start());
 window.addEventListener("storage",()=>{if(!same(current,choose()))start();});
 document.addEventListener("visibilitychange",()=>{if(!document.hidden&&!same(current,choose()))start();});
 void(async()=>{await window.FreemanSessionVault?.ready;start();})();
})();
