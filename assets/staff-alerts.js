(async()=>{
 "use strict";
 if(location.origin!=="https://posedko863.github.io")return;
 const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-staff-contact?alerts=1",apikey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
 const box=document.getElementById("staff-notification-settings"),checkbox=document.getElementById("staff-notifications-enabled"),info=document.getElementById("staff-notifications-status");
 const site=new URL("../",document.currentScript.src);
 const el=(tag,label)=>{const n=document.createElement(tag);if(label)n.textContent=label;return n;};
 const bar=el("aside");bar.className="staff-alerts";bar.hidden=true;bar.setAttribute("aria-label","Уведомления администрации");
 const link=el("a","Входящие обращения");link.href=new URL("staff-chat.html",site).href;
 const permit=el("button","Разрешить push");permit.type="button";permit.hidden=true;
 const status=el("span");status.setAttribute("role","status");bar.append(link,permit,status);document.body.append(bar);
 let timer=null,current=null,running=false,saving=false,setupBusy=false,attempt=0,registeredToken="",registeredAt=0,state=null,generation=0;
 function select(){
  try{
   const owner=sessionStorage.getItem("freeman-owner-admin-window-v1"),team=sessionStorage.getItem("freeman-team-session-v1")||localStorage.getItem("freeman-team-session-v1");
   if(/^[a-f0-9]{64}$/.test(owner||""))return {mode:"owner",header:"x-moderator-key",token:owner};
   if(/^[a-f0-9]{64}$/.test(team||""))return {mode:"team",header:"x-team-token",token:team};
  }catch{}
  return null;
 }
 function same(a,b){return a?.header===b?.header&&a?.token===b?.token;}
 async function req(auth,body){
  const headers={apikey,[auth.header]:auth.token};if(body)headers["Content-Type"]="application/json";
  const r=await (window.freemanServerFetch||fetch)(endpoint,{headers,method:body?"POST":"GET",body:body?JSON.stringify(body):undefined,cache:"no-store",credentials:"omit",signal:AbortSignal.timeout(18000)});
  if(!r.ok)throw Object.assign(Error("alerts"),{status:r.status});return r.json();
 }
 function draw(){
  if(box)box.hidden=state?.can_edit!==true;
  if(checkbox){checkbox.checked=state?.enabled===true;checkbox.disabled=saving||!state;}
  const ready=state?.staff===true&&state.enabled===true;
  const awaiting=ready&&Number.isSafeInteger(state.awaiting)?state.awaiting:0;
  const supported="Notification" in window&&"serviceWorker" in navigator&&"PushManager" in window;
  permit.hidden=!ready||!supported||Notification.permission!=="default";permit.disabled=setupBusy;
  link.textContent=awaiting?"Без ответа: "+awaiting:"Входящие обращения";
  bar.hidden=!ready||(!awaiting&&permit.hidden&&!status.textContent);
  for(const a of document.querySelectorAll("[data-staff-inbox]")){
   if(!a.dataset.baseLabel)a.dataset.baseLabel=a.textContent.trim();
   a.textContent=ready?(awaiting?"Входящие обращения · "+awaiting:"Входящие обращения"):a.dataset.baseLabel;
  }
 }
 async function setup(ask=false){
  const auth=current;
  if(!auth||!state?.enabled||!state?.staff||setupBusy||typeof window.freemanEnsureStaffPush!=="function")return;
  if(!ask&&((registeredToken===auth.token&&Date.now()-registeredAt<120000)||Date.now()-attempt<20000||!("Notification" in window)||Notification.permission!=="granted"))return;
  setupBusy=true;attempt=Date.now();draw();
  const still=()=>same(auth,select())&&same(auth,current)&&state?.enabled===true;
  try{
   const result=await window.freemanEnsureStaffPush(auth.mode,auth.token,ask,still);
   if(!still())return;
   if(result==="enabled"){registeredToken=auth.token;registeredAt=Date.now();if(ask)status.textContent="Push разрешены до конца сеанса.";}
   else if(ask&&result==="denied")status.textContent="Браузер заблокировал push. Проверь разрешения сайта.";
  }catch{if(ask&&still())status.textContent="Не удалось подключить push. Попробуй ещё раз.";}
  finally{setupBusy=false;draw();}
 }
 function schedule(){clearTimeout(timer);if(current&&!document.hidden&&navigator.onLine!==false)timer=setTimeout(check,window.freemanNetwork?.delay(20000)??20000);}
 async function check(){
  if(document.hidden||navigator.onLine===false||running||saving||!current)return;
  running=true;const auth=current,g=generation;
  try{
   const data=await req(auth);
   if(g!==generation||!same(auth,select()))return;
   state=data;draw();if(data.staff&&data.enabled)void setup();
  }catch(e){if(g===generation&&e.status===401){state=null;draw();}}
  finally{if(g===generation){running=false;schedule();}}
 }
 function start(){
  const next=select();
  if(!same(current,next)){generation++;running=false;saving=false;state=null;registeredToken="";registeredAt=0;status.textContent="";}
  current=next;draw();if(current)void check();else clearTimeout(timer);
 }
 permit.onclick=()=>void setup(true);
 if(checkbox)checkbox.onchange=async()=>{
  const auth=current,g=generation;if(!auth||!state?.can_edit||saving)return;
  const desired=checkbox.checked;saving=true;draw();
  if(info)info.textContent="Сохраняем…";
  try{
   const data=await req(auth,{operation:"admin-notifications",enabled:desired});
   if(g!==generation||!same(auth,select()))return;
   state=data;if(!data.enabled)status.textContent="";
   if(info)info.textContent=data.enabled?"Уведомления администрации включены.":"Уведомления администрации отключены.";
  }catch{if(g===generation&&info)info.textContent="Не удалось сохранить настройку.";}
  finally{if(g===generation){saving=false;draw();void check();}}
 };
 document.addEventListener("visibilitychange",()=>{if(document.hidden)clearTimeout(timer);else {registeredAt=0;start();}});
 window.addEventListener("pageshow",start);
 window.addEventListener("online",()=>{registeredAt=0;start();});
 window.addEventListener("offline",()=>clearTimeout(timer));
 window.addEventListener("storage",e=>{if(e.key===null||e.key==="freeman-team-session-v1")start();});
 window.addEventListener("freeman-session-invalidated",start);
 await window.FreemanSessionVault?.ready;start();
})();

