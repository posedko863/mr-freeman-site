(()=>{
 "use strict";
 if(location.origin!=="https://posedko863.github.io")return;
 const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-chat";
 const apikey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
 if(location.hash==="#chat-preferences")document.getElementById("chat-preferences")?.setAttribute("open","");
 let linkedMessage=new URLSearchParams(location.search).get("message");
 if(!/^[1-9][0-9]{0,17}$/.test(linkedMessage||""))linkedMessage=null;
 const keys={owner:"freeman-owner-admin-window-v1",team:"freeman-team-session-v1"};
 let voiceUI;
 const voiceNonces=new WeakMap();
 const by=id=>document.getElementById(id), list=by("chat-messages"), form=by("chat-form"), text=by("chat-text"), send=by("chat-send"), status=by("chat-status"), action=by("chat-action"), refresh=by("chat-refresh"), suggestions=by("chat-suggestions");
 if(!list||!form||!text||!send)return;
 const unreadUI=window.FreemanChatUnread?.create(list);
 async function reactionApi(ids,payload,signal){
  const current=auth;if(!current||!canContinue(current))throw Error("No chat session");
  const headers={apikey,[current.mode==="owner"?"x-moderator-key":"x-team-token"]:current.token};
  if(payload)headers["Content-Type"]="application/json";
  return (window.freemanServerFetch||fetch)(endpoint+"-reactions"+(ids?"?"+new URLSearchParams({ids:ids.join(",")}):""),{method:payload?"POST":"GET",headers,signal,
   body:payload?JSON.stringify(payload):undefined,cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",redirect:"error"});
 }
 const reactionUI=window.FreemanChatReactions?.create({canRead:()=>!!auth&&valid&&!blocked,canWrite:()=>!!auth&&valid&&!blocked&&canSend,
  get:(ids,signal)=>reactionApi(ids,null,signal),set:(id,emoji,signal)=>reactionApi(null,{id,emoji},signal),
  report:message=>{action.textContent=message;}});
 
 const commandButton=by("chat-command-button"),commandMenu=by("chat-command-menu"),commandChoices=by("chat-command-choices"),
 commandEntry=by("chat-command-entry"),commandInput=by("chat-command-text"),commandApply=by("chat-command-apply"),commandHelp=by("chat-command-help"),commandStatus=by("chat-command-status");
 let editRequest=null,editChecked=0,editStamp="",editMarks=new Set(),editDialog=null;
 async function editApi(current,query,payload,signal){
  const headers={apikey,[current.mode==="owner"?"x-moderator-key":"x-team-token"]:current.token};
  if(payload)headers["Content-Type"]="application/json";
  return (window.freemanServerFetch||fetch)(endpoint+"-edits"+(query?"?"+new URLSearchParams(query):""),{method:payload?"POST":"GET",headers,signal,
   body:payload?JSON.stringify(payload):undefined,cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",redirect:"error"});
 }
 function paintEditMarks(){
  for(const [id,{el:row}] of renderedRows){
   const badge=row.querySelector("[data-chat-edited]");
   if(badge)badge.hidden=!editMarks.has(id);
  }
 }
 function clearEditState(){
  editRequest?.abort();editRequest=null;editChecked=0;editStamp="";editMarks.clear();editDialog?.close();
 }
 function readEditMarks(rows){
  const texts=rows.filter(r=>!r.voice&&!r.deleted_by_author).slice(-50),ids=texts.map(r=>r.id).filter(replyId),current=auth;
  if(!ids.length||!current||document.hidden)return;
  const key=JSON.stringify(texts.map(r=>[r.id,r.text]));
  if(key===editStamp&&(editRequest||Date.now()-editChecked<15000))return;
  editRequest?.abort();const c=new AbortController();editRequest=c;editStamp=key;
  const timer=setTimeout(()=>c.abort(new DOMException("Timeout","TimeoutError")),9000);
  void (async()=>{
   try{
    const r=await editApi(current,{ids:ids.join(",")},null,c.signal);
    if(!r.ok)return;
    const data=await r.json();if(c.signal.aborted||!same(auth,current)||!Array.isArray(data.edits))return;
    const allowed=new Set(ids);editMarks=new Set(data.edits.filter(id=>allowed.has(id)));
    editChecked=Date.now();paintEditMarks();
   }catch{}finally{clearTimeout(timer);if(editRequest===c)editRequest=null;}
  })();
 }
 function showEditor(row,trigger){
  const current=auth;
  if(!current||!valid||!canSend||!canContinue(current)||editDialog||row.voice||row.deleted_by_author||!row.can_delete_own)return;
  const dialog=el("dialog");dialog.className="chat-edit-dialog";dialog.setAttribute("aria-labelledby","chat-edit-title");
  if(typeof dialog.showModal!=="function"){action.textContent="Для редактирования открой чат в современном браузере.";return;}
  const title=el("h2","Редактировать сообщение");title.id="chat-edit-title";
  const input=el("textarea");input.value=row.text;input.maxLength=600;input.rows=4;input.setAttribute("aria-label","Текст сообщения");
  const result=el("p");result.className="chat-edit-feedback";result.setAttribute("role","status");
  const buttons=el("div");buttons.className="chat-delete-actions";
  let busy=false,changed=false,controller=null;
  const cancel=mini("Отмена",()=>dialog.close());
  const save=mini("Сохранить",async()=>{
   const value=input.value.replace(/\r\n?/g,"\n").trim();
   if(busy||!value||value===row.text||!canContinue(current))return;
   busy=true;input.disabled=true;save.disabled=true;result.textContent="Сохраняем…";controller=new AbortController();
   const timeout=setTimeout(()=>controller.abort(),8000);
   try{
    const response=await editApi(current,null,{id:row.id,before:row.text,text:value},controller.signal);
    if(!dialog.open||!canContinue(current))return;
    if(response.ok){
     const data=await response.json().catch(()=>({}));
     if(!dialog.open||!same(auth,current))return;
     if(data.edited===true){editMarks.add(row.id);paintEditMarks();}
     editRequest?.abort();editRequest=null;editChecked=0;changed=true;dialog.close();return;
    }
    if(response.status===401){gate("Сеанс закончился. Войди снова.",true);return;}
    result.textContent=response.status===409?"Сообщение уже изменилось. Закрой окно и открой его заново.":response.status===404?"Это сообщение больше нельзя редактировать.":response.status===403?"Сейчас редактирование недоступно.":response.status===422?"Проверь текст: он не должен быть пустым или начинаться с команды.":"Не удалось сохранить. Попробуй ещё раз.";
    if(response.status===409||response.status===404)requestRefresh();
   }catch{if(dialog.open)result.textContent="Не удалось подтвердить сохранение. Обнови чат перед повтором.";}
   finally{clearTimeout(timeout);busy=false;if(dialog.open){input.disabled=false;validate();}}
  });
  function validate(){const v=input.value.trim();save.disabled=busy||!v||v===row.text||[...v].length>600;}
  input.addEventListener("input",validate);
  buttons.append(cancel,save);dialog.append(title,input,result,buttons);document.body.append(dialog);editDialog=dialog;validate();
  dialog.addEventListener("close",()=>{controller?.abort();editDialog=null;dialog.remove();if(trigger.isConnected)trigger.focus({preventScroll:true});if(changed&&same(auth,current))requestRefresh();},{once:true});
  try{dialog.showModal();input.focus();input.setSelectionRange(input.value.length,input.value.length);}catch{editDialog=null;dialog.remove();action.textContent="Не удалось открыть редактирование.";}
 }
 let staffCommands=[],chosenCommand="";
 function closeCommands(restoreFocus=false,discard=false){
  commandMenu.hidden=true;commandButton.setAttribute("aria-expanded","false");
  if(discard){chosenCommand="";commandInput.value="";commandEntry.hidden=true;commandStatus.textContent="";}
  if(restoreFocus&&!commandButton.hidden)commandButton.focus({preventScroll:true});
 }
 function showCommands(payload){
  const available=Array.isArray(payload?.commands)?[...new Set(payload.commands.filter(x=>typeof x==="string"&&Object.hasOwn(slashNames,x)))]:[];
  by("chat-log-link").hidden=payload?.can_read_log!==true;
  commandButton.hidden=!payload;
  if(!payload){closeCommands(false,true);}
  if(JSON.stringify(staffCommands)===JSON.stringify(available))return;
  staffCommands=available;
  if(!available.includes(chosenCommand)){chosenCommand="";commandInput.value="";commandEntry.hidden=true;commandStatus.textContent="";}
  commandChoices.replaceChildren(...available.map(verb=>{
   const b=mini("/"+verb+" · "+slashNames[verb],()=>{
    if(chosenCommand!==verb){chosenCommand=verb;commandInput.value="/"+verb+" @";commandStatus.textContent="";}
    const timed=["ban","mute","hide"].includes(verb);
    commandHelp.textContent=timed?"Пример: /"+verb+" @ник 30м причина. Срок: 5с–999д.":"Пример: /"+verb+" @ник причина.";
    commandEntry.hidden=false;commandInput.focus({preventScroll:true});
   });
   return b;
  }));
 }

 const el=(tag,label)=>{const x=document.createElement(tag);if(typeof label==="string")x.textContent=label;return x;};
 const replyId=x=>typeof x==="string"&&/^[1-9][0-9]{0,17}$/.test(x);
 let replyDraft=null,replyLoad=null,replyStamp="",replyChecked=0;
 let draftKey="", draftSaved=null, sendAttempt=null;
 const draftLifetime=86400000, draftId=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
 const draftText=()=>text.value.replace(/\r\n?/g,"\n").trim();
 function saveDraft(){
  if(!draftKey)return;
  try{
   const value=text.value, target=replyDraft?.id??null;
   if(!value.trim()||/^\/(?:ban|mute|hide|delete|unban|unmute)(?=\s|$)/i.test(draftText())){
    if(draftSaved!==null&&localStorage.getItem(draftKey)===draftSaved)localStorage.removeItem(draftKey);
    draftSaved=null;return;
   }
   const nonce=sendAttempt?.value===draftText()&&sendAttempt.target===target?sendAttempt.nonce:null;
   draftSaved=JSON.stringify({value,target,nonce,at:Date.now()});localStorage.setItem(draftKey,draftSaved);
  }catch{}
 }
 function restoreDraft(handle){
  const key="freeman-chat-draft-v1:"+auth.mode+":"+handle.toLowerCase();
  if(key===draftKey)return;
  draftKey=key;draftSaved=null;sendAttempt=null;
  try{
   const raw=localStorage.getItem(key), saved=JSON.parse(raw||"null");
   if(!saved||typeof saved.value!=="string"||saved.value.length>600||!Number.isFinite(saved.at)||Date.now()-saved.at>draftLifetime){
    if(raw!==null&&localStorage.getItem(key)===raw)localStorage.removeItem(key);
    return;
   }
   draftSaved=raw;text.value=saved.value;
   replyDraft=replyId(saved.target)?{id:saved.target,label:"К сообщению"}:null;
   replyBar.hidden=!replyDraft;replyLabel.textContent=replyDraft?"Ответ: "+replyDraft.label:"";
   if(typeof saved.nonce==="string"&&draftId.test(saved.nonce))sendAttempt={value:draftText(),target:replyDraft?.id??null,nonce:saved.nonce};
  }catch{}
  count();
 }
 const voiceReplyDrafts=new WeakMap(),replyLinks=new Map(),localReplies=new Map(),pendingReplyNotices=new Map();
 const replyPendingText="Сообщение отправлено. Привязку ответа ещё не удалось подтвердить. Повторно отправлять сообщение не нужно.";
 const replyBar=el("div");replyBar.className="chat-reply-draft";replyBar.hidden=true;
 const replyLabel=el("span");replyLabel.setAttribute("role","status");
 const replyCancel=mini("×",()=>selectReply(null));replyCancel.setAttribute("aria-label","Отменить ответ");
 replyBar.append(replyLabel,replyCancel);form.prepend(replyBar);
 function shortReply(row){
  const body=row.voice?"Голосовое сообщение":String(row.text||"").replace(/\s+/g," ").trim();
  return row.name+": "+([...body].slice(0,95).join("")+([...body].length>95?"…":""));
 }
 function selectReply(row,focus=false,persist=true){
  if(row&&(!valid||!canSend||posting||row.deleted_by_author||!replyId(row.id)))return;
  replyDraft=row?{id:row.id,label:shortReply(row)}:null;
  replyBar.hidden=!replyDraft;
  replyLabel.textContent=row?"Ответ: "+replyDraft.label:"";
  if(focus){text.focus({preventScroll:true});}
  if(persist)saveDraft();
 }
 async function replyApi(current,query,payload,signal){
  const headers={apikey,[current.mode==="owner"?"x-moderator-key":"x-team-token"]:current.token};
  if(payload)headers["Content-Type"]="application/json";
  return (window.freemanServerFetch||fetch)(endpoint+"-replies"+(query?"?"+new URLSearchParams(query):""),{method:payload?"POST":"GET",headers,signal,
    body:payload?JSON.stringify(payload):undefined,cache:"no-store",credentials:"omit",referrerPolicy:"no-referrer",redirect:"error"});
 }
 function clearReplies(){
  selectReply(null,false,false);replyLoad?.abort();replyLoad=null;replyStamp="";replyChecked=0;replyLinks.clear();localReplies.clear();pendingReplyNotices.clear();
 }
 function drawReplyLinks(){
  const rows=lastChat?lastChat.rows.filter(row=>!personalHidden.has(row.handle.toLowerCase())):[];
  const visible=new Map(rows.filter(row=>!row.deleted_by_author).map(row=>[row.id,row]));
  for(const [id,{el:message}] of renderedRows){
   const target=replyLinks.has(id)?replyLinks.get(id):localReplies.get(id),old=message.querySelector(".chat-reply-quote");
   if(target===undefined||!visible.has(id)){old?.remove();continue;}
   const parent=visible.get(target), title=parent?"Ответ на "+shortReply(parent):target?"Ответ на сообщение вне текущего списка":"Исходное сообщение недоступно";
   if(old&&old.dataset.replyTarget===(parent?.id||"")&&old.textContent===title)continue;
   const quote=parent?mini(title,()=>{
    const original=renderedRows.get(parent.id)?.el;if(!original)return;
    original.classList.add("freeman-linked-message");original.scrollIntoView({block:"center"});
    original.tabIndex=-1;original.focus({preventScroll:true});
   }):el("div",title);
   quote.classList.add("chat-reply-quote");quote.dataset.replyTarget=parent?.id||"";
   if(old)old.replaceWith(quote);else message.querySelector(".meta")?.after(quote);
  }
 }
 function readReplyLinks(rows){
  const ids=rows.filter(row=>!row.deleted_by_author).map(row=>row.id).filter(replyId).slice(-50);
  const key=ids.join(","),current=auth;
  if(!ids.length||!current||document.hidden||(replyLoad&&replyStamp===key)||(key===replyStamp&&Date.now()-replyChecked<15000))return;
  replyLoad?.abort();const c=new AbortController();replyLoad=c;replyStamp=key;
  const timeout=setTimeout(()=>c.abort(new DOMException("Timeout","TimeoutError")),9000);
  void (async()=>{
   try{
    const response=await replyApi(current,{ids:key},null,c.signal);
    if(!response.ok)return;
    const data=await response.json();if(c.signal.aborted||!same(current,auth)||!Array.isArray(data.replies))return;
    const requested=new Set(ids);replyLinks.clear();
    for(const r of data.replies)if(requested.has(r.id)&&(r.target===null||replyId(r.target))){
     replyLinks.set(r.id,r.target);localReplies.delete(r.id);
     const pending=pendingReplyNotices.get(r.id);
     if(pending&&(r.target===pending.target||r.target===null)){
      pendingReplyNotices.delete(r.id);
      if(pending.report.textContent===replyPendingText)pending.report.textContent=r.target===null?"Ответ сохранён, но исходное сообщение недоступно.":"Ответ отправлен.";
     }
    }
    for(const [id,pending] of pendingReplyNotices)if(Date.now()>pending.until)pendingReplyNotices.delete(id);
    for(const id of localReplies.keys())if(!requested.has(id))localReplies.delete(id);
    replyChecked=Date.now();drawReplyLinks();
   }catch{}finally{clearTimeout(timeout);if(replyLoad===c)replyLoad=null;}
  })();
 }
 async function saveReply(current,id,draft){
  if(!draft)return "linked";
  if(!replyId(id)||!replyId(draft.id)||!same(current,auth))return "rejected";
  const linked=()=>{
   if(!same(current,auth))return "pending";
   localReplies.set(id,draft.id);replyChecked=0;drawReplyLinks();return "linked";
  };
  async function recheck(){
   if(!same(current,auth))return null;
   try{
    const r=await replyApi(current,{ids:id},null,AbortSignal.timeout(4200));
    if(!r.ok||!same(current,auth))return null;
    const data=await r.json();
    const row=Array.isArray(data?.replies)?data.replies.find(x=>x?.id===id):null;
    if(row?.target===draft.id)return linked();
    if(row?.target===null&&same(current,auth)){
     replyLinks.set(id,null);localReplies.delete(id);drawReplyLinks();return "unavailable";
    }
   }catch{}
   return null;
  }
  for(let attempt=0;attempt<2&&same(current,auth);attempt++){
   try{
    const r=await replyApi(current,null,{id,target:draft.id},AbortSignal.timeout(attempt===0?5200:4200));
    if(r.ok)return linked();
    if(r.status>=400&&r.status<500&&r.status!==408&&r.status!==429)return await recheck()||"rejected";
   }catch{}
   const state=await recheck();if(state)return state;
  }
  return "pending";
 }
 function reportReply(current,id,draft,state,report,voice=false){
  if(!same(current,auth))return;
  if(state==="linked"){if(!voice)report.textContent=draft?"Ответ отправлен.":"Сообщение отправлено.";return;}
  if(state==="unavailable"){report.textContent="Ответ сохранён, но исходное сообщение недоступно.";return;}
  if(state==="rejected"){report.textContent="Сообщение отправлено. Привязка ответа отклонена.";return;}
  report.textContent=replyPendingText;
  if(replyId(id)&&draft)pendingReplyNotices.set(id,{target:draft.id,report,until:Date.now()+300000});
  replyChecked=0;
 }
 function tokenFrom(area,key){try{const value=window[area].getItem(key)||"";return /^[a-f0-9]{64}$/.test(value)?value:"";}catch{return "";}}
 function choose(){
  const owner=tokenFrom("sessionStorage",keys.owner);
  const team=tokenFrom("sessionStorage",keys.team)||tokenFrom("localStorage",keys.team);
  return owner?{mode:"owner",token:owner}:team?{mode:"team",token:team}:null;
 }
 const same=(a,b)=>Boolean(a&&b&&a.mode===b.mode&&a.token===b.token);
 const patterns={handle:/^[a-z0-9_]{1,32}$/i,id:/^[A-Za-z0-9-]{1,80}$/};
 const palette=new Set(["red","pink","orange","gold","green","purple"]);
 const disconnectedRefresh=5000,watchdogRefresh=20000;
 const personalMin=5,personalMax=86400,personalLimit=200;
 const personalChoices=[[5,"5 секунд"],[30,"30 секунд"],[60,"1 минута"],[300,"5 минут"],[900,"15 минут"],[3600,"1 час"],[21600,"6 часов"],[43200,"12 часов"],[86400,"24 часа"]];
 let lastChat=null,personalKey="",personalHidden=new Map(),personalTimer=null,personalDraw="";
 function readPersonal(key){
  try{
   const data=JSON.parse(localStorage.getItem(key)||"[]");
   if(!Array.isArray(data))return new Map();
   const now=Date.now();
   return new Map(data.filter(e=>Array.isArray(e)&&e.length===2&&typeof e[0]==="string"&&patterns.handle.test(e[0])&&Number.isSafeInteger(e[1])&&e[1]>now&&e[1]<=now+personalMax*1000).slice(0,personalLimit));
  }catch{return new Map();}
 }
 function writePersonal(){
  try{if(personalHidden.size)localStorage.setItem(personalKey,JSON.stringify([...personalHidden]));else localStorage.removeItem(personalKey);}catch{}
 }
 function resetPersonal(){
  if(personalTimer!==null)clearTimeout(personalTimer);
  personalTimer=null;lastChat=null;personalKey="";personalDraw="";personalHidden=new Map();by("chat-hidden-list").replaceChildren();by("chat-hidden-profiles").open=false;
 }
 function drawPersonal(){
  if(!lastChat||!auth||!personalKey)return;
  if(personalTimer!==null)clearTimeout(personalTimer);
  personalTimer=null;
  const now=Date.now();
  let next=Infinity,expired=false;
  for(const [handle,until] of personalHidden){
   if(until<=now){personalHidden.delete(handle);expired=true;}else next=Math.min(next,until);
  }
  if(expired)writePersonal();
  const box=by("chat-hidden-list"),hiddenBox=by("chat-hidden-profiles");
  const stamp=JSON.stringify([...personalHidden]);
  if(stamp!==personalDraw){
  personalDraw=stamp;
  hiddenBox.firstElementChild.textContent="Скрытые профили"+(personalHidden.size?" · "+personalHidden.size:"");
  box.replaceChildren();
  if(!personalHidden.size)box.append(el("p","Нет скрытых профилей."));
  else for(const [handle,until] of personalHidden){
   const item=el("div");item.className="chat-hidden-row";
   const untilLabel=new Intl.DateTimeFormat("ru-RU",{dateStyle:"short",timeStyle:"medium"}).format(until);
   const show=mini("Показать",()=>{
    personalHidden.delete(handle);writePersonal();drawPersonal();
    hiddenBox.firstElementChild.focus();action.textContent="Сообщения @"+handle+" снова видны.";
   });
   show.setAttribute("aria-label","Снова показать сообщения @"+handle);item.append(el("span","@"+handle+" · до "+untilLabel),show);box.append(item);
  }
  }
  if(Number.isFinite(next))personalTimer=setTimeout(drawPersonal,Math.max(0,next-now));
  drawMessages(lastChat.rows.filter(row=>!personalHidden.has(row.handle.toLowerCase())),lastChat.me);
 }

 const renderedRows=new Map();
 const penaltyMax=86313600;
 const penaltyChoices=[...personalChoices,[604800,"7 дней"],[2592000,"30 дней"],[7776000,"90 дней"],[86313600,"999 дней"]];
 const validPenalty=n=>Number.isSafeInteger(n)&&n>=5&&n<=penaltyMax;
 function durationLabel(seconds){
  for(const [unit,label] of [[86400,"дн."],[3600,"ч."],[60,"мин."],[1,"сек."]])if(seconds%unit===0)return seconds/unit+" "+label;
 }
 const labels={mute:"Ограничить отправку",ban:"Заблокировать доступ",remove:"Скрыть / удалить"};
 let auth=null,valid=false,canSend=false,poll=null,fetching=null,posting=false,blocked=false,blockedUntil=0,muteRefreshAt=0,lastDraw="",handles=[],mentionNames=new Map(),mentionState=null,followNext=false;
 let liveOnline=false,refreshPending=false;
 const typingBox=el("p");typingBox.id="chat-typing";typingBox.className="chat-typing";typingBox.hidden=true;
 typingBox.setAttribute("role","status");typingBox.setAttribute("aria-live","polite");form.append(typingBox);
 let typingDisplay=[],typingExpiry=null,typingIdle=null,typingSender=null,typingSentAt=0,typingJob=null,typingSending=false;
 const typingNames=typeof Intl.ListFormat==="function"?new Intl.ListFormat("ru",{style:"short",type:"conjunction"}):null;
 function drawTyping(){
  if(typingExpiry!==null){clearTimeout(typingExpiry);typingExpiry=null;}
  const now=performance.now();typingDisplay=typingDisplay.filter(x=>x.until>now);
  const names=auth&&!blocked&&!document.hidden?[...new Set(typingDisplay.map(x=>x.name))]:[];
  const message=names.length===1?names[0]+" печатает…":names.length?(typingNames?typingNames.format(names):names.join(", "))+" печатают…":"";
  if(typingBox.textContent!==message)typingBox.textContent=message;
  typingBox.hidden=!message;
  if(names.length)typingExpiry=setTimeout(drawTyping,Math.max(1,Math.min(...typingDisplay.map(x=>x.until))-now));
 }
 function showTyping(items){
  const now=performance.now();
  typingDisplay=(Array.isArray(items)?items.slice(0,40):[]).flatMap(x=>typeof x?.name==="string"&&x.name.trim()&&Array.from(x.name).length<=48&&Number.isInteger(x.ttl_ms)&&x.ttl_ms>0&&x.ttl_ms<=5000?[{name:x.name,until:now+x.ttl_ms}]:[]);drawTyping();
 }
 async function flushTyping(){
  if(typingSending||!typingJob)return;
  const {a,active}=typingJob;typingJob=null;typingSending=true;
  try{const headers={apikey,"Content-Type":"application/json",[a.mode==="owner"?"x-moderator-key":"x-team-token"]:a.token};
   await (window.freemanServerFetch||fetch)(endpoint,{method:"POST",headers,credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",redirect:"error",body:JSON.stringify({operation:"typing",typing:active}),keepalive:!active,signal:AbortSignal.timeout(3000)});
  }catch{}finally{typingSending=false;if(typingJob)void flushTyping();}
 }
 function stopTyping(){
  if(typingIdle!==null){clearTimeout(typingIdle);typingIdle=null;}
  const a=typingSender;typingSender=null;typingSentAt=0;if(a){typingJob={a,active:false};void flushTyping();}
 }
 function noteTyping(){
  const value=text.value.trim();
  if(!auth||!valid||!canSend||blocked||posting||document.hidden||!value||value.startsWith("/")){stopTyping();return;}
  if(typingIdle!==null)clearTimeout(typingIdle);typingIdle=setTimeout(stopTyping,3000);
  const now=performance.now();if(same(auth,typingSender)&&now-typingSentAt<2500)return;
  typingSender=auth;typingSentAt=now;typingJob={a:auth,active:true};void flushTyping();
 }

 const live=window.makeFreemanLive?.({scope:"chat",getAuth:()=>auth,onChange:()=>{reactionUI?.invalidate();requestRefresh();},onTyping:showTyping,onState:online=>{
  if(Boolean(online)===liveOnline)return;liveOnline=Boolean(online);
  if(auth&&!blocked&&!fetching&&!posting&&!refreshPending)schedule();
 }});
 const stop=()=>{if(poll!==null){clearTimeout(poll);poll=null;}};
 function startLive(){if(auth&&!blocked)live?.start();}
 function stopLive(){stopTyping();showTyping([]);live?.stop();liveOnline=false;}
 function requestRefresh(){
  if(!auth||blocked||document.hidden)return;
  if(fetching||posting){refreshPending=true;return;}
  refreshPending=false;void load();
 }
 function clearMessages(){reactionUI?.reset();clearEditState();unreadUI?.reset();clearReplies();voiceUI?.cleanup();showCommands(null);muteRefreshAt=0;resetPersonal();window.freemanSessionClock?.(by("chat-session-clock"),"",null);list.replaceChildren();renderedRows.clear();lastDraw="";followNext=false;handles=[];mentionNames.clear();action.textContent="";clearMentions();valid=false;canSend=false;}
 function controls(){if(!valid||!canSend)stopTyping();send.disabled=!valid||!canSend||posting||!text.value.trim();text.disabled=!valid||!canSend;refresh.disabled=Boolean(fetching);commandApply.disabled=posting;for(const b of list.querySelectorAll("[data-chat-reply],[data-chat-edit]"))b.disabled=!valid||!canSend||posting;voiceUI?.sync();reactionUI?.sync();}
 function gate(reason="",revoke=false){
  document.getElementById("chat-delete-dialog")?.close();
  const old=auth;
  draftKey="";draftSaved=null;sendAttempt=null;
  auth=null;blocked=false;blockedUntil=0;refreshPending=false;stop();stopLive();fetching?.controller.abort();clearMessages();if(old){text.value="";count();}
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
  document.getElementById("chat-delete-dialog")?.close();
  if(isBan){stop();blocked=true;refreshPending=false;stopLive();}
  draftKey="";draftSaved=null;sendAttempt=null;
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
  const response=await (window.freemanServerFetch||fetch)(endpoint,options);
  const data=await response.json().catch(()=>({}));
  return {code:response.status,ok:response.ok,data};
 }
 async function voiceRequest(query,options={}){
  const active=auth;if(!active||!canContinue(active))throw Error("No chat session");
  return (window.freemanServerFetch||fetch)(endpoint+"-voice?"+new URLSearchParams(query),{...options,credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",redirect:"error",
   headers:{apikey,[active.mode==="owner"?"x-moderator-key":"x-team-token"]:active.token,...options.headers}});
 }
 function canContinue(current){if(!same(auth,current))return false;if(!same(current,choose())){gate("Вход изменился. Открой аккаунт и вернись в чат.");return false;}return true;}
 function clearMentions(){suggestions.hidden=true;suggestions.replaceChildren();mentionState=null;}
 function updateMentions(){
  clearMentions();if(!valid||!canSend||text.selectionStart!==text.selectionEnd)return;
  const end=text.selectionStart, before=text.value.slice(0,end);
  const m=/(?:^|\s)@([\p{L}\p{N}_-]{0,32})$/u.exec(before);if(!m)return;
  const start=end-m[1].length-1, term=m[1].normalize("NFKC").toLowerCase();
  const match=handles.filter(x=>x.handle.toLowerCase().startsWith(term)||x.name.normalize("NFKC").toLowerCase().includes(term)).slice(0,5);
  if(!match.length)return;mentionState={start,end};
  for(const person of match){
   const duplicate=handles.filter(x=>x.name===person.name).length>1;
   const label=el("button","@"+person.name+(duplicate?" · "+person.handle:""));label.type="button";
   label.addEventListener("pointerdown",e=>e.preventDefault());
   label.onclick=()=>{const cursor=mentionState;if(!cursor)return;
    const value="@"+person.handle+" ", rest=text.value.slice(cursor.end);
    if(cursor.start+value.length+rest.length>600)return;
    text.setRangeText(value,cursor.start,cursor.end,"end");text.focus();clearMentions();count();saveDraft();
   };
   suggestions.append(label);
  }
  suggestions.hidden=false;
 }
 function count(){by("chat-counter").textContent=text.value.length+" / 600";controls();}
 function mentionRefs(value){return value.matchAll(/(^|[^\p{L}\p{N}_.@-])(@[a-z0-9_]{1,32})(?![\p{L}\p{N}_-])/giu);}
 function mentionDisplay(raw){return "@"+(mentionNames.get(raw.slice(1).toLowerCase())||raw.slice(1));}
 function appendMessageText(parent,value){
  let last=0;
  for(const m of mentionRefs(value)){
   const index=m.index+m[1].length;
   parent.append(document.createTextNode(value.slice(last,index)));
   const mention=el("mark",mentionDisplay(m[2]));mention.className="mention";parent.append(mention);last=index+m[2].length;
  }
  parent.append(document.createTextNode(value.slice(last)));
 }
 function messageFrom(data){
  if(!patterns.id.test(data?.id||"")||typeof data?.text!=="string"||typeof data?.name!=="string")return null;
  return {id:String(data.id),text:data.text.slice(0,600),name:data.name.slice(0,100),handle:patterns.handle.test(data.handle||"")?data.handle:"",kind:["owner","admin","member"].includes(data.kind)?data.kind:"member",level:/^(?:[1-4]|М|И)$/.test(String(data.level))?String(data.level):"",color:palette.has(data.color)?data.color:"",created_at:data.created_at,deleted_by_author:data.deleted_by_author===true,can_delete_own:data.can_delete_own===true&&data.deleted_by_author!==true,voice:window.FreemanChatVoice?.describe(data.voice)??null,can_mute:data.can_mute===true,can_ban:data.can_ban===true,can_remove:data.can_remove===true,can_remove_timed:data.can_remove_timed!==false,can_remove_permanent:data.can_remove_permanent===true,can_mute_permanent:data.can_mute_permanent===true};
 }
 function mini(label,fn){const b=el("button",label);b.type="button";b.className="chat-mini";b.onclick=fn;return b;}
 function option(value,label){const o=el("option",label);o.value=value;return o;}
 function closeNickMenu(menu,returnFocus=false){
  const trigger=list.querySelector('.nick[aria-controls="'+menu.id+'"]');
  menu.hidden=true;trigger?.setAttribute("aria-expanded","false");
  if(returnFocus)trigger?.focus({preventScroll:true});
 }
 function mentionPerson(handle,menu){
  if(!valid||!canSend)return;
  const start=text.selectionStart,end=text.selectionEnd;
  const before=text.value.slice(0,start),after=text.value.slice(end);
  const value=(before&&!/\s$/.test(before)?" ":"")+"@"+handle+(!after||!/^\s/.test(after)?" ":"");
  if(before.length+value.length+after.length>600){
   action.textContent="Нет места для упоминания: сообщение может содержать до 600 символов.";return;
  }
  closeNickMenu(menu);text.focus({preventScroll:true});text.setRangeText(value,start,end,"end");clearMentions();count();
 }
 function buildMenu(row,me,remembered){
  const canRights=auth?.mode==="owner"&&row.kind!=="owner"&&/^[a-z0-9][a-z0-9_]{2,23}$/.test(row.handle)&&row.handle!=="mrfreeman";
  const canMention=Boolean(row.handle&&row.handle.toLowerCase()!==me.handle.toLowerCase());
  const canModerate=row.can_mute||row.can_ban||row.can_remove||canRights;
  if(!row.handle&&!canModerate)return null;
  const details=el("div");details.className="moderation nick-actions compact-menu";details.id="nick-actions-"+row.id;details.hidden=!remembered;
  const content=el("div");content.className="compact-menu-content";
  if(row.handle){const login=el("span","@"+row.handle);login.className="handle nick-menu-handle";content.append(login);}
  if(canMention){
   const mention=mini("Упомянуть",()=>mentionPerson(row.handle,details));mention.dataset.chatMention="";content.append(mention);
   const personal=el("details");personal.className="chat-personal-hide";
   const summary=el("summary","Скрыть для меня");
   const fields=el("div");fields.className="chat-personal-fields";
   const duration=el("select");duration.setAttribute("aria-label","На сколько скрыть профиль");
   for(const [seconds,label] of personalChoices)duration.append(option(String(seconds),label));
   duration.append(option("custom","Свой срок"));duration.value="900";
   const custom=el("input");custom.type="number";custom.min=String(personalMin);custom.max=String(personalMax);custom.step="1";custom.inputMode="numeric";custom.placeholder="Секунды";custom.setAttribute("aria-label","Свой срок в секундах: от 5 до 86400");custom.hidden=true;
   duration.onchange=()=>{custom.hidden=duration.value!=="custom";if(!custom.hidden)custom.focus();};
   const apply=mini("Скрыть",()=>{
    const seconds=Number(duration.value==="custom"?custom.value:duration.value);
    if(!Number.isInteger(seconds)||seconds<personalMin||seconds>personalMax){action.textContent="Выбери срок от 5 секунд до 24 часов.";return;}
    if(!personalKey||!valid)return;
    const handle=row.handle.toLowerCase();
    if(personalHidden.size>=personalLimit&&!personalHidden.has(handle)){action.textContent="Сначала покажи один из ранее скрытых профилей.";return;}
    personalHidden.set(handle,Date.now()+seconds*1000);writePersonal();closeNickMenu(details);drawPersonal();
    by("chat-hidden-profiles").parentElement.firstElementChild.focus({preventScroll:true});
    action.textContent="Сообщения @"+handle+" скрыты только для тебя.";
   });
   fields.append(duration,custom,apply);personal.append(summary,fields);content.append(personal);
  }
  if(canRights){
   const manage=el("a","Настройка прав");manage.className="chat-mini chat-rights-link";
   manage.href="admin.html?mode=owner&account="+encodeURIComponent(row.handle)+"#owner-team";
   manage.target="_blank";manage.rel="noopener";content.append(manage);
  }
  details.append(content);
  if(!row.can_mute&&!row.can_ban&&!row.can_remove)return details;
  const command=el("select");command.dataset.duration="command";command.setAttribute("aria-label","Действие");
  command.append(option("","Выбрать действие"));
  if(row.can_mute)command.append(option("mute","Мут"));
  if(row.can_ban)command.append(option("ban","Бан"),option("unban","Снять бан"));
  if(row.can_mute)command.append(option("unmute","Снять мут"));
  if(row.can_remove&&row.can_remove_timed!==false)command.append(option("hide","Скрыть сообщение"));
  if(row.can_remove_permanent)command.append(option("remove","Удалить навсегда"));
  const extras=el("div");extras.className="compact-fields";
  let duration=null,customTime=null;
  function reveal(){
   extras.replaceChildren();duration=null;customTime=null;
   const kind=command.value;
   if(!kind)return;
   if(["mute","ban","hide"].includes(kind)){
    duration=el("select");duration.dataset.duration="seconds";duration.setAttribute("aria-label","Срок действия");
    for(const [n,label] of penaltyChoices)duration.append(option(String(n),label));
    duration.append(option("custom","Свой срок"));
    duration.value=Array.from(duration.options).some(o=>o.value===remembered?.seconds)?remembered.seconds:"900";
    customTime=el("input");customTime.type="number";customTime.inputMode="numeric";customTime.min="5";customTime.max=String(penaltyMax);customTime.step="1";customTime.placeholder="Секунды";
    customTime.dataset.duration="customSeconds";customTime.setAttribute("aria-label","Свой срок в секундах");
    customTime.value=remembered?.customSeconds||"";customTime.hidden=duration.value!=="custom";
    duration.onchange=()=>{customTime.hidden=duration.value!=="custom";if(!customTime.hidden)customTime.focus();};
    extras.append(duration,customTime);
   }
   const note=el("input");note.type="text";note.className="moderation-reason";note.maxLength=240;
   note.dataset.duration="reason";note.value=remembered?.reason||"";
   const owner=auth?.mode==="owner";note.placeholder=owner?"Причина (необязательно)":"Причина (обязательно)";note.setAttribute("aria-label",note.placeholder);note.required=!owner;extras.append(note);
   const apply=mini("Применить",()=>{
    const reason=note.value.trim();
    if(!owner&&!reason){action.textContent="Укажи причину действия.";signalCommandError(kind,"reason_required");note.focus();return;}
    if(reason&&[...reason].length>240){action.textContent="Причина должна быть не длиннее 240 символов.";note.focus();return;}
    const seconds=duration?Number(duration.value==="custom"?customTime.value:duration.value):null;
    if(seconds!==null&&!validPenalty(seconds)){action.textContent="Выбери срок от 5 секунд до 999 дней.";signalCommandError(kind,"duration");return;}
    const title=command.options[command.selectedIndex].textContent;
    if(window.confirm(title+" для @"+(row.handle||row.name)+(seconds===null?"":" на "+durationLabel(seconds))+"?")){
     void post("moderate",{command:kind==="hide"?"remove":kind,id:row.id,...(reason?{reason}:{}),...(seconds===null?{minutes:null}:{seconds})});
     closeNickMenu(details,true);
    }
   });
   if(kind==="ban"||kind==="remove")apply.classList.add("danger");
   extras.append(apply);
  }
  command.onchange=reveal;content.append(command,extras);
  if(remembered?.command&&Array.from(command.options).some(o=>o.value===remembered.command)){
   command.value=remembered.command;
   reveal();
  }
  return details;
 }

 function askDeleteOwn(){
  const warning="Удаление необратимо. Вернуть текст сообщения нельзя.";
  if(typeof HTMLDialogElement==="undefined"||typeof HTMLDialogElement.prototype.showModal!=="function")return Promise.resolve(window.confirm(warning+" Удалить сообщение для всех?"));
  if(document.getElementById("chat-delete-dialog"))return Promise.resolve(false);
  const dialog=el("dialog");dialog.id="chat-delete-dialog";dialog.className="chat-delete-dialog";
  const title=el("h2","Удалить сообщение?");title.id="chat-delete-title";
  const detail=el("p",warning);detail.id="chat-delete-warning";
  dialog.setAttribute("aria-labelledby",title.id);dialog.setAttribute("aria-describedby",detail.id);
  const actions=el("div");actions.className="chat-delete-actions";
  const no=mini("Нет",()=>dialog.close()),ok=mini("ОК",()=>dialog.close("ok"));
  no.classList.add("secondary");ok.classList.add("danger");no.autofocus=true;
  actions.append(no,ok);dialog.append(title,detail,actions);document.body.append(dialog);
  return new Promise(resolve=>{
   dialog.addEventListener("close",()=>{const agreed=dialog.returnValue==="ok";dialog.remove();resolve(agreed);},{once:true});
   dialog.addEventListener("cancel",e=>{e.preventDefault();dialog.close();});
   try{dialog.showModal();no.focus({preventScroll:true});}catch{dialog.remove();resolve(false);}
  });
 }

 function messageElement(row,me,remembered){
  const li=el("li");li.className="chat-message";li.dataset.messageId=row.id;
  const meta=el("div");meta.className="meta";
  const menu=row.deleted_by_author?null:buildMenu(row,me,remembered);
  const nick=el(menu?"button":"strong",row.name);nick.className="nick";nick.dataset.kind=row.kind;if(row.kind==="admin"&&row.color)nick.dataset.color=row.color;meta.append(nick);
  if(menu){
   nick.type="button";nick.setAttribute("aria-controls",menu.id);nick.setAttribute("aria-expanded",String(!menu.hidden));
   nick.onclick=()=>{
    if(!menu.hidden){closeNickMenu(menu);return;}
    for(const other of list.querySelectorAll(".nick-actions:not([hidden])"))closeNickMenu(other);
    menu.hidden=false;nick.setAttribute("aria-expanded","true");
    menu.querySelector("[data-chat-mention]")?.toggleAttribute("disabled",!canSend);
   };
  }
  if(row.kind==="admin"&&row.level){const level=el("span",row.level);level.className="level";level.title=row.level==="М"?"Модератор":row.level==="И"?"Индивидуальные права":"Уровень "+row.level;level.setAttribute("aria-label",level.title);meta.append(level);}
  if(row.handle){li.dataset.presenceHandle=row.handle.toLowerCase();const badge=el("span","В сети");badge.className="presence-badge";badge.hidden=true;meta.append(badge);}
  if(row.handle.toLowerCase()===me.handle.toLowerCase()&&row.handle){const own=el("span","Вы");own.className="own";meta.append(own);}
  const date=timeLabel(row.created_at);if(date){const stamp=el("time",date);stamp.dateTime=String(row.created_at);meta.append(stamp);}
  if(!row.deleted_by_author&&!row.voice){
   const badge=el("small","Изменено");badge.dataset.chatEdited="";badge.hidden=!editMarks.has(row.id);meta.append(badge);
   if(row.can_delete_own&&row.handle&&row.handle.toLowerCase()===me.handle.toLowerCase()){
    const change=mini("Изменить",()=>showEditor(row,change));change.dataset.chatEdit="";
    change.setAttribute("aria-label","Изменить своё сообщение");change.disabled=!valid||!canSend||posting;meta.append(change);
   }
  }
  if(row.can_delete_own&&row.handle&&row.handle.toLowerCase()===me.handle.toLowerCase()){
   const erase=mini("Удалить",async()=>{
    const current=auth;if(!current||posting||!valid||!canContinue(current)||!erase.isConnected)return;
    if(!await askDeleteOwn()||!erase.isConnected||posting||!valid||!canContinue(current))return;
    erase.disabled=true;
    try{await post("delete-own",{id:row.id,confirm:true});}finally{if(erase.isConnected)erase.disabled=false;}
   });
   erase.dataset.deleteOwn="";erase.setAttribute("aria-label","Удалить своё сообщение");meta.append(erase);
  }
  if(!row.deleted_by_author){
   const respond=mini("Ответить",()=>selectReply(row,true));
   respond.dataset.chatReply="";
   respond.setAttribute("aria-label","Ответить на сообщение: "+row.name);
   respond.disabled=!valid||!canSend||posting;meta.append(respond);
  }
  const paragraph=el("p");
  if(row.deleted_by_author){paragraph.textContent="Сообщение удалено автором";paragraph.className="muted chat-author-deleted";paragraph.tabIndex=-1;}
  else if(!row.voice)appendMessageText(paragraph,row.text);
  else paragraph.hidden=true;
  li.append(meta,paragraph);if(!row.deleted_by_author&&row.voice)voiceUI?.mount(li,row);if(menu)li.append(menu);
  return li;
 }
 function reconcile(rows,me){
  const ids=new Set(rows.map(row=>row.id)), focused=document.activeElement;
  const oldFocus=focused&&list.contains(focused)?focused:null;
  const focusId=oldFocus?.closest("[data-message-id]")?.dataset.messageId;
  const open=Boolean(list.querySelector(".nick-actions:not([hidden])"));
  const readingOrEditing=open||!commandMenu.hidden||Boolean(oldFocus)||focused===text||!suggestions.hidden;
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
   if(!ids.has(id)){voiceUI?.unmount(old.el);old.el.remove();renderedRows.delete(id);}
  }
  let cursor=list.firstElementChild;
  for(const row of rows){
   const stamp=JSON.stringify([row,me.handle,Array.from(mentionRefs(row.text),m=>mentionDisplay(m[2]))]), old=renderedRows.get(row.id);
   let element=old?.el;
   if(!old||old.stamp!==stamp){
    const details=element?.querySelector(".nick-actions:not([hidden])");
    const remembered=details?Object.fromEntries(Array.from(details.querySelectorAll("[data-duration]"),x=>[x.dataset.duration,x.value])):null;
    const updated=messageElement(row,me,remembered);
    if(focusId===row.id&&oldFocus){
     const mode=oldFocus.dataset.duration;
     if(mode)restoreFocus=Array.from(updated.querySelectorAll("[data-duration]:not([hidden])")).find(x=>x.dataset.duration===mode)||null;
     else if(oldFocus.matches("button.nick"))restoreFocus=updated.querySelector("button.nick");
     else if(oldFocus.matches("[data-chat-reply]"))restoreFocus=updated.querySelector("[data-chat-reply]");
     else if(oldFocus.matches("[data-chat-edit]"))restoreFocus=updated.querySelector("[data-chat-edit]");
     else if(oldFocus.matches("[data-delete-own]"))restoreFocus=updated.querySelector("[data-delete-own], .chat-author-deleted");
    }
    if(element){
     voiceUI?.unmount(element);element.replaceWith(updated);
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
 function drawMessages(rows,me){
  const fromRecent=new Map();for(const row of rows.slice().reverse())if(row.handle&&!fromRecent.has(row.handle.toLowerCase()))fromRecent.set(row.handle.toLowerCase(),{handle:row.handle,name:row.name});handles=[...fromRecent.values()];
  mentionNames=new Map(handles.map(x=>[x.handle.toLowerCase(),x.name]));mentionNames.set(me.handle.toLowerCase(),me.name);
  const signature=JSON.stringify([rows,me]);
  if(signature!==lastDraw||followNext){reconcile(rows,me);lastDraw=signature;}
  by("chat-empty").hidden=rows.length!==0;
  by("chat-empty").textContent=lastChat?.rows.length&&!rows.length?"Сообщения скрыты твоими настройками.":"Здесь пока тихо. Можно написать первым.";
  const preferLink=Boolean(linkedMessage&&renderedRows.has(linkedMessage));
  if(preferLink){
   const target=renderedRows.get(linkedMessage).el;linkedMessage=null;
   target.classList.add("freeman-linked-message");target.scrollIntoView({block:"center"});
  }
  drawReplyLinks();readReplyLinks(rows);paintEditMarks();readEditMarks(rows);
  reactionUI?.update(new Map(rows.filter(row=>!row.deleted_by_author).map(row=>[row.id,renderedRows.get(row.id)?.el]).filter(([,el])=>el)));
  unreadUI?.draw(auth?"freeman-chat-read-v1:"+auth.mode+":"+me.handle.toLowerCase():"",rows,{preferLink});
  if(!suggestions.hidden)updateMentions();
 }
 function render(payload){
  if(!Array.isArray(payload.messages)||typeof payload.me?.handle!=="string"||typeof payload.me?.name!=="string"||!patterns.handle.test(payload.me.handle))throw Error("Invalid chat response");
  const me={handle:payload.me.handle.slice(0,32),name:payload.me.name.slice(0,100)};
  const rows=payload.messages.map(messageFrom).filter(Boolean);
  if(!document.hidden&&rows.length){
   const id=rows.reduce((a,r)=>r.id.length>a.length||(r.id.length===a.length&&r.id>a)?r.id:a,"");
   if(id)window.dispatchEvent(new CustomEvent("freeman-chat-opened",{detail:{id}}));
  }
  const key="freeman-chat-hidden-v1:"+auth.mode+":"+me.handle.toLowerCase();
  if(key!==personalKey){resetPersonal();personalKey=key;personalHidden=readPersonal(key);}
  lastChat={rows,me};
  by("chat-signin").hidden=true;by("chat-unavailable").hidden=true;by("chat-room").hidden=false;
  drawPersonal();
  by("chat-account-label").textContent="Вы в чате как "+me.name;
  const wasMuted=valid&&!canSend;
  valid=true;canSend=payload.can_send===true;showCommands(payload.me);restoreDraft(me.handle);
  const deadline=Date.parse(payload.muted_until||""),serverNow=Date.parse(payload.server_now||"")||Date.now();
  muteRefreshAt=!canSend&&Number.isFinite(deadline)?Date.now()+Math.max(700,deadline-serverNow+200):0;
  if(canSend&&wasMuted)action.textContent="Мут закончился. Можно писать.";
  if(auth)window.freemanSessionClock?.(by("chat-session-clock"),auth.mode,auth.token);
  by("chat-signin").hidden=true;by("chat-unavailable").hidden=true;by("chat-room").hidden=false;
  status.textContent="";
  if(!canSend){const until=timeLabel(payload.muted_until);action.textContent=until?"Отправка сообщений ограничена до "+until+".":"Сейчас можно читать чат, но нельзя отправлять сообщения.";}
  for(const mention of list.querySelectorAll(".nick-actions:not([hidden]) [data-chat-mention]"))mention.disabled=!canSend;
  controls();if(!suggestions.hidden)updateMentions();
 }
 function schedule(delay=liveOnline?watchdogRefresh:disconnectedRefresh){
  stop();if(!auth||document.hidden)return;
  if(blocked){if(!blockedUntil)return;poll=setTimeout(()=>{poll=null;if(document.hidden)return;blocked=false;blockedUntil=0;requestRefresh();},Math.min(20000,Math.max(200,blockedUntil-Date.now()+200)));return;}
  if(muteRefreshAt)delay=Math.min(delay,Math.max(700,muteRefreshAt-Date.now()));
  poll=setTimeout(()=>{poll=null;requestRefresh();},delay);
 }
 async function load(){
  const current=auth;if(!current||blocked||document.hidden||fetching||posting||!canContinue(current))return;
  stop();
  const controller=new AbortController(), timer=setTimeout(()=>controller.abort(new DOMException("Timeout","TimeoutError")),22000), job={controller};
  fetching=job;controls();
  try{
   const r=await api(current,null,null,controller.signal);if(!canContinue(current))return;
   if(showAccessProblem(r.code,r.data))return;
   if(!r.ok)throw Error("Chat unavailable");
   render(r.data);startLive();
  }catch{
   if(same(auth,current)&&!document.hidden){if(!valid)unavailable("Не удалось открыть чат. Попробуй ещё раз.");else status.textContent="Не удалось обновить чат. Попробуем ещё раз.";}
  }finally{
   clearTimeout(timer);if(fetching===job)fetching=null;
   controls();if(same(auth,current)&&!posting){if(refreshPending&&!blocked&&!document.hidden)requestRefresh();else schedule();}
  }
 }
 async function post(operation,payload,commandDraft=null,report=action){
  const current=auth;if(!current||posting||!valid||!canContinue(current)||(operation==="send"&&!canSend))return;
  const draft=operation==="send"?replyDraft:null;
  if(operation==="send"){
   const target=draft?.id??null;
   if(sendAttempt?.value!==payload.text||sendAttempt.target!==target)sendAttempt={value:payload.text,target,nonce:crypto.randomUUID()};
   payload={...payload,request_id:sendAttempt.nonce};
   saveDraft();
  }
  stop();stopTyping();posting=true;fetching?.controller.abort();controls();report.textContent=operation==="send"?"Отправляем…":"Применяем действие…";
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(new DOMException("Timeout","TimeoutError")),22000);
  try{
   const r=await api(current,operation,payload,controller.signal);if(!canContinue(current))return;
   if(r.code===403&&r.data?.error==="muted"){const until=timeLabel(r.data.until),deadline=Date.parse(r.data.until||"");canSend=false;muteRefreshAt=Number.isFinite(deadline)?Math.max(Date.now()+700,deadline+200):0;report.textContent=until?"Отправка ограничена до "+until+".":"Сейчас можно читать чат, но нельзя отправлять сообщения.";return;}
   if(r.code===403&&r.data?.error==="not_own_action"){report.textContent="Можно изменять или снимать только своё наказание.";return;}
   if(r.code===403&&r.data?.error==="owner_protected"){report.textContent="Ограничение или скрытие владельца может отменить только владелец.";return;}
   if(r.code===403&&r.data?.error==="denied"){report.textContent="У тебя нет прав на это действие.";return;}
   if(showAccessProblem(r.code,r.data))return;
   if(!r.ok){if(r.data?.error==="reason_required"){report.textContent="Нужно указать причину. Если поля нет, обнови страницу.";return;}
   if(r.data?.error==="command_not_message"){report.textContent="Команда не отправлена как сообщение. Обнови страницу, чтобы выполнить её.";return;}
   if(r.code===404&&operation==="delete-own"){report.textContent="Сообщение уже удалено или недоступно.";return;}
   if(r.code===404&&operation==="moderate"){report.textContent="Подходящий профиль или сообщение не найдено.";return;}
   if(r.code===429)report.textContent="Слишком много запросов. Попробуй чуть позже.";else if(r.code===409)report.textContent="Сообщение или права изменились. Обнови чат.";else if(r.code===422)report.textContent="Проверь текст или выбранный срок.";else report.textContent="Не удалось выполнить действие.";return;}
   if(operation==="send"){
    if(!replyId(r.data?.id))throw Error("No send receipt");
    if(draftText()===payload.text&&replyDraft===draft)text.value="";
    sendAttempt=null;
    if(replyDraft===draft)selectReply(null);else saveDraft();
    clearMentions();count();followNext=true;
    const state=await saveReply(current,r.data?.id,draft);
    reportReply(current,r.data?.id,draft,state,report);
   }
   else if(operation==="delete-own")report.textContent="Сообщение удалено для всех.";
   else {if(commandDraft!==null&&text.value===commandDraft){text.value="";clearMentions();count();}report.textContent="Действие выполнено.";}
   return true;
  }catch{if(canContinue(current))report.textContent=operation==="send"?"Не удалось подтвердить отправку. Когда связь вернётся, можно нажать «Отправить» ещё раз.":"Не удалось подтвердить действие. Обнови чат.";}
  finally{clearTimeout(timer);posting=false;controls();if(same(auth,current)){if(blocked)schedule();else requestRefresh();}}
 }
 function signalCommandError(verb,code){
  if(!auth||!valid)return;
  const command=["hide","delete"].includes(verb)?"remove":verb;
  if(!["mute","ban","remove","unmute","unban"].includes(command))return;
  void api(auth,"command-feedback",{command,code},AbortSignal.timeout(5000)).catch(()=>{});
 }
 const slashNames={ban:"Бан",mute:"Мут",hide:"Скрыть последнее видимое сообщение",delete:"Удалить последнее видимое сообщение навсегда",unban:"Снять бан",unmute:"Снять мут"};
 const units={с:1,сек:1,s:1,m:60,м:60,мин:60,h:3600,ч:3600,d:86400,д:86400,дн:86400};
 function submitSlash(value,fromMenu=false){
  const report=fromMenu?commandStatus:action;
  const first=/^\/([a-z]+)(?=\s|$)/i.exec(value);
  const verb=first?.[1].toLowerCase();if(!verb||!Object.hasOwn(slashNames,verb)){if(fromMenu)report.textContent="Выбери команду из меню.";return false;}
  if(!valid||(!fromMenu&&!canSend)||posting)return true;
  if(!staffCommands.includes(verb)){report.textContent="У тебя нет прав на эту команду.";signalCommandError(verb,"denied");return true;}
  const target=/^\s+@([a-z0-9][a-z0-9_]{2,23})(?=\s|$)/i.exec(value.slice(first[0].length));
  const timed=["ban","mute","hide"].includes(verb);
  const syntax="Формат: /"+verb+" @ник "+(timed?"30м ":"")+"причина.";
  if(!target){report.textContent=syntax;signalCommandError(verb,"syntax");return true;}
  let rest=value.slice(first[0].length+target[0].length).trim(),seconds=null;
  if(timed){
   const t=/^(\d{1,8})\s*(сек|мин|дн|[смчдsmhd])(?=\s|$)/i.exec(rest);
   if(!t){report.textContent=syntax+" Единицы: с, м, ч, д.";signalCommandError(verb,"syntax");return true;}
   seconds=Number(t[1])*units[t[2].toLowerCase()];rest=rest.slice(t[0].length).trim();
   if(!validPenalty(seconds)){report.textContent="Укажи срок от 5 секунд до 999 дней.";signalCommandError(verb,"duration");return true;}
  }
  const reason=rest.replace(/^причина\s*:\s*/i,"").trim();
  if(!reason||Array.from(reason).length>240||/[\p{Cc}\p{Cf}]/u.test(reason)){report.textContent="Укажи причину в одну строку, до 240 символов.";signalCommandError(verb,reason?"input":"reason_required");return true;}
  const handle=target[1].toLowerCase();
  const title=slashNames[verb]+" · @"+handle+(timed?" · "+durationLabel(seconds):"");
  if(!window.confirm(title+"?"))return true;
  void post("moderate",{command:["hide","delete"].includes(verb)?"remove":verb,handle,reason,...(timed?{seconds}:{minutes:null})},fromMenu?null:text.value,report).then(ok=>{
   if(ok&&fromMenu){closeCommands(true,true);action.textContent="Действие выполнено.";}
  });
  return true;
 }
 commandButton.onclick=()=>{
  if(!commandMenu.hidden){closeCommands(true);return;}
  if(commandButton.hidden)return;
  clearMentions();commandMenu.hidden=false;commandButton.setAttribute("aria-expanded","true");
  const target=commandEntry.hidden?(commandChoices.querySelector("button")||commandMenu.querySelector(".chat-feedback-link")):commandInput;
  target?.focus({preventScroll:true});
 };
 by("chat-command-close").onclick=()=>closeCommands(true);
 commandApply.onclick=()=>submitSlash(commandInput.value.trim(),true);
 commandMenu.addEventListener("keydown",event=>{
  if(event.key==="Escape"){event.preventDefault();closeCommands(true);}
  else if(event.key==="Enter"&&event.target===commandInput){event.preventDefault();commandApply.click();}
 });
 form.addEventListener("submit",event=>{event.preventDefault();const value=draftText();if(value&&value.length<=600&&!submitSlash(value))void post("send",{text:value});});
 text.addEventListener("input",()=>{count();saveDraft();updateMentions();noteTyping();});text.addEventListener("click",updateMentions);
 text.addEventListener("blur",stopTyping);window.addEventListener("pagehide",()=>{stopTyping();showTyping([]);});
 text.addEventListener("keyup",event=>{if(event.key==="Escape"){if(!suggestions.hidden)clearMentions();else if(replyDraft)selectReply(null);}else if(event.key==="ArrowLeft"||event.key==="ArrowRight")updateMentions();});
 document.addEventListener("click",event=>{
  if(event.target instanceof Element&&!commandMenu.hidden&&!event.target.closest("#chat-command-menu,#chat-command-button"))closeCommands();
  if(!(event.target instanceof Element)||event.target.closest(".nick-actions,button.nick"))return;
  for(const menu of list.querySelectorAll(".nick-actions:not([hidden])"))closeNickMenu(menu);
 });
 list.addEventListener("keydown",event=>{
  if(event.key!=="Escape")return;
  const menu=list.querySelector(".nick-actions:not([hidden])");
  if(menu){event.preventDefault();closeNickMenu(menu,true);}
 });
 refresh.onclick=requestRefresh;
 by("chat-retry").onclick=()=>{blocked=false;blockedUntil=0;requestRefresh();startLive();};
 document.addEventListener("visibilitychange",()=>{if(document.hidden){stopTyping();showTyping([]);stop();fetching?.controller.abort();}else if(auth&&canContinue(auth)){if(blocked)schedule();else requestRefresh();}});
 window.addEventListener("freeman-server-restored",()=>{
  if(!auth||!canContinue(auth)||document.hidden)return;
  if(blocked){schedule();return;}
  requestRefresh();startLive();
 });
 window.addEventListener("freeman-session-invalidated",event=>{if(event.detail?.mode===auth?.mode)gate("Сеанс завершён. Войди снова.");});
 window.addEventListener("storage",event=>{if(lastChat&&personalKey&&(event.key===personalKey||event.key===null)){personalHidden=readPersonal(personalKey);drawPersonal();}});
 window.addEventListener("pageshow",event=>{if(event.persisted&&auth&&canContinue(auth)&&!blocked)requestRefresh();});
 voiceUI=window.FreemanChatVoice?.create({form,
   canRead:()=>!!auth&&valid&&!blocked,
   canWrite:()=>!!auth&&valid&&!blocked&&canSend,
   upload:async(body,duration,signal,ms)=>{
    const current=auth;if(!voiceReplyDrafts.has(body))voiceReplyDrafts.set(body,replyDraft);const draft=voiceReplyDrafts.get(body);
    let nonce=voiceNonces.get(body);if(!nonce){nonce=crypto.randomUUID();voiceNonces.set(body,nonce);}
    const params={duration:String(Math.max(1,Math.min(120,Math.ceil(ms?ms/1000:duration))))};if(Number.isInteger(ms))params.duration_ms=String(ms);
    const result=await voiceRequest(params,{method:"POST",headers:{"Content-Type":body.type,"X-Voice-Request-Id":nonce},body,signal});
    if(result.status===201&&draft&&same(auth,current)){
     const data=await result.clone().json().catch(()=>({}));
     if(replyDraft===draft)selectReply(null);
     const state=await saveReply(current,data.id,draft);
     reportReply(current,data.id,draft,state,action,true);
    }
    return result;
   },
   download:(id,signal)=>voiceRequest({id},{signal}),
   lengths:(ids,signal)=>voiceRequest({lengths:ids.join(",")},{signal}),
   onAccess:(code,payload)=>{
    if(code===403&&payload?.error==="muted"){canSend=false;requestRefresh();return true;}
    return showAccessProblem(code,payload);
   },
   onSent:()=>{followNext=true;requestRefresh();}
 });
 void(async()=>{await window.FreemanSessionVault?.ready;auth=choose();if(!auth){gate();return;}if(auth.mode==="owner")by("chat-account").href="admin.html?mode=owner";requestRefresh();startLive();})();
})();
