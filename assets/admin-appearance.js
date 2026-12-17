(() => {
  "use strict";
  const panel = document.getElementById("admin-appearance");
  if (!panel) return;
  const theme = document.getElementById("admin-theme");
  const density = document.getElementById("admin-density");
  const reset = document.getElementById("admin-appearance-reset");
  const status = document.getElementById("admin-appearance-status");
  const mode = new URLSearchParams(location.search).get("mode") === "helper" ? "helper" : "owner";
  const key = "freeman-admin-style-v1:" + mode;
  const defaults = {theme:"mint", density:"normal"};
  const root = document.documentElement;
  function apply(option) {
    const next = {
      theme: ["mint","indigo","amber"].includes(option?.theme) ? option.theme : defaults.theme,
      density: option?.density === "compact" ? "compact" : defaults.density
    };
    root.dataset.adminTheme = theme.value = next.theme;
    root.dataset.adminDensity = density.value = next.density;
    return next;
  }
  try { apply(JSON.parse(localStorage.getItem(key))); } catch { apply(defaults); }
  function change() {
    const next = apply({theme:theme.value, density:density.value});
    try {
      localStorage.setItem(key, JSON.stringify(next));
      status.textContent = "Оформление сохранено.";
    } catch {
      status.textContent = "Оформление изменено до закрытия страницы.";
    }
  }
  theme.addEventListener("change", change);
  density.addEventListener("change", change);
  reset.addEventListener("click", () => {
    apply(defaults);
    try {
      localStorage.removeItem(key);
      status.textContent = "Возвращено исходное оформление.";
    } catch {
      status.textContent = "Исходное оформление возвращено до закрытия страницы.";
    }
  });
  window.addEventListener("storage", event => {
    if (event.key !== key && event.key !== null) return;
    try { apply(JSON.parse(event.newValue)); } catch { apply(defaults); }
  });
  panel.hidden = false;
})();
