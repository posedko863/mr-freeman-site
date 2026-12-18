(()=>{
 "use strict";
 const mount=document.querySelector("[data-freeman-bell]");
 if(!mount||location.origin!=="https://posedko863.github.io")return;
 const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
 const button=(text,cls)=>{const n=el("button",text,cls);n.type="button";return n;};
 const trigger=button("","freeman-bell-trigger"),badge=el("span","","freeman-bell-count");
 trigger.title="Уведомления";trigger.setAttribute("aria-haspopup","dialog");trigger.setAttribute("aria-label","Уведомления");
 trigger.append(el("span","🔔"),badge);trigger.firstChild.setAttribute("aria-hidden","true");badge.hidden=true;mount.append(trigger);
 const dialog=el("dialog","","freeman-bell-dialog"),top=el("div","","freeman-bell-top"),title=el("h2","Уведомления");
 title.id="freeman-bell-title";dialog.setAttribute("aria-labelledby",title.id);
 const close=button("×","freeman-bell-close");close.setAttribute("aria-label","Закрыть уведомления");top.append(title,close);
 const action=button("Прочитать все","freeman-bell-mark");action.hidden=true;
 const status=el("p","","freeman-bell-status");status.setAttribute("role","status");
 const list=el("ul","","freeman-bell-list");
 const settings=el("a","Настройки push","freeman-bell-settings");settings.href="settings.html#account";
 dialog.append(top,action,status,list,settings);document.body.append(dialog);
 const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-notification-center";
 const apikey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
 const date=new Intl.DateTimeFormat("ru-RU",{dateStyle:"short",timeStyle:"short"});
 const valid=/^[0-9a-f]{64}$/;
 const session=()=>{
  try{
   const o=sessionStorage.getItem("freeman-owner-admin-window-v1"), k="freeman-team-session-v1";
   if(valid.test(o||""))return {header:"x-moderator-key",token:o};
   const t=sessionStorage.getItem(k)||localStorage.getItem(k);if(valid.test(t||""))return {header:"x-team-token",token:t};
  }catch{}
  return null;
 };
 const same=(a,b)=>(a?.token===b?.token&&a?.header===b?.header);
 let auth=null,rows=[],last=null,inFlight=false,writing=false,error="",epoch=0,paintSignature="",chatUnread=0,highestSeen="",pendingSeen="";
 const chatLinks=[...document.querySelectorAll('a[href="chat.html"]')].map(link=>{
  const count=el("span","","freeman-chat-count");count.hidden=true;count.setAttribute("aria-hidden","true");
  const label=link.getAttribute("aria-label")||link.textContent.trim();
  link.append(count);return {link,count,label};
 });
 const greater=(a,b)=>a.length>b.length||(a.length===b.length&&a>b);
 const safelink=value=>{
  if(typeof value!=="string")return null;
  try{
   const u=new URL(value,location.href),base="/mr-freeman-site/";
   return u.origin===location.origin&&[base,base+"chat.html",base+"staff-chat.html",base+"team.html",...(auth?.header==="x-moderator-key"?[base+"system-admin.html"]:[])].includes(u.pathname)?u.href:null;
  }catch{return null;}
 };
 function paint(){
  mount.hidden=!auth;
  for(const {link,count,label} of chatLinks){
   const n=auth?chatUnread:0;
   count.hidden=!n;count.textContent=n>99?"99+":String(n);
   link.setAttribute("aria-label",n?label+", новых сообщений: "+count.textContent:label);
  }
  const n=rows.filter(r=>!r.read).length;
  badge.hidden=n===0;badge.textContent=String(n);
  trigger.setAttribute("aria-label",n?"Уведомления, непрочитанных: "+n:"Уведомления");
  action.hidden=!n;action.disabled=writing;
  status.textContent=error||(!last?"Загружаем…":rows.length?"":"Пока нет уведомлений.");
  if(!dialog.open){paintSignature="";list.replaceChildren();return;}
  const signature=JSON.stringify(rows);
  if(signature===paintSignature)return;
  paintSignature=signature;list.replaceChildren(...rows.map(r=>{
   const li=el("li");li.dataset.unread=String(!r.read);
   const a=el("a",r.label);a.href=r.url;
   if(!r.read){
    a.append(el("span","Новое","freeman-bell-new"));
    a.addEventListener("click",async e=>{
     if(e.button||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
     e.preventDefault();if(writing)return;await request([r.key]);location.assign(r.url);
    });
   }
   const when=new Date(r.created_at);if(Number.isFinite(when.valueOf())){const t=el("time",date.format(when));t.dateTime=when.toISOString();a.append(t);}
   li.append(a);return li;
  }));
 }
 function sync(){
  const next=session();
  if(!same(next,auth)){
   auth=next;epoch++;last=null;rows=[];error="";inFlight=writing=false;paintSignature="";chatUnread=0;highestSeen=pendingSeen="";
   if(!auth&&dialog.open)dialog.close();paint();
  }
 }
 async function request(keys,seen=""){
  sync();
  const write=Boolean(keys||seen);
  if(!auth||writing||(!write&&inFlight))return;
  const a=auth,method=write?"POST":"GET";
  if(write){writing=true;epoch++;paint();}else inFlight=true;
  const version=epoch;
  try{
   const headers={apikey,[a.header]:a.token};
   if(write)headers["Content-Type"]="application/json";
   const r=await (window.freemanServerFetch||fetch)(endpoint,{method,headers,body:write?JSON.stringify(keys?{keys}:{chat_seen:seen}):undefined,credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(write?15000:20000)});
   if(version!==epoch||!same(a,session()))return;
   if(r.status===401){epoch++;auth=null;rows=[];last=null;inFlight=writing=false;if(dialog.open)dialog.close();paint();return;}
   if(!r.ok)throw Error("request");
   const data=await r.json();if(version!==epoch||!same(a,session()))return;
   rows=(Array.isArray(data.events)?data.events:[]).flatMap(x=>{
    const url=safelink(x?.url);
    return url&&/^(comment|chat|contact|publication|review|governance|warning|system|policy):[1-9][0-9]{0,17}$/.test(x?.key||"")&&typeof x.label==="string"?[{key:x.key,url,label:x.label,read:x.read===true,created_at:x.created_at}]:[];
   });
   chatUnread=Number.isSafeInteger(data.chat_unread)&&data.chat_unread>0?data.chat_unread:0;
   if(seen&&greater(seen,highestSeen))highestSeen=seen;
   if(pendingSeen&&!greater(pendingSeen,highestSeen))pendingSeen="";
   error="";last=Date.now();
  }catch{if(version===epoch)error=keys?"Не удалось отметить. Попробуй ещё раз.":"Уведомления временно недоступны.";}
  finally{if(version===epoch){writing=false;inFlight=false;paint();}}
 }
 trigger.onclick=()=>{sync();if(!auth)return;dialog.showModal();paint();void request();};
 close.onclick=()=>dialog.close();
 dialog.addEventListener("close",()=>{paint();if(!mount.hidden)trigger.focus({preventScroll:true});});
 action.onclick=()=>{const keys=rows.filter(r=>!r.read).map(r=>r.key);if(keys.length)void request(keys);};
 function check(){
  sync();if(!auth||document.hidden||navigator.onLine===false)return;
  if(pendingSeen&&greater(pendingSeen,highestSeen)){if(!writing)void request(null,pendingSeen);return;}
  if(!last||Date.now()-last>14000)void request();
 }
 window.addEventListener("freeman-chat-opened",event=>{
  if(document.hidden||!/^\/mr-freeman-site\/chat\.html$/.test(location.pathname))return;
  const id=event.detail?.id;
  if(typeof id==="string"&&/^[1-9][0-9]{0,17}$/.test(id)&&greater(id,highestSeen)&&greater(id,pendingSeen)){sync();pendingSeen=id;check();}
 });
 for(const name of ["pageshow","focus","storage","freeman-session-invalidated","freeman-auth-changed","online"])window.addEventListener(name,check);
 window.addEventListener("freeman-server-restored",()=>{last=null;check();});
 document.addEventListener("visibilitychange",check);
 window.FreemanSessionVault?.ready?.then(check,check);
 let checkTimer;
 function planCheck(){clearTimeout(checkTimer);if(!document.hidden&&navigator.onLine!==false)checkTimer=setTimeout(()=>{check();planCheck();},window.freemanNetwork?.delay(18000)??18000);}
 document.addEventListener("visibilitychange",planCheck);
 window.addEventListener("offline",planCheck);window.addEventListener("online",planCheck);
 check();planCheck();
})();

