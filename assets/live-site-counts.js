(()=>{
 "use strict";
 if(location.origin!=="https://posedko863.github.io"||!window.crypto?.getRandomValues)return;
 const fallback=document.getElementById("online-count"),total=document.getElementById("online-count-live"),member=document.getElementById("online-count-authenticated"),guest=document.getElementById("online-count-guest"),categories=document.getElementById("online-count-categories");
 const render=Boolean(fallback&&total&&member&&guest&&categories);
 const key=fallback?.dataset.publishableKey||"sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
 const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-presence",valid=/^[a-f0-9]{64}$/;
 const format=new Intl.NumberFormat("ru-RU");
 let tab=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,"0")).join("");
 try{
  const k="freeman-stat-tab-v1",old=sessionStorage.getItem(k);
  if(valid.test(old||""))tab=old;else sessionStorage.setItem(k,tab);
 }catch{}
 let ready=false,working=false,again=false,timer=null,fallbackStarted=false,pageActive=true;
 function auth(){try{
  const owner=sessionStorage.getItem("freeman-owner-admin-window-v1"),team=sessionStorage.getItem("freeman-team-session-v1")||localStorage.getItem("freeman-team-session-v1");
  if(valid.test(owner||""))return {"x-moderator-key":owner};
  if(valid.test(team||""))return {"x-team-token":team};
 }catch{}return {};}
 function visible(){return pageActive&&!document.hidden&&window.navigator?.onLine!==false;}
 function unavailable(){
  if(!render)return;total.hidden=true;categories.hidden=true;fallback.hidden=false;
  if(!fallbackStarted){fallbackStarted=true;import("./presence.mjs").catch(()=>{fallback.textContent="Недоступно";});}
 }
 async function update(){
  clearTimeout(timer);if(!ready||!visible())return;if(working){again=true;return;}working=true;again=false;
  try{
   const resp=await (window.freemanServerFetch||fetch)(endpoint,{method:"POST",cache:"no-store",credentials:"omit",redirect:"error",referrerPolicy:"no-referrer",
    headers:{apikey:key,"Content-Type":"application/json",...auth()},signal:AbortSignal.timeout(16000),body:JSON.stringify({operation:"public-site-counts",tab,active:true})});
   if(!resp.ok)throw Error("unavailable");const {authenticated,guest:guests}=await resp.json();
   if(![authenticated,guests,authenticated+guests].every(n=>Number.isSafeInteger(n)&&n>=0))throw Error("invalid counts");
   if(render&&visible()&&!again){total.textContent=format.format(authenticated+guests);member.textContent=format.format(authenticated);guest.textContent=format.format(guests);fallback.hidden=true;total.hidden=false;categories.hidden=false;}
  }catch{if(visible()&&!again)unavailable();}
  finally{working=false;if(visible()){if(again)void update();else timer=setTimeout(update,window.freemanNetwork?.delay(25000)??25000);}}
 }
 document.addEventListener("visibilitychange",update);
 window.addEventListener("pagehide",()=>{pageActive=false;clearTimeout(timer);});
 window.addEventListener("pageshow",()=>{pageActive=true;void update();});
 window.addEventListener("offline",()=>clearTimeout(timer));
 for(const type of ["online","freeman-auth-changed","freeman-session-invalidated"])window.addEventListener(type,update);
 window.addEventListener("storage",e=>{if(e.key===null||e.key==="freeman-team-session-v1")void update();});
 Promise.resolve(window.FreemanSessionVault?.ready).catch(()=>{}).then(()=>{ready=true;typeof requestIdleCallback==="function"?requestIdleCallback(update,{timeout:1800}):setTimeout(update,0);});
})();
