(() => {
  "use strict";
  if(location.origin!=="https://posedko863.github.io")return;
  const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-team?action=profile-contact";
  const key="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
  const node=(tag,text)=>{const item=document.createElement(tag);if(text)item.textContent=text;return item;};
  const mounts=new WeakMap();
  function render(host,mode,token){
    if(!host)return;
    if(!/^[a-f0-9]{64}$/.test(token||"")||!["owner","team"].includes(mode)){
      mounts.delete(host);host.replaceChildren();host.hidden=true;return;
    }
    if(mounts.get(host)?.token===token)return;
    const marker={token};mounts.set(host,marker);
    const active=()=>host.isConnected&&mounts.get(host)===marker;
    const details=node("details"),summary=node("summary","Почта профиля"),form=node("form"),verifyForm=node("form");
    form.autocomplete=verifyForm.autocomplete="off";
    const note=node("p","Сам адрес виден только тебе. Владелец и администраторы 4-го уровня видят только статус подтверждения. Почта не используется для входа или сброса пароля.");
    const status=node("p");status.setAttribute("role","status");
    const label=node("label","Адрес электронной почты"),email=node("input");
    email.type="email";email.autocomplete="email";email.inputMode="email";email.maxLength=254;email.required=true;email.spellcheck=false;
    label.append(email);
    const save=node("button","Сохранить почту"),change=node("button","Изменить почту"),cancel=node("button","Отмена"),remove=node("button","Удалить почту"),retry=node("button","Загрузить снова"),send=node("button","Получить код");
    const verifiedBadge=node("strong","✓ Почта подтверждена");
    const badgeLine=node("p");badgeLine.append(verifiedBadge);
    save.type="submit";change.type=cancel.type=remove.type=retry.type=send.type="button";retry.hidden=true;
    for(const button of [save,change,cancel,remove,retry,send])button.className="secondary";
    form.append(label,badgeLine,save,change,cancel,remove);
    const codeLabel=node("label","Шесть цифр из письма"),code=node("input"),confirm=node("button","Подтвердить почту");
    code.type="text";code.inputMode="numeric";code.autocomplete="one-time-code";code.required=true;code.maxLength=6;code.pattern="[0-9]{6}";
    confirm.type="submit";confirm.className="secondary";codeLabel.append(code);verifyForm.append(codeLabel,confirm);
    const mailState=node("p","Отправка кодов пока не подключена.");
    details.append(summary,note,status,form,mailState,send,verifyForm,retry);host.replaceChildren(details);host.classList.add("panel");host.hidden=false;
    let saved=null,verified=false,canSend=false,pending=false,busy=false,ready=false,editing=false;
    const getters=[email,code,save,change,cancel,remove,retry,send,confirm];
    function controls(){
      for(const el of getters)el.disabled=busy;
      const same=email.value.trim()===saved;
      form.hidden=!ready;email.readOnly=verified&&!editing;
      badgeLine.hidden=!verified||editing;save.hidden=verified&&!editing;
      change.hidden=!verified||editing;cancel.hidden=!editing;remove.hidden=!saved||editing;
      const unconfirmed=ready&&Boolean(saved)&&!verified&&same;
      mailState.hidden=!unconfirmed||canSend;
      send.hidden=!unconfirmed||!canSend;
      send.textContent=pending?"Отправить код повторно":"Получить код";
      verifyForm.hidden=!unconfirmed||!pending;
    }
    async function request(data){
      const headers={apikey:key,[mode==="owner"?"x-moderator-key":"x-team-token"]:token};
      if(data)headers["Content-Type"]="application/json";
      const c=new AbortController(),timer=setTimeout(()=>c.abort(),12000);
      try{
        const response=await fetch(endpoint,{method:data?"POST":"GET",headers,body:data?JSON.stringify(data):undefined,cache:"no-store",credentials:"omit",signal:c.signal});
        const value=await response.json().catch(()=>({}));if(!response.ok)throw Object.assign(Error(value.error),{status:response.status});
        if(typeof value.verified!=="boolean"||(value.email!==null&&typeof value.email!=="string"))throw Error("invalid_result");
        return value;
      }finally{clearTimeout(timer);}
    }
    async function run(operation){
      if(busy||!active())return;
      const data=operation?{operation}:undefined;
      if(operation==="save")data.email=email.value;
      if(operation==="verify-code")data.code=code.value.trim();
      busy=true;retry.hidden=true;controls();status.textContent=operation==="send-code"?"Отправляю код…":operation==="verify-code"?"Проверяю код…":operation?"Сохраняю…":"Загружаю…";
      try{
        const next=await request(data);if(!active())return;
        saved=next.email;verified=next.verified;canSend=next.can_send===true;pending=next.code_pending===true;ready=true;editing=false;email.value=saved||"";code.value="";
        status.textContent=operation==="remove"?"Почта удалена.":verified?"":operation==="send-code"&&pending?"Код отправлен. Проверь входящие и папку «Спам».":saved?"Адрес сохранён, но пока не подтверждён.":"Почта ещё не добавлена.";
      }catch(e){
        if(!active())return;
        if(e.status===401){ready=false;saved=null;email.value=code.value="";status.textContent="Чтобы управлять почтой, войди в аккаунт заново.";}
        else{
          if(e.message==="code_expired"){pending=false;code.value="";}
          if(e.message==="mail_not_configured")canSend=false;
          const messages={invalid_email:"Проверь адрес: например, name@example.com.",invalid_code:"Код не подошёл. Проверь цифры или запроси новый код.",code_expired:"Код истёк или использованы все попытки. Запроси новый.",mail_rate:"Слишком много запросов. Подожди и попробуй позже.",mail_not_configured:"Отправка кодов пока не подключена.",mail_delivery:"Не удалось отправить письмо. Попробуй позже."};
          status.textContent=messages[e.message]||(operation?"Не удалось сохранить изменение. Попробуй ещё раз.":"Не удалось загрузить почту.");
          retry.hidden=Boolean(operation);
        }
      }finally{busy=false;if(active())controls();}
    }
    details.addEventListener("toggle",()=>{if(details.open&&!ready)void run();});
    email.addEventListener("input",controls);
    form.onsubmit=event=>{event.preventDefault();if(ready)void run("save");};
    verifyForm.onsubmit=event=>{event.preventDefault();if(ready&&pending)void run("verify-code");};
    change.onclick=()=>{editing=true;controls();email.focus();};cancel.onclick=()=>{editing=false;email.value=saved||"";controls();};
    remove.onclick=()=>{if(ready)void run("remove");};send.onclick=()=>void run("send-code");retry.onclick=()=>void run();controls();
  }
  window.freemanProfileContact=render;
  const host=document.getElementById("owner-profile-contact"),tabs=document.getElementById("admin-tabs");
  if(host&&tabs){
    const sync=()=>{
      let token="";try{if(!tabs.hidden)token=sessionStorage.getItem("freeman-owner-admin-window-v1")||"";}catch{}
      render(host,"owner",token);
    };
    new MutationObserver(sync).observe(tabs,{attributes:true,attributeFilter:["hidden"]});
    sync();window.addEventListener("pageshow",sync);
  }
})();
