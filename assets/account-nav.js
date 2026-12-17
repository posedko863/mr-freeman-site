(() => {
  "use strict";
  const links = [...document.querySelectorAll("[data-account-link]")];
  if (!links.length || location.origin !== "https://posedko863.github.io") return;
  const teamKey = "freeman-team-session-v1";
  const ownerKey = "freeman-owner-admin-window-v1";
  const key = document.getElementById("online-count")?.dataset.publishableKey;
  const path = new URL(document.currentScript.src);
  const version = path.searchParams.get("v");
  let generation = 0, pending = "", nextCheck = 0, checked = "";
  const read = (storage, key) => {
    try {
      const val = window[storage].getItem(key) || "";
      return /^[0-9a-f]{64}$/.test(val) ? val : "";
    } catch { return ""; }
  };
  const teamToken = () => read("sessionStorage", teamKey) || read("localStorage", teamKey);
  function draw(mode) {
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
      pending = checked = "";
      return;
    }
    if (pending === token || (checked === token && Date.now() < nextCheck)) return;
    const id = ++generation;
    pending = token;
    void fetch("https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-team?action=me", {
      headers: {apikey: key, "x-team-token": token}, cache:"no-store", credentials:"omit",
      signal: AbortSignal.timeout(10000)
    }).then(r => {
      if (id !== generation || teamToken() !== token) return;
      if (r.status === 401) {
        for (const storage of ["sessionStorage","localStorage"]) {
          try { if (read(storage,teamKey) === token) window[storage].removeItem(teamKey); } catch {}
        }
        refresh();
      } else if (r.ok) {
        checked = token; nextCheck = Date.now() + 60000;
      }
    }).catch(() => {}).finally(() => { if (id === generation) pending = ""; });
  }
  refresh();
  window.addEventListener("pageshow", refresh);
  window.addEventListener("storage", e => { if (e.key === teamKey || e.key === null) refresh(); });
  document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
})();
