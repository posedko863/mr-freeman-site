(()=>{
 "use strict";
 if(location.origin!=="https://posedko863.github.io")return;
 const get=id=>document.getElementById(id),onAdmin=location.pathname.endsWith("/admin.html");
 const helper=onAdmin&&new URLSearchParams(location.search).get("mode")==="helper";
 const watch=onAdmin?get(helper?"team-work":"owner-team"):null;
 const section=onAdmin?(helper?watch:get("owner-contact-cards")):(get("contact")||get("feedback"));
 if(!section||(onAdmin&&!watch))return;
 const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-feedback?team=1";
 const apikey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
 const id=/^(?:owner|[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/;
 const token=/^[a-f0-9]{64}$/;
 const tones=new Set(["owner","member","red","pink","orange","gold","green","purple"]);
 const node=(tag,word)=>{const x=document.createElement(tag);if(word)x.textContent=word;return x;};
 const list=node("div"),own=node("div"),status=node("p"),block=node("section");
 block.className="card";block.id="team-contacts";status.setAttribute("role","status");
 block.append(node("h3",onAdmin?"Карточки команды":"Команда сайта"),status);
 if(onAdmin){
  block.hidden=true;block.dataset.surface="admin";
  const refresh=node("button","Обновить карточки");refresh.type="button";refresh.className="secondary";refresh.onclick=()=>void sync(true);block.append(refresh);
  if(!helper){const a=node("a","Общие контакты сайта");a.href="settings.html#feedback";block.append(" ",a);}
 }
 block.append(own,list);section.append(block);
 let last="",generation=0;
 function auth(){
  try{
   const own=sessionStorage.getItem("freeman-owner-admin-window-v1");
   if(!helper&&token.test(own||""))return ["x-moderator-key",own];
   if(onAdmin&&!helper)return [];
   const team=sessionStorage.getItem("freeman-team-session-v1")||localStorage.getItem("freeman-team-session-v1");
   if(token.test(team||""))return ["x-team-token",team];
  }catch{}
  return [];
 }
 async function ask(credentials,body){
  const headers={apikey};if(credentials.length)headers[credentials[0]]=credentials[1];
  if(body)headers["Content-Type"]="application/json";
  const r=await (window.freemanServerFetch||fetch)(endpoint,{headers,method:body?"POST":"GET",
    credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(9000),body:body?JSON.stringify(body):undefined});
  const data=await r.json().catch(()=>null);if(!r.ok||!data)throw Object.assign(Error("failed"),{status:r.status});
  return data;
 }
 function makeCard(r,credentials,at){
  const card=node("article");card.className="card";
  const name=node("h4",r.name),roleRow=node("p"),role=node("span",r.role),details=node("p",r.details),flag=node("p","Карточка скрыта для посетителей.");
  card.dataset.nameTone=tones.has(r.name_tone)?r.name_tone:"member";
  name.className="team-contact-name";role.className="team-contact-role";roleRow.append(role);
  flag.hidden=r.hidden!==true;details.hidden=!r.details;
  card.append(name,roleRow,details,flag);
  if(r.contact&&r.hidden!==true&&(id.test(r.contact_key||"")||credentials.length===0)){
   const a=node("a",id.test(r.contact_key||"")?"Написать лично":"Войти, чтобы написать");
   a.className="vk-link";a.href=id.test(r.contact_key||"")?"staff-chat.html?to="+encodeURIComponent(r.contact_key):"team.html";
   card.append(a);
  }
  if(r.hidden!==true&&validContactEmail(r.public_contact_email)){
   const line=node("p","Почта для связи: "),link=node("a",r.public_contact_email);
   link.href="mailto:"+r.public_contact_email;line.append(link);card.append(line);
  }
  if(!id.test(r.edit_key||"")||!Number.isSafeInteger(r.version))return card;
  const box=node("details"),form=node("form"),title=node("label","Имя в контактах"),intro=node("label","Публичное описание"),saving=node("p");
  saving.setAttribute("role","status");
  const titleInput=node("input"),introInput=node("textarea"),hide=node("input"),hideLabel=node("label","Скрыть карточку");
  titleInput.maxLength=65;titleInput.value=r.public_name||"";titleInput.placeholder=r.source_name||"Имя из профиля";
  introInput.maxLength=200;introInput.rows=2;introInput.value=r.details||"";
  hide.type="checkbox";hide.checked=r.hidden===true;
  title.append(titleInput);intro.append(introInput);hideLabel.prepend(hide);
  const save=node("button","Сохранить карточку");save.type="submit";
  const roleInput=node("input"),roleEdit=node("label","Публичное название роли · только владелец");
  const canSetRole=typeof r.role_title==="string";
  roleInput.maxLength=65;roleInput.value=r.role_title||"";roleInput.placeholder=r.role_original||"Название по умолчанию";roleEdit.append(roleInput);
  form.append(title,intro);if(canSetRole)form.append(roleEdit);if(r.can_hide===true)form.append(hideLabel);
  form.append(save,saving);box.append(node("summary","Изменить карточку"),form);card.append(box);
  let busy=false;
  form.onsubmit=async e=>{
   e.preventDefault();if(busy||at!==generation||auth().join(":")!==credentials.join(":"))return;
   busy=true;save.disabled=true;saving.textContent="Сохраняем…";
   const data={key:r.edit_key,version:r.version,public_name:titleInput.value.trim(),details:introInput.value.trim(),hidden:hide.checked};
   if(canSetRole)data.role_title=roleInput.value.trim();
   try{
    const out=await ask(credentials,data);
    if(at!==generation)return;
    r.version=out.version;name.textContent=data.public_name||r.source_name;details.textContent=data.details;
    details.hidden=!data.details;flag.hidden=!data.hidden;if(canSetRole)role.textContent=data.role_title||r.role_original;saving.textContent="Сохранено.";
   }catch(e){
    if(at===generation)saving.textContent=e.status===409?"Карточку уже изменили. Обнови страницу перед сохранением.":e.status===403?"Эту карточку нельзя менять или скрывать.":e.status===422?"Убери личную почту и телефон из описания.":"Не удалось сохранить. Проверь связь и попробуй снова.";
   }finally{busy=false;save.disabled=false;}
  };
  return card;
 }

 function validContactEmail(v){
  return typeof v==="string"&&v.length<=254&&/^[A-Za-z0-9][A-Za-z0-9._+-]{0,63}@[A-Za-z0-9][A-Za-z0-9.-]{0,250}\.[A-Za-z]{2,63}$/.test(v);
 }
 function ownEditor(info,credentials,at){
  if(!credentials.length||!id.test(info?.key||"")||!Number.isSafeInteger(info.version))return null;
  const details=node("details"),frm=node("form"),label=node("label","Публичная почта для связи"),input=node("input");
  const notice=node("p"),consent=node("input"),consentLabel=node("label","Понимаю, что этот адрес увидят все посетители."),save=node("button","Сохранить адрес"),remove=node("button","Убрать адрес");
  notice.setAttribute("role","status");input.type="email";input.autocomplete="off";input.maxLength=254;
  input.value=validContactEmail(info.email)?info.email:"";input.placeholder="mail@example.com";
  input.disabled=info.hidden===true;consent.disabled=input.disabled;consent.type="checkbox";consentLabel.prepend(consent);
  save.type="submit";save.disabled=input.disabled;remove.type="button";remove.hidden=!input.value;label.append(input);
  frm.append(label,consentLabel,save," ",remove,notice);details.append(node("summary","Моя почта для связи вне сайта"),
   node("p",info.hidden?"Карточка скрыта. Можно убрать сохранённый адрес. Публикация доступна после показа карточки.":"Этот адрес необязателен. Почта для входа и кодов сюда не подставляется."),frm);
  let busy=false;
  async function write(email,confirmed){
   if(busy||at!==generation||auth().join(":")!==credentials.join(":"))return;
   if(email&&(!validContactEmail(email)||!confirmed)){notice.textContent="Введи адрес и подтверди, что хочешь его опубликовать.";return;}
   busy=true;save.disabled=remove.disabled=true;notice.textContent="Сохраняем…";
   try{
    const result=await ask(credentials,{operation:"public-contact-email",key:info.key,version:info.version,email,confirmed});
    if(at!==generation||auth().join(":")!==credentials.join(":")||result.updated!==true)return;
    await sync(true,email?"Адрес опубликован.":"Адрес убран.");
   }catch(e){if(at===generation)notice.textContent=e.status===409?"Карточка изменилась. Обнови страницу.":e.status===422?"Проверь формат адреса и подтверждение.":"Не удалось сохранить адрес.";}
   finally{busy=false;save.disabled=input.disabled;remove.disabled=false;}
  }
  frm.onsubmit=e=>{e.preventDefault();const addr=input.value.trim();if(!addr){notice.textContent="Введи адрес или нажми «Убрать адрес».";return;}void write(addr,consent.checked);};
  remove.onclick=()=>void write("",false);
  return details;
 }
 async function sync(force=false,feedback=""){
  const credentials=auth(),stamp=credentials.join(":");
  if(onAdmin&&(watch.hidden||watch.closest("[hidden]")||!credentials.length)){
   if(last!==null){last=null;generation++;list.replaceChildren();own.replaceChildren();}
   block.hidden=true;return;
  }
  if(!force&&stamp===last)return;
  last=stamp;const at=++generation;status.textContent="Загружаем список команды…";
  if(force===false){list.replaceChildren();own.replaceChildren();}
  try{
   const data=await ask(credentials);
   if(at!==generation||auth().join(":")!==stamp||(onAdmin&&watch.closest("[hidden]")))return;
   const editor=ownEditor(data.own_contact,credentials,at);
   own.replaceChildren();if(editor)own.append(editor);
   if(onAdmin){
    block.hidden=data.can_edit!==true&&!editor;
    if(block.hidden){list.replaceChildren();return;}
   }
   const cards=(data.cards||[]).filter(x=>typeof x?.name==="string"&&typeof x?.role==="string");
   list.replaceChildren(...(onAdmin&&data.can_edit!==true?[]:cards.map(x=>makeCard(x,credentials,at))));
   status.textContent=feedback||(data.can_edit?"Описание видно всем. Скрытие карточки не меняет права аккаунта.":cards.length?"":"Пока нет карточек команды.");
  }catch{if(at===generation){last=null;status.textContent="Список команды пока недоступен.";}}
 }
 (async()=>{await window.FreemanSessionVault?.ready;await sync(true);})();
 window.addEventListener("storage",()=>void sync());
 window.addEventListener("freeman-session-invalidated",()=>void sync());
 window.addEventListener("freeman-server-restored",()=>void sync());
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)void sync(onAdmin);});
 if(onAdmin&&typeof MutationObserver==="function"){
  const changes=new MutationObserver(()=>void sync());
  changes.observe(watch,{attributes:true,attributeFilter:["hidden"]});
  const wrapper=get(helper?"admin-helper":"owner-workspace");if(wrapper)changes.observe(wrapper,{attributes:true,attributeFilter:["hidden"]});
 }
 window.addEventListener("freeman-vault-ready",()=>void sync());
})();