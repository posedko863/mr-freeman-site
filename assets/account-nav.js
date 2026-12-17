(() => {
  "use strict";
  const links = [...document.querySelectorAll("[data-account-link]")];
  if (!links.length || location.origin !== "https://posedko863.github.io") return;
  const teamKey = "freeman-team-session-v1";
  const ownerKey = "freeman-owner-admin-window-v1";
  const exit = document.getElementById("site-account-exit");
  const status = document.getElementById("site-account-status");
  const teamEndpoint = "https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-team";
  const noticeKey = "freeman-logout-notice-v1";
  let leaving = false;
  const key = document.getElementById("online-count")?.dataset.publishableKey;
  const path = new URL(document.currentScript.src);
  const version = path.searchParams.get("v");
  let generation = 0, pending = "", nextCheck = 0, checked = "", allowed = false;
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
    for (const storage of ["sessionStorage","localStorage"]) {
      try { if (read(storage,teamKey) === token) window[storage].removeItem(teamKey); } catch {}
    }
  }
  function draw(mode) {
    if (exit) exit.hidden = !mode;
    const brand=document.querySelector("a.brand-admin");
    if(brand){
      const canOpen=mode==="owner"||(mode==="team"&&checked===teamToken()&&allowed);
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
      if (/^\d+$/.test(version || "")) url.searchParams.set("v", version);
      a.href = url.href;
      a.textContent = mode ? "Мой аккаунт" : (a.dataset.accountGuest || "Вход и регистрация");
    }
  }
  function refresh() {
    const isOwner = Boolean(read("sessionStorage", ownerKey)), token = teamToken();
    draw(isOwner ? "owner" : token ? "team" : "");
    if (isOwner || !token || !key) {
      generation++;
      pending = checked = ""; allowed = false;
      return;
    }
    if (pending === token || (checked === token && Date.now() < nextCheck)) return;
    const id = ++generation;
    pending = token;
    void fetch(teamEndpoint+"?action=me", {
      headers: {apikey: key, "x-team-token": token}, cache:"no-store", credentials:"omit",
      signal: AbortSignal.timeout(10000)
    }).then(async r => {
      if (id !== generation || teamToken() !== token) return;
      if (r.status === 401) {
        clearTeam(token);
        refresh();
      } else if (r.ok) {
        const data=await r.json();
        if (id!==generation || teamToken()!==token) return;
        const caps=["draft","publish","hide","show","delete_comment"];
        checked=token;allowed=Array.isArray(data?.account?.permissions)&&data.account.permissions.some(p=>caps.includes(p));
        nextCheck=Date.now()+60000;
        draw("team");
      }
    }).catch(() => {}).finally(() => { if (id === generation) pending = ""; });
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
      const r=await fetch(teamEndpoint+"?action=logout",{
        method:"POST",headers:{apikey:key,"x-team-token":token,"Content-Type":"application/json"},body:"{}",
        credentials:"omit",cache:"no-store",signal:AbortSignal.timeout(10000)
      });
      if (r.status!==401 && (!r.ok || (await r.json()).ok!==true)) throw Error("Logout was not confirmed");
      clearTeam(token);
      try { sessionStorage.setItem(noticeKey,"1"); } catch {}
      location.reload();
    } catch {
      leaving=false;exit.disabled=false;
      say("Не удалось выйти. Проверь подключение и попробуй ещё раз.");
    }
  }
  if (exit) exit.addEventListener("click",logout);
  refresh();
  try {
    if (sessionStorage.getItem(noticeKey)==="1") {
      sessionStorage.removeItem(noticeKey);
      say("Вы вышли из аккаунта.");
    }
  } catch {}
  window.addEventListener("pageshow", event=>{if(event.persisted&&exit){leaving=false;exit.disabled=false;say("");}refresh();});
  window.addEventListener("storage", e => { if (e.key === teamKey || e.key === null) refresh(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
})();
