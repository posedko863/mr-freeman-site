(async()=>{
 "use strict";
 if(location.origin!=="https://posedko863.github.io")return;
 const by=id=>document.getElementById(id),email=by("settings-email"),push=by("settings-push"),privateBox=by("settings-private");
 const endpoints="https://verbdiztsyltevzshobd.supabase.co/functions/v1/",apikey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
 let current="",pending="",serial=0,retryTimer=0,retryCount=0;

 function mountEmailNotices(mode,token){
  by("settings-email-notices")?.remove();
  if(!mode||!token||!push)return;
  const node=(tag,content)=>{const x=document.createElement(tag);if(content)x.textContent=content;return x;};
  const panel=node("details");panel.id="settings-email-notices";
  const isOwner=mode==="owner";
  panel.append(node("summary","Уведомления на почту"),
    node("p","Выбери, о чём получать письма, даже когда сайт закрыт. Колокольчик сайта работает отдельно. В письмах будут ссылки, без текста сообщений."));
  const enrol=node("button","Принимаю условия и подключаю обязательные письма");enrol.type="button";enrol.hidden=true;
  const verifyLink=node("a","Открыть «Почту профиля»");verifyLink.href="#settings-email";verifyLink.hidden=true;
  const controls=node("fieldset");controls.hidden=true;controls.append(node("legend","Получать письма о событиях"));
  const boxes={},labels={};
  for(const [key,label] of [["chat","Мои @упоминания в чате"],["comments","Мои @упоминания в комментариях"],["posts","Новые записи и посты"],["support",isOwner?"Личные обращения ко мне":"Личные обращения ко мне как к администратору"]]){
   const row=node("p"),name=node("label"),box=node("input");box.type="checkbox";boxes[key]=box;labels[key]=row;if(key==="support")row.hidden=true;
   name.append(box,document.createTextNode(" "+label));row.append(name);controls.append(row);
  }
  const submit=node("button","Сохранить"),status=node("p");submit.type="button";status.setAttribute("role","status");
  controls.append(submit);panel.append(verifyLink,enrol,controls,status);push.after(panel);
  let busy=false,dirty=false,loaded=false;
  async function request(data){
   const headers={apikey,[mode==="owner"?"x-moderator-key":"x-team-token"]:token};
   if(data)headers["Content-Type"]="application/json";
   const r=await (window.freemanServerFetch||fetch)(endpoints+"site-team?action=email-notifications",{method:data?"POST":"GET",
     headers,body:data?JSON.stringify(data):undefined,credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(8000)});
   const result=await r.json().catch(()=>null);
   if(!r.ok||!result)throw Error(result?.error||"network");
   return result;
  }
  async function run(data){
   if(busy||!panel.isConnected)return;busy=true;submit.disabled=true;controls.disabled=true;
   status.textContent=data?"Сохраняем…":"Загружаем…";
   try{
    const result=await request(data);if(!panel.isConnected)return;
    loaded=true;dirty=false;
    controls.hidden=!result.verified;
    labels.support.hidden=result.support_allowed!==true;
    enrol.hidden=isOwner||!(result.verified&&result.staff_enrollment_available===true&&!result.staff_enrolled);
    verifyLink.hidden=result.verified===true;
    for(const key in boxes){boxes[key].checked=result[key]===true;boxes[key].disabled=!isOwner&&result.staff_enrolled===true&&key!=="posts";}
    status.textContent=!result.verified?"Подтверди адрес в разделе «Почта профиля» и снова открой этот раздел.":!result.available?"Служба почты временно не отвечает. Выбор сохраняется, но доставка может задержаться.":isOwner?(data?"Выбор сохранён.":"Любой пункт можно включить или выключить."):result.staff_enrolled?"Личные обращения и @упоминания включены для админки. Публикации можно настроить отдельно.":result.support_allowed?"После подключения личные обращения и @упоминания будут приходить на этот адрес. Публикации — по выбору.":data?"Выбор сохранён.":"Письма могут приходить с задержкой. Отказаться можно здесь же.";
   }catch(e){if(panel.isConnected)status.textContent=e.message==="email_unverified"?"Сначала подтверди адрес в профиле.":"Не удалось связаться с сервером. Попробуй ещё раз.";}
   finally{busy=false;controls.disabled=false;submit.disabled=!loaded||!dirty;}
  }
  enrol.onclick=()=>{if(!busy)void run({chat:true,comments:true,support:true,posts:boxes.posts.checked,enroll_staff:true});};
  submit.disabled=true;submit.addEventListener("click",()=>{if(dirty)void run(Object.fromEntries(Object.entries(boxes).map(([key,box])=>[key,box.checked])));});
  controls.addEventListener("change",()=>{dirty=true;submit.disabled=!loaded||busy;});
  panel.addEventListener("toggle",()=>{if(panel.open&&!dirty)void run();});
  if(location.hash==="#settings-email-notices"){panel.open=true;panel.scrollIntoView({block:"start"});}
 }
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
  mountEmailNotices("","");
  window.freemanMemberPrivacy?.(by("member-message-privacy"),"","");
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
   mountEmailNotices(mode,token);
   window.freemanMemberPrivacy?.(by("member-message-privacy"),mode,token);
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
