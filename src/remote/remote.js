// Mando móvil de Terror Sound Launcher — © Sergio Moral
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (s) => { s = Math.max(0, s || 0); return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };
  const params = new URLSearchParams(location.search);
  if (params.get('k')) { localStorage.setItem('tslKey', params.get('k')); history.replaceState(null, '', location.pathname); }
  let key = localStorage.getItem('tslKey') || '';
  let ws, state = null, status = { players: [], waiting: [], playing: [] }, cat = Number(localStorage.getItem('tslCat') || 0), retry = 0;

  function connect() {
    if (!key) { $('#login').classList.remove('hidden'); return; }
    ws = new WebSocket(`ws://${location.host}/ws`);
    ws.onopen = () => ws.send(JSON.stringify({ type: 'auth', key }));
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      if (m.type === 'hello') { retry = 0; $('#conn').className = 'dot on'; $('#login').classList.add('hidden'); }
      if (m.type === 'denied') { localStorage.removeItem('tslKey'); key = ''; $('#loginMsg').textContent = 'Clave incorrecta.'; $('#login').classList.remove('hidden'); }
      if (m.type === 'state') { state = m.state; renderTabs(); renderGrid(); $('#master').value = state.master; $('#mv').textContent = state.master + '%'; }
      if (m.type === 'status') { status = m.status; renderStatus(); }
    };
    ws.onclose = () => {
      $('#conn').className = 'dot bad';
      if (key) setTimeout(connect, Math.min(5000, 500 * ++retry)); // reconexión automática
    };
  }
  const send = (cmd) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: 'cmd', ...cmd })); if (navigator.vibrate) navigator.vibrate(15); };

  function renderTabs() {
    const n = $('#tabs'); n.innerHTML = '';
    if (!state) return;
    if (cat >= state.categories.length) cat = 0;
    state.categories.forEach((c, i) => {
      const b = document.createElement('button'); b.textContent = c.name; b.className = i === cat ? 'on' : '';
      b.style.setProperty('--c', c.color); b.onclick = () => { cat = i; localStorage.setItem('tslCat', i); renderTabs(); renderGrid(); };
      n.appendChild(b);
    });
  }
  function renderGrid() {
    const g = $('#grid'); g.innerHTML = '';
    if (!state) return;
    for (const it of state.categories[cat]?.items || []) {
      const d = document.createElement('div'); d.className = 'pad'; d.dataset.id = it.id;
      d.style.setProperty('--pc', it.color);
      d.innerHTML = `${it.tag ? `<span class="tag">${esc(it.tag)}</span>` : ''}${it.icon ? `<span class="ico">${esc(it.icon)}</span>` : ''}${esc(it.name)}<div class="bar"></div>`;
      let t, long = false;
      d.addEventListener('pointerdown', (e) => { e.preventDefault(); d.classList.add('pressed'); long = false; t = setTimeout(() => { long = true; send({ cmd: 'trigger', id: it.id, button: 'right' }); }, 550); });
      const up = () => { d.classList.remove('pressed'); clearTimeout(t); };
      d.addEventListener('pointerup', () => { up(); if (!long) send({ cmd: 'trigger', id: it.id, button: 'left' }); });
      d.addEventListener('pointerleave', up); d.addEventListener('pointercancel', up);
      d.oncontextmenu = (e) => e.preventDefault();
      g.appendChild(d);
    }
    renderStatus();
  }
  function renderStatus() {
    const playing = new Map(status.playing.map(p => [p.id, p.progress]));
    const waiting = new Set(status.waiting.map(w => w.id));
    for (const p of document.querySelectorAll('.pad')) {
      const v = playing.get(p.dataset.id);
      p.classList.toggle('playing', v !== undefined); p.classList.toggle('waiting', waiting.has(p.dataset.id));
      p.querySelector('.bar').style.width = v !== undefined ? (v * 100) + '%' : '0';
    }
    const pl = $('#players');
    pl.innerHTML = status.players.map(p => `<div class="pl" style="border-color:${esc(p.color)}"><span class="t">${esc(p.name)}</span><span class="time">${p.loop ? '↻' : '-' + fmt(p.remaining)}</span><button data-f="${p.pid}">Fade</button><button data-s="${p.pid}">■</button></div>`).join('');
    pl.querySelectorAll('[data-f]').forEach(b => b.onclick = () => send({ cmd: 'fadePlayer', pid: Number(b.dataset.f) }));
    pl.querySelectorAll('[data-s]').forEach(b => b.onclick = () => send({ cmd: 'stopPlayer', pid: Number(b.dataset.s) }));
    const go = $('#go');
    go.classList.toggle('armed', status.waiting.length > 0);
    $('#goInfo').textContent = status.waiting.length ? status.waiting[0].next || status.waiting[0].name : '—';
  }

  $('#stop').onclick = () => send({ cmd: 'stopAll' });
  $('#fade').onclick = () => send({ cmd: 'fadeAll' });
  $('#lightsNormal').onclick = () => send({ cmd: 'lightsNormal' });
  $('#go').onclick = () => send({ cmd: 'go' });
  $('#more').onclick = () => $('#sheet').classList.toggle('hidden');
  $('#master').oninput = (e) => { $('#mv').textContent = e.target.value + '%'; send({ cmd: 'master', value: Number(e.target.value) }); };
  $('#lock').onchange = (e) => document.body.classList.toggle('locked', e.target.checked);
  $('#btnLogin').onclick = () => { key = $('#key').value.trim(); localStorage.setItem('tslKey', key); $('#loginMsg').textContent = ''; connect(); };
  // Mantiene la pantalla del móvil encendida mientras se usa el mando (si el navegador lo permite).
  async function wake() { try { if ('wakeLock' in navigator) await navigator.wakeLock.request('screen'); } catch {} }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { wake(); if (!ws || ws.readyState > 1) connect(); } });
  wake(); connect();
})();
