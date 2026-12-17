(async()=>{
 "use strict";
 if(location.origin!=="https://posedko863.github.io")return;
 const by=id=>document.getElementById(id),form=by("feedback-form"),editor=by("feedback-editor"),status=by("feedback-status"),
 fields=by("feedback-fields"),custom=by("feedback-custom"),defaults=by("feedback-default"),reset=by("feedback-reset"),save=form?.querySelector('button[type="submit"]');
 if(!editor||!save)return;
 const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-feedback",apikey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
 const hosts=new Set(["vk.com","www.vk.com","vk.ru","www.vk.ru","t.me","tiktok.com","www.tiktok.com"]);
 const token=()=>{try{const v=sessionStorage.getItem("freeman-owner-admin-window-v1")||"";return /^[a-f0-9]{64}$/.test(v)?v:"";}catch{return "";}};
 function el(tag,text){const node=document.createElement(tag);if(text)node.textContent=text;return node;}
 let revision=0,owner="",busy=false,generation=0;
 const rows=[];
 let dirty=false;form.addEventListener("input",()=>{dirty=true;});
 for(let i=1;i<=3;i++){
  const row=el("fieldset"),legend=el("legend","Контакт "+i),name=el("input"),url=el("input");
  name.maxLength=60;url.maxLength=350;url.type="url";url.placeholder="https://vk.com/имя";
  const first=el("label","Отображаемое имя"),second=el("label","Публичная ссылка: ВКонтакте, Telegram или TikTok");
  first.append(name);second.append(url);row.append(legend,first,second);fields.append(row);rows.push({name,url});
 }
 function verifiedLink(value){
  try{const u=new URL(value);return u.protocol==="https:"&&hosts.has(u.hostname)&&!u.username&&!u.password&&!u.port?u.href:"";}catch{return "";}
 }
 async function request(auth,body=null){
  const headers={apikey};if(auth)headers["x-moderator-key"]=auth;
  if(body)headers["Content-Type"]="application/json";
  const r=await (window.freemanServerFetch||fetch)(endpoint,{method:body?"POST":"GET",headers,body:body?JSON.stringify(body):undefined,credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(8500)});
  const data=await r.json().catch(()=>null);if(!r.ok||!data)throw Object.assign(Error(data?.error||"unavailable"),{status:r.status});return data;
 }
 function show(data,auth){
  by("feedback-copy").textContent="Также можно связаться через публичные контакты.";
  revision=data.revision;owner=data.can_edit===true?auth:"";editor.hidden=!owner;
  const contacts=Array.isArray(data.contacts)?data.contacts.filter(x=>typeof x?.name==="string"&&verifiedLink(x.url)):[];
  const links=contacts.map(person=>{
   const link=el("a",person.name+" · "+person.platform+" ↗");link.href=verifiedLink(person.url);link.target="_blank";link.rel="noopener noreferrer";return link;
  });
  custom.replaceChildren(...links);custom.hidden=!links.length;defaults.hidden=Boolean(links.length);
  if(owner)rows.forEach((row,i)=>{row.name.value=contacts[i]?.name||"";row.url.value=contacts[i]?.url||"";});
 }
 async function begin(){
  const g=++generation,auth=token();owner="";editor.hidden=true;
  try{const data=await request(auth);if(g===generation&&auth===token())show(data,auth);}
  catch{if(g===generation)by("feedback-copy").textContent="Не удалось проверить обновления контактов. Можно написать администрации на сайте.";}
 }
 async function saveContacts(contacts){
  if(!owner||owner!==token()||busy)return;
  const g=generation,auth=owner;busy=true;reset.disabled=save.disabled=true;status.textContent="Сохраняем…";
  try{const data=await request(auth,{revision,contacts});if(g!==generation||auth!==token())return;dirty=false;show(data,auth);status.textContent="Контакты опубликованы.";}
  catch(err){if(g===generation)status.textContent=err.status===409?"Контакты уже изменились в другой вкладке. Обнови страницу.":err.status===422?"Проверь имена и ссылки: нужны прямые публичные ссылки на профили.":"Не удалось сохранить контакты.";}
  finally{busy=false;reset.disabled=save.disabled=false;}
 }
 form.onsubmit=event=>{
  event.preventDefault();
  const contacts=rows.map(r=>({name:r.name.value.trim(),url:r.url.value.trim()})).filter(r=>r.name||r.url);
  if(!contacts.length||contacts.some(r=>r.name.length<2||!verifiedLink(r.url))){status.textContent="Укажи имя и публичную ссылку для каждого контакта.";return;}
  if(confirm("Опубликовать эти имена и ссылки для всех посетителей сайта?"))void saveContacts(contacts);
 };
 reset.onclick=()=>{if(confirm("Заменить этот список стандартными контактами сайта?"))void saveContacts([]);};
 window.addEventListener("freeman-server-restored",()=>{if(!document.hidden&&!busy&&!dirty&&!form.contains(document.activeElement))void begin();});
 window.addEventListener("freeman-session-invalidated",()=>void begin());
 await window.FreemanSessionVault?.ready;void begin();
})();
