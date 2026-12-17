(() => {
  const output = document.querySelector('#view-count');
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
  async function fetchTotal(method) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 4500);
    try {
      const response = await (window.freemanServerFetch||fetch)(endpoint, {
        method, headers: { apikey: key }, cache: 'no-store',
        credentials: 'omit', signal: controller.signal, referrerPolicy: 'no-referrer',
      });
      if (!response.ok) throw new Error('Counter unavailable');
      const { total } = await response.json();
      if (!valid(total)) throw new Error('Invalid total');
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
  update();
})();
