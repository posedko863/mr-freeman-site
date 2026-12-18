(() => {
  const status = document.querySelector('#vk-feed-status');
  const list = document.querySelector('#vk-feed-list');
  const key = document.querySelector('#online-count')?.dataset.publishableKey;
  const endpoint = 'https://verbdiztsyltevzshobd.supabase.co/functions/v1/vk-public-feed';
  const date = new Intl.DateTimeFormat('ru-RU', {dateStyle:'long', timeStyle:'short'});
  if (!status || !list || !key) return;
  const section=document.getElementById('vk-posts');
  let inFlight=false,lastCheck=0,lastSeen='',near=typeof IntersectionObserver!=='function';
  const show = (label, posts = []) => {
    const nextSeen = JSON.stringify(posts);
    if (nextSeen !== lastSeen) {
      list.replaceChildren(...posts.map(post => {
        const article = document.createElement('article');
        article.className = 'card';
        const time = document.createElement('time');
        const published = new Date(post.date * 1000);
        time.dateTime = published.toISOString();
        time.textContent = date.format(published);
        const excerpt = document.createElement('p');
        excerpt.textContent = post.text || 'Публикация ВКонтакте';
        const link = document.createElement('a');
        link.href = post.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'Читать оригинал в ВК ↗';
        article.append(time, excerpt, link);
        return article;
      }));
      lastSeen = nextSeen;
    }
    status.textContent = label;
    status.hidden = !label;
  };
  async function refresh() {
    if (!near || section?.hidden || document.hidden || inFlight || Date.now() - lastCheck < 15000) return;
    lastCheck = Date.now();
    inFlight = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const response = await (window.freemanServerFetch||fetch)(endpoint, {
        headers:{apikey:key}, cache:'no-store', credentials:'omit',
        referrerPolicy:'no-referrer', signal:controller.signal
      });
      const payload = await response.json();
      if (!response.ok) {
        show(payload.error === 'not_configured' ? 'Автозагрузка из ВК ещё не подключена.' : 'Не получилось загрузить посты. Их можно открыть в ВК.');
        return;
      }
      if (!Array.isArray(payload.posts)) throw new Error('Invalid feed');
      const posts = payload.posts.slice(0, 6).filter(post => post &&
        Number.isSafeInteger(post.date) && post.date > 0 && post.date < 4133980800 &&
        typeof post.text === 'string' && post.text.length <= 420 &&
        typeof post.url === 'string' && /^https:\/\/vk\.com\/wall\d+_\d+$/.test(post.url));
      show(posts.length ? '' : 'Новых публичных постов пока нет.', posts);
    } catch {
      show('Не получилось загрузить посты. Их можно открыть в ВК.');
    } finally {
      inFlight = false;
      clearTimeout(timeout);
    }
  }
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('online', refresh);
  setInterval(refresh,120000);
  if(near)refresh();
  else{
    const observer=new IntersectionObserver(es=>{near=es.some(x=>x.isIntersecting);if(near)refresh();},{rootMargin:'220px 0px'});
    if(section)observer.observe(section);
  }
})();