// Mando móvil de Terror Sound Launcher — © Sergio Moral
(() => {
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const fmt = (s) => { s = Math.max(0, s || 0); return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };
  const params = new URLSearchParams(location.search);
  if (params.get('k')) { localStorage.setItem('tslKey', params.get('k')); history.replaceState(null, '', location.pathname); }
  let key = localStorage.getItem('tslKey') || '';
  let editing = false, liveId = null, editIt = null; const peaks = new Map();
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
      if (m.type === 'status') { status = m.status; renderStatus(); renderLive(); }
      if (m.type === 'peaks') { peaks.set(m.key, m.peaks); renderLive(true); }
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
      d.addEventListener('pointerdown', (e) => { e.preventDefault(); d.classList.add('pressed'); long = false; if (editing) return; t = setTimeout(() => { long = true; send({ cmd: 'trigger', id: it.id, button: 'right' }); }, 550); });
      const up = () => { d.classList.remove('pressed'); clearTimeout(t); };
      d.addEventListener('pointerup', () => { up(); if (editing) return openEditor(it); if (!long) send({ cmd: 'trigger', id: it.id, button: 'left' }); });
      d.addEventListener('pointerleave', up); d.addEventListener('pointercancel', up);
      d.oncontextmenu = (e) => e.preventDefault();
      g.appendChild(d);
    }
    renderStatus();
  }
  function renderStatus() {
    const playing = new Map(status.playing.map(p => [p.id, p.progress]));
    const waiting = new Set(status.waiting.map(w => w.id));
    const locked = new Set(status.locked || []);
    for (const p of document.querySelectorAll('.pad')) {
      const v = playing.get(p.dataset.id);
      p.classList.toggle('playing', v !== undefined); p.classList.toggle('waiting', waiting.has(p.dataset.id)); p.classList.toggle('mlocked', locked.has(p.dataset.id));
      p.querySelector('.bar').style.width = v !== undefined ? (v * 100) + '%' : '0';
    }
    // «Sonando»: se rehace solo si cambia la lista; el tiempo y la barra se actualizan en su sitio.
    const pl = $('#players');
    const sig = status.players.map(p => p.pid + (p.locked ? 'L' : '')).join(',');
    if (pl.dataset.sig !== sig) {
      pl.dataset.sig = sig;
      pl.innerHTML = status.players.map(p => `<div class="pl ${p.pid === liveId ? 'sel' : ''}" data-pid="${p.pid}" style="border-color:${esc(p.color)}"><span class="t">${p.locked ? '🔒 ' : ''}${p.monitor ? '🎧 ' : ''}${esc(p.name)}</span><span class="mw"><i></i></span><span class="time"></span>${p.locked ? '' : `<button data-f="${p.pid}">Fade</button><button data-s="${p.pid}">■</button>`}</div>`).join('');
      pl.querySelectorAll('[data-f]').forEach(b => b.onclick = (e) => { e.stopPropagation(); send({ cmd: 'fadePlayer', pid: Number(b.dataset.f) }); });
      pl.querySelectorAll('[data-s]').forEach(b => b.onclick = (e) => { e.stopPropagation(); send({ cmd: 'stopPlayer', pid: Number(b.dataset.s) }); });
      pl.querySelectorAll('.pl').forEach(r => r.onclick = () => openLive(Number(r.dataset.pid)));
    }
    for (const p of status.players) {
      const r = pl.querySelector(`.pl[data-pid="${p.pid}"]`); if (!r) continue;
      r.querySelector('.time').textContent = p.loop ? '↻ ' + fmt(p.pos) : '-' + fmt(p.remaining);
      r.querySelector('.mw i').style.width = (p.duration ? Math.min(1, p.pos / p.duration) * 100 : 0) + '%';
    }
    const go = $('#go');
    go.classList.toggle('armed', status.waiting.length > 0);
    $('#goInfo').textContent = status.waiting.length ? status.waiting[0].next || status.waiting[0].name : '—';
  }

  $('#stop').onclick = () => send({ cmd: 'stopAll' });
  $('#fade').onclick = () => send({ cmd: 'fadeAll' });
  $('#lightsNormal').onclick = () => send({ cmd: 'lightsNormal' });
  $('#go').onclick = () => send({ cmd: 'go' });
  // Hojas (menú ☰, sonido en directo, editar): se cierran con ✕, tocando fuera o con ☰ otra vez.
  const sheets = ['#sheet', '#live', '#editSheet'];
  function openSheet(id) { sheets.forEach(x => $(x).classList.toggle('hidden', x !== id)); $('#backdrop').classList.remove('hidden'); }
  function closeSheets() { sheets.forEach(x => $(x).classList.add('hidden')); $('#backdrop').classList.add('hidden'); liveId = null; editIt = null; document.querySelectorAll('.pl.sel').forEach(r => r.classList.remove('sel')); }
  $('#more').onclick = () => { if ($('#sheet').classList.contains('hidden')) openSheet('#sheet'); else closeSheets(); };
  $('#backdrop').onclick = closeSheets;
  document.querySelectorAll('[data-close]').forEach(b => b.onclick = closeSheets);

  // ---- Sonido en directo: forma de onda con cursor, volumen, velocidad, solo, fundir, parar ----
  function openLive(pid) { liveId = pid; openSheet('#live'); document.querySelectorAll('.pl').forEach(r => r.classList.toggle('sel', Number(r.dataset.pid) === pid)); renderLive(true); }
  let lastKey = '';
  function renderLive(force) {
    if (liveId == null) return;
    const p = status.players.find(x => x.pid === liveId);
    if (!p) { $('#liveName').textContent = '(ya no suena)'; $('#liveTime').textContent = ''; const id = liveId; setTimeout(() => { if (liveId === id && !status.players.some(x => x.pid === id)) closeSheets(); }, 1500); return; }
    $('#liveName').textContent = (p.locked ? '🔒 ' : '') + p.name;
    $('#liveTime').textContent = `${fmt(p.pos)} / ${fmt(p.duration)}`;
    const vol = $('#liveVol'), rate = $('#liveRate');
    if (document.activeElement !== vol) { vol.value = p.vol; $('#lvv').textContent = Math.round(p.vol) + '%'; }
    if (document.activeElement !== rate) { rate.value = Math.round(p.rate * 100); $('#lrv').textContent = Math.round(p.rate * 100) + '%'; }
    ['#liveFade', '#liveStop'].forEach(x => { $(x).disabled = !!p.locked; });
    const total = p.total || p.duration || 1;
    $('#liveWave .head').style.left = (Math.min(1, (p.offset + p.pos) / total) * 100) + '%';
    if (!peaks.has(p.key)) { if (lastKey !== p.key) { lastKey = p.key; send({ cmd: 'peaks', pid: p.pid }); } return; }
    if (force || $('#liveWave').dataset.key !== p.key) {
      $('#liveWave').dataset.key = p.key;
      const cv = $('#liveWave canvas'); const pk = peaks.get(p.key);
      const w = cv.width = cv.clientWidth * devicePixelRatio, h = cv.height = cv.clientHeight * devicePixelRatio;
      const g = cv.getContext('2d'); g.clearRect(0, 0, w, h); g.fillStyle = 'rgba(255,153,0,.8)';
      const bw = w / pk.length; pk.forEach((v, i) => { const bh = Math.max(1, v * h * .95); g.fillRect(i * bw, (h - bh) / 2, Math.max(1, bw - .5), bh); });
    }
  }
  const seekAt = (e) => {
    const p = status.players.find(x => x.pid === liveId); if (!p) return;
    const r = $('#liveWave').getBoundingClientRect(); const total = p.total || p.duration;
    const t = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * total - p.offset;
    send({ cmd: 'seek', pid: p.pid, pos: t });
  };
  $('#liveWave').addEventListener('pointerdown', (e) => { e.preventDefault(); $('#liveWave').setPointerCapture(e.pointerId); seekAt(e); });
  $('#liveWave').addEventListener('pointermove', (e) => { if (e.buttons) seekAt(e); });
  $('#liveVol').oninput = (e) => { $('#lvv').textContent = e.target.value + '%'; send({ cmd: 'playerVol', pid: liveId, value: Number(e.target.value) }); };
  $('#liveRate').oninput = (e) => { $('#lrv').textContent = e.target.value + '%'; send({ cmd: 'playerRate', pid: liveId, value: Number(e.target.value) / 100 }); };
  $('#liveRate1').onclick = () => { $('#liveRate').value = 100; $('#lrv').textContent = '100%'; send({ cmd: 'playerRate', pid: liveId, value: 1 }); };
  $('#liveSolo').onclick = () => send({ cmd: 'solo', pid: liveId });
  $('#liveFade').onclick = () => send({ cmd: 'fadePlayer', pid: liveId });
  $('#liveStop').onclick = () => { send({ cmd: 'stopPlayer', pid: liveId }); closeSheets(); };

  // ---- Editar botones desde el móvil ----
  const COLORS = ['#2a0a08', '#5c0d07', '#891200', '#bf190d', '#db0000', '#f54e24', '#e86400', '#ff9900', '#3a2410', '#33363a', '#1e1e1e', '#4a4a4a', '#16324f', '#1d4d2b', '#3d1a4f', '#000000'];
  let eColor = '';
  function setEditing(on) { editing = on; document.body.classList.toggle('editing', on); $('#editBar').classList.toggle('hidden', !on); $('#edit').classList.toggle('on', on); if (!on) closeSheets(); }
  $('#edit').onclick = () => setEditing(!editing);
  $('#editDone').onclick = () => setEditing(false);
  function openEditor(it) {
    editIt = it; eColor = it.color;
    $('#eName').value = it.name;
    $('#eColors').innerHTML = COLORS.map(c => `<i style="background:${c}" data-c="${c}" class="${c === it.color ? 'on' : ''}"></i>`).join('');
    $('#eColors').querySelectorAll('i').forEach(i => i.onclick = () => { eColor = i.dataset.c; $('#eColors').querySelectorAll('i').forEach(x => x.classList.toggle('on', x === i)); });
    $('#eSound').classList.toggle('hidden', it.type !== 'sound');
    $('#eVol').value = it.volume ?? 100; $('#evv').textContent = (it.volume ?? 100) + '%';
    $('#eLoop').checked = !!it.loop; $('#eFin').value = it.fadeIn ?? 0; $('#eFout').value = it.fadeOut ?? 0;
    const opts = (sel) => Object.entries(state.actions || {}).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${esc(v)}</option>`).join('');
    $('#eLeft').innerHTML = opts(it.left); $('#eRight').innerHTML = opts(it.right);
    openSheet('#editSheet');
  }
  $('#eVol').oninput = (e) => { $('#evv').textContent = e.target.value + '%'; };
  const patch = () => ({ name: $('#eName').value.trim() || editIt.name, color: eColor, left: $('#eLeft').value, right: $('#eRight').value,
    ...(editIt.type === 'sound' ? { volume: Number($('#eVol').value), loop: $('#eLoop').checked, fadeIn: Number($('#eFin').value) || 0, fadeOut: Number($('#eFout').value) || 0 } : {}) });
  $('#eSave').onclick = () => { if (!editIt) return; send({ cmd: 'editItem', id: editIt.id, patch: patch() }); closeSheets(); };
  $('#eTest').onclick = () => { if (editIt) send({ cmd: 'trigger', id: editIt.id, button: 'left' }); };
  $('#master').oninput = (e) => { $('#mv').textContent = e.target.value + '%'; send({ cmd: 'master', value: Number(e.target.value) }); };
  $('#lock').onchange = (e) => document.body.classList.toggle('locked', e.target.checked);
  $('#btnLogin').onclick = () => { key = $('#key').value.trim(); localStorage.setItem('tslKey', key); $('#loginMsg').textContent = ''; connect(); };
  // Mantiene la pantalla del móvil encendida mientras se usa el mando (si el navegador lo permite).
  async function wake() { try { if ('wakeLock' in navigator) await navigator.wakeLock.request('screen'); } catch {} }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { wake(); if (!ws || ws.readyState > 1) connect(); } });
  wake(); connect();
})();
