(() => {
  "use strict";
  if(location.origin!=="https://posedko863.github.io")return;
  const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/diary-comments?action=";
  const apiKey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
  const script=new URL(document.currentScript.src), base=new URL("../",script);
  let pending;
  const node=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
  const supported=()=>"serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window;
  async function api(action,mode,token,data,timeout=8500){
    const headers={apikey:apiKey};
    if(token)headers[mode==="owner"?"x-moderator-key":"x-team-token"]=token;
    if(data)headers["Content-Type"]="application/json";
    const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),timeout);
    try{
      const response=await fetch(endpoint+action,{method:data?"POST":"GET",headers,body:data?JSON.stringify(data):undefined,cache:"no-store",credentials:"omit",signal:abort.signal});
      const result=await response.json();if(!response.ok){const e=new Error(result.error);e.status=response.status;throw e;}return result;
    }finally{clearTimeout(timer);}
  }
  async function prepare(){
    if(!pending){
      pending=Promise.all([
        navigator.serviceWorker.register(new URL("push-worker.js",base),{scope:base.pathname,updateViaCache:"none"}).then(()=>Promise.race([navigator.serviceWorker.ready,new Promise((_,reject)=>setTimeout(()=>reject(Error("worker")),6500))])),
        api("push-key")
      ]).then(([reg,{publicKey}])=>{
        if(!/^B[A-Za-z0-9_-]{86}$/.test(publicKey||""))throw Error("key");
        const key=Uint8Array.from(atob(publicKey.replace(/-/g,"+").replace(/_/g,"/")+"="),x=>x.charCodeAt(0));
        return {reg,key};
      }).catch(e=>{pending=null;throw e;});
    }
    return pending;
  }
  window.freemanPushLogout=async(mode,token)=>{
    if(!supported()||!token)return;
    try{
      const reg=await navigator.serviceWorker.getRegistration(base.href),sub=await reg?.pushManager.getSubscription();
      if(!sub)return;
      const result=await api("push-disable",mode,token,{endpoint:sub.endpoint},1800);
      if(result.removed)await sub.unsubscribe().catch(()=>{});
    }catch{}
  };
  window.freemanEnsureStaffPush=async(mode,token,ask=false,isCurrent=()=>true)=>{
    if(!supported())return "unsupported";
    const permission=Notification.permission==="granted"?"granted":ask?await Notification.requestPermission():Notification.permission;
    if(permission!=="granted"||!isCurrent())return permission;
    const setup=await prepare();if(!isCurrent())return "changed";
    let sub=await setup.reg.pushManager.getSubscription();
    if(!sub)sub=await setup.reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:setup.key});
    if(!isCurrent())return "changed";
    const current=await api("push-status",mode,token,{endpoint:sub.endpoint});
    if(!current.enabled)await api("push-enable",mode,token,sub.toJSON());
    return "enabled";
  };
  window.freemanPushControls=(host,mode,token,isCurrent)=>{
    if(!host||host.dataset.mounted)return;
    host.dataset.mounted="1";
    const status=node("p"),toggle=node("button","Включить push"),test=node("button","Проверить push");
    status.setAttribute("role","status");toggle.type=test.type="button";test.hidden=true;
    host.append(toggle,test,status);
    if(!supported()){
      toggle.hidden=true;
      status.textContent=/iPhone|iPad|iPod/.test(navigator.userAgent)?"На iPhone добавь сайт на экран «Домой» через Safari и открой его оттуда.":"Открой сайт напрямую в браузере, например Chrome. Встроенный браузер может не поддерживать push.";
      return;
    }
    let setup=null,subscription=null,enabled=false,busy=false,managed=false,policy=true;
    const draw=()=>{
      if(!isCurrent())return;
      toggle.hidden=managed&&(!policy||enabled);
      toggle.textContent=enabled?"Выключить push":"Включить push";
      toggle.disabled=busy;
      test.hidden=!enabled;test.disabled=busy;
    };
    const message=e=>e?.message==="owner_policy"?"Этой настройкой управляет владелец.":e?.status===401?"Сеанс закончился. Войди снова.":e?.status===429?"Повтори проверку через минуту.":e?.message==="provider"?"Этот браузер пока не поддерживается. Открой сайт в Chrome, Firefox или Safari.":"Не удалось настроить push. Попробуй ещё раз.";
    async function sync(){
      if(busy)return;
      busy=true;draw();
      try{
        setup=await prepare(); if(!isCurrent())return;
        subscription=await setup.reg.pushManager.getSubscription();
        const data=subscription&&Notification.permission==="granted"?await api("push-status",mode,token,{endpoint:subscription.endpoint}):null;
        enabled=data?.enabled===true;managed=data?.managed===true;policy=data?.policy_enabled!==false;
        if(isCurrent())status.textContent=managed&&!policy?"Владелец отключил уведомления администрации.":enabled?"Push включены до окончания текущего сеанса.":"";
      }catch(e){if(isCurrent())status.textContent=message(e);}
      finally{busy=false;draw();}
    }
    toggle.onclick=async()=>{
      if(busy||!isCurrent())return;
      busy=true;draw();
      try{
        if(enabled&&subscription&&!managed){
          await api("push-disable",mode,token,{endpoint:subscription.endpoint});
          await subscription.unsubscribe().catch(()=>{});
          enabled=false;subscription=null;
          if(isCurrent())status.textContent="Push выключены на этом устройстве.";
        }else{
          // Ask directly on click, before awaiting service worker or network.
          const permission=Notification.permission==="granted"?"granted":await Notification.requestPermission();
          if(!isCurrent())return;
          if(permission!=="granted"){status.textContent=permission==="denied"?"Браузер блокирует уведомления. Разреши их в настройках сайта.":"Разрешение на уведомления не выдано.";return;}
          setup=setup||await prepare();
          subscription=subscription||await setup.reg.pushManager.getSubscription();
          if(!subscription){
            subscription=await setup.reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:setup.key});
          }
          if(!isCurrent())return;
          await api("push-enable",mode,token,subscription.toJSON());
          enabled=true;if(isCurrent())status.textContent="Push включены до окончания текущего сеанса.";
        }
      }catch(e){if(isCurrent())status.textContent=message(e);}
      finally{busy=false;draw();}
    };
    test.onclick=async()=>{
      if(busy||!enabled||!subscription||!isCurrent())return;
      busy=true;draw();
      try{
        await api("push-test",mode,token,{endpoint:subscription.endpoint});
        if(isCurrent())status.textContent="Проверочное уведомление отправлено.";
      }catch(e){if(isCurrent())status.textContent=e?.message==="delivery"?"Служба push не приняла уведомление. Попробуй выключить и снова включить push.":message(e);}
      finally{busy=false;draw();}
    };
    void sync();
  };
  const panels=new WeakMap();
  window.freemanPushProfile=(host,mode,token)=>{
    if(!host)return;
    if(!/^[a-f0-9]{64}$/.test(token||"")||!["owner","team"].includes(mode)){
      panels.delete(host);host.replaceChildren();host.hidden=true;return;
    }
    if(panels.get(host)?.token===token)return;
    const state={token};panels.set(host,state);
    const current=()=>panels.get(host)===state&&host.isConnected;
    host.id="profile-push";
    const details=node("details"),summary=node("summary","Push-уведомления"),body=node("div");
    const description=node("p","Уведомления об @упоминаниях приходят, даже если сайт закрыт. При выходе из аккаунта или окончании сеанса новые push отключатся.");
    body.className="mention-push-controls";
    details.append(summary,description,body);host.replaceChildren(details);host.classList.add("panel");host.hidden=false;
    const open=()=>{if(location.hash==="#profile-push"){details.open=true;requestAnimationFrame(()=>{if(current())host.scrollIntoView({block:"start"});});}};
    details.addEventListener("toggle",()=>{if(details.open)window.freemanPushControls(body,mode,token,current);});
    window.addEventListener("hashchange",open,{once:true});open();
  };
  const ownerHost=document.getElementById("profile-push"),ownerTabs=document.getElementById("admin-tabs");
  if(ownerHost&&ownerTabs){
    const sync=()=>{
      let token="";try{if(!ownerTabs.hidden)token=sessionStorage.getItem("freeman-owner-admin-window-v1")||"";}catch{}
      window.freemanPushProfile(ownerHost,"owner",token);
    };
    new MutationObserver(sync).observe(ownerTabs,{attributes:true,attributeFilter:["hidden"]});sync();window.addEventListener("pageshow",sync);
  }
})();
