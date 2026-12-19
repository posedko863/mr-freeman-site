(()=>{
"use strict";
if(location.origin!=="https://posedko863.github.io")return;
const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-live";
const apikey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
const validToken=/^[a-f0-9]{64}$/;
const validRevision=/^[0-9]{1,19}$/;
const same=(a,b)=>a===b||Boolean(a&&b&&a.mode===b.mode&&a.token===b.token);
window.makeFreemanLive=({scope,getAuth,onChange,onState,onTyping})=>{
 if(scope!=="chat"&&scope!=="comments")return null;
 const typing=scope==="chat"&&typeof onTyping==="function";
 let typingCursor="0";
 let wanted=false, identity=null, cursor=null, flight=null, timer=null, stamp=0, online=false, delays=0, denied=null,early=0;
 const state=flag=>{
  if(!flag&&typing)try{onTyping([]);}catch{}
  if(online===flag)return;
  online=flag;
  try{onState?.(flag);}catch{}
 };
 const chosen=()=>{
  if(scope==="comments")return null;
  try{
   const a=getAuth?.();
   if(a&&["owner","team"].includes(a.mode)&&validToken.test(a.token||""))return {mode:a.mode,token:a.token};
  }catch{}
  return null;
 };
 function cancel(){
  stamp++;
  if(timer!==null){clearTimeout(timer);timer=null;}
  flight?.abort();
  flight=null;
 }
 function backoff(){
  const wait=Math.min(12000,1000*2**Math.min(delays++,4));
  return wait+Math.floor(Math.random()*500);
 }
 function again(delay){
  if(timer!==null)clearTimeout(timer);
  if(wanted&&!document.hidden&&navigator.onLine!==false)timer=setTimeout(()=>{timer=null;void poll();},delay);
 }
 async function poll(){
  if(!wanted||document.hidden||navigator.onLine===false||flight)return;
  const current=chosen();
  if(scope==="chat"&&!current){state(false);return;}
  if(!same(identity,current)){identity=current;cursor=null;typingCursor="0";denied=null;delays=0;}
  if(denied&&same(denied,current)){state(false);return;}
  const a=new AbortController(), serial=++stamp,started=Date.now();flight=a;
  const limit=setTimeout(()=>a.abort(new DOMException("Timeout","TimeoutError")),30000);
  let resume=0;
  try{
   const q=new URLSearchParams({scope});
   if(cursor!==null)q.set("since",cursor);
   if(typing)q.set("typingSince",typingCursor);
   const headers={apikey};
   if(current)headers[current.mode==="owner"?"x-moderator-key":"x-team-token"]=current.token;
   const r=await (window.freemanServerFetch||fetch)(endpoint+"?"+q,{headers,credentials:"omit",cache:"no-store",signal:a.signal,referrerPolicy:"no-referrer"});
   if(serial!==stamp||!wanted||document.hidden||!same(current,chosen()))return;
   if(!r.ok){
    if(scope==="chat"&&[401,403].includes(r.status)){
     // The main chat request applies the actual sign-out or ban UI. Never expose a cursor for denied access.
     if(r.status===401)denied=current;
     state(false);resume=r.status===401?-1:5000;return;
    }
    throw Error("feed");
   }
   const {revision,typingRevision,typing:active}=await r.json();
   if(serial!==stamp||!wanted||document.hidden||!same(current,chosen()))return;
   if(typeof revision!=="string"||!validRevision.test(revision))throw Error("revision");
   const changed=cursor!==revision;
   cursor=revision;delays=0;state(true);
   const typingChanged=typing&&typeof typingRevision==="string"&&validToken.test(typingRevision)&&typingRevision!==typingCursor;
   if(typing){
    if(typeof typingRevision==="string"&&validToken.test(typingRevision))typingCursor=typingRevision;
    try{onTyping(Array.isArray(active)?active:[]);}catch{}
   }
   if(changed)try{onChange?.();}catch{}
   // A normal held response can reconnect immediately. An early unchanged response
   // must back off (for example a proxy that returns cached replies).
   if(changed||typingChanged){early=0;resume=40;}
   else if(Date.now()-started<1000){early=Math.min(early+1,4);resume=Math.min(8000,500*2**early)+Math.floor(Math.random()*250);}
   else{early=0;resume=250;}
  }catch{
   if(serial===stamp&&wanted&&!document.hidden){state(false);resume=backoff();}
  }finally{
   clearTimeout(limit);
   if(flight===a)flight=null;
   if(serial===stamp&&resume>=0)again(resume);
  }
 }
 function visible(){
  if(!wanted)return;
  if(document.hidden||navigator.onLine===false){cancel();state(false);return;}
  // Recheck even if nothing changed while the browser was suspended.
  cursor=null;typingCursor="0";
  if(!flight){if(timer!==null){clearTimeout(timer);timer=null;}void poll();}
 }
 function restored(){
  if(!wanted||document.hidden)return;
  cancel();delays=0;visible();
 }
 function start(){
  const first=!wanted;
  wanted=true;
  if(first){
   document.addEventListener("visibilitychange",visible);
   window.addEventListener("pageshow",visible);
   window.addEventListener("online",visible);
   window.addEventListener("offline",visible);
   window.addEventListener("freeman-server-restored",restored);
  }
  if(!same(identity,chosen())){cancel();denied=null;cursor=null;typingCursor="0";}
  if(!flight&&timer===null)void poll();
 }
 function stop(){
  wanted=false;cancel();state(false);
  document.removeEventListener("visibilitychange",visible);
  window.removeEventListener("pageshow",visible);
  window.removeEventListener("online",visible);
  window.removeEventListener("offline",visible);
  window.removeEventListener("freeman-server-restored",restored);
  identity=null;cursor=null;typingCursor="0";denied=null;delays=0;early=0;
 }
 return {start,stop};
};
})();

