(async()=>{
 "use strict";
 if(location.origin!=="https://posedko863.github.io")return;
 const by=id=>document.getElementById(id),email=by("settings-email"),push=by("settings-push"),privateBox=by("settings-private");
 const endpoints="https://verbdiztsyltevzshobd.supabase.co/functions/v1/",apikey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
 let current="",pending="",serial=0,retryTimer=0,retryCount=0;
 async function sync(){
  let owner="",team="";
  try{owner=sessionStorage.getItem("freeman-owner-admin-window-v1")||"";team=sessionStorage.getItem("freeman-team-session-v1")||localStorage.getItem("freeman-team-session-v1")||"";}catch{}
  const mode=/^[a-f0-9]{64}$/.test(owner)?"owner":"team",token=mode==="owner"?owner:team;
  const usable=/^[a-f0-9]{64}$/.test(token)?mode+":"+token:"";
  if(usable&&(usable===current||usable===pending))return;
  clearTimeout(retryTimer);
  const n=++serial;
  pending=usable;current="";privateBox.hidden=true;
  window.freemanProfileContact?.(email,"","");
  window.freemanPushProfile?.(push,"","");
  by("settings-sign").hidden=Boolean(usable);
  by("settings-auth").textContent=usable?"Проверяем вход…":"Войди, чтобы настроить почту и уведомления.";
  if(!usable)return;
  try{
   const r=await (window.freemanServerFetch||fetch)(endpoints+"site-team?action=session-clock",{headers:{apikey,[mode==="owner"?"x-moderator-key":"x-team-token"]:token},cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(8000)});
   if(n!==serial)return;
   if(r.status===401||r.status===403){by("settings-sign").hidden=false;by("settings-auth").textContent="Сеанс недействителен. Войди снова.";return;}
   if(!r.ok)throw Error("unavailable");
   retryCount=0;current=usable;
   by("settings-profile").href=mode==="owner"?"admin.html?mode=owner":"team.html";
   window.freemanProfileContact?.(email,mode,token);
   window.freemanPushProfile?.(push,mode,token);
   privateBox.hidden=false;
   by("settings-auth").textContent="Почта и уведомления относятся только к твоему аккаунту.";
  }catch{if(n===serial){
   by("settings-auth").textContent="Не удалось связаться с сервером. Вход не сброшен.";
   const delay=[2000,5000,12000][retryCount++];
   if(delay)retryTimer=setTimeout(()=>{if(!document.hidden)void sync();},delay);
  }}finally{if(n===serial)pending="";}

 }
 function feedback(id,value,hosts){
  if(typeof value!=="string")return;
  try{const u=new URL(value);if(u.protocol==="https:"&&hosts.includes(u.hostname)&&!u.username&&!u.password&&u.pathname.length>1)by(id).href=u.href;}catch{}
 }
 void (window.freemanServerFetch||fetch)(endpoints+"site-content",{headers:{apikey},credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(6000)}).then(r=>r.ok?r.json():null).then(d=>{
  if(d?.content){feedback("feedback-vk",d.content.vk,["vk.com","www.vk.com","vk.ru","www.vk.ru"]);feedback("feedback-tiktok",d.content.tiktok,["tiktok.com","www.tiktok.com"]);}
 }).catch(()=>{});
 await window.FreemanSessionVault?.ready;
 const wake=()=>{if(!document.hidden){retryCount=0;void sync();}};
 window.addEventListener("online",wake);
 window.addEventListener("freeman-server-restored",wake);
 document.addEventListener("visibilitychange",wake);
 window.addEventListener("pageshow",wake);
 window.addEventListener("storage",()=>void sync());
 window.addEventListener("freeman-session-invalidated",()=>void sync());
 void sync();
})();
