(async () => {
  "use strict";
  const links = [...document.querySelectorAll("[data-account-link]")];
  if (!links.length || location.origin !== "https://posedko863.github.io") return;
  const teamKey = "freeman-team-session-v1";
  const ownerKey = "freeman-owner-admin-window-v1";
  const exit = document.getElementById("site-account-exit");
  const status = document.getElementById("site-account-status");
  const teamEndpoint = "https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-team";
  const noticeKey = "freeman-logout-notice-v1";
  const ownerEndpoint = "https://verbdiztsyltevzshobd.supabase.co/functions/v1/diary-moderation";
  const badge = document.getElementById("site-account-signed");
  const inbox=document.getElementById("home-mention-notifications");
  let leaving = false;
  const key = document.getElementById("online-count")?.dataset.publishableKey;
  const path = new URL(document.currentScript.src);
  const version = path.searchParams.get("v");
  await window.FreemanSessionVault?.ready;
  let generation = 0, pending = null, checked = null, ownerCanModerate = false, retryTimer=0, retryCount=0;
  window.freemanCanModerateComments = () =>
    Boolean(!leaving && checked?.mode === "owner" && same(checked,candidate()));
  const read = (storage, key) => {
    try {
      const val = window[storage].getItem(key) || "";
      return /^[0-9a-f]{64}$/.test(val) ? val : "";
    } catch { return ""; }
  };
  const teamToken = () => read("sessionStorage", teamKey) || read("localStorage", teamKey);
  function say(message) {
    if (!status) return;
    status.textContent = message;
    status.hidden = !message;
  }
  function clearTeam(token) {
    const result=window.FreemanSessionVault?.clear("team",token);
    for (const storage of ["sessionStorage","localStorage"]) {
      try { if (read(storage,teamKey) === token) window[storage].removeItem(teamKey); } catch {}
    }
    return result;
  }
  function greeting(account,owner){
    if(owner)return {name:"Mr. Freeman",tone:"owner"};
    const elevated=["moderation","draft_moderation","publish_moderation","senior"].includes(account?.role)||(account?.role==="custom"&&Array.isArray(account.permissions)&&account.permissions.some(p=>["publish","hide","show","delete_comment"].includes(p)));
    const raw=elevated&&account?.admin_name||account?.name||"";
    const name=typeof raw==="string"?Array.from(raw.trim().replace(/[\p{Cc}\p{Cf}]/gu,"")).slice(0,48).join(""):"";
    const tone=elevated?(["red","pink","orange","gold","green","purple"].includes(account?.admin_color)?account.admin_color:"red"):"member";
    return {name,tone};
  }
  function draw(mode, confirmed=false, allowed=false, intro=null) {
    const active=confirmed?candidate():null;
    window.freemanMentionInbox?.(inbox,active?.mode,active?.token);
    const nextOwnerCanModerate = confirmed && mode === "owner";
    if(nextOwnerCanModerate !== ownerCanModerate){
      ownerCanModerate = nextOwnerCanModerate;
      window.dispatchEvent(new Event("freeman-comment-access-changed"));
    }
    if (exit) exit.hidden = !mode;
    if (badge) {
      badge.hidden = !confirmed;
      if(confirmed){
        const label=intro?.name?"Привет, "+intro.name+"!":"Привет!";
        if(badge.textContent!==label)badge.textContent=label;
        badge.dataset.nameTone=intro?.tone||"member";
      }else{badge.textContent="";delete badge.dataset.nameTone;}
    }
    const brand=document.querySelector("a.brand-admin");
    if(brand){
      const canOpen=confirmed&&(mode==="owner"||(mode==="team"&&allowed));
      if(canOpen){
        const panel=new URL("admin.html",location.href);
        panel.searchParams.set("mode",mode==="team"?"helper":"owner");
        if(/^\d+$/.test(version||""))panel.searchParams.set("v",version);
        brand.href=panel.href;
        brand.setAttribute("aria-label","MR. FREEMAN: админ-панель");
      }else{
        brand.removeAttribute("href");brand.removeAttribute("aria-label");
      }
    }
    for (const a of links) {
      const url = new URL(mode === "owner" ? "admin.html" : "team.html", location.href);
      if(mode==="owner")url.searchParams.set("mode","owner");
      if (/^\d+$/.test(version || "")) url.searchParams.set("v", version);
      a.href = url.href;
      a.textContent = mode ? "Мой аккаунт" : (a.dataset.accountGuest || "Вход и регистрация");
    }
  }
  function candidate() {
    const owner=read("sessionStorage",ownerKey);
    if(owner)return {mode:"owner",token:owner};
    const team=teamToken();
    return team?{mode:"team",token:team}:null;
  }
  const same=(a,b)=>Boolean(a&&b&&a.token===b.token&&a.mode===b.mode);
  function reconnect(){
    clearTimeout(retryTimer);retryCount=0;
    if(!document.hidden)refresh(true);
  }
  function scheduleRetry(active){
    clearTimeout(retryTimer);
    const delay=[2000,5000,12000][retryCount++];
    if(delay)retryTimer=setTimeout(()=>{if(!document.hidden&&same(active,candidate()))refresh(true);},delay);
  }
  function refresh(force=false) {
    if(leaving)return;
    const active=candidate();
    if(!active){
      clearTimeout(retryTimer);retryCount=0;generation++;pending=checked=null;draw("");return;
    }
    if(same(pending,active))return;
    if(!force&&same(checked,active)&&Date.now()<checked.until){draw(active.mode,true,checked.allowed,checked.intro);return;}
    clearTimeout(retryTimer);const checkedBefore=checked,id=++generation;pending=active;
    if(!same(checkedBefore,active)){draw(active.mode);say("Проверяю вход…");}
    const owner=active.mode==="owner",endpoint=owner?ownerEndpoint+"?action=session-status":teamEndpoint+"?action=me";
    void (window.freemanServerFetch||fetch)(endpoint,{
      headers:{apikey:key,[owner?"x-moderator-key":"x-team-token"]:active.token},
      credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(10000)
    }).then(async r=>{
      if(id!==generation||leaving||!same(active,candidate()))return;
      if(r.status===401){
        if(owner){
          try{
            if(read("sessionStorage",ownerKey)===active.token){
              void window.FreemanSessionVault?.clear("owner",active.token);
              sessionStorage.removeItem(ownerKey);
              sessionStorage.removeItem("freeman-owner-comment-session-v1");
            }
          }catch{}
        }else clearTeam(active.token);
        refresh(true);
        if(!candidate())say("Сеанс закончился. Войди снова.");
        return;
      }
      if(!r.ok)throw Error("Session check failed");
      const data=await r.json();
      if(id!==generation||leaving||!same(active,candidate()))return;
      if(owner?data.authenticated!==true:!data.account)throw Error("Invalid session status");
      const caps=["draft","publish","hide","show","delete_comment"];
      const allowed=!owner&&Array.isArray(data.account.permissions)&&data.account.permissions.some(p=>caps.includes(p));
      if(owner&&window.FreemanSessionVault?.ownerRemember())void window.FreemanSessionVault.remember("owner",active.token);
      const intro=greeting(data.account,owner);
      checked={...active,allowed,intro,until:Date.now()+45000};
      retryCount=0;draw(active.mode,true,allowed,intro);say("");
    }).catch(()=>{
      if(id===generation&&!leaving&&same(active,candidate())){checked=null;draw(active.mode);say("Не удалось связаться с сервером. Вход не сброшен. Проверяю снова…");scheduleRetry(active);}
    }).finally(()=>{if(id===generation)pending=null;});
  }
  async function logout() {
    if (!exit || leaving) return;
    const owner = read("sessionStorage", ownerKey), token = teamToken();
    if (!owner && !token) { refresh(); return; }
    leaving = true;exit.disabled = true;say("Завершаю сеанс…");
    try {
      if (owner) {
        const nonce=crypto.randomUUID(), url=new URL("admin.html",location.href);
        sessionStorage.setItem("freeman-owner-logout-intent-v1",JSON.stringify({nonce,at:Date.now(),hash:location.hash}));
        if (/^\d+$/.test(version || "")) url.searchParams.set("v", version);
        url.searchParams.set("logout",nonce);
        location.assign(url.href);
        return;
      }
      if (!key) throw Error("Missing configuration");
      await window.freemanPushLogout?.("team",token);
      const r=await (window.freemanServerFetch||fetch)(teamEndpoint+"?action=logout",{
        method:"POST",headers:{apikey:key,"x-team-token":token,"Content-Type":"application/json"},body:"{}",
        credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(10000)
      });
      if (r.status!==401 && (!r.ok || (await r.json()).ok!==true)) throw Error("Logout was not confirmed");
      await clearTeam(token);
      try { sessionStorage.setItem(noticeKey,"1"); } catch {}
      location.reload();
    } catch {
      leaving=false;exit.disabled=false;
      say("Не удалось выйти. Проверь подключение и попробуй ещё раз.");
    }
  }
  if (exit) exit.addEventListener("click",logout);
  refresh();
  window.addEventListener("freeman-session-invalidated",()=>refresh(true));
  try {
    if (sessionStorage.getItem(noticeKey)==="1") {
      sessionStorage.removeItem(noticeKey);
      say("Вы вышли из аккаунта.");
    }
  } catch {}
  window.addEventListener("pageshow", event=>{if(event.persisted&&exit){leaving=false;exit.disabled=false;say("");}refresh(event.persisted);});
  window.addEventListener("storage", e => { if (e.key === teamKey || e.key === null) refresh(); });
  window.addEventListener("online",reconnect);
  window.addEventListener("freeman-server-restored",reconnect);
  document.addEventListener("visibilitychange",reconnect);
  setInterval(()=>{if(!document.hidden)refresh();},45000);
})();
