(()=>{
"use strict";
if(location.origin!=="https://posedko863.github.io")return;
const url="https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-member-dialogs",apikey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
const labels=new Map([["guests","Все посетители, включая гостей"],["members","Только вошедшие в аккаунт, включая администрацию"],["staff","Только администраторы 3–4 уровня и владелец"],["closed","Никто, даже владелец"]]);
const next=new WeakMap();
function node(tag,text){const n=document.createElement(tag);if(text)n.textContent=text;return n;}
window.freemanMemberPrivacy=(host,mode,token)=>{
 if(!host)return;
 next.get(host)?.();next.delete(host);host.replaceChildren();
 if(!["owner","team"].includes(mode)||!(/^[0-9a-f]{64}$/).test(token||""))return;
 const wrap=node("details"),summary=node("summary","Кто может писать мне лично"),note=node("p","Настройка действует на новые личные сообщения, в том числе в уже открытых диалогах. Доступная тебе история сохраняется.");
 const label=node("label"),select=node("select"),save=node("button","Сохранить выбор"),retry=node("button","Обновить настройку"),status=node("p");
 wrap.id="messages-privacy";note.id="messages-privacy-help";status.setAttribute("role","status");status.setAttribute("aria-live","polite");
 save.type=retry.type="button";save.disabled=select.disabled=true;retry.hidden=true;
 select.setAttribute("aria-describedby",note.id);select.append(new Option("Загрузка…",""));
 for(const [key,caption] of labels)select.append(new Option(caption,key));
 label.append(node("span","Принимать личные сообщения от"),select);
 wrap.append(summary,note,label,save,retry,status);host.append(wrap);
 let dead=false,flight=null,stored=null;
 const alive=()=>!dead&&wrap.isConnected;
 next.set(host,()=>{dead=true;flight?.abort();});
 async function query(audience){
  if(!alive()||flight)return;
  const write=audience!==undefined;
  const controller=new AbortController();flight=controller;
  const timer=setTimeout(()=>controller.abort(),8500);
  select.disabled=save.disabled=true;retry.hidden=true;status.textContent=write?"Сохраняем…":"Загружаем…";
  try{
   const headers={apikey,[mode==="owner"?"x-moderator-key":"x-team-token"]:token};
   if(write)headers["Content-Type"]="application/json";
   const r=await (window.freemanServerFetch||fetch)(write?url:url+"?view=privacy",{
    method:write?"POST":"GET",headers,body:write?JSON.stringify({operation:"privacy",audience}):undefined,
    credentials:"omit",cache:"no-store",redirect:"error",referrerPolicy:"no-referrer",signal:controller.signal
   });
   if(!alive())return;
   if(r.status===401||r.status===403){stored=null;select.value="";status.textContent="Сеанс не подтверждён. Войди снова.";return;}
   if(!r.ok)throw Error("response");
   const data=await r.json();
   if(!alive())return;
   if(!labels.has(data.audience))throw Error("audience");
   stored=data.audience;select.value=stored;
   status.textContent=write?(stored===audience?"Выбор сохранён.":"Сервер вернул другую настройку. Проверь выбранный вариант."):"";
  }catch{
   if(alive()){status.textContent=write?"Не удалось подтвердить сохранение. Можно сверить настройку с сервером.":"Не удалось загрузить настройку.";retry.hidden=false;}
  }finally{
   clearTimeout(timer);if(alive()&&flight===controller){flight=null;select.disabled=stored===null;save.disabled=stored===null||!labels.has(select.value)||select.value===stored;}
  }
 }
 select.addEventListener("change",()=>{save.disabled=Boolean(flight)||stored===null||!labels.has(select.value)||select.value===stored;});
 save.addEventListener("click",()=>{
  const audience=select.value;
  if(!alive()||flight||stored===null||stored===audience||!labels.has(audience))return;
  if(audience==="guests"&&!window.confirm("Разрешить личные сообщения всем посетителям, в том числе без входа?"))return;
  void query(audience);
 });
 retry.addEventListener("click",()=>void query());
 wrap.addEventListener("toggle",()=>{if(wrap.open&&stored===null)void query();});
 if(location.hash==="#messages-privacy")wrap.open=true;
};
})();
