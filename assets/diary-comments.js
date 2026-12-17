(() => {
  if(location.origin!=="https://posedko863.github.io")return;
  const root=document.getElementById("diaryEntries");
  const config=document.getElementById("online-count");
  if(!root||!config?.dataset.publishableKey)return;
  const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/diary-comments";
  function element(tag,text){ const el=document.createElement(tag);if(text)el.textContent=text;return el; }
  async function request(url, options){
    if(typeof AbortController!=="function")return fetch(url,options);
    const control=new AbortController();
    const timer=setTimeout(()=>control.abort(),20000);
    try{return await fetch(url,{...options,signal:control.signal});}
    finally{clearTimeout(timer);}
  }
  function add(article){
    const entry=article.dataset.diaryId;
    if(!/^diary-[1-9][0-9]{0,7}$/.test(entry||"")||article.querySelector(".diary-comments"))return;
    const url=endpoint+"?entry="+encodeURIComponent(entry);
    const getHeaders={apikey:config.dataset.publishableKey};
    const panel=element("details");panel.className="diary-comments";
    const title=element("summary","Комментарии");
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
    form.append(nameLabel,textLabel,botLabel,help,button,status);
    panel.append(title,readStatus,list,form);article.append(panel);
    function dirty(){form.toggleAttribute("data-comment-draft",Boolean(name.value.trim()||body.value.trim()||button.disabled));}
    const draftKey="freeman-comment-draft:"+entry;
    try{const draft=JSON.parse(sessionStorage.getItem(draftKey)||"null");if(draft){name.value=String(draft.name||"").slice(0,32);body.value=String(draft.body||"").slice(0,500);dirty();}}catch{}
    form.addEventListener("input",()=>{dirty();try{if(name.value||body.value)sessionStorage.setItem(draftKey,JSON.stringify({name:name.value,body:body.value}));else sessionStorage.removeItem(draftKey);}catch{}});
    let viewing=false;
    async function loadComments(){
      if(!panel.open||viewing)return;
      viewing=true;readStatus.textContent="Загружаем комментарии…";
      try{
        const response=await request(url,{headers:getHeaders,credentials:"omit",cache:"no-store"});
        if(!response.ok)throw new Error("Unavailable");
        const data=await response.json();
        if(!Array.isArray(data.comments))throw new Error("Invalid data");
        list.replaceChildren(...data.comments.map(row=>{
          const li=element("li");
          li.append(element("strong",row.nickname),element("p",row.body));
          return li;
        }));
        readStatus.textContent=data.comments.length?"":"Пока нет комментариев. Можешь оставить первый.";
      }catch{readStatus.textContent="Не удалось загрузить. Закрой и открой комментарии ещё раз.";}
      finally{viewing=false;}
    }
    panel.addEventListener("toggle",loadComments);
    form.addEventListener("submit",async event=>{
      event.preventDefault();
      if(button.disabled)return;
      if(!name.value.trim()||body.value.trim().length<3){status.textContent="Укажи имя и напиши хотя бы три символа.";return;}
      button.disabled=true;dirty();status.textContent="Отправляем…";
      try{
        const response=await request(url,{method:"POST",headers:{...getHeaders,"Content-Type":"application/json"},credentials:"omit",body:JSON.stringify({nickname:name.value.trim(),body:body.value.trim(),website:bot.value})});
        if(response.status===429){status.textContent="Слишком много сообщений. Попробуй через несколько минут.";return;}
        if(response.status===400||response.status===413){status.textContent="Проверь имя и длину комментария: от 3 до 500 символов.";return;}
        if(response.status!==201&&response.status!==202)throw new Error("Unavailable");
        form.reset();try{sessionStorage.removeItem(draftKey);}catch{}
        if(response.status===201){status.textContent="Комментарий опубликован.";await loadComments();}
        else{status.textContent="Комментарий сохранён, но пока не опубликован.";}
      }catch{status.textContent="Подтверждение не пришло. Текст сохранён в форме; можно нажать «Опубликовать» ещё раз.";}
      finally{button.disabled=false;dirty();}
    });
  }
  const mount=()=>root.querySelectorAll("[data-diary-id]").forEach(add);
  new MutationObserver(mount).observe(root,{childList:true});
  mount();
})();