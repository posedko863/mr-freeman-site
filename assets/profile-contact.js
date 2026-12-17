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
      mounts.get(host)?.stop?.();mounts.delete(host);host.replaceChildren();host.hidden=true;return;
    }
    if(mounts.get(host)?.token===token)return;
    mounts.get(host)?.stop?.();
    const marker={token};mounts.set(host,marker);
    const etaKey="freeman-mail-wait-v1:"+mode;
    const readEstimate=()=>{
      try{const t=Number(sessionStorage.getItem(etaKey));return t>0&&Math.abs(t-Date.now())<300000?t:0;}catch{return 0;}
    };
    const saveEstimate=t=>{try{if(t)sessionStorage.setItem(etaKey,String(t));else sessionStorage.removeItem(etaKey);}catch{}};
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
    const eta=node("p");eta.hidden=true;eta.setAttribute("role","timer");eta.setAttribute("aria-live","off");
    eta.style.fontVariantNumeric="tabular-nums";
    details.append(summary,note,status,form,mailState,send,eta,verifyForm,retry);host.replaceChildren(details);host.classList.add("panel");host.hidden=false;
    let saved=null,verified=false,canSend=false,pending=false,busy=false,ready=false,editing=false,queue=null,pollTimer=null,pollUntil=0,etaUntil=0,etaTick=null;
    const getters=[email,code,save,change,cancel,remove,retry,send,confirm];
    function controls(){
      for(const el of getters)el.disabled=busy;
      const same=email.value.trim()===saved;
      form.hidden=!ready;email.readOnly=verified&&!editing;
      badgeLine.hidden=!verified||editing;save.hidden=verified&&!editing;
      change.hidden=!verified||editing;cancel.hidden=!editing;remove.hidden=!saved||editing;
      const unconfirmed=ready&&Boolean(saved)&&!verified&&same;
      mailState.hidden=!unconfirmed||canSend;
      send.hidden=!unconfirmed||!canSend||queue==="queued";
      send.textContent=pending?"Отправить код повторно":"Получить код";
      verifyForm.hidden=!unconfirmed||!pending;
    }
    async function request(data){
      const headers={apikey:key,[mode==="owner"?"x-moderator-key":"x-team-token"]:token};
      if(data)headers["Content-Type"]="application/json";
      const c=new AbortController(),timer=setTimeout(()=>c.abort(),12000);
      try{
        const response=await (window.freemanServerFetch||fetch)(endpoint,{method:data?"POST":"GET",headers,body:data?JSON.stringify(data):undefined,cache:"no-store",credentials:"omit",signal:c.signal});
        const value=await response.json().catch(()=>({}));if(!response.ok)throw Object.assign(Error(value.error),{status:response.status});
        if(typeof value.verified!=="boolean"||(value.email!==null&&typeof value.email!=="string"))throw Error("invalid_result");
        return value;
      }finally{clearTimeout(timer);}
    }
    function showEstimate(){
      clearTimeout(etaTick);
      eta.hidden=!active()||!details.open||queue!=="queued"||email.value.trim()!==saved;
      if(eta.hidden)return;
      if(!etaUntil){eta.textContent="Ждём подтверждения отправки.";return;}
      const seconds=Math.max(0,Math.ceil((etaUntil-Date.now())/1000));
      const display=Math.floor(seconds/60)+":"+String(seconds%60).padStart(2,"0");
      eta.textContent=seconds>0?"До отправки примерно "+display+". Доставка письма может занять дольше.":"Отсчёт закончился. Ждём подтверждения отправки.";
      if(seconds>0)etaTick=setTimeout(showEstimate,Math.min(1000,Math.max(20,etaUntil-Date.now()-(seconds-1)*1000)));
    }
    function schedulePoll(){
      clearTimeout(pollTimer);
      if(!active()||!details.open||queue!=="queued"||Date.now()>pollUntil)return;
      pollTimer=setTimeout(()=>void run("poll"),6500);
    }
    async function run(operation){
      const polling=operation==="poll";
      if(busy||!active()){if(polling)schedulePoll();return;}
      if(polling&&(!details.open||editing||email.value.trim()!==saved))return;
      const data=operation&&!polling?{operation}:undefined;
      if(operation==="save")data.email=email.value;
      if(operation==="verify-code")data.code=code.value.trim();
      busy=true;retry.hidden=true;if(!polling)controls();if(!polling)status.textContent=operation==="send-code"?"Отправляю код…":operation==="verify-code"?"Проверяю код…":operation?"Сохраняю…":"Загружаю…";
      try{
        const next=await request(data);if(!active())return;
        const oldQueue=queue;
        if(polling&&(editing||email.value.trim()!==saved))return;
        queue=next.mail_queue==="queued"||next.mail_queue==="failed"?next.mail_queue:null;
        if(queue==="queued"){
          if(oldQueue!=="queued")pollUntil=Date.now()+250000;
          if(operation==="send-code"){etaUntil=Date.now()+60000;saveEstimate(etaUntil);}
          else if(oldQueue!=="queued")etaUntil=readEstimate();
        }else{etaUntil=0;saveEstimate(0);}
        saved=next.email;verified=next.verified;canSend=next.can_send===true;pending=next.code_pending===true;ready=true;editing=false;email.value=saved||"";code.value="";
        status.textContent=operation==="remove"?"Почта удалена.":verified?"":queue==="queued"?"Код в очереди.":queue==="failed"?"Письмо не удалось отправить. Запроси новый код.":pending?"Код отправлен. Проверь входящие и папку «Спам».":saved?"Адрес сохранён, но пока не подтверждён.":"Почта ещё не добавлена.";
      }catch(e){
        if(!active())return;
        if(e.status===401){ready=false;saved=null;email.value=code.value="";status.textContent="Чтобы управлять почтой, войди в аккаунт заново.";}
        else{
          if(e.message==="code_expired"){pending=false;code.value="";}
          if(e.message==="mail_not_configured")canSend=false;
          const messages={staff_email_required:"Для этой роли нужен подтверждённый адрес. Если его надо сменить, обратись к владельцу сайта.",invalid_email:"Проверь адрес: например, name@example.com.",invalid_code:"Код не подошёл. Проверь цифры или запроси новый код.",code_expired:"Код истёк или использованы все попытки. Запроси новый.",mail_rate:"Слишком много запросов. Подожди и попробуй позже.",mail_not_configured:"Отправка кодов пока не подключена.",mail_delivery:"Не удалось отправить письмо. Попробуй позже."};
          status.textContent=messages[e.message]||(operation?"Не удалось сохранить изменение. Попробуй ещё раз.":"Не удалось загрузить почту.");
          retry.hidden=Boolean(data);
        }
      }finally{busy=false;if(active()){controls();schedulePoll();}showEstimate();}
    }
    const checkOnReturn=()=>{if(active()&&!document.hidden&&details.open){showEstimate();if(queue==="queued")void run("poll");}};
    document.addEventListener("visibilitychange",checkOnReturn);
    window.addEventListener("pageshow",checkOnReturn);
    marker.stop=()=>{clearTimeout(etaTick);clearTimeout(pollTimer);document.removeEventListener("visibilitychange",checkOnReturn);window.removeEventListener("pageshow",checkOnReturn);};
    details.addEventListener("toggle",()=>{if(details.open&&(!ready||queue==="queued"||!canSend))void run();else schedulePoll();showEstimate();});
    email.addEventListener("input",()=>{controls();showEstimate();});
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
