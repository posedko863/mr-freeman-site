(()=>{
 "use strict";
 if(location.origin!=="https://posedko863.github.io")return;
 const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-chat";
 const apikey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
 const keys={owner:"freeman-owner-admin-window-v1",team:"freeman-team-session-v1"};
 const by=id=>document.getElementById(id), list=by("chat-messages"), form=by("chat-form"), text=by("chat-text"), send=by("chat-send"), status=by("chat-status"), action=by("chat-action"), refresh=by("chat-refresh"), suggestions=by("chat-suggestions");
 if(!list||!form||!text||!send)return;
 const el=(tag,label)=>{const x=document.createElement(tag);if(typeof label==="string")x.textContent=label;return x;};
 function tokenFrom(area,key){try{const value=window[area].getItem(key)||"";return /^[a-f0-9]{64}$/.test(value)?value:"";}catch{return "";}}
 function choose(){
  const owner=tokenFrom("sessionStorage",keys.owner);
  const team=tokenFrom("sessionStorage",keys.team)||tokenFrom("localStorage",keys.team);
  return owner?{mode:"owner",token:owner}:team?{mode:"team",token:team}:null;
 }
 const same=(a,b)=>Boolean(a&&b&&a.mode===b.mode&&a.token===b.token);
 const patterns={handle:/^[a-z0-9_]{1,32}$/i,id:/^[A-Za-z0-9-]{1,80}$/};
 const palette=new Set(["red","pink","orange","gold","green","purple"]);
 const refreshInterval=5000;
 const renderedRows=new Map();
 const durations=[[5,"5 минут"],[15,"15 минут"],[60,"1 час"],[1440,"1 сутки"],[10080,"7 суток"],[null,"Навсегда"]];
 const labels={mute:"Ограничить отправку",ban:"Заблокировать доступ",remove:"Скрыть / удалить"};
 let auth=null,valid=false,canSend=false,poll=null,fetching=null,posting=false,blocked=false,blockedUntil=0,lastDraw="",handles=[],mentionState=null,followNext=false;
 const stop=()=>{if(poll!==null){clearTimeout(poll);poll=null;}};
 function clearMessages(){window.freemanSessionClock?.(by("chat-session-clock"),"",null);list.replaceChildren();renderedRows.clear();lastDraw="";followNext=false;handles=[];action.textContent="";clearMentions();valid=false;canSend=false;}
 function controls(){send.disabled=!valid||!canSend||posting||!text.value.trim();text.disabled=!valid||!canSend;refresh.disabled=Boolean(fetching);}
 function gate(reason="",revoke=false){
  const old=auth;
  auth=null;blocked=false;blockedUntil=0;stop();fetching?.controller.abort();clearMessages();if(old){text.value="";count();}
  by("chat-room").hidden=true;by("chat-unavailable").hidden=true;by("chat-signin").hidden=false;
  by("chat-account").href="team.html";status.textContent=reason;controls();
  if(revoke&&old){const key=keys[old.mode];
   for(const area of old.mode==="owner"?["sessionStorage"]:["sessionStorage","localStorage"]){
    try{if(tokenFrom(area,key)===old.token)window[area].removeItem(key);}catch{}
   }
   if(old.mode==="owner")try{sessionStorage.removeItem("freeman-owner-comment-session-v1");}catch{}
   void window.FreemanSessionVault?.clear(old.mode,old.token);
  }
 }
 function timeLabel(value){
  const d=new Date(value);if(!Number.isFinite(d.getTime())||!value)return "";
  return new Intl.DateTimeFormat("ru-RU",{dateStyle:"short",timeStyle:"short"}).format(d);
 }
 function unavailable(reason,isBan=false){
  if(isBan){stop();blocked=true;}
  clearMessages();by("chat-signin").hidden=true;by("chat-room").hidden=true;by("chat-unavailable").hidden=false;
  by("chat-unavailable-reason").textContent=reason;status.textContent="";controls();
 }
 function showAccessProblem(code,payload){
  if(code===401){gate("Сеанс закончился или вход не подтверждён. Войди снова.",true);return true;}
  if(code===403&&payload?.error==="banned"){
   const until=timeLabel(payload.until);blockedUntil=Date.parse(payload.until||"")||0;
   unavailable(until?"Доступ к чату ограничен до "+until+".":"Доступ к чату заблокирован.",true);schedule();return true;
  }
  if(code===403){
   unavailable("У этого аккаунта пока нет доступа к чату. Проверь состояние аккаунта.",true);return true;
  }
  return false;
 }
 async function api(current,operation,payload,signal){
  const headers={apikey,[current.mode==="owner"?"x-moderator-key":"x-team-token"]:current.token};
  const options={method:operation?"POST":"GET",headers,credentials:"omit",cache:"no-store",signal};
  if(operation){headers["Content-Type"]="application/json";options.body=JSON.stringify({operation,...payload});}
  const response=await fetch(endpoint,options);
  const data=await response.json().catch(()=>({}));
  return {code:response.status,ok:response.ok,data};
 }
 function canContinue(current){if(!same(auth,current))return false;if(!same(current,choose())){gate("Вход изменился. Открой аккаунт и вернись в чат.");return false;}return true;}
 function clearMentions(){suggestions.hidden=true;suggestions.replaceChildren();mentionState=null;}
 function updateMentions(){
  clearMentions();if(!valid||!canSend||text.selectionStart!==text.selectionEnd)return;
  const end=text.selectionStart, before=text.value.slice(0,end);
  const m=/(?:^|\s)@([a-z0-9_]{0,32})$/i.exec(before);if(!m)return;
  const start=end-m[1].length-1, term=m[1].toLowerCase();
  const match=handles.filter(x=>x.handle.toLowerCase().startsWith(term)).slice(0,5);
  if(!match.length)return;mentionState={start,end};
  for(const person of match){
   const label=el("button","@"+person.handle+" · "+person.name);label.type="button";
   label.addEventListener("pointerdown",e=>e.preventDefault());
   label.onclick=()=>{const cursor=mentionState;if(!cursor)return;
    const value="@"+person.handle+" ", rest=text.value.slice(cursor.end);
    if(cursor.start+value.length+rest.length>600)return;
    text.setRangeText(value,cursor.start,cursor.end,"end");text.focus();clearMentions();count();
   };
   suggestions.append(label);
  }
  suggestions.hidden=false;
 }
 function count(){by("chat-counter").textContent=text.value.length+" / 600";controls();}
 function appendMessageText(parent,value){
  let last=0;
  for(const m of value.matchAll(/(^|[^a-z0-9_@])(@[a-z0-9_]{1,32})(?![a-z0-9_])/gi)){
   const index=m.index+m[1].length;
   parent.append(document.createTextNode(value.slice(last,index)));
   const mention=el("mark",m[2]);mention.className="mention";parent.append(mention);last=index+m[2].length;
  }
  parent.append(document.createTextNode(value.slice(last)));
 }
 function messageFrom(data){
  if(!patterns.id.test(data?.id||"")||typeof data?.text!=="string"||typeof data?.name!=="string")return null;
  return {id:String(data.id),text:data.text.slice(0,600),name:data.name.slice(0,100),handle:patterns.handle.test(data.handle||"")?data.handle:"",kind:["owner","admin","member"].includes(data.kind)?data.kind:"member",level:/^(?:[1-4]|М|И)$/.test(String(data.level))?String(data.level):"",color:palette.has(data.color)?data.color:"",created_at:data.created_at,can_mute:data.can_mute===true,can_ban:data.can_ban===true,can_remove:data.can_remove===true,can_remove_permanent:data.can_remove_permanent===true,can_mute_permanent:data.can_mute_permanent===true};
 }
 function messageElement(row,me,remembered){
  const li=el("li");li.className="chat-message";li.dataset.messageId=row.id;
  const meta=el("div");meta.className="meta";
  const nick=el("strong",row.name);nick.className="nick";nick.dataset.kind=row.kind;if(row.kind==="admin"&&row.color)nick.dataset.color=row.color;meta.append(nick);
  if(row.kind==="admin"&&row.level){const level=el("span",row.level);level.className="level";level.title=row.level==="М"?"Модератор":row.level==="И"?"Индивидуальные права":"Уровень "+row.level;level.setAttribute("aria-label",level.title);meta.append(level);}
  if(row.handle){const handle=el("span","@"+row.handle);handle.className="handle";meta.append(handle);}
  if(row.handle.toLowerCase()===me.handle.toLowerCase()&&row.handle){const own=el("span","Вы");own.className="own";meta.append(own);}
  const date=timeLabel(row.created_at);if(date){const stamp=el("time",date);stamp.dateTime=String(row.created_at);meta.append(stamp);}
  const paragraph=el("p");appendMessageText(paragraph,row.text);li.append(meta,paragraph);
  if(row.can_mute||row.can_ban||row.can_remove){
   const details=el("details");details.className="moderation";details.open=Boolean(remembered);
   details.open=Boolean(remembered);details.append(el("summary","Действия модератора"));
   const buttons=el("div");buttons.className="actions";
   for(const name of ["mute","ban","remove"]){if(!row["can_"+name])continue;
    const forever=name==="remove"&&row.can_remove_permanent;
    const group=el("div");group.className="moderation-action";
    const actionLabel=name==="remove"&&!forever?"Скрыть сообщение":labels[name];
    const durationLabel=el("label",actionLabel+": срок"),select=el("select");select.dataset.duration=name;
    for(const [minutes,label] of durations){if(minutes===null&&!forever)continue;const item=el("option",label);item.value=minutes===null?"never":String(minutes);select.append(item);}
    select.value=[...select.options].some(x=>x.value===remembered?.[name])?remembered[name]:"15";
    durationLabel.append(select);group.append(durationLabel);
    const b=el("button",actionLabel);b.type="button";if(name!=="mute")b.className="danger";
    b.onclick=()=>{const duration=select.value==="never"?null:Number(select.value);if(duration===null&&!forever)return;
     if(duration!==null&&!durations.some(([n])=>n===duration))return;
     const wording=select.options[select.selectedIndex]?.textContent||"";
     const effect=name==="remove"?(duration===null?"Удалить сообщение навсегда?":"Скрыть сообщение на срок: "+wording+"?"):labels[name]+" для @"+(row.handle||row.name)+(duration===null?" навсегда?":" на срок: "+wording+"?");
     if(window.confirm(effect))void post("moderate",{command:name,id:row.id,minutes:duration});
    };group.append(b);buttons.append(group);
   }
   details.append(buttons);li.append(details);
  }
  return li;
 }
 function reconcile(rows,me){
  const ids=new Set(rows.map(row=>row.id)), focused=document.activeElement;
  const oldFocus=focused&&list.contains(focused)?focused:null;
  const focusId=oldFocus?.closest("[data-message-id]")?.dataset.messageId;
  const open=Boolean(list.querySelector("details[open]"));
  const readingOrEditing=open||Boolean(oldFocus)||focused===text||!suggestions.hidden;
  const nearBottom=list.scrollHeight-list.scrollTop-list.clientHeight<45;
  const stick=followNext||!list.childElementCount||(!readingOrEditing&&nearBottom);
  followNext=false;
  const oldTop=list.scrollTop;
  const viewTop=list.getBoundingClientRect().top;
  let anchor=null;
  if(!stick){
   for(const child of list.children){
    if(ids.has(child.dataset.messageId)&&child.getBoundingClientRect().bottom>viewTop){
     anchor={id:child.dataset.messageId,offset:child.getBoundingClientRect().top-viewTop};break;
    }
   }
  }
  let restoreFocus=null;
  for(const [id,old] of renderedRows){
   if(!ids.has(id)){old.el.remove();renderedRows.delete(id);}
  }
  let cursor=list.firstElementChild;
  for(const row of rows){
   const stamp=JSON.stringify([row,me.handle]), old=renderedRows.get(row.id);
   let element=old?.el;
   if(!old||old.stamp!==stamp){
    const details=element?.querySelector("details[open]");
    const remembered=details?Object.fromEntries(Array.from(details.querySelectorAll("select"),x=>[x.dataset.duration,x.value])):null;
    const updated=messageElement(row,me,remembered);
    if(focusId===row.id&&oldFocus){
     const mode=oldFocus.closest(".moderation-action")?.querySelector("select")?.dataset.duration;
     if(mode){
      const group=Array.from(updated.querySelectorAll(".moderation-action")).find(g=>g.querySelector("select").dataset.duration===mode);
      restoreFocus=group?.querySelector(oldFocus.tagName.toLowerCase())??null;
     }else if(oldFocus.tagName==="SUMMARY"){restoreFocus=updated.querySelector("summary");}
    }
    if(element){
     element.replaceWith(updated);
     if(cursor===element)cursor=updated;
    }
    element=updated;
    renderedRows.set(row.id,{stamp,el:element});
   }
   if(element!==cursor)list.insertBefore(element,cursor);
   cursor=element.nextElementSibling;
  }
  if(restoreFocus&&document.activeElement!==oldFocus)restoreFocus.focus({preventScroll:true});
  if(stick)list.scrollTop=list.scrollHeight;
  else if(anchor&&renderedRows.has(anchor.id)){
   const after=renderedRows.get(anchor.id).el.getBoundingClientRect().top-list.getBoundingClientRect().top;
   list.scrollTop+=after-anchor.offset;
  }else list.scrollTop=oldTop;
 }
 function render(payload){
  if(!Array.isArray(payload.messages)||typeof payload.me?.handle!=="string"||typeof payload.me?.name!=="string")throw Error("Invalid chat response");
  const me={handle:payload.me.handle.slice(0,32),name:payload.me.name.slice(0,100)};
  const rows=payload.messages.map(messageFrom).filter(Boolean);
  const fromRecent=new Map();for(const row of rows.slice().reverse())if(row.handle&&!fromRecent.has(row.handle.toLowerCase()))fromRecent.set(row.handle.toLowerCase(),{handle:row.handle,name:row.name});handles=[...fromRecent.values()];
  by("chat-signin").hidden=true;by("chat-unavailable").hidden=true;by("chat-room").hidden=false;
  const signature=JSON.stringify([rows,me]);
  if(signature!==lastDraw||followNext){reconcile(rows,me);lastDraw=signature;}
  by("chat-account-label").textContent="Вы в чате как "+me.name+(patterns.handle.test(me.handle)?" (@"+me.handle+")":"");
  by("chat-empty").hidden=rows.length!==0;
  valid=true;canSend=payload.can_send===true;
  if(auth)window.freemanSessionClock?.(by("chat-session-clock"),auth.mode,auth.token);
  by("chat-signin").hidden=true;by("chat-unavailable").hidden=true;by("chat-room").hidden=false;
  status.textContent="";
  if(!canSend){const until=timeLabel(payload.muted_until);action.textContent=until?"Отправка сообщений ограничена до "+until+".":"Сейчас можно читать чат, но нельзя отправлять сообщения.";}
  controls();if(!suggestions.hidden)updateMentions();
 }
 function schedule(delay=refreshInterval){
  stop();if(!auth||document.hidden)return;
  if(blocked){if(!blockedUntil)return;poll=setTimeout(()=>{poll=null;blocked=false;blockedUntil=0;void load();},Math.max(200,blockedUntil-Date.now()+200));return;}
  poll=setTimeout(()=>{poll=null;void load();},delay);
 }
 async function load(){
  const current=auth;if(!current||blocked||document.hidden||fetching||posting||!canContinue(current))return;
  stop();
  const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),15000), job={controller};
  fetching=job;controls();
  try{
   const r=await api(current,null,null,controller.signal);if(!canContinue(current))return;
   if(showAccessProblem(r.code,r.data))return;
   if(!r.ok)throw Error("Chat unavailable");
   render(r.data);
  }catch{
   if(same(auth,current)&&!document.hidden){if(!valid)unavailable("Не удалось открыть чат. Попробуй ещё раз.");else status.textContent="Не удалось обновить чат. Попробуем ещё раз.";}
  }finally{
   clearTimeout(timer);if(fetching===job)fetching=null;
   controls();if(same(auth,current))schedule();
  }
 }
 async function post(operation,payload){
  const current=auth;if(!current||posting||!valid||!canContinue(current)||(operation==="send"&&!canSend))return;
  stop();posting=true;fetching?.controller.abort();controls();action.textContent=operation==="send"?"Отправляем…":"Применяем действие…";
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000);
  try{
   const r=await api(current,operation,payload,controller.signal);if(!canContinue(current))return;
   if(r.code===403&&r.data?.error==="muted"){const until=timeLabel(r.data.until);canSend=false;action.textContent=until?"Отправка ограничена до "+until+".":"Сейчас можно читать чат, но нельзя отправлять сообщения.";return;}
   if(r.code===403&&r.data?.error==="denied"){action.textContent="У тебя нет прав на это действие.";return;}
   if(showAccessProblem(r.code,r.data))return;
   if(!r.ok){if(r.code===429)action.textContent="Слишком много запросов. Попробуй чуть позже.";else if(r.code===409)action.textContent="Сообщение или права изменились. Обнови чат.";else if(r.code===422)action.textContent="Проверь текст или выбранный срок.";else action.textContent="Не удалось выполнить действие.";return;}
   if(operation==="send"){if(text.value.trim()===payload.text)text.value="";clearMentions();count();followNext=true;action.textContent="Сообщение отправлено.";}
   else action.textContent="Действие выполнено.";
  }catch{if(canContinue(current))action.textContent=operation==="send"?"Не удалось подтвердить отправку. Сначала обнови чат, чтобы не отправить дважды.":"Не удалось подтвердить действие. Обнови чат.";}
  finally{clearTimeout(timer);posting=false;controls();if(same(auth,current))schedule(0);}
 }
 form.addEventListener("submit",event=>{event.preventDefault();const value=text.value.trim();if(value&&value.length<=600)void post("send",{text:value});});
 text.addEventListener("input",()=>{count();updateMentions();});text.addEventListener("click",updateMentions);
 text.addEventListener("keyup",event=>{if(event.key==="Escape")clearMentions();else if(event.key==="ArrowLeft"||event.key==="ArrowRight")updateMentions();});
 refresh.onclick=()=>void load();
 by("chat-retry").onclick=()=>{blocked=false;blockedUntil=0;void load();};
 document.addEventListener("visibilitychange",()=>{if(document.hidden){stop();fetching?.controller.abort();}else if(auth&&canContinue(auth)){if(blocked)schedule();else void load();}});
 window.addEventListener("freeman-session-invalidated",event=>{if(event.detail?.mode===auth?.mode)gate("Сеанс завершён. Войди снова.");});
 window.addEventListener("pageshow",event=>{if(event.persisted&&auth&&canContinue(auth)&&!blocked)void load();});
 void(async()=>{await window.FreemanSessionVault?.ready;auth=choose();if(!auth){gate();return;}if(auth.mode==="owner")by("chat-account").href="admin.html?mode=owner";void load();})();
})();