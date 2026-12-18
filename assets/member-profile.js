(()=>{
 "use strict";
 if(location.origin!=="https://posedko863.github.io")return;
 const allowed=/^[a-z0-9][a-z0-9_]{2,23}$/,cap=/^[a-f0-9]{64}$/;
 const requested=(new URLSearchParams(location.search)).get("u")?.toLowerCase()||"";
 const by=id=>document.getElementById("member-profile-"+id),status=by("status"),card=by("card"),name=by("name"),nick=by("handle"),level=by("level"),contact=by("contact"),closed=by("closed");
 if(!status||!card||!name||!nick||!level||!contact||!closed)return;
 if(!allowed.test(requested)){status.textContent="Профиль не найден.";return;}
 const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-member-dialogs";
 const apikey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb",key="freeman-team-session-v1",ownerKey="freeman-owner-admin-window-v1";
 const tones=["owner","member","red","pink","orange","gold","green","purple"];
 let job;
 function auth(){try{const o=sessionStorage.getItem(ownerKey),t=sessionStorage.getItem(key)||localStorage.getItem(key);if(cap.test(o||""))return {"x-moderator-key":o};if(cap.test(t||""))return {"x-team-token":t};}catch{}return {};}
 function show(p){
  if(p?.handle!==requested||typeof p.name!=="string"||!p.name.trim())throw Error("profile");
  name.textContent=Array.from(p.name).slice(0,100).join("");name.dataset.tone=tones.includes(p.tone)?p.tone:"member";
  nick.textContent="@"+p.handle;
  const badge=String(p.level??"");
  level.textContent=/^[1-4]$/.test(badge)?"Уровень "+badge:p.tone==="owner"?"Владелец сайта":badge==="М"?"Модератор":badge==="И"?"Индивидуальные права":"";
  level.hidden=!level.textContent;closed.hidden=p.can_contact===true;
  if(p.can_contact===true){contact.href="member-chat.html?to="+encodeURIComponent(p.handle);contact.hidden=false;}
  card.hidden=false;status.textContent="";
 }
 async function load(){
  job?.abort();const c=new AbortController();job=c;contact.hidden=true;closed.hidden=true;contact.removeAttribute("href");card.hidden=true;status.textContent="Загружаем профиль…";
  const get=headers=>(window.freemanServerFetch||fetch)(endpoint+"?view=profile&handle="+encodeURIComponent(requested),{headers:{apikey,...headers},credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal:c.signal});
  const timer=setTimeout(()=>c.abort(),9000);
  try{
   await window.FreemanSessionVault?.ready;if(job!==c)return;
   const who=auth();let r=await get(who);if(r.status===401&&Object.keys(who).length)r=await get({});
   if(job!==c)return;
   if(r.status===403||r.status===404){status.textContent="Профиль не найден или недоступен.";return;}
   if(!r.ok)throw Error("request");
   const data=await r.json();if(job===c)show(data.profile);
  }catch{if(job===c)status.textContent="Не удалось загрузить профиль. Попробуй обновить страницу.";}
  finally{clearTimeout(timer);}
 }
 window.addEventListener("freeman-session-invalidated",()=>void load());
 window.addEventListener("freeman-server-restored",()=>void load());
 window.addEventListener("online",()=>void load());
 window.addEventListener("storage",e=>{if(e.key===null||e.key===key||e.key===ownerKey)void load();});
 window.addEventListener("pageshow",e=>{if(e.persisted)void load();});
 void load();
})();
