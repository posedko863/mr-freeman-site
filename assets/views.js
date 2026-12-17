(() => {
  const output = document.querySelector('#view-count');
  const signedIn = document.querySelector('#view-count-authenticated');
  const guest = document.querySelector('#view-count-guest');
  const presence = document.querySelector('#online-count');
  const note = document.querySelector('#view-count-status');
  const key = presence?.dataset.publishableKey;
  if (!output || !note || !key) return;
  const endpoint = 'https://verbdiztsyltevzshobd.supabase.co/functions/v1/site-views';
  const cacheKey = 'freeman-total-views-v1';
  const valid = (value) => typeof value === 'string' && /^\d{1,19}$/.test(value);
  function render(value, cached = false) {
    output.textContent = BigInt(value).toLocaleString('ru-RU');
    note.textContent = cached ? 'Последнее сохранённое значение' : '';
  }
  function renderNewCounts(data) {
    if (signedIn && guest && valid(data.authenticated) && valid(data.guest)) {
      signedIn.textContent=BigInt(data.authenticated).toLocaleString('ru-RU'); guest.textContent=BigInt(data.guest).toLocaleString('ru-RU');
    }
  }
  function visitHeaders() {
    const headers={apikey:key,'x-visit-classification':'v1'};
    try {
      const owner=sessionStorage.getItem('freeman-owner-admin-window-v1');
      const team=sessionStorage.getItem('freeman-team-session-v1')||localStorage.getItem('freeman-team-session-v1');
      if(/^[a-f0-9]{64}$/.test(owner||'')) headers['x-moderator-key']=owner;
      else if(/^[a-f0-9]{64}$/.test(team||'')) headers['x-team-token']=team;
    } catch {}
    return headers;
  }
  async function fetchTotal(method) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    try {
      const response = await (window.freemanServerFetch||fetch)(endpoint, {
        method, headers: method === 'POST' ? visitHeaders() : { apikey: key }, redirect: 'error', cache: 'no-store',
        credentials: 'omit', signal: controller.signal, referrerPolicy: 'no-referrer',
      });
      if (!response.ok) throw new Error('Counter unavailable');
      const data = await response.json();
      const { total } = data;
      if (!valid(total)) throw new Error('Invalid total');
      renderNewCounts(data);
      return total;
    } finally {
      clearTimeout(timeout);
    }
  }
  async function update() {
    try {
      const total = window.freemanAutoRefresh
        ? await fetchTotal('GET')
        : await fetchTotal('POST').catch(() => fetchTotal('GET'));
      render(total);
      try { localStorage.setItem(cacheKey, total); } catch {}
    } catch {
      if (!output.textContent.match(/\d/)) {
        output.textContent = 'Недоступно';
      }
    }
  }
  try {
    const cached = localStorage.getItem(cacheKey);
    if (valid(cached)) render(cached, true);
  } catch {}
  Promise.resolve(window.FreemanSessionVault?.ready).catch(() => {}).then(update);
})();
