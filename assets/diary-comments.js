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

  const accessKey="freeman-team-session-v1",ownerAccessKey="freeman-owner-comment-session-v1";
  function storedSession(key){try{const t=sessionStorage.getItem(key)||"";return /^[0-9a-f]{64}$/.test(t)?t:"";}catch{return "";}}
  function rememberedTeam(){try{const t=localStorage.getItem(accessKey)||"";return /^[0-9a-f]{64}$/.test(t)?t:"";}catch{return "";}}
  function teamSession(){return storedSession(ownerAccessKey)||storedSession(accessKey)||rememberedTeam();}
  function authHeader(value){return value?{[storedSession(ownerAccessKey)===value?"x-owner-comment-token":"x-team-token"]:value}:{};}
  function clearSession(token){
   try{const key=storedSession(ownerAccessKey)===token?ownerAccessKey:accessKey;if(storedSession(key)===token)sessionStorage.removeItem(key);}catch{}
   try{if(rememberedTeam()===token)localStorage.removeItem(accessKey);}catch{}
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
    const storeKey="freeman-comment-owner-v1:"+entry;
    const tokenPattern=/^[0-9a-f]{64}$/;
    const idPattern=/^[1-9][0-9]{0,17}$/;
    let selfKey="";
    function ownerKey(create=false){
      try{const stored=localStorage.getItem(storeKey);if(stored&&tokenPattern.test(stored))selfKey=stored;}catch{}
      if(!selfKey&&create){
        selfKey=Array.from(crypto.getRandomValues(new Uint8Array(32)),byte=>byte.toString(16).padStart(2,"0")).join("");
        try{localStorage.setItem(storeKey,selfKey);}catch{}
      }
      return selfKey;
    }
    function ownerHeaders(create=false,includeTeam=true){
      const value=ownerKey(create),session=includeTeam?teamSession():"";
      return {...getHeaders,...(value?{"x-comment-owner":value}:{}),...authHeader(session)};
    }
    const panel=element("section");panel.className="diary-comments";panel.setAttribute("aria-labelledby","comments-title-"+entry);
    const title=element("h4","Комментарии");title.id="comments-title-"+entry;
    const verification=makeVerification(async()=>{const r=await request(url+"&action=challenge",{headers:getHeaders,credentials:"omit",cache:"no-store"});if(!r.ok)throw Error();return r.json();},entry);
    const composer=element("details");composer.className="diary-comments-form";
    const composeTitle=element("summary","Написать комментарий");
    const readStatus=element("p");readStatus.setAttribute("role","status");
    const list=element("ul");list.className="diary-comments-list";
    const minePanel=element("details");minePanel.hidden=!ownerKey()&&!teamSession();
    const mineSummary=element("summary","Мои комментарии");
    const mineNote=element("p","Здесь видны и скрытые комментарии, оставленные из аккаунта или в этом браузере.");
    mineNote.className="diary-comment-help";
    const mineStatus=element("p");mineStatus.setAttribute("role","status");
    const mineList=element("ul");mineList.className="diary-comments-list";
    const mineMore=element("button","Показать ещё");mineMore.type="button";mineMore.hidden=true;
    minePanel.append(mineSummary,mineNote,mineStatus,mineList,mineMore);
    const deleteStatus=element("p");deleteStatus.setAttribute("role","status");deleteStatus.className="diary-comment-delete-status";
    const form=element("form");form.autocomplete="off";
    const profileLine=element("p");profileLine.className="diary-comment-help";
    const profileLink=element("a","Войти и комментировать из аккаунта");
    profileLink.href="team.html?comment="+encodeURIComponent(entry);
    let profile=null,profileToken=null,profileRequest=null;
    function showProfile(){
      const known=profileToken===teamSession()&&profile!==null;
      const fromAccount=known&&(profile.authenticated===true||profile.verified===true);
      if(fromAccount){
        profileLine.textContent="Комментарий от имени: "+profile.name;
        if(profile.owner===true){
          const exit=element("button","Выйти из режима владельца");exit.type="button";exit.className="diary-exit-owner";
          exit.onclick=()=>{
            const active=storedSession(ownerAccessKey);
            if(active){
              const headers={...getHeaders,...authHeader(active)};clearSession(active);
              void request(url+"&action=logout-owner",{method:"POST",headers,credentials:"omit"}).catch(()=>{});
            }
            profileToken=null;profile=null;showProfile();void loadProfile();void loadComments(true);
          };
          profileLine.append(" ",exit);
        }
      }else{
        const owner=storedSession("freeman-owner-admin-window-v1"), session=teamSession();
        profileLink.textContent=owner||session?"Мой аккаунт":"Войти и комментировать из аккаунта";
        profileLink.href=owner?"admin.html":session?"team.html":"team.html?comment="+encodeURIComponent(entry);
        profileLine.replaceChildren(owner||session?"":"Комментарий от имени: Гость. ",profileLink);
      }
    }
    async function loadProfile(){
      const token=teamSession();
      if(token===profileToken){showProfile();return;}
      if(!token){profileToken="";profile=null;showProfile();return;}
      if(profileRequest?.token===token)return profileRequest.result;
      const result=(async()=>{
       try{
        const r=await request(url+"&action=account",{headers:{...getHeaders,...authHeader(token)},credentials:"omit",cache:"no-store"});
        if(teamSession()!==token)return;
        if(r.status===401){
         if(teamSession()===token)clearSession(token);
         profileToken=null;profile=null;showProfile();return;
        }
        if(!r.ok)throw Error();
        const next=await r.json();
        if(teamSession()!==token)return;
        if(typeof next.name!=="string"||typeof next.verified!=="boolean")throw Error();
        profileToken=token;profile=next;showProfile();
       }catch{
        if(teamSession()===token){profileToken=null;profile=null;showProfile();}
       }finally{if(profileRequest?.token===token)profileRequest=null;}
      })();
      profileRequest={token,result};return result;
    }
    const textLabel=element("label","Комментарий");
    const body=element("textarea");body.rows=3;body.minLength=3;body.maxLength=500;body.required=true;
    textLabel.append(body);
    const botLabel=element("label","Оставьте пустым");botLabel.hidden=true;
    const bot=element("input");bot.autocomplete="off";bot.tabIndex=-1;botLabel.append(bot);
    const help=element("p","До 500 символов. Комментарии сразу видны всем. Не указывайте телефон, почту или другие личные данные.");
    help.className="diary-comment-help";
    const button=element("button","Опубликовать");button.type="submit";
    const status=element("p");status.setAttribute("role","status");
    form.append(profileLine,textLabel,botLabel,help,verification.area,button,status);showProfile();
    composer.append(composeTitle,form);panel.append(title,readStatus,list,minePanel,deleteStatus,composer);article.append(panel);
    function dirty(){form.toggleAttribute("data-comment-draft",Boolean(body.value.trim()||button.disabled));}
    const draftKey="freeman-comment-draft:"+entry;
    try{const draft=JSON.parse(sessionStorage.getItem(draftKey)||"null");if(draft){body.value=String(draft.body||"").slice(0,500);composer.open=Boolean(body.value);dirty();}}catch{}
    form.addEventListener("input",()=>{dirty();try{if(body.value)sessionStorage.setItem(draftKey,JSON.stringify({body:body.value}));else sessionStorage.removeItem(draftKey);}catch{}});
    const deleting=new Set();
    function renderComment(row){
      const li=element("li"),meta=element("div");meta.className="diary-comment-meta";
      const author=element("strong",row.verified===true?row.nickname:"Гость");
      const owner=row.verified===true&&row.author_is_owner===true;
      const admin=row.verified===true&&row.author_is_admin===true;
      if(owner){author.className="diary-owner-author";author.title="Владелец";}
      else if(admin){author.className="diary-admin-author";author.title="Администратор";if(["red","pink","orange","gold","green","purple"].includes(row.author_color))author.dataset.adminColor=row.author_color;}
      else author.className=row.verified===true?"diary-signed-author":"diary-guest-author";
      meta.append(author);
      const level=row.author_level;
      if(!owner&&row.verified===true&&["1","2","3","4","М","И"].includes(level)){
        const badge=element("span",level),label=level==="М"?"Модератор":level==="И"?"Индивидуальные права":"Уровень "+level;
        badge.className="site-author-level";badge.title=label;badge.setAttribute("role","img");badge.setAttribute("aria-label",label);meta.append(badge);
      }
      const time=postedAt(row.created_at);if(time)meta.append(time);
      if(row.hidden===true)meta.append(element("span","Скрыт"));
      li.append(meta,element("p",row.body));
      if(typeof row.own_id==="string"&&idPattern.test(row.own_id)&&(ownerKey()||teamSession())){
        const id=row.own_id;
        li.dataset.ownCommentId=id;
        const remove=element("button","Удалить мой комментарий");remove.type="button";remove.className="diary-delete-own";
        remove.disabled=deleting.has(id);
        remove.onclick=async()=>{
          if(deleting.has(id)||!confirm("Удалить этот комментарий? Отменить удаление не получится."))return;
          deleting.add(id);deleteStatus.textContent="Удаляем комментарий…";
          for(const row of panel.querySelectorAll('[data-own-comment-id="'+id+'"] button'))row.disabled=true;
          try{
            const res=await request(url+"&id="+encodeURIComponent(id),{method:"DELETE",headers:ownerHeaders(),credentials:"omit",cache:"no-store"});
            if(res.status===404){
              deleteStatus.textContent="Комментарий уже удалён или этот браузер не может его удалить.";
              return;
            }
            if(!res.ok)throw Error();
            for(const row of panel.querySelectorAll('[data-own-comment-id="'+id+'"]'))row.remove();
            deleteStatus.textContent="Комментарий удалён.";
            await loadComments(true);
            if(minePanel.open&&!mineList.childElementCount)await loadMine();
          }catch{deleteStatus.textContent="Удалить не удалось. Попробуй ещё раз.";}
          finally{deleting.delete(id);for(const row of panel.querySelectorAll('[data-own-comment-id="'+id+'"] button'))row.disabled=false;}
        };
        li.append(remove);
      }
      return li;
    }
    let mineNext=null,mineLoading=false;
    async function loadMine(more=false){
      if(mineLoading||more&&!mineNext)return;
      mineLoading=true;mineMore.disabled=true;mineStatus.textContent="Загружаем…";
      try{
        const suffix=more?"&before="+encodeURIComponent(mineNext):"";
        const r=await request(url+"&action=mine"+suffix,{headers:ownerHeaders(),credentials:"omit",cache:"no-store"});
        if(!r.ok)throw Error();
        const data=await r.json();if(!Array.isArray(data.comments))throw Error();
        const children=data.comments.map(renderComment);
        if(more)mineList.append(...children);else mineList.replaceChildren(...children);
        mineNext=typeof data.next==="string"&&idPattern.test(data.next)?data.next:null;
        mineMore.hidden=!mineNext;mineStatus.textContent=mineList.childElementCount?"":"В этом браузере ещё нет твоих комментариев к записи.";
      }catch{mineStatus.textContent="Не удалось загрузить список. Открой его ещё раз.";}
      finally{mineLoading=false;mineMore.disabled=false;}
    }
    minePanel.addEventListener("toggle",()=>{if(minePanel.open)void loadMine();});
    mineMore.onclick=()=>void loadMine(true);
    let viewing=false, refreshAgain=false, failed=false;
    async function loadComments(force=false){
      if(viewing){refreshAgain=refreshAgain||force;return;}
      viewing=true;if(!list.childElementCount)readStatus.textContent="Загружаем комментарии…";
      try{
        const response=await request(url,{headers:ownerHeaders(),credentials:"omit",cache:"no-store"});
        if(!response.ok)throw new Error("Unavailable");
        const data=await response.json();
        if(!Array.isArray(data.comments))throw new Error("Invalid data");
        list.replaceChildren(...data.comments.map(renderComment));
        failed=false;
        readStatus.textContent=data.comments.length?"":"Пока нет комментариев. Можешь оставить первый.";
      }catch{failed=true;readStatus.textContent="Не удалось обновить комментарии. Открой форму, чтобы попробовать снова.";}
      finally{viewing=false;if(refreshAgain){refreshAgain=false;void loadComments();}}
    }
    let started=false;
    const start=()=>{if(started)return;started=true;readStatus.textContent="Загружаем комментарии…";void loadComments();};
    composeTitle.addEventListener("pointerdown",()=>{if(!composer.open)verification.prefetch();});
    composeTitle.addEventListener("keydown",event=>{if(!composer.open&&(event.key==="Enter"||event.key===" "))verification.prefetch();});
    body.addEventListener("input",()=>{if(composer.open&&!verification.has())void verification.load();});
    composer.addEventListener("toggle",()=>{if(!composer.open)return;void loadProfile();if(failed)void loadComments();else start();if(!verification.has())void verification.load();});
    if(composer.open){start();void loadProfile();void verification.load();}
    else if(near){waiting.set(panel,start);near.observe(panel);}
    else if(document.readyState==="complete")start();
    else window.addEventListener("load",start,{once:true});
    form.addEventListener("submit",async event=>{
      event.preventDefault();
      if(button.disabled)return;
      const session=teamSession();
      if(session&&profileToken!==session){status.textContent="Проверяем аккаунт. Нажми «Опубликовать» ещё раз после проверки.";void loadProfile();return;}
      const fromAccount=Boolean(session&&profileToken===session&&(profile?.authenticated===true||profile?.verified===true));
      if(body.value.trim().length<3){status.textContent="Напиши хотя бы три символа.";return;}
      const proof=verification.answer();
      if(!proof){status.textContent="Введи код с картинки перед публикацией.";if(!verification.has())void verification.load();else verification.focus();return;}
      verification.consume();
      let sent=false;
      button.disabled=true;dirty();status.textContent="Отправляем…";
      try{
        const response=await request(url,{method:"POST",headers:{...(fromAccount?{...getHeaders,...authHeader(session)}:ownerHeaders(true,false)),"Content-Type":"application/json"},credentials:"omit",body:JSON.stringify({body:body.value.trim(),website:bot.value,verification:proof})});
        if(response.status===403&&(await response.clone().json().catch(()=>null))?.error==="network_blocked"){status.textContent="Отправка комментариев из этой сети временно заблокирована.";return;}
        if(response.status===401||response.status===403){profileToken=null;status.textContent="Сеанс закончился. Текст сохранён; войди ещё раз.";void loadProfile();return;}
        if(response.status===422){status.textContent="Ответ не подошёл или время истекло. Введи цифры с новой картинки.";return;}
        if(response.status===429){status.textContent="Слишком много сообщений. Попробуй через несколько минут.";return;}
        if(response.status===400||response.status===413){status.textContent="Проверь длину комментария: от 3 до 500 символов.";return;}
        if(response.status!==201&&response.status!==202)throw new Error("Unavailable");
        sent=true;minePanel.hidden=!ownerKey()&&!teamSession();
        if(minePanel.open)void loadMine();
        form.reset();try{sessionStorage.removeItem(draftKey);}catch{}
        if(response.status===201){status.textContent="Комментарий опубликован.";await loadComments(true);}
        else{status.textContent="Комментарий сохранён, но пока не опубликован.";}
      }catch{status.textContent="Подтверждение не пришло. Текст сохранён в форме; можно нажать «Опубликовать» ещё раз.";}
      finally{button.disabled=false;dirty();if(composer.open&&!sent)void verification.load();else verification.reset();}
    });
  }
  let resumed=false;
  function returnToComment(){
    if(resumed||!/^#diary-[1-9][0-9]{0,7}$/.test(location.hash))return;
    const target=document.getElementById(location.hash.slice(1));
    const form=target?.querySelector(".diary-comments-form");
    if(!form)return;
    resumed=true;form.open=true;requestAnimationFrame(()=>target.scrollIntoView());
  }
  const mount=()=>{for(const el of waiting.keys())if(!el.isConnected){near?.unobserve(el);waiting.delete(el);}root.querySelectorAll("[data-diary-id]").forEach(add);returnToComment();};
  new MutationObserver(mount).observe(root,{childList:true});
  mount();


const captchaImages=new WeakMap();
function showCaptcha(prompt,input,data){
 const old=captchaImages.get(prompt);if(old){URL.revokeObjectURL(old);captchaImages.delete(prompt);}
 const image=typeof data.picture==="string"&&data.picture.length<=90000&&/^iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(data.picture);
 prompt.textContent=data.question;
 input.maxLength=image?4:2;input.pattern=image?"[0-9]{4}":"[0-9]{1,2}";
 if(image){
  const bytes=Uint8Array.from(atob(data.picture),b=>b.charCodeAt(0));
  const url=URL.createObjectURL(new Blob([bytes],{type:"image/png"}));captchaImages.set(prompt,url);
  const img=document.createElement("img");img.className="verification-picture";img.width=212;img.height=82;
  img.alt="Проверочный код из четырёх цифр";img.src=url;prompt.append(img);
 }
 return image;
}

function makeVerification(getChallenge,initialScope){
 const area=document.createElement("div"), label=document.createElement("label"), prompt=document.createElement("span");
 const input=document.createElement("input"), refresh=document.createElement("button");
 const message=document.createElement("p");message.setAttribute("role","status");
 input.type="text";input.inputMode="numeric";input.autocomplete="off";input.maxLength=2;input.required=true;input.pattern="[0-9]{1,2}";input.disabled=true;
 area.hidden=true;prompt.textContent="Проверка: введи код с картинки";
 refresh.type="button";refresh.className="secondary";refresh.textContent="Другая картинка";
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
   const state={nonce:v.nonce,question:v.question,picture:v.picture,until:start+255000};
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
   shown=v;showCaptcha(prompt,input,v);input.disabled=false;message.textContent="";
  }catch{if(run===renderEpoch)message.textContent="Проверка не загрузилась. Нажми «Другая картинка».";}
  finally{if(run===renderEpoch)refresh.disabled=false;}
 }
 refresh.onclick=()=>void load(active,true);
 return {area,load,prefetch(scope=active){void get(scope).catch(()=>{});},
  answer(){return shown&&Date.now()<shown.until&&(input.maxLength===4?/^[0-9]{4}$/:/^[0-9]{1,2}$/).test(input.value.trim())?{nonce:shown.nonce,answer:input.value.trim()}:null;},
  has(){return Boolean(shown&&Date.now()<shown.until);},focus(){if(!input.disabled)input.focus();},
  consume(){ready.delete(active);shown=null;},
  reset(){renderEpoch++;liveEpoch++;ready.clear();pending.clear();shown=null;input.value="";input.disabled=true;refresh.disabled=false;message.textContent="";area.hidden=true;}
 };
}
})();