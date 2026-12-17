import { RealtimeClient } from '@supabase/realtime-js';
export function setupPresence({client, output, doc = document, win = window}) {
  let channel, joined = false, generation = 0, queue = Promise.resolve();
  const render = () => {
    if (!joined || !channel) return;
    const total = Object.values(channel.presenceState()).reduce((sum, tabs) => sum + (Array.isArray(tabs) ? tabs.filter(tab => tab.active === true).length : 0), 0);
    output.textContent = new Intl.NumberFormat('ru-RU').format(total);
  };
  function updateVisibility() {
    const expected = generation;
    queue = queue.catch(() => {}).then(async () => {
      if (!joined || generation !== expected || !channel) return;
      if (doc.visibilityState === 'visible') await channel.track({active:true});
      else await channel.untrack();
    }).catch(() => { if (generation === expected) output.textContent = 'Недоступно'; });
  }
  function connect() {
    if (channel) return;
    const current = ++generation;
    output.textContent = 'Подключение…';
    channel = client.channel('freeman-site-active-tabs');
    channel.on('presence', {event:'sync'}, render).subscribe(status => {
      if (current !== generation) return;
      joined = status === 'SUBSCRIBED';
      if (joined) updateVisibility();
      else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
        output.textContent = 'Недоступно';
      }
    });
  }
  function disconnect() {
    const active = channel;
    if (!active) return;
    ++generation;
    joined = false;
    channel = undefined;
    void client.removeChannel(active).catch(() => {});
  }
  doc.addEventListener('visibilitychange', updateVisibility);
  win.addEventListener('pagehide', disconnect);
  win.addEventListener('pageshow', connect);
  connect();
}

const label = document.getElementById('online-count');
const url = label?.dataset.realtimeUrl, key = label?.dataset.publishableKey;
if (label && url && key) {
 try { setupPresence({client:new RealtimeClient(url,{params:{apikey:key}}), output:label}); }
 catch { label.textContent='Недоступно'; }
}

