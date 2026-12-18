(async () => {
  "use strict";
  await window.FreemanSessionVault?.ready;
  if(location.origin!=="https://posedko863.github.io")return;
  const endpoint="https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-team?action=session-clock";
  const key="sb_publishable_6uE2blpkr_1FydiIWXIMxA_4LpdONyb";
  const teamKey="freeman-team-session-v1", ownerKey="freeman-owner-admin-window-v1", expiredKey="freeman-session-expired";
  const timerHost=document.getElementById("site-session-clock");
  const ownerTabs=document.getElementById("admin-tabs");
  const ownerHost=document.getElementById("owner-session-clock");
  let display=null,lastInteraction=performance.now();
  const read=(store,key)=>{try{const value=store.getItem(key)||"";return /^[a-f0-9]{64}$/.test(value)?value:"";}catch{return "";}};
  const currentMember=()=>read(sessionStorage,teamKey)||read(localStorage,teamKey);
  const currentOwner=()=>read(sessionStorage,ownerKey);
  const node=(tag,text)=>{const item=document.createElement(tag);if(text)item.textContent=text;return item;};
  const format=s=>{
    const n=Math.max(0,Math.ceil(s));
    return [Math.floor(n/3600),Math.floor(n%3600/60),n%60].map(x=>String(x).padStart(2,"0")).join(":");
  };
  try{
    if(sessionStorage.getItem(expiredKey)==="1"){
      sessionStorage.removeItem(expiredKey);
      const notice=node("p","Сеанс завершён автоматически. Войди снова, если хочешь продолжить.");
      notice.setAttribute("role","status");
      document.querySelector("main")?.prepend(notice);
    }
  }catch{}
  const liveToken=mode=>mode==="owner"?currentOwner():currentMember();
  function tick(){
    const s=display;if(!s?.host?.isConnected||!s.timing)return;
    const m=performance.now(),elapsed=(m-s.timing.received)/1000,working=!document.hidden&&m-lastInteraction<=300000;
    const idle=s.timing.idle-elapsed,active=s.timing.active-(working?Math.min(75,elapsed):0);
    const total="Автовыход без посещений: "+format(idle)+" · Активной работы осталось: "+format(active);
    if(s.host.textContent!==total)s.host.textContent=total;
    if((idle<=0||active<=0)&&!s.pending&&m-s.lastAttempt>=15000)void sync(s,working&&idle>0);
  }
  async function clear(s){
    try{
      if(s.mode==="owner"&&currentOwner()===s.token){
        sessionStorage.removeItem(ownerKey);sessionStorage.removeItem("freeman-owner-comment-session-v1");
      }else if(s.mode==="team"){
        for(const storage of [sessionStorage,localStorage])if(read(storage,teamKey)===s.token)storage.removeItem(teamKey);
      }
      sessionStorage.setItem(expiredKey,"1");
    }catch{}
    await window.FreemanSessionVault?.clear(s.mode,s.token);
    location.reload();
  }
  function retry(s){
    clearTimeout(s.retryTimer);
    const delay=[2000,5000,12000][s.retries++];
    if(delay)s.retryTimer=setTimeout(()=>{if(display===s&&!document.hidden)void sync(s,false);},delay);
  }
  async function sync(s,touch){
    if(!s||s.pending||display!==s||!s.host.isConnected||liveToken(s.mode)!==s.token)return;
    clearTimeout(s.retryTimer);s.pending=true;s.lastAttempt=performance.now();
    const headers={apikey:key,[s.mode==="owner"?"x-moderator-key":"x-team-token"]:s.token};
    if(touch)headers["Content-Type"]="application/json";
    const c=new AbortController(),timer=setTimeout(()=>c.abort(new DOMException("Timeout","TimeoutError")),18000);
    try{
      const r=await (window.freemanServerFetch||fetch)(endpoint,{method:touch?"POST":"GET",body:touch?"{}":undefined,headers,cache:"no-store",credentials:"omit",signal:c.signal});
      if(display!==s||liveToken(s.mode)!==s.token)return;
      if(r.status===401){clear(s);return;}
      if(!r.ok)throw Error();
      const data=await r.json();
      const idle=(new Date(data.expires_at)-new Date(data.server_now))/1000;
      if(!Number.isFinite(idle)||!Number.isInteger(data.active_seconds))throw Error();
      s.retries=0;s.timing={idle,active:86400-data.active_seconds,received:performance.now()};tick();
    }catch{if(display===s){
      if(!s.timing)s.host.textContent="Нет связи с сервером. Таймер обновится после подключения.";
      retry(s);
    }}
    finally{clearTimeout(timer);s.pending=false;}
  }
  window.freemanSessionClock=(host,mode,token)=>{
    if(!host)return;
    if(!/^[a-f0-9]{64}$/.test(token||"")||!["owner","team"].includes(mode)){
      if(display?.host===host){clearTimeout(display.retryTimer);display=null;}
      host.replaceChildren();host.hidden=true;return;
    }
    if(display?.host===host&&display.token===token)return;
    if(display)clearTimeout(display.retryTimer);
    const s={host,mode,token,timing:null,lastAttempt:-Infinity,pending:false,retryTimer:0,retries:0};
    display=s;host.hidden=false;host.textContent="Загружаю таймер сеанса…";
    void sync(s,!document.hidden);
  };
  if(ownerHost&&ownerTabs){
    const owner=()=>window.freemanSessionClock(ownerHost,"owner",ownerTabs.hidden?"":currentOwner());
    new MutationObserver(owner).observe(ownerTabs,{attributes:true,attributeFilter:["hidden"]});owner();
  }
  if(timerHost){
    const home=()=>{
      const owner=currentOwner(),team=currentMember();
      window.freemanSessionClock(timerHost,owner?"owner":"team",owner||team);
    };
    home();window.addEventListener("storage",home);window.addEventListener("freeman-session-invalidated",home);
  }
  function visit(){
    if(document.hidden)return;
    lastInteraction=performance.now();if(display)void sync(display,true);
  }
  function reconnect(){
    if(display&&!document.hidden){display.retries=0;void sync(display,false);}
  }
  window.addEventListener("online",reconnect);
  window.addEventListener("freeman-server-restored",reconnect);
  document.addEventListener("visibilitychange",visit);
  window.addEventListener("pageshow",e=>{if(e.persisted)visit();});
  const active=()=>{lastInteraction=performance.now();};
  for(const event of ["pointerdown","keydown","touchstart","scroll"])document.addEventListener(event,active,{passive:true});
  setInterval(tick,1000);
  setInterval(()=>{
    if(display&&!document.hidden)void sync(display,performance.now()-lastInteraction<=300000);
  },60000);
})();
