(() => {
  "use strict";
  if(location.origin!=="https://posedko863.github.io")return;
  const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/diary-comments?action=";
  const apiKey="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
  const script=new URL(document.currentScript.src), base=new URL("../",script);
  let pending;
  const registrationUrl=new URL("push-worker.js",base);
  const storageKey="freeman-background-push-test-v1";
  async function ownRegistration(){
    const reg=await navigator.serviceWorker.register(registrationUrl,{scope:base.pathname,updateViaCache:"none"});
    if(reg.scope!==base.href)throw Error("worker_scope");
    if(!reg.active||reg.active.scriptURL!==registrationUrl.href||reg.active.state!=="activated"){
      await new Promise((resolve,reject)=>{
        let tries=0;
        const id=setInterval(()=>{
          if(reg.active?.scriptURL===registrationUrl.href&&reg.active.state==="activated"){clearInterval(id);resolve();}
          else if(++tries>=32){clearInterval(id);reject(Error("worker"));}
        },200);
      });
    }
    return reg;
  }
  const node=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};
  const supported=()=>"serviceWorker" in navigator&&"PushManager" in window&&"Notification" in window;
  async function api(action,mode,token,data,timeout=8500){
    const headers={apikey:apiKey};
    if(token)headers[mode==="owner"?"x-moderator-key":"x-team-token"]=token;
    if(data)headers["Content-Type"]="application/json";
    const abort=new AbortController(),timer=setTimeout(()=>abort.abort(),timeout);
    try{
      const response=await (window.freemanServerFetch||fetch)(endpoint+action,{method:data?"POST":"GET",headers,body:data?JSON.stringify(data):undefined,cache:"no-store",credentials:"omit",signal:abort.signal});
      const result=await response.json();if(!response.ok){const e=new Error(result.error);e.status=response.status;throw e;}return result;
    }finally{clearTimeout(timer);}
  }
  async function prepare(){
    if(!pending){
      pending=Promise.all([
        ownRegistration(),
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
    const diagnose=node("details"),diagnoseTitle=node("summary","Если уведомления не приходят");
    const local=node("button","Показать локальное уведомление"),reconnect=node("button","Переподключить push на этом устройстве"),diagStatus=node("p");
    const background=node("button","Проверить в фоне"),backgroundStatus=node("p");
    background.type="button";background.hidden=true;backgroundStatus.setAttribute("role","status");
    local.type=reconnect.type="button";reconnect.hidden=true;diagStatus.setAttribute("role","status");
    diagnose.append(diagnoseTitle,node("p","Локальная проверка показывает уведомление только в этом браузере, без отправки через сервер."),local,reconnect,diagStatus,background,backgroundStatus);
    host.append(diagnose);
    let setup=null,subscription=null,enabled=false,busy=false,managed=false,policy=true;
    let bgTimer,runningTest=null;
    try{
      const saved=JSON.parse(localStorage.getItem(storageKey)||"null");
      if(saved&&/^[0-9a-f-]{36}$/.test(saved.id)&&typeof saved.at==="number"&&Date.now()-saved.at<600000)runningTest=saved;
    }catch{}
    async function checkBackground(){
      if(!isCurrent()||!runningTest)return;
      clearTimeout(bgTimer);
      const run=runningTest;
      let result;
      try{
        const cache=await caches.open("freeman-push-diagnostic-v1");
        result=await (await cache.match(new URL("__push_diagnostic__",base)))?.json();
      }catch{}
      if(!isCurrent()||runningTest!==run)return;
      if(result?.test_id===run.id){
        backgroundStatus.textContent=result.result==="created"?"Телефон получил push, и браузер создал уведомление. Если его нет в шторке, проверь уведомления приложения браузера в Android.":result.result==="blocked"?"Телефон получил push, но браузер не смог показать уведомление. Проверь разрешения браузера и сайта.":"Телефон получил push после истечения срока теста.";
        const received=Number.isFinite(result.received_at)?result.received_at:result.at;
        if(Number.isFinite(received)&&received>=run.at)backgroundStatus.textContent+=" От подтверждения запуска до получения: "+((received-run.at)/1000).toFixed(1)+" с (включая запланированную задержку).";
        if(result.visible===false)backgroundStatus.textContent+=" В момент получения ни одна вкладка сайта не была видима.";
        else if(result.visible===true)backgroundStatus.textContent+=" В момент получения сайт был видим.";
        if(result.result==="created"&&Number.isFinite(result.at)&&Number.isFinite(result.received_at)&&result.at>=result.received_at)backgroundStatus.textContent+=" Обработка уведомления браузером: "+((result.at-result.received_at)/1000).toFixed(2)+" с.";
        backgroundStatus.textContent+=" Состояние блокировки экрана браузер не определяет.";
        return;
      }
      const seconds=Math.ceil((run.at+12000-Date.now())/1000);
      if(seconds>0)backgroundStatus.textContent= "Сверни сайт или заблокируй экран сейчас. Тест отправится через "+seconds+" с.";
      else if(Date.now()-run.at<320000)backgroundStatus.textContent="Ждём, пока браузер получит push. Проверь шторку. Доставка может занять до 5 минут.";
      else {backgroundStatus.textContent="За 5 минут браузер не подтвердил получение фонового push.";return;}
      if(!document.hidden)bgTimer=setTimeout(checkBackground,1300);
    }
    function visibilityCheck(){
      if(!isCurrent()){clearTimeout(bgTimer);document.removeEventListener("visibilitychange",visibilityCheck);return;}
      if(document.hidden)clearTimeout(bgTimer);else void checkBackground();
    }
    document.addEventListener("visibilitychange",visibilityCheck);
    const draw=()=>{
      if(!isCurrent())return;
      toggle.hidden=managed&&(!policy||enabled);
      toggle.textContent=enabled?"Выключить push":"Включить push";
      toggle.disabled=busy;
      test.hidden=!enabled;test.disabled=busy;
      background.hidden=!enabled;background.disabled=busy;
      local.disabled=busy;
      reconnect.hidden=mode!=="owner"||Notification.permission!=="granted"||!policy;
      reconnect.disabled=busy;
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
        if(isCurrent())status.textContent=managed&&!policy?"Владелец отключил уведомления администрации.":enabled?"Push включены до окончания текущего сеанса.":Notification.permission==="denied"?"Браузер блокирует уведомления для сайта. Измени разрешение сайта в браузере.":"";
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
    local.onclick=async()=>{
      if(busy||!isCurrent())return;
      busy=true;draw();diagStatus.textContent="";
      try{
        if(Notification.permission!=="granted"){diagStatus.textContent="Браузер не разрешает уведомления для сайта. Проверь разрешения сайта.";return;}
        const reg=await navigator.serviceWorker.getRegistration(base.href);
        if(!reg?.active){diagStatus.textContent="Фоновая служба сайта ещё не готова. Обнови страницу и попробуй ещё раз.";return;}
        if(!isCurrent())return;
        await reg.showNotification("Жизнь от Mr. Freeman",{
          body:"Локальный тест: уведомление создано на этом телефоне.",
          icon:new URL("assets/push-icon-192.png",base).href,tag:"freeman-local-diagnostic",
          data:{target:base.href}
        });
        if(isCurrent())diagStatus.textContent="Браузер создал уведомление. Проверь шторку: «Локальный тест» мог появиться без звука.";
      }catch{if(isCurrent())diagStatus.textContent="Браузер не смог показать уведомление. Проверь уведомления приложения Chrome в настройках телефона.";}
      finally{busy=false;draw();}
    };
    reconnect.onclick=async()=>{
      if(busy||!isCurrent()||mode!=="owner"||!policy||Notification.permission!=="granted")return;
      if(!window.confirm("Переподключить push только в этом браузере? Аккаунт и другие устройства не изменятся."))return;
      busy=true;draw();diagStatus.textContent="Переподключаем…";
      try{
        setup=setup||await prepare();if(!isCurrent())return;
        const old=await setup.reg.pushManager.getSubscription();
        if(old){
          if(!await old.unsubscribe())throw Error("could_not_unsubscribe");
          enabled=false;subscription=null;
          await api("push-disable",mode,token,{endpoint:old.endpoint}).catch(()=>{});
        }
        if(!isCurrent())return;
        subscription=await setup.reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:setup.key});
        if(!isCurrent())return;
        await api("push-enable",mode,token,subscription.toJSON());
        enabled=true;if(isCurrent())diagStatus.textContent="Подписка обновлена. Теперь можно нажать «Проверить push».";
      }catch(e){if(isCurrent())diagStatus.textContent=e?.message==="owner_policy"?"Владелец отключил уведомления администрации.":"Переподключить не удалось. Обнови страницу и попробуй ещё раз.";}
      finally{busy=false;draw();}
    };
    background.onclick=async()=>{
      if(busy||!enabled||!subscription||!isCurrent())return;
      busy=true;draw();backgroundStatus.textContent="Готовим фоновую проверку…";
      try{
        const result=await api("push-background-test",mode,token,{endpoint:subscription.endpoint});
        if(!isCurrent())return;
        if(!result.queued||!/^[0-9a-f-]{36}$/.test(result.test_id))throw Error("test");
        runningTest={id:result.test_id,at:Date.now()};
        try{localStorage.setItem(storageKey,JSON.stringify(runningTest));}catch{}
        await checkBackground();
      }catch(e){if(isCurrent())backgroundStatus.textContent=message(e);}
      finally{busy=false;draw();}
    };
    test.onclick=async()=>{
      if(busy||!enabled||!subscription||!isCurrent())return;
      busy=true;draw();
      try{
        await api("push-test",mode,token,{endpoint:subscription.endpoint});
        if(isCurrent())status.textContent="Сервис принял тест. Проверь шторку уведомлений.";
      }catch(e){if(isCurrent())status.textContent=e?.message==="delivery"?"Служба push не приняла уведомление. Попробуй выключить и снова включить push.":message(e);}
      finally{busy=false;draw();}
    };
    window.addEventListener("pageshow",()=>{if(isCurrent()){void sync();void checkBackground();}});
    window.addEventListener("focus",()=>{if(isCurrent()){void sync();void checkBackground();}});
    window.addEventListener("freeman-server-restored",()=>{if(isCurrent()){void sync();void checkBackground();}});
    void sync();void checkBackground();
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
    const description=node("p","Уведомления об @упоминаниях из комментариев и общего чата могут приходить при закрытой вкладке. При выходе из аккаунта или окончании сеанса новые push отключатся.");
    const permissionHint=node("p","Разреши уведомления для этого сайта в настройках браузера. На телефоне отдельно разреши уведомления приложению браузера. На Android в Chrome: значок слева от адреса → Разрешения → Уведомления → Разрешить.");
    body.className="mention-push-controls";
    details.append(summary,description,permissionHint,body);host.replaceChildren(details);host.classList.add("panel");host.hidden=false;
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

