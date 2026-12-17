(async()=>{
 "use strict";
 if(location.origin!=="https://posedko863.github.io")return;
 const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-staff-contact",apikey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
 const by=id=>document.getElementById(id),inbox=by("support-inbox"),dialog=by("support-dialog"),threads=by("support-threads"),
 messages=by("support-messages"),form=by("support-form"),body=by("support-body"),send=by("support-send"),status=by("support-status"),older=by("support-older");
 const date=new Intl.DateTimeFormat("ru-RU",{dateStyle:"short",timeStyle:"short"});
 let current=null,thread=null,target=null,readOnly=true,isStaff=false,previous=null,version=0,loading=false,posting=false,timer=null;
 const drafts=new Map(),rows=new Map();
 const modeButton=node("button","Входящие");modeButton.type="button";modeButton.hidden=true;threads.before(modeButton);
 const dialogsButton=node("button","Мои диалоги");dialogsButton.type="button";dialogsButton.hidden=true;threads.before(dialogsButton);
 const reviewButton=node("button","Служебные подключения");reviewButton.type="button";reviewButton.hidden=true;threads.before(reviewButton);
 const notice=node("section");notice.hidden=true;notice.setAttribute("aria-label","Сведения о подключении владельца");messages.before(notice);
 const ownerNotice=node("section");ownerNotice.hidden=true;ownerNotice.className="panel staff-owner-hours";ownerNotice.setAttribute("aria-label","Объявление для администрации");inbox.before(ownerNotice);
 const leaveButton=node("button","Завершить подключение");leaveButton.type="button";leaveButton.hidden=true;notice.after(leaveButton);
 let reviewsOpen=false,viewMode="",threadListStamp="";
 function refreshThreadList(mode,data,build){
  const next=mode+":"+JSON.stringify(data);
  if(next===threadListStamp)return;
  threads.replaceChildren(...build());
  threadListStamp=next;
 }
 let requestedThread=new URLSearchParams(location.search).get("thread");
 let requestedTarget=new URLSearchParams(location.search).get("to");
 if(!/^(?:owner|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/.test(requestedTarget||""))requestedTarget=null;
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
 function draftKey(){return target||thread||"self";}
 function keepDraft(){drafts.set(draftKey(),body.value);}
 function openDialog(id,to){
  if(posting)return;
  keepDraft();thread=id;target=to;readOnly=true;version++;loading=false;previous=null;
  rows.clear();messages.replaceChildren();body.value=drafts.get(draftKey())||"";void load();
 }
 function showRecipients(data){
  dialogsButton.hidden=false;reviewButton.hidden=true;modeButton.hidden=data.can_receive!==true;modeButton.textContent="Входящие";
  isStaff=false;by("support-inbox-title").textContent="Кому написать?";
  by("support-title").textContent="Обратная связь";
  refreshThreadList("recipients",[data.recipients,data.legacy],()=>{
   const nodes=data.recipients.map(r=>{
   const li=node("li"),b=node("button",r.name);b.type="button";b.onclick=()=>openDialog(null,r.key);li.append(b);return li;
  });
  if(data.legacy){
   const li=node("li"),b=node("button","Архив общего диалога");b.type="button";b.onclick=()=>openDialog(data.legacy,null);li.append(b);nodes.push(li);
  }
   return nodes;
  });dialog.hidden=true;inbox.hidden=false;
  status.textContent=(data.recipients.length||data.legacy)?"Выбери участника команды. Диалог личный. При служебном подключении владельца оба участника увидят уведомление и причину.":"Нет доступных администраторов.";
 }
 function showInbox(data){
  dialogsButton.hidden=false;reviewButton.hidden=current?.header!=="x-moderator-key";reviewButton.textContent="Служебные подключения";
  modeButton.hidden=current?.header==="x-moderator-key";modeButton.textContent="Выбрать получателя";
  isStaff=true;by("support-inbox-title").textContent="Входящие обращения";by("support-title").textContent="Переписка с участниками";
  dialog.hidden=true;inbox.hidden=false;
  refreshThreadList("inbox",data.threads,()=>data.threads.map(t=>{
   const li=node("li"),b=node("button",(t.display_name||"Участник")+(t.legacy?" · общий архив":t.awaiting?" · ждёт ответа":"")+" · "+when(t.updated_at));b.type="button";
   b.onclick=()=>openDialog(t.id,null);
   li.append(b);return li;
  }));
  status.textContent=data.threads.length?"":"Обращений пока нет.";
 }
 function showReviews(list){
  isStaff=true;inbox.hidden=false;dialog.hidden=true;dialogsButton.hidden=false;modeButton.hidden=true;reviewButton.hidden=false;reviewButton.textContent="К входящим";
  by("support-inbox-title").textContent="Журнал служебных подключений";
  status.textContent=list.length?"Открыты только новые диалоги. Сообщения становятся видны после уведомления обоих участников.":"Нет новых диалогов, к которым можно подключиться.";
  refreshThreadList("reviews",list,()=>list.map(x=>{
   const li=node("li"), title=node("p",x.member_name+" → "+x.admin_name);li.append(title);
   if(x.joined_at)li.append(node("p","Последнее подключение: "+when(x.joined_at)+" · "+x.reason+(x.active?" · активно до "+when(x.expires_at):" · завершено")));
   if(x.active){
    const b=node("button","Открыть диалог");b.type="button";b.onclick=()=>openDialog(x.id,null);li.append(b);
   }else{
    const frm=node("form"), label=node("label","Причина подключения (её увидят оба участника)"), input=node("textarea");
    input.required=true;input.minLength=3;input.maxLength=240;input.rows=2;label.append(input);
    const submit=node("button","Уведомить участников и подключиться");submit.type="submit";frm.append(label,submit);
    frm.onsubmit=async e=>{
     e.preventDefault();const a=current,g=version,reason=input.value.trim();if(posting||!a||reason.length<3)return;
     posting=true;submit.disabled=true;
     try{await req(a,{}, {operation:"open-review",thread:x.id,reason});
      if(g===version&&same(a,auth())){posting=false;openDialog(x.id,null);}
     }catch{if(g===version)status.textContent="Не удалось подтвердить подключение. Переписка не открыта.";}
     finally{if(g===version){posting=false;submit.disabled=false;}}
    };li.append(frm);
   }
   return li;
  }));
 }

 function switchList(mode){
  if(posting)return;
  if(!dialog.hidden)keepDraft();viewMode=mode;thread=null;target=null;reviewsOpen=false;rows.clear();version++;loading=false;
  dialog.hidden=true;threads.replaceChildren();threadListStamp="";void load();
 }
 function showDialogs(data){
  if(!Array.isArray(data.threads))throw Error("invalid");
  isStaff=false;dialogsButton.hidden=true;
  reviewButton.hidden=current?.header!=="x-moderator-key";reviewButton.textContent="Служебные подключения";
  modeButton.hidden=false;modeButton.textContent=current?.header==="x-moderator-key"?"Входящие":"Написать администратору";
  by("support-title").textContent="Переписка с администрацией";by("support-inbox-title").textContent="Мои диалоги";
  inbox.hidden=false;dialog.hidden=true;
  refreshThreadList("dialogs",data.threads,()=>data.threads.filter(t=>/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(t?.id||"")).map(t=>{
   const li=node("li"),name=typeof t.display_name==="string"?t.display_name:"Участник";
   li.className="personal-support-thread";
   const open=node("button",name+" · "+when(t.updated_at));open.type="button";open.onclick=()=>openDialog(t.id,null);li.append(open);
   if(t.can_archive===true){
    const archive=node("button","Убрать из списка");archive.type="button";archive.className="archive-support-thread";
    archive.onclick=async()=>{
     const a=current,g=version;if(!a||posting||!same(a,auth())||!window.confirm("Убрать этот диалог из твоего списка? История останется у собеседника. При новом сообщении диалог появится снова."))return;
     posting=true;archive.disabled=open.disabled=true;
     try{
      const saved=await req(a,{}, {operation:"archive-thread",thread:t.id,confirm:true});
      if(g!==version||!same(a,auth())||saved.archived!==true||saved.thread_id!==t.id)return;
      drafts.delete(t.id);li.remove();threadListStamp="";status.textContent="Диалог убран из твоего списка.";
     }catch{if(g===version)status.textContent="Не удалось убрать диалог. Попробуй ещё раз.";}
     finally{if(g===version){posting=false;archive.disabled=open.disabled=false;void load();}}
    };
    li.append(archive);
   }
   return li;
  }));
  status.textContent=data.threads.length?"Открой нужный диалог или выбери, кому написать.":"Сохранённых диалогов пока нет.";
 }
 dialogsButton.onclick=()=>switchList("dialogs");
 modeButton.onclick=()=>switchList(viewMode==="dialogs"?(current?.header==="x-moderator-key"?"inbox":"directory"):(isStaff?"directory":"inbox"));
 reviewButton.onclick=()=>{if(posting||current?.header!=="x-moderator-key")return;reviewsOpen=!reviewsOpen;if(!reviewsOpen)viewMode="inbox";thread=null;target=null;rows.clear();version++;loading=false;void load();};
 leaveButton.onclick=async()=>{
  const a=current,g=version,id=thread;if(!a||!id||posting)return;
  posting=true;leaveButton.disabled=true;
  try{await req(a,{}, {operation:"close-review",thread:id});if(g===version&&same(a,auth())){posting=false;thread=null;target=null;reviewsOpen=true;version++;loading=false;dialog.hidden=true;rows.clear();messages.replaceChildren();void load();}}
  catch{if(g===version)status.textContent="Не удалось подтвердить завершение подключения.";}
  finally{leaveButton.disabled=false;if(g===version)posting=false;}
 };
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
  const a=current,g=version,wanted=thread,chosen=target;loading=true;older.disabled=true;
  try{
   const q={};if(wanted)q.thread=wanted;else if(chosen)q.to=chosen;else if(reviewsOpen)q.review=1;else if(viewMode)q.view=viewMode;if(more&&previous)q.before=previous;
   const data=await req(a,q);
   if(g!==version||!same(a,auth()))return;
   if(data.staff_notice&&typeof data.staff_notice.title==="string"&&typeof data.staff_notice.text==="string"){
    const tag=node("p","Объявление администрации"),title=node("h2",data.staff_notice.title),copy=node("p",data.staff_notice.text);
    const more=node("a","Подробности в Fio");more.href="fio.html#appendix-4-9";
    ownerNotice.replaceChildren(tag,title,copy,more);ownerNotice.hidden=false;
   }else{ownerNotice.hidden=true;ownerNotice.replaceChildren();}
   if(Array.isArray(data.reviews)&&!wanted&&!chosen&&reviewsOpen){showReviews(data.reviews);return;}
   if(data.dialog_list===true){showDialogs(data);return;}
   if(data.staff&&Array.isArray(data.threads)){showInbox(data);return;}
   if(Array.isArray(data.recipients)){showRecipients(data);return;}
   isStaff=data.staff===true;readOnly=data.read_only===true;if(!isStaff&&data.recipient?.key)target=data.recipient.key;
   by("support-back").textContent=viewMode==="dialogs"?"К моим диалогам":"Назад к списку";
   by("support-dialog-title").textContent=readOnly?"Архив · только чтение":isStaff?(data.thread?.display_name||"Диалог"):"Кому: "+(data.recipient?.name||"Администратор");
   by("support-back").hidden=false;form.hidden=readOnly;
   const reviewRows=Array.isArray(data.reviews)?data.reviews:[];
   notice.replaceChildren(...reviewRows.map(x=>node("p","Владелец подключился · "+when(x.joined_at)+". Причина: "+x.reason+(x.active?" · до "+when(x.expires_at):" · подключение завершено"))));
   notice.hidden=!reviewRows.length;leaveButton.hidden=data.observer!==true;
   inbox.hidden=true;dialog.hidden=false;merge(data,more);
   status.textContent=readOnly?"Этот диалог доступен только для чтения.":rows.size?"":"Сообщений пока нет. Можешь написать первым.";
  }catch(err){
   if(g!==version)return;
   if(err.status===401){ownerNotice.hidden=true;ownerNotice.replaceChildren();dialog.hidden=inbox.hidden=true;by("support-login").hidden=false;status.textContent="Войди в аккаунт, чтобы открыть переписку.";current=null;}
   else if(err.status===404&&(thread||target)){thread=null;target=null;dialog.hidden=true;rows.clear();messages.replaceChildren();notice.replaceChildren();version++;loading=false;void load();}
   else status.textContent="Не удалось загрузить переписку. Попробуй ещё раз.";
  }finally{if(g===version){loading=false;older.disabled=false;schedule();}}
 }
 function start(){
  version++;clearTimeout(timer);const next=auth();if(!same(next,current)){drafts.clear();body.value="";thread=null;target=null;reviewsOpen=false;viewMode="";isStaff=false;}
  current=next;loading=false;posting=false;previous=null;rows.clear();messages.replaceChildren();threads.replaceChildren();threadListStamp="";
  ownerNotice.hidden=true;ownerNotice.replaceChildren();dialog.hidden=inbox.hidden=true;by("support-login").hidden=Boolean(current);
  status.textContent=current?"Загружаем переписку…":"Войди в аккаунт, чтобы написать администрации.";
  if(current){if(!viewMode)viewMode=current.header==="x-moderator-key"?"inbox":"dialogs";if(requestedThread){thread=requestedThread;requestedThread=null;}
  else if(requestedTarget&&current.header!=="x-moderator-key"){target=requestedTarget;requestedTarget=null;}void load();}
 }
 form.onsubmit=async e=>{
  e.preventDefault();const a=current,g=version,value=body.value.trim();
  if(!a||!value||posting||readOnly||!same(a,auth())||(isStaff?!thread:!target))return;
  posting=true;send.disabled=true;status.textContent="Отправляем…";
  try{
   const payload={body:value};if(isStaff)payload.thread=thread;else{payload.to=target;payload.oversight_notice="v1";}
   await req(a,{},payload);
   if(g!==version||!same(a,auth()))return;
   if(body.value.trim()===value)body.value="";keepDraft();status.textContent="Сообщение отправлено.";
  }catch(err){if(g===version)status.textContent=err.status===429?"Слишком много сообщений. Подожди минуту.":"Не удалось подтвердить отправку. Проверь диалог перед повтором.";}
  finally{if(g===version){posting=false;send.disabled=false;void load();}}
 };
 by("support-back").onclick=()=>{if(posting)return;keepDraft();thread=null;target=null;body.value="";rows.clear();version++;loading=false;void load();};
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
