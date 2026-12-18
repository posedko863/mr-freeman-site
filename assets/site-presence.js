(async()=>{
 "use strict";
 if(location.origin!=="https://posedko863.github.io")return;
 const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-presence",apikey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
 const tokenPat=/^[a-f0-9]{64}$/,handlePat=/^[a-z0-9][a-z0-9_]{2,23}$/;
 const input=document.getElementById("presence-hide"),setting=document.getElementById("presence-preference"),status=document.getElementById("presence-pref-status");
 const self=[...document.querySelectorAll("[data-presence-self]")];
 const viewer=document.getElementById("chat-messages"),selector="[data-presence-handle]";
 let state=null,online=new Set(),timer=null,burst=null,inflight=null,changing=false,lastInteraction=Date.now(),lastHandles="";
 function credentials(){
  try{
   const owner=sessionStorage.getItem("freeman-owner-admin-window-v1"),team=sessionStorage.getItem("freeman-team-session-v1")||localStorage.getItem("freeman-team-session-v1");
   if(tokenPat.test(owner||""))return {header:"x-moderator-key",token:owner};
   if(tokenPat.test(team||""))return {header:"x-team-token",token:team};
  }catch{}
  return null;
 }
 function equal(a,b){return a?.header===b?.header&&a?.token===b?.token;}
 function active(){return !document.hidden&&Date.now()-lastInteraction<120000;}
 function currentHandles(){return viewer?[...new Set(Array.from(viewer.querySelectorAll(selector),e=>e.dataset.presenceHandle).filter(x=>handlePat.test(x||"")))].slice(0,50):[];}
 function draw(){
  if(setting)setting.hidden=!(state?.can_hide===true);
  if(input){input.checked=state?.hidden===true;input.disabled=changing||!state;}
  for(const badge of self){
   badge.hidden=!state||(state.hidden!==true&&state.self_online!==true);
   badge.textContent=state?.hidden===true?"Статус скрыт":"В сети";
   badge.classList.toggle("presence-private",state?.hidden===true);
  }
  if(viewer)for(const row of viewer.querySelectorAll(selector)){
   const badge=row.querySelector(".presence-badge");
   if(badge)badge.hidden=!online.has(row.dataset.presenceHandle);
  }
 }
 async function req(auth,body,signal){
  const r=await (window.freemanServerFetch||fetch)(endpoint,{method:"POST",credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer",
   headers:{apikey,[auth.header]:auth.token,"Content-Type":"application/json"},body:JSON.stringify(body),signal});
  if(!r.ok)throw Object.assign(Error("presence"),{status:r.status});
  return r.json();
 }
 function accept(data){
  state=data;online=new Set(Array.isArray(data.online)?data.online.filter(x=>typeof x==="string"&&handlePat.test(x)):[]);
  draw();
 }
 function schedule(){
  clearTimeout(timer);if(!document.hidden&&navigator.onLine!==false&&credentials())timer=setTimeout(poll,window.freemanNetwork?.delay(25000)??25000);
 }
 async function poll(){
  if(changing||inflight)return;
  const auth=credentials();
  if(!auth){state=null;online.clear();draw();clearTimeout(timer);return;}
  if(document.hidden||navigator.onLine===false)return;
  const handles=currentHandles();lastHandles=handles.join(",");
  const c=new AbortController();inflight=c;
  const time=setTimeout(()=>c.abort(new DOMException("Timeout","TimeoutError")),15000);
  try{
   const data=await req(auth,{operation:"presence",active:active(),handles},c.signal);
   if(!c.signal.aborted&&equal(auth,credentials()))accept(data);
  }catch(err){
   if(!c.signal.aborted&&equal(auth,credentials())){
    online.clear();
    if(err.status===401)state=null;else if(state)state={...state,self_online:false};
    draw();
   }
  }finally{clearTimeout(time);if(inflight===c){inflight=null;schedule();}}
 }
 async function updatePreference(){
  const auth=credentials();if(!auth||!state?.can_hide||changing||!input)return;
  const desired=input.checked;
  changing=true;inflight?.abort();inflight=null;clearTimeout(timer);
  draw();if(status)status.textContent="Сохраняем…";
  try{
   const handles=currentHandles();lastHandles=handles.join(",");
   const data=await req(auth,{operation:"visibility",hidden:desired,active:active(),handles},AbortSignal.timeout(18000));
   if(!equal(auth,credentials()))return;
   accept(data);
   if(status)status.textContent=data.hidden?"Другие участники не увидят твой статус «В сети».":"Другие смогут видеть, когда ты в сети.";
  }catch(err){
   if(equal(auth,credentials())&&status)status.textContent=err.status===401?"Войди снова, чтобы изменить настройку.":"Не удалось сохранить. Попробуй ещё раз.";
  }finally{changing=false;draw();void poll();}
 }
 function wake(){
  lastInteraction=Date.now();void poll();
 }
 function sessionChange(){
  inflight?.abort();inflight=null;state=null;online.clear();draw();if(status)status.textContent="";
  void poll();
 }
 input?.addEventListener("change",updatePreference);
 document.addEventListener("visibilitychange",()=>{
  if(document.hidden){clearTimeout(timer);inflight?.abort();inflight=null;}
  else wake();
 });
 window.addEventListener("pageshow",wake);
 window.addEventListener("online",wake);
 window.addEventListener("offline",()=>{clearTimeout(timer);inflight?.abort();inflight=null;online.clear();if(state)state={...state,self_online:false};draw();});
 window.addEventListener("storage",e=>{if(e.key===null||e.key==="freeman-team-session-v1")sessionChange();});
 window.addEventListener("freeman-session-invalidated",sessionChange);
 for(const type of ["pointerdown","keydown","scroll"])window.addEventListener(type,()=>{
  const wasActive=active();lastInteraction=Date.now();if(!wasActive)void poll();
 },{passive:true,capture:true});
 if(viewer)new MutationObserver(()=>{
  draw();
  if(currentHandles().join(",")===lastHandles)return;
  clearTimeout(burst);burst=setTimeout(poll,500);
 }).observe(viewer,{childList:true});
 await window.FreemanSessionVault?.ready;wake();
})();

