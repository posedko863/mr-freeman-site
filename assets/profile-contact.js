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
    const details=node("details"),summary=node("summary","Почта профиля"),form=node("form");
    form.autocomplete="off";
    const note=node("p","Адрес виден только тебе в профиле. Почта не подтверждается и не используется для входа или восстановления пароля.");
    const status=node("p");status.setAttribute("role","status");
    const label=node("label","Адрес электронной почты"),email=node("input");
    email.type="email";email.autocomplete="email";email.inputMode="email";email.maxLength=254;email.required=true;email.spellcheck=false;
    label.append(email);
    const save=node("button","Сохранить почту"), remove=node("button","Удалить почту"),retry=node("button","Загрузить снова");
    save.type="submit";remove.type=retry.type="button";retry.hidden=true;
    save.className=remove.className=retry.className="secondary";
    form.append(label,save,remove);details.append(summary,note,status,form,retry);host.replaceChildren(details);host.classList.add("panel");host.hidden=false;form.hidden=true;
    let saved=null,busy=false,ready=false;
    function controls(){
      email.disabled=save.disabled=remove.disabled=retry.disabled=busy;
      form.hidden=!ready;remove.hidden=!saved;
    }
    async function request(data){
      const headers={apikey:key,[mode==="owner"?"x-moderator-key":"x-team-token"]:token};
      if(data)headers["Content-Type"]="application/json";
      const c=new AbortController(),timer=setTimeout(()=>c.abort(),9000);
      try{
        const response=await fetch(endpoint,{method:data?"POST":"GET",headers,body:data?JSON.stringify(data):undefined,cache:"no-store",credentials:"omit",signal:c.signal});
        const value=await response.json().catch(()=>({}));if(!response.ok)throw Object.assign(Error(value.error),{status:response.status});
        if(value.verified!==false||(value.email!==null&&typeof value.email!=="string"))throw Error("invalid_result");
        return value.email;
      }finally{clearTimeout(timer);}
    }
    async function run(operation){
      if(busy||!active())return;
      busy=true;retry.hidden=true;controls();status.textContent=operation?"Сохраняю…":"Загружаю…";
      try{
        const next=await request(operation==="save"?{operation,email:email.value}:operation?{operation}:undefined);
        if(!active())return;
        saved=next;ready=true;email.value=next||"";
        status.textContent=operation==="remove"?"Почта удалена.":saved?"Сохранено. Адрес не подтверждён.":"Почта ещё не добавлена.";
      }catch(e){
        if(!active())return;
        if(e.status===401){ready=false;saved=null;email.value="";status.textContent="Чтобы управлять почтой, войди в аккаунт заново.";}
        else if(e.status===422){status.textContent="Проверь адрес: например, name@example.com.";}
        else{status.textContent=operation?"Не удалось сохранить изменение. Попробуй ещё раз.":"Не удалось загрузить почту.";retry.hidden=Boolean(operation);}
      }finally{busy=false;if(active())controls();}
    }
    details.addEventListener("toggle",()=>{if(details.open&&!ready)void run();});
    form.onsubmit=event=>{event.preventDefault();if(ready)void run("save");};
    remove.onclick=()=>{if(ready)void run("remove");};retry.onclick=()=>void run();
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
