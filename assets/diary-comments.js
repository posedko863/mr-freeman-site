(() => {
  if(location.origin!=="https://posedko863.github.io")return;
  const root=document.getElementById("diaryEntries");
  const config=document.getElementById("online-count");
  if(!root||!config?.dataset.publishableKey)return;
  const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/diary-comments";
  function element(tag,text){ const el=document.createElement(tag);if(text)el.textContent=text;return el; }
  const commentDate=new Intl.DateTimeFormat("ru-RU",{
    day:"2-digit",month:"2-digit",year:"numeric",hour:"2-digit",minute:"2-digit",hourCycle:"h23"
  });
  function postedAt(value){
    if(typeof value!=="string"||!/^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/i.test(value))return null;
    const timestamp=new Date(value);
    if(!Number.isFinite(timestamp.getTime()))return null;
    const time=element("time",commentDate.format(timestamp));
    time.dateTime=timestamp.toISOString();
    return time;
  }
  async function request(url, options){
    if(typeof AbortController!=="function")return fetch(url,options);
    const control=new AbortController();
    const timer=setTimeout(()=>control.abort(),20000);
    try{return await fetch(url,{...options,signal:control.signal});}
    finally{clearTimeout(timer);}
  }
  const waiting=new Map();
  const near=typeof IntersectionObserver==="function"?new IntersectionObserver(entries=>{
    for(const e of entries)if(e.isIntersecting){near.unobserve(e.target);const fn=waiting.get(e.target);waiting.delete(e.target);if(e.target.isConnected&&fn)fn();}
  },{rootMargin:"180px 0px"}):null;
  function add(article){
    const entry=article.dataset.diaryId;
    if(!/^diary-[1-9][0-9]{0,7}$/.test(entry||"")||article.querySelector(".diary-comments"))return;
    const url=endpoint+"?entry="+encodeURIComponent(entry);
    const getHeaders={apikey:config.dataset.publishableKey};
    const panel=element("section");panel.className="diary-comments";panel.setAttribute("aria-labelledby","comments-title-"+entry);
    const title=element("h4","Комментарии");title.id="comments-title-"+entry;
    const verification=makeVerification(async()=>{const r=await request(url+"&action=challenge",{headers:getHeaders,credentials:"omit",cache:"no-store"});if(!r.ok)throw Error();return r.json();},entry);
    const composer=element("details");composer.className="diary-comments-form";
    const composeTitle=element("summary","Написать комментарий");
    const readStatus=element("p");readStatus.setAttribute("role","status");
    const list=element("ul");list.className="diary-comments-list";
    const form=element("form");form.autocomplete="off";
    const nameLabel=element("label","Имя или псевдоним");
    const name=element("input");name.maxLength=32;name.required=true;name.autocomplete="off";
    nameLabel.append(name);
    const textLabel=element("label","Комментарий");
    const body=element("textarea");body.rows=3;body.minLength=3;body.maxLength=500;body.required=true;
    textLabel.append(body);
    const botLabel=element("label","Оставьте пустым");botLabel.hidden=true;
    const bot=element("input");bot.autocomplete="off";bot.tabIndex=-1;botLabel.append(bot);
    const help=element("p","До 500 символов. Комментарии сразу видны всем. Не указывайте телефон, почту или другие личные данные.");
    help.className="diary-comment-help";
    const button=element("button","Опубликовать");button.type="submit";
    const status=element("p");status.setAttribute("role","status");
    form.append(nameLabel,textLabel,botLabel,help,verification.area,button,status);
    composer.append(composeTitle,form);panel.append(title,readStatus,list,composer);article.append(panel);
    function dirty(){form.toggleAttribute("data-comment-draft",Boolean(name.value.trim()||body.value.trim()||button.disabled));}
    const draftKey="freeman-comment-draft:"+entry;
    try{const draft=JSON.parse(sessionStorage.getItem(draftKey)||"null");if(draft){name.value=String(draft.name||"").slice(0,32);body.value=String(draft.body||"").slice(0,500);composer.open=Boolean(name.value||body.value);dirty();}}catch{}
    form.addEventListener("input",()=>{dirty();try{if(name.value||body.value)sessionStorage.setItem(draftKey,JSON.stringify({name:name.value,body:body.value}));else sessionStorage.removeItem(draftKey);}catch{}});
    let viewing=false, refreshAgain=false, failed=false;
    async function loadComments(force=false){
      if(viewing){refreshAgain=refreshAgain||force;return;}
      viewing=true;if(!list.childElementCount)readStatus.textContent="Загружаем комментарии…";
      try{
        const response=await request(url,{headers:getHeaders,credentials:"omit",cache:"no-store"});
        if(!response.ok)throw new Error("Unavailable");
        const data=await response.json();
        if(!Array.isArray(data.comments))throw new Error("Invalid data");
        list.replaceChildren(...data.comments.map(row=>{
          const li=element("li");
          const meta=element("div");meta.className="diary-comment-meta";
          meta.append(element("strong",row.nickname));
          const time=postedAt(row.created_at);
          if(time)meta.append(time);
          li.append(meta,element("p",row.body));
          return li;
        }));
        failed=false;
        readStatus.textContent=data.comments.length?"":"Пока нет комментариев. Можешь оставить первый.";
      }catch{failed=true;readStatus.textContent="Не удалось обновить комментарии. Открой форму, чтобы попробовать снова.";}
      finally{viewing=false;if(refreshAgain){refreshAgain=false;void loadComments();}}
    }
    let started=false;
    const start=()=>{if(started)return;started=true;readStatus.textContent="Загружаем комментарии…";void loadComments();};
    composeTitle.addEventListener("pointerdown",()=>{if(!composer.open)verification.prefetch();});
    composeTitle.addEventListener("keydown",event=>{if(!composer.open&&(event.key==="Enter"||event.key===" "))verification.prefetch();});
    for(const field of [name,body])field.addEventListener("input",()=>{if(composer.open&&!verification.has())void verification.load();});
    composer.addEventListener("toggle",()=>{if(!composer.open)return;if(failed)void loadComments();else start();if(!verification.has())void verification.load();});
    if(composer.open){start();void verification.load();}
    else if(near){waiting.set(panel,start);near.observe(panel);}
    else if(document.readyState==="complete")start();
    else window.addEventListener("load",start,{once:true});
    form.addEventListener("submit",async event=>{
      event.preventDefault();
      if(button.disabled)return;
      if(!name.value.trim()||body.value.trim().length<3){status.textContent="Укажи имя и напиши хотя бы три символа.";return;}
      const proof=verification.answer();
      if(!proof){status.textContent="Ответь на короткий пример перед публикацией.";if(!verification.has())void verification.load();else verification.focus();return;}
      verification.consume();
      let sent=false;
      button.disabled=true;dirty();status.textContent="Отправляем…";
      try{
        const response=await request(url,{method:"POST",headers:{...getHeaders,"Content-Type":"application/json"},credentials:"omit",body:JSON.stringify({nickname:name.value.trim(),body:body.value.trim(),website:bot.value,verification:proof})});
        if(response.status===422){status.textContent="Ответ не подошёл или время истекло. Реши новый пример.";return;}
        if(response.status===429){status.textContent="Слишком много сообщений. Попробуй через несколько минут.";return;}
        if(response.status===400||response.status===413){status.textContent="Проверь имя и длину комментария: от 3 до 500 символов.";return;}
        if(response.status!==201&&response.status!==202)throw new Error("Unavailable");
        sent=true;
        form.reset();try{sessionStorage.removeItem(draftKey);}catch{}
        if(response.status===201){status.textContent="Комментарий опубликован.";await loadComments(true);}
        else{status.textContent="Комментарий сохранён, но пока не опубликован.";}
      }catch{status.textContent="Подтверждение не пришло. Текст сохранён в форме; можно нажать «Опубликовать» ещё раз.";}
      finally{button.disabled=false;dirty();if(composer.open&&!sent)void verification.load();else verification.reset();}
    });
  }
  const mount=()=>{for(const el of waiting.keys())if(!el.isConnected){near.unobserve(el);waiting.delete(el);}root.querySelectorAll("[data-diary-id]").forEach(add);};
  new MutationObserver(mount).observe(root,{childList:true});
  mount();

function makeVerification(getChallenge,initialScope){
 const area=document.createElement("div"), label=document.createElement("label"), prompt=document.createElement("span");
 const input=document.createElement("input"), refresh=document.createElement("button");
 const message=document.createElement("p");message.setAttribute("role","status");
 input.type="text";input.inputMode="numeric";input.autocomplete="off";input.maxLength=2;input.required=true;input.pattern="[0-9]{1,2}";input.disabled=true;
 area.hidden=true;prompt.textContent="Проверка: реши короткий пример";
 refresh.type="button";refresh.className="secondary";refresh.textContent="Другой пример";
 label.append(prompt,input);area.append(label,refresh,message);
 let active=initialScope, shown=null, renderEpoch=0, liveEpoch=0;
 const ready=new Map(),pending=new Map();
 function get(scope,force=false){
  const last=ready.get(scope);
  if(!force&&last&&Date.now()<last.until)return Promise.resolve(last);
  if(pending.has(scope))return pending.get(scope);
  ready.delete(scope);const epoch=liveEpoch,start=Date.now();
  const p=Promise.resolve().then(()=>getChallenge(scope)).then(v=>{
   if(!/^[a-f0-9]{48}$/.test(v?.nonce||"")||typeof v.question!=="string")throw Error("Invalid verification");
   const state={nonce:v.nonce,question:v.question,until:start+255000};
   if(liveEpoch===epoch)ready.set(scope,state);return state;
  }).finally(()=>{if(pending.get(scope)===p)pending.delete(scope);});
  pending.set(scope,p);return p;
 }
 async function load(scope=active,force=false){
  if(!force&&!area.hidden&&scope===active&&refresh.disabled)return;
  area.hidden=false;
  const last=ready.get(scope);
  if(!force&&scope===active&&shown&&last===shown&&Date.now()<shown.until)return;
  const run=++renderEpoch;active=scope;shown=null;input.value="";input.disabled=true;refresh.disabled=true;
  message.textContent="Загружаю проверку…";
  try{
   const v=await get(scope,force);if(run!==renderEpoch)return;
   shown=v;prompt.textContent=v.question;input.disabled=false;message.textContent="";
  }catch{if(run===renderEpoch)message.textContent="Проверка не загрузилась. Нажми «Другой пример».";}
  finally{if(run===renderEpoch)refresh.disabled=false;}
 }
 refresh.onclick=()=>void load(active,true);
 return {area,load,prefetch(scope=active){void get(scope).catch(()=>{});},
  answer(){return shown&&Date.now()<shown.until&&/^[0-9]{1,2}$/.test(input.value.trim())?{nonce:shown.nonce,answer:input.value.trim()}:null;},
  has(){return Boolean(shown&&Date.now()<shown.until);},focus(){if(!input.disabled)input.focus();},
  consume(){ready.delete(active);shown=null;},
  reset(){renderEpoch++;liveEpoch++;ready.clear();pending.clear();shown=null;input.value="";input.disabled=true;refresh.disabled=false;message.textContent="";area.hidden=true;}
 };
}
})();