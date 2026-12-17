"use strict";
const home=new URL("./",self.registration.scope);
const site="Жизнь от Mr. Freeman";
function safeTarget(source){
  let url;try{url=new URL(String(source),home);}catch{return home.href;}
  if(url.origin!==home.origin||url.username||url.password)return home.href;
  const inbox=new URL("staff-chat.html",home);
  if(url.pathname===inbox.pathname&&!url.search&&!url.hash)return inbox.href;
  const commonChat=new URL("chat.html",home);
  if(url.pathname===commonChat.pathname&&!url.search&&!url.hash)return commonChat.href;
  if(url.pathname!==home.pathname)return home.href;
  if(!/^[1-9][0-9]{0,17}$/.test(url.searchParams.get("comment")||"")||!/^#diary-[1-9][0-9]{0,7}$/.test(url.hash))return home.href;
  return home.href+"?comment="+encodeURIComponent(url.searchParams.get("comment"))+url.hash;
}
self.addEventListener("install",event=>event.waitUntil(self.skipWaiting()));
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("push",event=>{
  let message={};try{message=event.data?.json()||{};}catch{}
  if(Number.isFinite(message.expires_at)&&Date.now()>=message.expires_at)return;
  const type=message.type, target=safeTarget(message.url);
  const id=typeof message.id==="string"&&/^[1-9][0-9]{0,17}$/.test(message.id)?message.id:"";
  event.waitUntil(self.registration.showNotification(site,{
    body:type==="test"?"Проверка: push-уведомления работают.":type==="support"?"Новое обращение к администрации.":type==="chat_mention"?"Тебя упомянули в общем чате.":type==="chat_activity"?"Новое сообщение в общем чате.":"Тебя упомянули в комментарии.",
    icon:new URL("assets/push-icon-192.png",home).href,
    tag:type==="test"?"freeman-push-test":type==="support"?"freeman-support-"+id:type==="chat_activity"?"freeman-chat-activity":type==="chat_mention"?"freeman-chat-mention-"+id:"freeman-mention-"+id,
    data:{target}
  }));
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
