(() => {
 "use strict";
 if(location.origin!=="https://posedko863.github.io")return;
 const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-discussion",key="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
 const isId=id=>typeof id==="string"&&/^[1-9][0-9]{0,17}$/.test(id);
 const el=(tag,text)=>{const x=document.createElement(tag);if(text)x.textContent=text;return x;};
 const matched=(a,b)=>Boolean(a&&b&&a.header===b.header&&a.token===b.token);
 const times=[[5,"5 секунд"],[30,"30 секунд"],[60,"1 минута"],[300,"5 минут"],[600,"10 минут"],[900,"15 минут"],[3600,"1 час"],[86400,"1 день"],[604800,"7 дней"],[2592000,"30 дней"],[86313600,"999 дней"]];
 const maxTime=86313600;
 const validTime=n=>Number.isSafeInteger(n)&&n>=5&&n<=maxTime;
 const dateFmt=new Intl.DateTimeFormat("ru-RU",{dateStyle:"short",timeStyle:"short"});
 const messages={mute:"Мут применён.",ban:"Публикация комментариев для участника заблокирована.",unmute:"Мут снят.",unban:"Бан снят.",hide:"Комментарий скрыт.",delete:"Комментарий удалён."};
 const errors={not_own_action:"Можно изменять или снимать только своё наказание.",owner_protected:"Ограничение или скрытие владельца может отменить только владелец.",unauthorized:"Сеанс закончился. Войди снова.",denied:"Для команды нет прав.",reason_required:"Укажи причину действия.",not_found:"Комментарий больше не доступен.",already_hidden:"Комментарий уже скрыт вручную."};
 function mount({entry,list,getAuth,onStatus,onRefresh,onIdle}){
  if(!list||!/^(?:diary-[1-9][0-9]{0,7}|photo-(?:[1-9]|1[012])|(?:post|photo)-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/.test(entry||""))return null;
  let serial=0,lastIdentity;
  const report=(m)=>{if(typeof onStatus==="function")onStatus(m);};
  function identity(){
   const x=getAuth?.();
   return x&&["x-moderator-key","x-team-token"].includes(x.header)&&/^[a-f0-9]{64}$/.test(x.token||"")?x:null;
  }
  async function req(auth,ids=[],body){
   const params=new URLSearchParams({entry});if(ids.length)params.set("ids",ids.join(","));
   const controller=new AbortController(),timer=setTimeout(()=>controller.abort(new DOMException("Timeout","TimeoutError")),18000);
   try{
    const headers={apikey:key,[auth.header]:auth.token};if(body)headers["Content-Type"]="application/json";
    const r=await (window.freemanServerFetch||fetch)(endpoint+"?"+params,{method:body?"POST":"GET",headers,body:body?JSON.stringify(body):undefined,credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",signal:controller.signal});
    const out=await r.json().catch(()=>null);
    if(!r.ok||!out)throw Error(out?.error||"unavailable");return out;
   }finally{clearTimeout(timer);}
  }
  async function guard(){
   const auth=identity();if(!auth||auth.header!=="x-team-token")return "";
   try{
    const s=await req(auth);
    if(!matched(auth,identity())||s.can_post!==false||!["mute","ban"].includes(s.restriction))return "";
    const until=s.until?new Date(s.until):null;
    const suffix=until&&!Number.isNaN(until.valueOf())?" до "+dateFmt.format(until):" без срока";
    return (s.restriction==="mute"?"Для аккаунта действует мут в комментариях":"Публикация комментариев для аккаунта заблокирована")+suffix+". Текст сохранён в форме.";
   }catch{return "";}
  }
  function choices(a){
   const result=[];
   if(a.can_mute===true){result.push(["mute","Мут"]);result.push(["unmute","Снять мут"]);}
   if(a.can_ban===true){result.push(["ban","Бан комментариев"]);result.push(["unban","Снять бан"]);}
   if(a.can_remove_timed===true)result.push(["hide","Скрыть на срок"]);
   if(a.can_remove_permanent===true)result.push(["delete","Удалить навсегда"]);
   return result;
  }
  function menu(row,auth,id,a,options){
   const details=el("details"),summary=el("summary","⋯ Действия"),kind=el("select"),duration=el("select"),custom=el("input"),reason=el("input"),apply=el("button","Применить"),hint=el("p");
   details.className="diary-discussion-commands";apply.type="button";apply.className="secondary";hint.setAttribute("role","status");
   kind.setAttribute("aria-label","Команда модерации");duration.setAttribute("aria-label","Срок действия");
   const initial=el("option","Выбрать действие");initial.value="";kind.append(initial);
   for(const [value,label] of options){const o=el("option",label);o.value=value;kind.append(o);}
   for(const [n,label] of times){const o=el("option",label);o.value=String(n);duration.append(o);}
   const other=el("option","Свой срок");other.value="custom";duration.append(other);duration.value="900";
   custom.type="number";custom.min="5";custom.max=String(maxTime);custom.step="1";custom.inputMode="numeric";custom.placeholder="Секунды";custom.setAttribute("aria-label","Свой срок в секундах");
   const owner=auth.header==="x-moderator-key";
   reason.type="text";reason.className="moderation-reason";reason.maxLength=240;reason.placeholder=owner?"Причина (необязательно)":"Причина (обязательно)";reason.setAttribute("aria-label",reason.placeholder);reason.required=!owner;
   function showTimes(){const v=kind.value;duration.hidden=!["mute","ban","hide"].includes(v);apply.hidden=reason.hidden=!v;custom.hidden=duration.hidden||duration.value!=="custom";}
   showTimes();kind.addEventListener("change",()=>{hint.textContent="";showTimes();});
   duration.addEventListener("change",()=>{showTimes();if(!custom.hidden)custom.focus();});
   details.addEventListener("toggle",()=>{
    if(details.open){for(const m of list.querySelectorAll(".diary-discussion-commands[open]"))if(m!==details)m.open=false;}
    else onIdle?.();
   });
   let sending=false;
   apply.onclick=async()=>{
    const action=kind.value, command=["hide","delete"].includes(action)?"remove":action;
    const seconds=duration.hidden?null:Number(duration.value==="custom"?custom.value:duration.value);
    if(sending||!action||!matched(auth,identity()))return;
    const note=reason.value.trim();
    if((!owner&&!note)||[...note].length>240){hint.textContent=!note?"Укажи причину действия.":"Причина должна быть не длиннее 240 символов.";void req(auth,[],{operation:"command-feedback",command,code:note?"input":"reason_required"}).catch(()=>{});reason.focus();return;}
    if(seconds!==null&&!validTime(seconds)){hint.textContent="Укажи срок от 5 секунд до 999 дней.";void req(auth,[],{operation:"command-feedback",command,code:"duration"}).catch(()=>{});return;}
    const confirmation=kind.selectedOptions[0]?.textContent+(seconds!==null?" · "+(duration.value==="custom"?seconds+" сек.":duration.selectedOptions[0]?.textContent):"")+"?";
    if(!window.confirm(confirmation))return;
    sending=true;apply.disabled=kind.disabled =duration.disabled=custom.disabled=reason.disabled=true;hint.textContent="Применяю…";
    try{
     const data=await req(auth,[],{operation:"moderate",entry,id,command,...(note?{reason:note}:{}),...(seconds===null?{minutes:null}:{seconds})});
     if(data.ok!==true)throw Error("unavailable");
     if(!matched(auth,identity()))return;
     hint.textContent=messages[action];report(hint.textContent);
     if(command==="remove"){details.open=false;onRefresh?.();}
    }catch(e){if(matched(auth,identity())){hint.textContent=errors[e.message]||"Команда не выполнена. Попробуй ещё раз.";report(hint.textContent);}}
    finally{sending=false;apply.disabled=kind.disabled =duration.disabled=custom.disabled=reason.disabled=false;}
   };
   const controls=el("div");controls.className="diary-discussion-controls";controls.append(kind,duration,custom,reason,apply,hint);
   details.append(summary,controls);row.prepend(details);
  }
  async function sync(){
   const auth=identity(),r=++serial;
   if(!matched(auth,lastIdentity))for(const old of list.querySelectorAll(".diary-discussion-commands"))old.remove();
   lastIdentity=auth;
   if(!auth||!list.isConnected)return;
   const rows=Array.from(list.querySelectorAll("[data-public-comment]")).slice(0,30);
   const ids=rows.map(x=>x.dataset.publicComment).filter(isId);
   if(!ids.length)return;
   let state;try{state=await req(auth,ids);}catch{return;}
   if(r!==serial||!matched(auth,identity())||!list.isConnected)return;
   for(const row of rows){
    if(!row.isConnected||!list.contains(row))continue;
    const id=row.dataset.publicComment,a=isId(id)?state.actions?.[id]:null;
    const old=row.querySelector(".diary-discussion-commands"),opts=a?choices(a):[];
    if(!opts.length){old?.remove();continue;}
    const signature=JSON.stringify(a);
    if(old?.dataset.signature===signature)continue;
    const opened=old?.open===true;old?.remove();
    menu(row,auth,id,a,opts);
    const next=row.querySelector(".diary-discussion-commands");if(next){next.dataset.signature=signature;next.open=opened;}
   }
  }
  return {sync,guard,isEditing:()=>Boolean(list.querySelector(".diary-discussion-commands[open]"))};
 }
 window.freemanDiscussion={mount};
})();
