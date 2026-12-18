"use strict";
const home=new URL("./",self.registration.scope);
const site="Жизнь от Mr. Freeman";
function safeTarget(source){
  let url;try{url=new URL(String(source),home);}catch{return home.href;}
  if(url.origin!==home.origin||url.username||url.password)return home.href;
  const inbox=new URL("staff-chat.html",home);
  if(url.pathname===inbox.pathname&&!url.search&&!url.hash)return inbox.href;
  const system=new URL("system-admin.html",home);
  if(url.pathname===system.pathname&&!url.search&&!url.hash)return system.href;
  const commonChat=new URL("chat.html",home);
  if(url.pathname===commonChat.pathname&&!url.search&&!url.hash)return commonChat.href;
  if(url.pathname!==home.pathname)return home.href;
  const comment=url.searchParams.get("comment")||"";
  if(!/^[1-9][0-9]{0,17}$/.test(comment))return home.href;
  const entry=url.hash==="#gallery"?url.searchParams.get("photo")||"":url.hash.slice(1);
  if(!/^(?:diary-[1-9][0-9]{0,7}|photo-(?:[1-9]|1[012])|(?:post|photo)-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/.test(entry)||(url.hash==="#gallery"&&!entry.startsWith("photo-")))return home.href;
  if(entry.startsWith("photo-"))return home.href+"?photo="+encodeURIComponent(entry)+"&comment="+comment+"#gallery";
  return home.href+"?comment="+comment+"#"+entry;
}
const offlineCache="freeman-offline-v1";
const offlineURL=new URL("offline.html",home);
// Only the static, public emblem. Never cache account pages, API responses or gallery uploads.
const emblemURL=new URL("assets/emblem-header.webp",home);
const publicAssetCache="freeman-offline-public-v1";
async function saveEmblem(){
 const c=new AbortController(),limit=setTimeout(()=>c.abort(),5000);
 try{
  const r=await fetch(emblemURL,{credentials:"omit",redirect:"error",signal:c.signal});
  if(r.ok&&r.headers.get("content-type")?.startsWith("image/webp"))await (await caches.open(publicAssetCache)).put(emblemURL,r);
 }catch{}finally{clearTimeout(limit);}
}
const allowedPages=new Set(["","index.html","chat.html","settings.html","admin.html","team.html","staff-chat.html","connection.html","updates.html","profile.html","member-chat.html","moderation-log.html","fio.html","system-admin.html"]);
async function saveOfflinePage(){
 const c=new AbortController(),limit=setTimeout(()=>c.abort(),5000);
 try{
  const r=await fetch(offlineURL,{credentials:"omit",cache:"no-store",redirect:"error",signal:c.signal});
  if(r.ok&&r.headers.get("content-type")?.startsWith("text/html"))await (await caches.open(offlineCache)).put(offlineURL,r);
 }catch{}finally{clearTimeout(limit);}
}
self.addEventListener("install",event=>event.waitUntil(Promise.all([self.skipWaiting(),saveOfflinePage(),saveEmblem()])));
self.addEventListener("fetch",event=>{
 const req=event.request;
 if(req.method!=="GET")return;
 const url=new URL(req.url);
 if(req.destination==="image"&&url.href===emblemURL.href){
  event.respondWith((async()=>{
   const cache=await caches.open(publicAssetCache).catch(()=>null);
   try{
    const response=await fetch(req);
    if(response.ok&&response.headers.get("content-type")?.startsWith("image/webp")){
     try{await cache?.put(emblemURL,response.clone());}catch{}
    }
    return response;
   }catch(error){
    const saved=await cache?.match(emblemURL).catch(()=>null);
    if(saved)return saved;
    throw error;
   }
  })());
  return;
 }
 if(req.mode!=="navigate")return;
 if(url.origin!==home.origin||!url.pathname.startsWith(home.pathname)||!allowedPages.has(url.pathname.slice(home.pathname.length)))return;
 event.respondWith(fetch(req).catch(async()=>{
  const cache=await caches.open(offlineCache).catch(()=>null);
  const ready=await cache?.match(offlineURL).catch(()=>null);
  return ready||new Response('<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Нет связи</title><h1>Сайт не ответил</h1><p>Проверь интернет и открой страницу снова.</p><a href="/mr-freeman-site/">На главную</a></html>',{status:503,headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}});
 }));
});
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
async function diagnostic(testId,result,receivedAt,visible){
 if(!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(testId||""))return;
 try{
   const cache=await caches.open("freeman-push-diagnostic-v1");
   await cache.put(new URL("__push_diagnostic__",home),new Response(JSON.stringify({test_id:testId,result,at:Date.now(),received_at:receivedAt,visible}),{headers:{"Content-Type":"application/json"}}));
 }catch{}
}
// Store only the local diagnostic of the last explicit system test, not private alerts.
async function systemDiagnostic(id,result,receivedAt,visible){
 try{
  const cache=await caches.open("freeman-system-push-diagnostic-v1");
  const key=new URL("__system_push_diagnostic__",home);
  const previous=await cache.match(key).then(r=>r?.json()).catch(()=>null);
  if(previous&&(Number(previous.id)>Number(id)||(previous.id===id&&previous.result==="created")))return;
  await cache.put(key,new Response(JSON.stringify({id,result,received_at:receivedAt,visible}),{headers:{"Content-Type":"application/json"}}));
 }catch{}
}
async function visibleSite(){
 try{
  const windows=await self.clients.matchAll({type:"window",includeUncontrolled:true});
  return windows.some(c=>{const url=new URL(c.url);return url.origin===home.origin&&url.pathname.startsWith(home.pathname)&&c.visibilityState==="visible";});
 }catch{return null;}
}
self.addEventListener("push",event=>{
  let message={};try{message=event.data?.json()||{};}catch{}
  const type=message.type, target=safeTarget(message.url);
  if(!["test","support","chat_mention","chat_activity","mention","system_test","system_incident","system_recovery","system_warning"].includes(type))return;
  const id=typeof message.id==="string"&&/^[1-9][0-9]{0,17}$/.test(message.id)?message.id:"";
  if(type.startsWith("system_")&&!id)return;
  const receivedAt=Date.now(),visibility=type==="system_test"||type==="test"?visibleSite():Promise.resolve(null);
  const recordTest=result=>visibility.then(visible=>diagnostic(message.test_id,result,receivedAt,visible));
  const recordSystem=result=>visibility.then(visible=>systemDiagnostic(id,result,receivedAt,visible));
  if(Number.isFinite(message.expires_at)&&receivedAt>=message.expires_at){
    if(type==="test"&&message.test_id)event.waitUntil(recordTest("expired"));
    if(type==="system_test")event.waitUntil(recordSystem("expired"));
    return;
  }
  event.waitUntil(self.registration.showNotification(site,{
    body:type==="system_test"?"Проверка: системный администратор отправляет уведомления.":type==="system_incident"?"Системный администратор обнаружил сбой. Подробности в закрытой панели.":type==="system_recovery"?"Системный администратор сообщает о восстановлении.":type==="system_warning"?"Системный администратор зарегистрировал предупреждение. Подробности в закрытой панели.":type==="test"?"Проверка: push-уведомления работают.":type==="support"?"Новое обращение к администрации.":type==="chat_mention"?"Тебя упомянули в общем чате.":type==="chat_activity"?"Новое сообщение в общем чате.":"Тебя упомянули в комментарии.",
    icon:new URL("assets/push-icon-192.png",home).href,
    tag:type.startsWith("system_")?"freeman-system-"+id:type==="test"?"freeman-push-test":type==="support"?"freeman-support-"+id:type==="chat_activity"?"freeman-chat-activity":type==="chat_mention"?"freeman-chat-mention-"+id:"freeman-mention-"+id,
    renotify:type==="test",
    data:{target}
  }).then(()=>type==="test"?recordTest("created"):type==="system_test"?recordSystem("created"):undefined,
          ()=>type==="test"?recordTest("blocked"):type==="system_test"?recordSystem("blocked"):undefined));
});
self.addEventListener("notificationclick",event=>{
  event.notification.close();
  const url=safeTarget(event.notification.data?.target);
  event.waitUntil((async()=>{
    const clients=await self.clients.matchAll({type:"window",includeUncontrolled:true});
    const exact=clients.find(client=>client.url===url);
    if(exact){await exact.focus();return;}
    const tab=clients.find(client=>{
      const current=new URL(client.url);
      return current.origin===home.origin&&current.pathname===home.pathname;
    });
    if(tab&&"navigate" in tab){try{const navigated=await tab.navigate(url);if(navigated){await navigated.focus();return;}}catch{}}
    await self.clients.openWindow(url);
  })());
});

