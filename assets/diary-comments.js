(() => {
  if(location.origin!=="https://posedko863.github.io")return;
  const roots=["diaryEntries","site-manual-posts","photo-comment-slot"].map(id=>document.getElementById(id)).filter(Boolean);
  const entryPattern=/^(?:diary-[1-9][0-9]{0,7}|photo-(?:[1-9]|1[012])|(?:post|photo)-[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/;
  function entryFromLocation(){
    const params=new URLSearchParams(location.search),fromHash=location.hash.slice(1);
    const entry=location.hash==="#gallery"?params.get("photo"):fromHash;
    return entryPattern.test(entry||"")&&(location.hash!=="#gallery"||entry.startsWith("photo-"))?entry:"";
  }
  const config=document.getElementById("online-count");
  if(!roots.length||!config?.dataset.publishableKey)return;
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
    if(typeof AbortController!=="function")return (window.freemanServerFetch||fetch)(url,options);
    const control=new AbortController();
    const timer=setTimeout(()=>control.abort(),20000);
    try{return await (window.freemanServerFetch||fetch)(url,{...options,signal:control.signal});}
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
  const moderatorEndpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/diary-moderation";
  const moderatorSession=()=>window.freemanCanModerateComments?.()===true?storedSession("freeman-owner-admin-window-v1"):"";
  const waiting=new Map(),accessUpdates=new Map(),livePanels=new Map();
  let commentsOnline=false,liveRunning=false,fallback=null;
  const live=window.makeFreemanLive?.({
    scope:"comments",getAuth:()=>null,onChange:signalComments,onState:online=>{
      if(Boolean(online)===commentsOnline)return;commentsOnline=Boolean(online);scheduleComments();
    }
  });
  function isPanelVisible(panel){
    if(document.hidden||!panel.isConnected)return false;
    const r=panel.getBoundingClientRect();
    return r.bottom>0&&r.top<(window.innerHeight||document.documentElement.clientHeight);
  }
  function scheduleComments(){
    if(fallback!==null){clearTimeout(fallback);fallback=null;}
    if(!liveRunning||document.hidden)return;
    fallback=setTimeout(()=>{fallback=null;signalComments();scheduleComments();},commentsOnline?20000:7000);
  }
  function signalComments(){for(const viewer of livePanels.values())viewer.mark();}
  const liveViewport=typeof IntersectionObserver==="function"?new IntersectionObserver(entries=>{
    for(const e of entries)if(e.isIntersecting)livePanels.get(e.target)?.flush();
  }):null;
  function enableCommentsLive(){
    if(liveRunning)return;liveRunning=true;live?.start();scheduleComments();
  }
  document.addEventListener("visibilitychange",()=>{
    if(!document.hidden&&liveRunning)signalComments();
    scheduleComments();
  });
  window.addEventListener("freeman-server-restored",()=>{if(liveRunning&&!document.hidden)signalComments();});
  function updateAccess(invalidated=false){
    for(const [panel,apply] of accessUpdates){
      if(!panel.isConnected)accessUpdates.delete(panel);else apply(invalidated);
    }
  }
  window.addEventListener("freeman-comment-access-changed",()=>updateAccess());
  window.addEventListener("freeman-session-invalidated",()=>updateAccess(true));
  const near=typeof IntersectionObserver==="function"?new IntersectionObserver(entries=>{
    for(const e of entries)if(e.isIntersecting){near.unobserve(e.target);const fn=waiting.get(e.target);waiting.delete(e.target);if(e.target.isConnected&&fn)fn();}
  },{rootMargin:"180px 0px"}):null;
  function add(article){
    const entry=article.dataset.diaryId;
    if(!entryPattern.test(entry||"")||article.querySelector(".diary-comments"))return;
    const url=endpoint+"?entry="+encodeURIComponent(entry);
    const getHeaders={apikey:config.dataset.publishableKey};
    const storeKey="freeman-comment-owner-v1:"+entry;
    const tokenPattern=/^[0-9a-f]{64}$/;
    const idPattern=/^[1-9][0-9]{0,17}$/;
    const focusRaw=new URLSearchParams(location.search).get("comment");
    const focus=entryFromLocation()===entry&&idPattern.test(focusRaw||"")?focusRaw:"";
    let focused=false;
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
    const title=element("h4",entry.startsWith("photo-")?"Комментарии к фото":"Комментарии");title.id="comments-title-"+entry;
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
    const suggestions=element("div");suggestions.className="diary-mention-suggestions";suggestions.hidden=true;
    suggestions.id="mention-suggestions-"+entry;suggestions.setAttribute("role","group");suggestions.setAttribute("aria-label","Кого упомянуть");
    body.setAttribute("aria-controls",suggestions.id);
    const mentionHint=element("p","Нажми на имя автора или введи @ и начни писать ник. Если ты вошёл в аккаунт, участнику придёт уведомление.");
    mentionHint.className="diary-comment-help";mentionHint.id="mention-hint-"+entry;body.setAttribute("aria-describedby",mentionHint.id);
    let mentions=new Map(), highlightedTarget=null, highlightTimer=null;
    const botLabel=element("label","Оставьте пустым");botLabel.hidden=true;
    const bot=element("input");bot.autocomplete="off";bot.tabIndex=-1;botLabel.append(bot);
    const help=element("p","До 500 символов. Комментарии сразу видны всем. Не указывайте телефон, почту или другие личные данные.");
    help.className="diary-comment-help";
    const button=element("button","Опубликовать");button.type="submit";
    const status=element("p");status.setAttribute("role","status");
    form.append(profileLine,textLabel,mentionHint,suggestions,botLabel,help,verification.area,button,status);showProfile();
    composer.append(composeTitle,form);panel.append(title,readStatus,list,minePanel,deleteStatus,composer);article.append(panel);
    function dirty(){form.toggleAttribute("data-comment-draft",Boolean(body.value.trim()||button.disabled));}
    const draftKey="freeman-comment-draft:"+entry;
    try{const draft=JSON.parse(sessionStorage.getItem(draftKey)||"null");if(draft){body.value=String(draft.body||"").slice(0,500);composer.open=Boolean(body.value);dirty();}}catch{}
    form.addEventListener("input",()=>{dirty();try{if(body.value)sessionStorage.setItem(draftKey,JSON.stringify({body:body.value}));else sessionStorage.removeItem(draftKey);}catch{}});
    function mentionSlug(value){
      return value.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}_-]+/gu,"-").replace(/^-+|-+$/g,"").slice(0,32);
    }
    function buildMentionIndex(rows){
      const people=new Map(), counts=new Map();
      for(const row of rows){
        if(row.verified!==true||typeof row.nickname!=="string"||!row.nickname.trim()||!/^(?:owner|[0-9a-f]{12})$/.test(row.mention_key||"")||people.has(row.mention_key))continue;
        const slug=row.mention_key==="owner"?"mrfreeman":mentionSlug(row.nickname)||"участник";
        people.set(row.mention_key,{key:row.mention_key,slug,name:row.nickname});
        counts.set(slug,(counts.get(slug)||0)+1);
      }
      const index=new Map();
      for(const person of people.values()){
        if(person.key==="owner"||counts.get(person.slug)===1)index.set(person.slug,person);
        // Keep suffixed mentions resolvable if another author with the same name disappears.
        if(person.key!=="owner")index.set(person.slug+"-"+person.key,person);
      }
      return index;
    }
    function insertMention(alias,range=null){
      const start=range?.start??body.selectionStart??body.value.length,end=range?.end??body.selectionEnd??body.value.length;
      const before=body.value.slice(0,start),after=body.value.slice(end);
      const value=(before&&!/\s$/.test(before)?" ":"")+"@"+alias+(!after||!/^\s/.test(after)?" ":"");
      if(before.length+value.length+after.length>500)return;
      composer.open=true;
      body.setRangeText(value,start,end,"end");hideSuggestions();body.focus();body.dispatchEvent(new Event("input",{bubbles:true}));
    }
    function hideSuggestions(){
      suggestions.hidden=true;suggestions.replaceChildren();
    }
    function mentionContext(){
      if(body.selectionStart!==body.selectionEnd)return null;
      const end=body.selectionStart;
      const match=/(?:^|[^\p{L}\p{N}_.@-])@([\p{L}\p{N}_-]{0,45})$/u.exec(body.value.slice(0,end));
      if(!match)return null;
      const query=match[1].toLowerCase(),start=end-match[1].length-1;
      const following=/^[\p{L}\p{N}_-]*/u.exec(body.value.slice(end))[0];
      return {query,start,end:end+following.length};
    }
    function showSuggestions(){
      const context=mentionContext();
      if(!composer.open||document.activeElement!==body||!context){hideSuggestions();return;}
      const buttons=[],seen=new Set();
      for(const [alias,person] of mentions){
        if(seen.has(person.key)||(!alias.startsWith(context.query)&&!person.name.toLowerCase().includes(context.query)))continue;
        const stable=person.key==="owner"?"mrfreeman":person.slug+"-"+person.key;
        const added="@"+stable+" ";
        if(body.value.length-(context.end-context.start)+added.length>500)continue;
        seen.add(person.key);
        const duplicate=[...mentions.values()].some(x=>x.key!==person.key&&x.name===person.name);
        const option=element("button","@"+person.name+(duplicate?" · "+person.key.slice(-4):""));option.type="button";
        option.addEventListener("pointerdown",event=>event.preventDefault());
        option.onclick=()=>{
          insertMention(stable,context);
        };
        buttons.push(option);if(buttons.length===6)break;
      }
      suggestions.replaceChildren(...buttons);suggestions.hidden=!buttons.length;
    }
    body.addEventListener("input",showSuggestions);
    body.addEventListener("click",showSuggestions);
    body.addEventListener("keydown",event=>{
      if(suggestions.hidden)return;
      if(event.key==="Escape"){event.preventDefault();hideSuggestions();}
      if(event.key==="ArrowDown"){event.preventDefault();suggestions.querySelector("button")?.focus();}
    });
    suggestions.addEventListener("keydown",event=>{
      const current=document.activeElement;
      if(event.key==="Escape"){event.preventDefault();hideSuggestions();body.focus();}
      else if(event.key==="ArrowDown"||event.key==="ArrowUp"){
        event.preventDefault();
        const next=event.key==="ArrowDown"?current?.nextElementSibling:current?.previousElementSibling;
        (next||body).focus();
      }
    });
    form.addEventListener("focusout",()=>queueMicrotask(()=>{
      if(document.activeElement!==body&&!suggestions.contains(document.activeElement))hideSuggestions();
    }));
    function mentionContent(value){
      const p=element("p"),text=String(value??"");
      let previous=0;
      for(const m of text.matchAll(/(^|[^\p{L}\p{N}_.@-])@([\p{L}\p{N}_-]{1,45})(?![\p{L}\p{N}_-])/gu)){
        const person=mentions.get(m[2].toLowerCase());if(!person)continue;
        const offset=m.index+m[1].length;
        p.append(text.slice(previous,offset));
        const link=element("button","@"+person.name);link.type="button";link.className="diary-mention-link";
        link.setAttribute("aria-label","Перейти к комментарию: "+person.name);
        link.onclick=()=>{
          const target=[...list.children].find(el=>el.dataset.mentionKey===person.key);
          if(!target)return;
          if(highlightedTarget)highlightedTarget.classList.remove("diary-mention-target");
          highlightedTarget=target;target.classList.add("diary-mention-target");
          target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:"nearest"});
          clearTimeout(highlightTimer);highlightTimer=setTimeout(()=>target.classList.remove("diary-mention-target"),1800);
        };
        p.append(link);previous=m.index+m[0].length;
      }
      p.append(text.slice(previous));return p;
    }
    const deleting=new Set();
    function renderComment(row){
      const li=element("li"),meta=element("div");meta.className="diary-comment-meta";
      if(idPattern.test(row.comment_id||""))li.dataset.publicComment=row.comment_id;
      const candidates=row.verified===true?Array.from(mentions).filter(([,person])=>person.key===row.mention_key):[];
      const target=candidates[0]?.[1];
      const alias=target?(target.key==="owner"?"mrfreeman":target.slug+"-"+target.key):null;
      const author=element(alias?"button":"strong",row.verified===true?row.nickname:"Гость");
      const owner=row.verified===true&&row.author_is_owner===true;
      const admin=row.verified===true&&row.author_is_admin===true;
      if(owner){author.className="diary-owner-author";author.title="Владелец";}
      else if(admin){author.className="diary-admin-author";author.title="Администратор";if(["red","pink","orange","gold","green","purple"].includes(row.author_color))author.dataset.adminColor=row.author_color;}
      else author.className=row.verified===true?"diary-signed-author":"diary-guest-author";
      if(alias){author.type="button";author.classList.add("diary-mention-author");author.setAttribute("aria-label","Упомянуть: "+row.nickname);
        author.onclick=()=>insertMention(alias);}
      meta.append(author);
      const level=row.author_level;
      if(!owner&&row.verified===true&&["1","2","3","4","М","И"].includes(level)){
        const badge=element("span",level),label=level==="М"?"Модератор":level==="И"?"Индивидуальные права":"Уровень "+level;
        badge.className="site-author-level";badge.title=label;badge.setAttribute("role","img");badge.setAttribute("aria-label",label);meta.append(badge);
      }
      const time=postedAt(row.created_at);if(time)meta.append(time);
      if(row.hidden===true)meta.append(element("span","Скрыт"));
      if(row.verified===true&&/^(?:owner|[0-9a-f]{12})$/.test(row.mention_key||""))li.dataset.mentionKey=row.mention_key;
      li.append(meta,mentionContent(row.body));
      const id=idPattern.test(row.comment_id||"")?row.comment_id:idPattern.test(row.own_id||"")?row.own_id:"";
      if(id)li.dataset.commentRow=id;
      if(typeof row.own_id==="string"&&idPattern.test(row.own_id))li.dataset.ownCommentId=row.own_id;
      syncRemove(li);
      return li;
    }
    function syncRemove(li){
      const moderator=moderatorSession(), own=li.dataset.ownCommentId;
      const id=moderator?li.dataset.commentRow:own;
      const existing=li.querySelector(".diary-delete-own");
      if(!id||(moderator&&!own&&window.freemanDiscussion)||(!moderator&&!ownerKey()&&!teamSession())){existing?.remove();return;}
      if(existing){existing.disabled=deleting.has(id);return;}
      const remove=element("button","Удалить");remove.type="button";remove.className="diary-delete-own";
      remove.setAttribute("aria-label","Удалить комментарий");
      remove.disabled=deleting.has(id);
      remove.onclick=async()=>{
        const currentModerator=moderatorSession(), mine=li.dataset.ownCommentId;
        const currentId=currentModerator?li.dataset.commentRow:mine;
        const currentTeam=teamSession();
        if(!currentId||deleting.has(currentId)||(!currentModerator&&!currentTeam&&!ownerKey()))return;
        if(!confirm("Удалить этот комментарий? Отменить удаление не получится."))return;
        if(currentModerator!==moderatorSession()||(!currentModerator&&currentTeam!==teamSession()))return;
        const affected=()=>panel.querySelectorAll('[data-comment-row="'+currentId+'"]');
        deleting.add(currentId);deleteStatus.textContent="Удаляем комментарий…";
        for(const row of affected())syncRemove(row);
        try{
          const destination=currentModerator
            ?moderatorEndpoint+"?"+new URLSearchParams({entry,id:currentId})
            :url+"&id="+encodeURIComponent(currentId);
          const headers=currentModerator?{...getHeaders,"x-moderator-key":currentModerator}:ownerHeaders();
          const res=await request(destination,{method:"DELETE",headers,credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer"});
          if(!res.ok){
            if(res.status===401||res.status===403){
              deleteStatus.textContent="Нет доступа к удалению. Проверь, выполнен ли вход.";
              if(currentModerator)for(const row of panel.querySelectorAll("[data-comment-row]:not([data-own-comment-id])"))row.querySelector(".diary-delete-own")?.remove();
              return;
            }
            if(res.status===404){
              deleteStatus.textContent="Комментарий уже удалён или недоступен для удаления.";
              return;
            }
            throw Error();
          }
          for(const row of affected())row.remove();
          deleteStatus.textContent="Комментарий удалён.";
          await loadComments(true);
          if(minePanel.open&&!mineList.childElementCount)await loadMine();
        }catch{deleteStatus.textContent="Удалить не удалось. Попробуй ещё раз.";}
        finally{deleting.delete(currentId);for(const row of affected())syncRemove(row);}
      };
      li.append(remove);
    }
    const discussion=window.freemanDiscussion?.mount({
      entry,list,
      getAuth(){
        const owner=moderatorSession();
        if(owner)return {header:"x-moderator-key",token:owner};
        const member=storedSession(accessKey)||rememberedTeam();
        return member?{header:"x-team-token",token:member}:null;
      },
      onStatus:message=>{deleteStatus.textContent=message;},
      onRefresh:()=>void loadComments(true),
      onIdle:()=>flushLive()
    });
    accessUpdates.set(panel,invalidated=>{
      if(invalidated){
        for(const row of panel.querySelectorAll("[data-own-comment-id]"))delete row.dataset.ownCommentId;
        if(minePanel.open)void loadMine();
        if(started)void loadComments(true);
      }
      for(const row of panel.querySelectorAll("[data-comment-row]"))syncRemove(row);
      void discussion?.sync();
    });
    let mineNext=null,mineLoading=false;
    async function loadMine(more=false){
      if(mineLoading||more&&!mineNext)return;
      mineLoading=true;mineMore.disabled=true;mineStatus.textContent="Загружаем…";
      try{
        await window.FreemanSessionVault?.ready;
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
    let viewing=false,refreshAgain=false,failed=false,lastComments=null,liveDirty=false;
    async function loadComments(force=false){
      if(viewing){refreshAgain=refreshAgain||force;return;}
      viewing=true;if(!list.childElementCount)readStatus.textContent="Загружаем комментарии…";
      try{
        await window.FreemanSessionVault?.ready;
        const response=await request(url+(focus?"&focus="+encodeURIComponent(focus):""),{headers:ownerHeaders(),credentials:"omit",cache:"no-store"});
        if(!response.ok)throw new Error("Unavailable");
        const data=await response.json();
        if(!Array.isArray(data.comments))throw new Error("Invalid data");
        const nextSignature=JSON.stringify(data.comments);
        if(nextSignature!==lastComments){
          const active=document.activeElement, previousRow=list.contains(active)?active.closest("[data-comment-row]"):null;
          const previousId=previousRow?.dataset.commentRow;
          const previousHighlight=highlightedTarget?.classList.contains("diary-mention-target")?highlightedTarget.dataset.commentRow:null;
          const previousMention=active?.classList.contains("diary-mention-link")?active.textContent:null;
          mentions=buildMentionIndex(data.comments);
          list.replaceChildren(...data.comments.map(renderComment));lastComments=nextSignature;
          highlightedTarget=previousHighlight?list.querySelector('[data-comment-row="'+previousHighlight+'"]'):null;
          if(highlightedTarget){
            const kept=highlightedTarget;kept.classList.add("diary-mention-target");clearTimeout(highlightTimer);
            highlightTimer=setTimeout(()=>kept.classList.remove("diary-mention-target"),1200);
          }
          if(previousId){
            const nextRow=list.querySelector('[data-comment-row="'+previousId+'"]');
            let nextFocus=active.classList.contains("diary-delete-own")?nextRow?.querySelector(".diary-delete-own"):nextRow;
            if(active.classList.contains("diary-mention-author"))nextFocus=nextRow?.querySelector(".diary-mention-author");
            if(previousMention)nextFocus=[...(nextRow?.querySelectorAll(".diary-mention-link")||[])].find(x=>x.textContent===previousMention);
            if(nextFocus){if(nextFocus===nextRow)nextFocus.tabIndex=-1;nextFocus.focus({preventScroll:true});}
          }
        }
        void discussion?.sync();
        if(focus&&!focused){
          focused=true;
          const target=list.querySelector('[data-public-comment="'+focus+'"]');
          if(target)requestAnimationFrame(()=>{
            if(!target.isConnected||entryFromLocation()!==entry)return;
            target.classList.add("diary-mention-target");target.tabIndex=-1;
            target.focus({preventScroll:true});target.scrollIntoView({block:"center"});
          });
        }
        if(!suggestions.hidden||document.activeElement===body)showSuggestions();
        failed=false;
        readStatus.textContent=data.comments.length?"":"Пока нет комментариев. Можешь оставить первый.";
      }catch{failed=true;readStatus.textContent="Не удалось обновить комментарии. Открой форму, чтобы попробовать снова.";}
      finally{viewing=false;if(refreshAgain){refreshAgain=false;void loadComments();}}
    }
    let started=false;
    const flushLive=()=>{
      if(!liveDirty||!started||button.disabled||discussion?.isEditing()||!isPanelVisible(panel))return;
      liveDirty=false;void loadComments(true);
    };
    const start=()=>{
      if(started)return;started=true;
      livePanels.set(panel,{mark(){liveDirty=true;flushLive();},flush:flushLive});
      liveViewport?.observe(panel);
      readStatus.textContent="Загружаем комментарии…";void loadComments();enableCommentsLive();
    };
    composeTitle.addEventListener("pointerdown",()=>{if(!composer.open)verification.prefetch();});
    composeTitle.addEventListener("keydown",event=>{if(!composer.open&&(event.key==="Enter"||event.key===" "))verification.prefetch();});
    body.addEventListener("input",()=>{if(composer.open&&!verification.has())void verification.load();});
    composer.addEventListener("toggle",()=>{if(!composer.open){hideSuggestions();return;}void loadProfile();if(failed)void loadComments();else start();if(!verification.has())void verification.load();});
    if(focus){start();}
    else if(composer.open){start();void loadProfile();void verification.load();}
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
      let sent=false,usedProof=false;
      button.disabled=true;dirty();status.textContent="Отправляем…";
      try{
        if(fromAccount){
          const restricted=await discussion?.guard();
          if(restricted){status.textContent=restricted;return;}
          if(session!==teamSession()){status.textContent="Вход изменился. Текст комментария сохранён.";return;}
        }
        verification.consume();usedProof=true;
        const response=await request(url,{method:"POST",headers:{...(fromAccount?{...getHeaders,...authHeader(session)}:ownerHeaders(true,false)),"Content-Type":"application/json"},credentials:"omit",body:JSON.stringify({body:body.value.trim(),website:bot.value,verification:proof})});
        if(response.status===403&&(await response.clone().json().catch(()=>null))?.error==="network_blocked"){status.textContent="Отправка комментариев из этой сети временно заблокирована.";return;}
        if(response.status===401||response.status===403){profileToken=null;status.textContent="Сеанс закончился. Текст сохранён; войди ещё раз.";void loadProfile();return;}
        if(response.status===422){status.textContent="Ответ не подошёл или время истекло. Введи цифры с новой картинки.";return;}
        if(response.status===429){status.textContent="Слишком много сообщений. Попробуй через несколько минут.";return;}
        if(response.status===404){status.textContent="Публикация больше недоступна. Текст комментария сохранён.";return;}
        if(response.status===400||response.status===413){status.textContent="Проверь длину комментария: от 3 до 500 символов.";return;}
        if(response.status===503&&fromAccount){
          const restricted=await discussion?.guard();
          if(restricted){status.textContent=restricted;return;}
        }
        if(response.status!==201&&response.status!==202)throw new Error("Unavailable");
        sent=true;minePanel.hidden=!ownerKey()&&!teamSession();
        if(minePanel.open)void loadMine();
        form.reset();hideSuggestions();try{sessionStorage.removeItem(draftKey);}catch{}
        if(response.status===201){status.textContent="Комментарий опубликован.";await loadComments(true);}
        else{status.textContent="Комментарий сохранён, но пока не опубликован.";}
      }catch{status.textContent="Подтверждение не пришло. Текст сохранён в форме; можно нажать «Опубликовать» ещё раз.";}
      finally{button.disabled=false;dirty();flushLive();if(usedProof){if(composer.open&&!sent)void verification.load();else verification.reset();}}
    });
  }
  let resumed=false;
  function returnToComment(){
    const entry=entryFromLocation();if(resumed||!entry)return;
    const target=document.getElementById(entry);
    const form=target?.querySelector(".diary-comments-form");
    if(!form)return;
    resumed=true;if(new URLSearchParams(location.search).has("comment"))return;
    form.open=true;requestAnimationFrame(()=>target.scrollIntoView());
  }
  const mount=()=>{
    for(const el of waiting.keys())if(!el.isConnected){near?.unobserve(el);waiting.delete(el);}
    for(const el of livePanels.keys())if(!el.isConnected){liveViewport?.unobserve(el);livePanels.delete(el);}
    if(liveRunning&&!livePanels.size){liveRunning=false;live?.stop();commentsOnline=false;scheduleComments();}
    for(const root of roots)root.querySelectorAll("[data-diary-id]").forEach(add);returnToComment();
  };
  const watch=new MutationObserver(mount);for(const root of roots)watch.observe(root,{childList:true});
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
