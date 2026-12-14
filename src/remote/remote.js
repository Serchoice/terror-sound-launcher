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

  // Errores de esta página: se avisan al PC para poder corregirlos.
  const PAGE_V = document.querySelector('meta[name=tsl-v]')?.content || '';
  const report = (t) => { try { if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: 'log', text: t })); } catch {} };
  window.addEventListener('error', (e) => report(`${e.message} (${(e.filename || '').split('/').pop()}:${e.lineno})`));
  window.addEventListener('unhandledrejection', (e) => report(String(e.reason)));
  let lastMsg = 0, lastStatus = 0;
  function connect() {
    if (!key) { $('#login').classList.remove('hidden'); return; }
    if (ws) { ws.onclose = null; ws.onmessage = null; try { ws.close(); } catch {} }
    ws = new WebSocket(`ws://${location.host}/ws`);
    lastMsg = Date.now();
    ws.onopen = () => ws.send(JSON.stringify({ type: 'auth', key }));
    ws.onmessage = (e) => {
      lastMsg = Date.now();
      const m = JSON.parse(e.data);
      if (m.type === 'hello') {
        // Si el icono del móvil tenía guardada una versión antigua de esta página, se recarga sola (una vez).
        if (m.version && PAGE_V && m.version !== PAGE_V && sessionStorage.getItem('tslReload') !== m.version) { sessionStorage.setItem('tslReload', m.version); location.reload(); return; }
        retry = 0; $('#conn').className = 'dot on'; $('#login').classList.add('hidden');
      }
      if (m.type === 'denied') { localStorage.removeItem('tslKey'); key = ''; $('#loginMsg').textContent = 'Clave incorrecta.'; $('#login').classList.remove('hidden'); }
      if (m.type === 'state') { state = m.state; applyLook(); renderTabs(); renderGrid(); $('#master').value = state.master; $('#mv').textContent = state.master + '%'; if (!$('#lightsSheet').classList.contains('hidden')) renderLights(); }
      if (m.type === 'status') { lastStatus = Date.now(); status = m.status; try { renderStatus(); renderLive(); } catch (err) { report('renderStatus: ' + err.message); } }
      if (m.type === 'peaks') { peaks.set(m.key, m.peaks); renderLive(true); }
    };
    ws.onclose = () => {
      $('#conn').className = 'dot bad';
      if (key) setTimeout(connect, Math.min(5000, 500 * ++retry)); // reconexión automática
    };
  }
  // Cada segundo: pide el estado (el PC contesta al momento). Si en 4 s no llega nada, la conexión
  // se ha quedado «zombi» (pasa en iPhone al bloquear la pantalla o cambiar de app): se rehace.
  setInterval(() => {
    if (!key) return;
    if (ws && ws.readyState === 1) ws.send(JSON.stringify({ type: 'ping' }));
    if (ws && ws.readyState <= 1 && Date.now() - lastMsg > 4000) { $('#conn').className = 'dot bad'; connect(); }
    const age = lastStatus ? (Date.now() - lastStatus) / 1000 : null;
    const st = $('#stale'); st.textContent = age == null ? 'esperando al PC…' : age > 2.5 ? `sin datos hace ${Math.round(age)} s` : '';
    st.classList.toggle('bad', age == null || age > 2.5);
  }, 1000);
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
      const src = it.img ? `/img/${encodeURIComponent(it.id)}?k=${encodeURIComponent(key)}&v=${it.img}` : '';
      const mode = src ? it.iconMode || 'bg' : '';
      if (mode === 'bg') { d.classList.add('hasbg'); d.style.backgroundImage = `url("${src}")`; }
      const ico = src && mode !== 'bg' ? `<img class="pimg" src="${src}" alt="">` : it.icon ? `<span class="ico">${esc(it.icon)}</span>` : '';
      d.innerHTML = `${it.tag ? `<span class="tag">${esc(it.tag)}</span>` : ''}<span class="lbl ${mode}">${mode === 'bottom' ? '' : ico}<span class="nm">${esc(it.name)}</span>${mode === 'bottom' ? ico : ''}</span><div class="bar"></div>`;
      let t, long = false;
      // Botones «mientras lo mantienes pulsado» (estrobo): empieza al pulsar y para al soltar.
      if (it.hold) {
        const rel = () => { if (!d.classList.contains('pressed')) return; d.classList.remove('pressed'); if (!editing) send({ cmd: 'release', id: it.id }); };
        d.addEventListener('pointerdown', (e) => { e.preventDefault(); d.setPointerCapture?.(e.pointerId); d.classList.add('pressed'); if (editing) return; send({ cmd: 'hold', id: it.id }); });
        d.addEventListener('pointerup', () => { if (editing) { d.classList.remove('pressed'); return openEditor(it); } rel(); });
        d.addEventListener('pointercancel', rel); d.oncontextmenu = (e) => e.preventDefault(); g.appendChild(d); continue;
      }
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
      pl.innerHTML = status.players.length ? '' : '<div class="empty">Nada sonando</div>';
      pl.innerHTML += status.players.map(p => `<div class="pl ${p.pid === liveId ? 'sel' : ''}" data-pid="${p.pid}" style="border-color:${esc(p.color)}"><span class="t">${p.locked ? '🔒 ' : ''}${p.monitor ? '🎧 ' : ''}${esc(p.name)}</span><span class="mw"><i></i></span><span class="time"></span>${p.locked ? '' : `<button data-f="${p.pid}">Fade</button><button data-s="${p.pid}">■</button>`}</div>`).join('');
      pl.querySelectorAll('[data-f]').forEach(b => b.onclick = (e) => { e.stopPropagation(); send({ cmd: 'fadePlayer', pid: Number(b.dataset.f) }); });
      pl.querySelectorAll('[data-s]').forEach(b => b.onclick = (e) => { e.stopPropagation(); send({ cmd: 'stopPlayer', pid: Number(b.dataset.s) }); });
      pl.querySelectorAll('.pl').forEach(r => r.onclick = () => openLive(Number(r.dataset.pid)));
      // Tocar la barrita de progreso = saltar a ese punto (sin abrir el panel).
      pl.querySelectorAll('.pl .mw').forEach(m => m.onclick = (e) => {
        e.stopPropagation(); const p = status.players.find(x => x.pid === Number(m.closest('.pl').dataset.pid)); if (!p || p.locked) return;
        const r = m.getBoundingClientRect(); send({ cmd: 'seek', pid: p.pid, pos: Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * p.duration });
      });
    }
    for (const p of status.players) {
      const r = pl.querySelector(`.pl[data-pid="${p.pid}"]`); if (!r) continue;
      r.querySelector('.time').textContent = p.loop ? '↻ ' + fmt(p.pos) : '-' + fmt(p.remaining);
      r.querySelector('.mw i').style.width = (p.duration ? Math.min(1, p.pos / p.duration) * 100 : 0) + '%';
    }
    // Reloj y cuentas atrás del PC (Más › Reloj y temporizadores).
    const tm = status.time; const tEl = $('#time');
    if (tm && tEl) tEl.innerHTML = [tm.show ? `⏱ ${tm.show}` : '', ...(tm.timers || []).map(t => `<span class="${t.done ? 'done' : ''}">${esc(t.name)} ${t.left}</span>`), tm.clock].filter(Boolean).join(' · ');
    const go = $('#go');
    go.classList.toggle('armed', status.waiting.length > 0);
    $('#goInfo').textContent = status.waiting.length ? status.waiting[0].next || status.waiting[0].name : '—';
  }

  $('#stop').onclick = () => send({ cmd: 'stopAll' });
  $('#fade').onclick = () => send({ cmd: 'fadeAll' });
  $('#lightsNormal').onclick = () => send({ cmd: 'lightsNormal' });
  $('#go').onclick = () => send({ cmd: 'go' });
  // Hojas (menú ☰, sonido en directo, editar): se cierran con ✕, tocando fuera o con ☰ otra vez.
  const sheets = ['#sheet', '#live', '#editSheet', '#lightsSheet'];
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
  $('#livePause').onclick = () => send({ cmd: 'pausePlayer', pid: liveId });
  $('#liveFade').onclick = () => send({ cmd: 'fadePlayer', pid: liveId });
  $('#liveStop').onclick = () => { send({ cmd: 'stopPlayer', pid: liveId }); closeSheets(); };

  // ---- Fondo de pantalla y borde del botón en marcha (los mismos que en el PC) ----
  function applyLook() {
    const b = document.body; const bg = state?.bg;
    if (bg) {
      b.classList.add('hasbgimg');
      b.style.backgroundImage = `url("/img/__bg?k=${encodeURIComponent(key)}&v=${bg.v}")`;
      b.style.setProperty('--bgdim', (bg.dim / 100).toFixed(2)); b.style.setProperty('--bgfit', bg.fit === 'tile' ? 'auto' : 'cover'); b.style.setProperty('--bgrep', bg.fit === 'tile' ? 'repeat' : 'no-repeat');
      b.style.setProperty('--pa', ((bg.padAlpha ?? 85) / 100).toFixed(2));
    } else { b.classList.remove('hasbgimg'); b.style.backgroundImage = ''; }
    const a = state?.act || {};
    b.classList.toggle('act-custom', !!state?.act && !a.classic); b.classList.toggle('act-pulse', a.pulse !== false);
    if (a.color) b.style.setProperty('--act', a.color); b.style.setProperty('--act-speed', (a.speed || 1.1) + 's');
  }

  // ---- Luces en directo (como el panel del PC): enlazar, encender, intensidad, color y efectos ----
  let lFx = localStorage.getItem('tslFx') || 'flashLong', lTo = 'all';
  $('#lightsBtn').onclick = () => { if (!$('#lightsSheet').classList.contains('hidden')) return closeSheets(); openSheet('#lightsSheet'); renderLights(); send({ cmd: 'lightsRefresh' }); };
  $('#lRefresh').onclick = () => send({ cmd: 'lightsRefresh' });
  function renderLights() {
    const L = state?.lights; const box = $('#lBody');
    if (!L || !L.paired) { box.innerHTML = '<p class="hint">Philips Hue no está vinculado en el PC (botón 💡 Hue).</p><button id="lNormal" class="row-btn">💡 Luces normales</button>'; $('#lNormal').onclick = () => send({ cmd: 'lightsNormal' }); return; }
    // No se redibuja mientras arrastras un deslizador (se perdería el gesto).
    if (box.contains(document.activeElement) && document.activeElement.type === 'range') return;
    const linked = new Set(L.linked || []);
    const groups = [...new Set(L.effects.map(e => e.group))];
    box.innerHTML = `<div class="lrow all"><span>Todas</span><i></i><input type="checkbox" data-all="on" checked><input type="range" data-all="bri" min="1" max="100" value="80"><input type="color" data-all="color" value="#ff0000"></div>
      ${L.list.map(l => `<div class="lrow ${linked.has(l.id) ? 'linked' : ''}" data-id="${esc(l.id)}"><span>${esc(l.name)}${l.reachable ? '' : ' ⚠'}</span><button class="lk" data-k="link">${linked.has(l.id) ? '🔗' : '⛓'}</button><input type="checkbox" data-k="on" ${l.on ? 'checked' : ''}><input type="range" data-k="bri" min="1" max="100" value="${l.bri}"><input type="color" data-k="color" value="${esc(l.color)}" ${l.hasColor ? '' : 'disabled'}></div>`).join('')}
      <p class="hint">⛓ → 🔗 enlaza luces: lo que hagas en una enlazada pasa en todas (${linked.size} enlazadas).</p>
      <div class="lfx"><select id="lFx" class="full">${groups.map(g => `<optgroup label="${esc(g)}">${L.effects.filter(e => e.group === g).map(e => `<option value="${esc(e.id)}" ${e.id === lFx ? 'selected' : ''}>${esc(e.label)}</option>`).join('')}</optgroup>`).join('')}</select>
      <select id="lTo"><option value="all">en todas</option>${linked.size ? `<option value="linked" ${lTo === 'linked' ? 'selected' : ''}>en las enlazadas 🔗</option>` : ''}${L.list.map(l => `<option value="${esc(l.id)}" ${lTo === l.id ? 'selected' : ''}>en ${esc(l.name)}${linked.has(l.id) ? ' 🔗' : ''}</option>`).join('')}</select>
      <button id="lGo" class="mini danger">⚡ Lanzar</button>
      <button id="lUnlink" class="mini" ${linked.size ? '' : 'disabled'}>Desenlazar</button><button id="lNormal" class="mini">↩ Luces normales</button></div>
      <p class="hint">«Luces normales» hace lo configurado en el PC: ${esc(L.normal || '')}</p>`;
    const mirror = (id, k, v) => { const ids = linked.has(id) ? [...linked] : [id]; ids.forEach(x => { const r = box.querySelector(`.lrow[data-id="${CSS.escape(x)}"]`); if (!r) return; const el = r.querySelector(`[data-k=${k}]`); if (k === 'on') el.checked = v; else if (!el.disabled) el.value = v; if (k !== 'on') r.querySelector('[data-k=on]').checked = true; }); };
    let tq = 0; const throttled = (fn) => { const now = Date.now(); if (now - tq > 120) { tq = now; fn(); } };
    box.querySelectorAll('.lrow[data-id]').forEach(r => {
      const id = r.dataset.id;
      r.querySelector('[data-k=link]').onclick = () => send({ cmd: 'lightLink', id });
      r.querySelector('[data-k=on]').onchange = (e) => { mirror(id, 'on', e.target.checked); send({ cmd: 'lightSet', id, st: { on: e.target.checked } }); };
      const bri = r.querySelector('[data-k=bri]'); bri.oninput = (e) => { mirror(id, 'bri', e.target.value); throttled(() => send({ cmd: 'lightSet', id, st: { briPct: Number(e.target.value) } })); }; bri.onchange = (e) => send({ cmd: 'lightSet', id, st: { briPct: Number(e.target.value) } });
      const col = r.querySelector('[data-k=color]'); col.oninput = (e) => { mirror(id, 'color', e.target.value); throttled(() => send({ cmd: 'lightSet', id, st: { color: e.target.value } })); }; col.onchange = (e) => send({ cmd: 'lightSet', id, st: { color: e.target.value } });
    });
    const all = (k, v) => box.querySelectorAll('.lrow[data-id]').forEach(r => { const el = r.querySelector(`[data-k=${k}]`); if (k === 'on') el.checked = v; else if (!el.disabled) el.value = v; });
    box.querySelector('[data-all=on]').onchange = (e) => { all('on', e.target.checked); send({ cmd: 'lightAll', st: { on: e.target.checked } }); };
    const ab = box.querySelector('[data-all=bri]'); ab.oninput = (e) => { all('bri', e.target.value); throttled(() => send({ cmd: 'lightAll', st: { briPct: Number(e.target.value) } })); }; ab.onchange = (e) => send({ cmd: 'lightAll', st: { briPct: Number(e.target.value) } });
    const ac = box.querySelector('[data-all=color]'); ac.oninput = (e) => { all('color', e.target.value); throttled(() => send({ cmd: 'lightAll', st: { color: e.target.value } })); }; ac.onchange = (e) => send({ cmd: 'lightAll', st: { color: e.target.value } });
    $('#lFx').onchange = (e) => { lFx = e.target.value; localStorage.setItem('tslFx', lFx); };
    $('#lTo').onchange = (e) => { lTo = e.target.value; };
    $('#lGo').onclick = () => send({ cmd: 'lightFx', effect: $('#lFx').value, to: $('#lTo').value });
    $('#lUnlink').onclick = () => send({ cmd: 'lightUnlink' });
    $('#lNormal').onclick = () => send({ cmd: 'lightsNormal' });
  }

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
