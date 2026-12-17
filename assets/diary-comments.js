(() => {
  if(location.origin!=="https://posedko863.github.io")return;
  const root=document.getElementById("diaryEntries");
  const config=document.getElementById("online-count");
  if(!root||!config?.dataset.publishableKey)return;
  const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/diary-comments";
  function element(tag,text){ const el=document.createElement(tag);if(text)el.textContent=text;return el; }
  function add(article){
    const entry=article.dataset.diaryId;
    if(!/^diary-[1-9][0-9]{0,7}$/.test(entry||"")||article.querySelector(".diary-comments"))return;
    const url=endpoint+"?entry="+encodeURIComponent(entry);
    const getHeaders={apikey:config.dataset.publishableKey};
    const panel=element("details");panel.className="diary-comments";
    const title=element("summary","Комментарии");
    const readStatus=element("p");readStatus.setAttribute("role","status");
    const list=element("ul");list.className="diary-comments-list";
    const form=element("form");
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
    form.addEventListener("input",dirty);
    let viewing=false;
    async function loadComments(){
      if(!panel.open||viewing)return;
      viewing=true;readStatus.textContent="Загружаем комментарии…";
      try{
        const response=await fetch(url,{headers:getHeaders,credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(9000)});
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
        const response=await fetch(url,{method:"POST",headers:{...getHeaders,"Content-Type":"application/json"},credentials:"omit",signal:AbortSignal.timeout(9000),body:JSON.stringify({nickname:name.value,body:body.value,website:bot.value})});
        if(response.status===429){status.textContent="Слишком много сообщений. Попробуй через несколько минут.";return;}
        if(response.status!==201&&response.status!==202)throw new Error("Unavailable");
        form.reset();
        if(response.status===201){status.textContent="Комментарий опубликован.";await loadComments();}
        else{status.textContent="Комментарий сохранён, но пока не опубликован.";}
      }catch{status.textContent="Отправить не удалось. Текст остался в форме, попробуй ещё раз.";}
      finally{button.disabled=false;dirty();}
    });
  }
  const mount=()=>root.querySelectorAll("[data-diary-id]").forEach(add);
  new MutationObserver(mount).observe(root,{childList:true});
  mount();
})();