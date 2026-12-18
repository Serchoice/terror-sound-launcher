// Panel de cabezas móviles (v0.18): mover con el ratón en directo sobre el plano del escenario,
// color, intensidad y gobo, escenas guardadas, calibración por las 4 esquinas y grabación del
// movimiento (sola o sobre un sonido, para que se repita igual cada vez que suene).
// © Sergio Moral. Todos los derechos reservados.
const T = () => window.tsl.dmx;
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));
const SW = ['#ffffff', '#ff0000', '#ff8000', '#ffff00', '#00ff00', '#00e5ff', '#0000ff', '#8000ff', '#ff40c0'];
const CORNERS = ['el fondo a la IZQUIERDA', 'el fondo a la DERECHA', 'delante a la DERECHA (junto al público)', 'delante a la IZQUIERDA (junto al público)'];

// Las mismas cuentas que dmx-core (stageToPT / ptToStage).
export function stageToPT(cal, x, y) {
  const P = cal?.pts; if (!P || P.length < 4) return { pan: clamp(x), tilt: clamp(1 - y) };
  x = clamp(x); y = clamp(y);
  const mix = (k) => (1 - x) * (1 - y) * P[0][k] + x * (1 - y) * P[1][k] + x * y * P[2][k] + (1 - x) * y * P[3][k];
  return { pan: clamp(mix(0)), tilt: clamp(mix(1)) };
}
export function ptToStage(cal, pan, tilt) {
  if (!cal?.pts || cal.pts.length < 4) return { x: clamp(pan), y: clamp(1 - tilt) };
  let x = 0.5, y = 0.5;
  for (let k = 0; k < 40; k++) {
    const e = 1e-3; const p0 = stageToPT(cal, x, y); const px = stageToPT(cal, x + e, y); const py = stageToPT(cal, x, y + e);
    const a = (px.pan - p0.pan) / e, b = (py.pan - p0.pan) / e, c = (px.tilt - p0.tilt) / e, d = (py.tilt - p0.tilt) / e;
    const det = a * d - b * c; if (Math.abs(det) < 1e-9) break;
    const dp = pan - p0.pan, dt = tilt - p0.tilt;
    x = clamp(x + (d * dp - b * dt) / det, -0.2, 1.2); y = clamp(y + (-c * dp + a * dt) / det, -0.2, 1.2);
  }
  return { x: clamp(x), y: clamp(y) };
}

export function createMovers(api, D) {
  const M = { dlg: null, rec: null };
  const esc = api.esc;
  const C = () => D.cfg();
  const movers = () => C().fixtures.filter(D.isMover);
  const chansOf = (f) => (D.profile(f.profile)?.channels || []).map(c => typeof c === 'string' ? { role: c } : c);
  let sel = new Set(); let mode = 'stage'; let cal = null; let fade = 2; let recSound = '';

  const base = (id) => (C().base[id] ||= {});
  const send = (id, st) => {
    const b = base(id);
    for (const k of ['pan', 'tilt', 'dim', 'gobo', 'zoom']) if (st[k] != null) b[k] = st[k];
    if (st.color) b.color = st.color;
    T().set(id, st);
  };
  // El panel toma el control: se paran los efectos DMX que estén moviendo esas cabezas.
  let took = false;
  const take = () => { if (took) return; took = true; T().release?.([...sel]); };
  const selected = () => movers().filter(f => sel.has(f.id));
  const calOf = (id) => C().cal?.[id]?.pts?.length === 4 ? C().cal[id] : null;
  const where = (f) => { const b = base(f.id); const pan = b.pan ?? 0.5, tilt = b.tilt ?? 0.5; return mode === 'stage' && calOf(f.id) ? ptToStage(calOf(f.id), pan, tilt) : { x: pan, y: 1 - tilt }; };

  // ---------- Dibujo ----------
  M.open = () => {
    if (M.dlg) { M.dlg.show(); return; }
    if (!movers().length) { api.status('No hay cabezas móviles: añádelas en 🎛 DMX › Configurar.'); return; }
    sel = new Set(movers().map(f => f.id)); took = false;
    const dlg = document.createElement('dialog'); dlg.className = 'modal movers'; M.dlg = dlg;
    document.body.appendChild(dlg); M.draw(); dlg.show();
    dlg.addEventListener('close', () => { if (M.rec) M.stopRec(true); M.dlg = null; dlg.remove(); api.dirty(); });
  };
  M.draw = () => {
    const dlg = M.dlg; if (!dlg) return;
    const ms = movers(); const first = selected()[0] || ms[0];
    const ch = first ? chansOf(first) : [];
    const wheel = ch.find(c => c.role === 'colorWheel' && c.slots?.length); const gobo = ch.find(c => c.role === 'gobo' && c.slots?.length);
    const rgb = ch.some(c => ['red', 'green', 'blue'].includes(c.role)); const zoom = ch.some(c => c.role === 'zoom');
    const b = first ? base(first.id) : {};
    const anyCal = ms.some(f => calOf(f.id)); if (!anyCal && mode === 'stage') mode = 'pt';
    const sounds = api.sounds();
    dlg.innerHTML = `<form method="dialog" class="dlg wide"><header>🎯 Cabezas <em>móviles</em><span class="hint" style="margin-left:auto">${M.rec ? '<b style="color:var(--red)">⏺ GRABANDO…</b>' : 'Arrastra en el plano para apuntar · flechas = ajuste fino'}</span></header><div class="body">
      ${cal ? M.calHtml() : ''}
      <div class="mv-heads">${ms.map(f => `<label class="chip" style="--rc:${f.color || '#ff9900'}"><input type="checkbox" data-h="${f.id}" ${sel.has(f.id) ? 'checked' : ''}> ${esc(f.name)}${calOf(f.id) ? ' <span title="Calibrada">🎯</span>' : ''}</label>`).join('')}
        <span class="seg"><button type="button" data-md="stage" class="${mode === 'stage' ? 'on' : ''}" ${anyCal ? '' : 'disabled title="Calibra antes las cabezas"'}>🎭 Escenario</button><button type="button" data-md="pt" class="${mode === 'pt' ? 'on' : ''}">↔ Pan y tilt</button></span></div>
      <div class="mv-main">
        <div class="mv-stage ${mode}" tabindex="0"><span class="mv-l t">${mode === 'stage' ? 'FONDO DEL ESCENARIO' : 'TILT ARRIBA'}</span><span class="mv-l b">${mode === 'stage' ? 'PÚBLICO' : 'TILT ABAJO'}</span><i class="mv-cross"></i>
          ${ms.map(f => { const p = where(f); return `<b class="mv-dot ${sel.has(f.id) ? 'on' : ''}" data-dot="${f.id}" style="left:${p.x * 100}%;top:${p.y * 100}%;--rc:${f.color || '#ff9900'}" title="${esc(f.name)}"></b>`; }).join('')}</div>
        <div class="mv-side">
          <label>Intensidad <b id="mvDimV">${Math.round((b.dim ?? 0) * 100)}%</b></label><input type="range" id="mvDim" min="0" max="100" value="${Math.round((b.dim ?? 0) * 100)}">
          <label>Color</label><div class="mv-sw">${(wheel ? wheel.slots.map(s => ({ c: s.color || '#ffffff', n: s.name })) : SW.map(c => ({ c, n: c }))).map(x => `<i data-col="${x.c}" title="${esc(x.n)}" style="background:${x.c}" class="${(b.color || '#ffffff').toLowerCase() === x.c.toLowerCase() ? 'on' : ''}"></i>`).join('')}${rgb && !wheel ? `<input type="color" id="mvCol" value="${b.color || '#ffffff'}">` : ''}</div>
          ${wheel ? '<div class="hint">Rueda de colores: solo los colores que trae la cabeza.</div>' : ''}
          ${gobo ? `<label>Gobo</label><div class="mv-gobo">${gobo.slots.map((s, i) => `<button type="button" data-gobo="${i}" class="${(b.gobo ?? 0) === i ? 'on' : ''}">${i ? esc(s.name.replace(/^Gobo\s*/i, '◎ ')) : '○ Sin gobo'}</button>`).join('')}</div>` : ''}
          ${zoom ? `<label>Zoom</label><input type="range" id="mvZoom" min="0" max="100" value="${Math.round((b.zoom ?? 0.5) * 100)}">` : ''}
          <div class="inline"><button type="button" data-a="spot">🔦 Spot al centro</button><button type="button" data-a="dark">⚫ Apagar</button></div>
        </div>
      </div>
      <h4>🎬 Escenas <span class="hint">posición + color + intensidad + gobo de todas las cabezas</span></h4>
      <div class="inline mv-scenes">${C().positions.map(p => `<span class="tag"><a href="#" data-go="${p.id}" title="Ir con fundido">▶ ${esc(p.name)}</a> <a href="#" data-upd="${p.id}" title="Guardar aquí lo que hay ahora">✎</a> <a href="#" data-del="${p.id}" title="Borrar">✕</a></span>`).join('') || '<span class="hint">Aún no hay escenas.</span>'}</div>
      <div class="inline"><button type="button" class="danger" data-a="save">📍 Guardar escena…</button> fundido al ir <input type="number" id="mvFade" min="0" max="30" step="0.5" value="${fade}" style="width:60px"> s <span class="hint">Úsalas en botones DMX, secuencias, shows y en la onda de un sonido («🎬 Cabezas móviles en la onda»).</span></div>
      <h4>⏺ Grabar movimiento</h4>
      <div class="inline"><select id="mvSnd" style="flex:1"><option value="">Sin sonido (graba hasta que pulses parar)</option>${sounds.map(s => `<option value="${s.id}" ${s.id === recSound ? 'selected' : ''}>🔊 Sobre «${esc(s.name)}» (suena desde el principio)</option>`).join('')}</select>
        ${M.rec ? '<button type="button" class="danger" data-a="stoprec">⏹ Parar y guardar</button>' : '<button type="button" class="danger" data-a="rec">⏺ Grabar</button>'}</div>
      ${C().tracks.length ? `<div class="inline mv-scenes">${C().tracks.map(t => `<span class="tag"><a href="#" data-play="${t.id}" title="Reproducir">▶ ${esc(t.name)} (${Math.round(t.dur)} s)</a> <a href="#" data-deltr="${t.id}" title="Borrar">✕</a></span>`).join('')}</div>` : ''}
    </div><footer><button type="button" class="left" data-a="cal">🎯 Calibrar escenario…</button><button value="ok" class="danger">Cerrar</button></footer></form>`;
    M.bind();
  };

  M.bind = () => {
    const dlg = M.dlg; const q = (x) => dlg.querySelector(x);
    dlg.querySelectorAll('[data-h]').forEach(c => c.onchange = () => { if (c.checked) sel.add(c.dataset.h); else sel.delete(c.dataset.h); took = false; M.draw(); });
    dlg.querySelectorAll('[data-md]').forEach(b => b.onclick = () => { mode = b.dataset.md; M.draw(); });
    const pad = q('.mv-stage');
    const aim = (x, y) => {
      take();
      for (const f of (cal ? [movers().find(m => m.id === cal.id)] : selected())) {
        const c = !cal && mode === 'stage' ? calOf(f.id) : null;
        const pt = c ? stageToPT(c, x, y) : { pan: clamp(x), tilt: clamp(1 - y) };
        send(f.id, pt); const p = cal ? { x: pt.pan, y: 1 - pt.tilt } : where(f);
        const dot = pad.querySelector(`[data-dot="${f.id}"]`); if (dot) { dot.style.left = p.x * 100 + '%'; dot.style.top = p.y * 100 + '%'; }
      }
    };
    const mv = (e) => { const r = pad.getBoundingClientRect(); aim((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height); };
    pad.onpointerdown = (e) => { pad.setPointerCapture(e.pointerId); pad.focus(); mv(e); pad.onpointermove = mv; };
    pad.onpointerup = () => { pad.onpointermove = null; };
    pad.onkeydown = (e) => {
      const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (!k) return;
      e.preventDefault(); const step = e.shiftKey ? 0.02 : 0.003;
      const f = cal ? movers().find(m => m.id === cal.id) : selected()[0]; if (!f) return;
      const p = cal ? { x: base(f.id).pan ?? 0.5, y: 1 - (base(f.id).tilt ?? 0.5) } : where(f);
      aim(clamp(p.x + k[0] * step), clamp(p.y + k[1] * step));
    };
    const all = (st) => { take(); for (const f of selected()) send(f.id, st); };
    q('#mvDim').oninput = (e) => { const v = Number(e.target.value) / 100; q('#mvDimV').textContent = e.target.value + '%'; all({ dim: v }); };
    dlg.querySelectorAll('[data-col]').forEach(i => i.onclick = () => { all({ color: i.dataset.col, ...(base(selected()[0]?.id || '').dim > 0 ? {} : { dim: 1 }) }); M.draw(); });
    q('#mvCol')?.addEventListener('input', (e) => all({ color: e.target.value }));
    dlg.querySelectorAll('[data-gobo]').forEach(b => b.onclick = () => { all({ gobo: Number(b.dataset.gobo) }); M.draw(); });
    q('#mvZoom')?.addEventListener('input', (e) => all({ zoom: Number(e.target.value) / 100 }));
    q('[data-a=spot]').onclick = () => { for (const f of selected()) { const c = calOf(f.id); send(f.id, { ...(c ? stageToPT(c, 0.5, 0.5) : { pan: 0.5, tilt: 0.5 }), dim: 1, color: '#ffffff', gobo: 0 }); } take(); M.draw(); };
    q('[data-a=dark]').onclick = () => { all({ dim: 0 }); M.draw(); };
    q('#mvFade').onchange = (e) => { fade = Math.max(0, Number(e.target.value) || 0); };
    q('[data-a=save]').onclick = async () => {
      const name = await api.prompt('Nombre de la escena (por ejemplo «Centro escenario», «Puerta izquierda», «Público»):', 'Escena ' + (C().positions.length + 1)); if (!name) return;
      C().positions.push({ id: api.uid(), name, fixtures: snapshot() }); api.dirty(); M.draw(); api.status('🎬 Escena guardada: «' + name + '»');
    };
    dlg.querySelectorAll('[data-upd]').forEach(a => a.onclick = (e) => { e.preventDefault(); const p = C().positions.find(x => x.id === a.dataset.upd); p.fixtures = snapshot(); api.dirty(); api.status('🎬 Escena «' + p.name + '» actualizada'); });
    dlg.querySelectorAll('[data-del]').forEach(a => a.onclick = (e) => { e.preventDefault(); C().positions.splice(C().positions.findIndex(x => x.id === a.dataset.del), 1); api.dirty(); M.draw(); });
    dlg.querySelectorAll('[data-go]').forEach(a => a.onclick = (e) => { e.preventDefault(); M.goScene(a.dataset.go); });
    dlg.querySelectorAll('[data-play]').forEach(a => a.onclick = (e) => { e.preventDefault(); took = false; D.stop('movers'); D.start('movers', { effect: 'track', trackId: a.dataset.play, fixtures: ['all'] }); });
    dlg.querySelectorAll('[data-deltr]').forEach(a => a.onclick = (e) => { e.preventDefault(); const tr = C().tracks; tr.splice(tr.findIndex(x => x.id === a.dataset.deltr), 1); api.dirty(); M.draw(); });
    q('#mvSnd').onchange = (e) => { recSound = e.target.value; };
    q('[data-a=rec]')?.addEventListener('click', () => M.startRec());
    q('[data-a=stoprec]')?.addEventListener('click', () => M.stopRec());
    q('[data-a=cal]').onclick = () => { const f = selected()[0] || movers()[0]; cal = { id: f.id, k: 0, pts: [] }; take(); M.draw(); };
    if (cal) M.bindCal();
  };
  const snapshot = () => { const o = {}; for (const f of movers()) { const b = base(f.id); o[f.id] = { pan: b.pan ?? 0.5, tilt: b.tilt ?? 0.5, dim: b.dim ?? 0, color: b.color || '#ffffff', ...(b.gobo != null ? { gobo: b.gobo } : {}), ...(b.zoom != null ? { zoom: b.zoom } : {}) }; } return o; };

  // Ir a una escena con fundido: el motor hace el fundido y luego la escena queda como estado de reposo.
  M.goScene = (id) => {
    const p = C().positions.find(x => x.id === id); if (!p) return;
    took = false; D.stop('movers');
    D.start('movers', { effect: 'scene', posId: id, fade, fixtures: Object.keys(p.fixtures || {}) });
    clearTimeout(M._sceneT);
    M._sceneT = setTimeout(() => { for (const [fid, st] of Object.entries(p.fixtures || {})) send(fid, st); D.stop('movers'); M.draw(); }, fade * 1000 + 80);
    api.status('🎬 ' + p.name);
  };

  // ---------- Calibración: la cabeza apunta a las 4 esquinas del escenario ----------
  M.calHtml = () => { const f = movers().find(m => m.id === cal.id); return `<div class="mv-cal"><b>🎯 Calibrar «${esc(f?.name || '')}» · esquina ${cal.k + 1} de 4</b><br>Enciende la cabeza (intensidad arriba) y, en el recuadro, mueve el punto hasta que la luz caiga en <b>${CORNERS[cal.k]}</b> del escenario. Afina con las flechas del teclado.
    <div class="inline"><button type="button" class="danger" data-c="next">${cal.k < 3 ? 'Esta esquina está bien ▶' : '✔ Terminar'}</button><button type="button" data-c="cancel">Cancelar</button>${calOf(cal.id) ? '<button type="button" data-c="clear">Borrar la calibración</button>' : ''}</div></div>`; };
  M.bindCal = () => {
    const q = (x) => M.dlg.querySelector(x);
    const pad = q('.mv-stage'); pad.classList.add('cal'); pad.querySelector('.mv-l.t').textContent = 'TILT ARRIBA'; pad.querySelector('.mv-l.b').textContent = 'TILT ABAJO';
    // En calibración el recuadro es pan/tilt directo de esa cabeza.
    const f = movers().find(m => m.id === cal.id); const b = base(f.id); const dot = pad.querySelector(`[data-dot="${f.id}"]`);
    if (dot) { dot.style.left = (b.pan ?? 0.5) * 100 + '%'; dot.style.top = (1 - (b.tilt ?? 0.5)) * 100 + '%'; }
    if (!(b.dim > 0)) send(f.id, { dim: 1, color: '#ffffff' });
    q('[data-c=next]').onclick = () => {
      cal.pts.push([b.pan ?? 0.5, b.tilt ?? 0.5]); cal.k++;
      if (cal.k >= 4) { C().cal[cal.id] = { pts: cal.pts }; api.status('🎯 Calibrada: ya puedes apuntar en el plano del escenario'); cal = null; mode = 'stage'; api.dirty(); }
      M.draw();
    };
    q('[data-c=cancel]').onclick = () => { cal = null; M.draw(); };
    q('[data-c=clear]')?.addEventListener('click', () => { delete C().cal[cal.id]; cal = null; api.dirty(); M.draw(); });
  };

  // ---------- Grabar ----------
  M.startRec = async () => {
    if (M.rec) return;
    const ids = movers().map(f => f.id); const RATE = 20;
    const rec = { t0: 0, rate: RATE, fx: Object.fromEntries(ids.map(id => [id, { p: [], t: [], d: [], c: [], g: [] }])), last: {}, soundId: recSound || null, sawPlay: false };
    M.rec = rec; took = false; take();
    if (rec.soundId) { const it = api.findItem(rec.soundId); if (it) { api.stopItem(it.id); await api.play(it); } }
    rec.t0 = performance.now();
    rec.timer = setInterval(() => {
      const t = (performance.now() - rec.t0) / 1000;
      for (const id of ids) {
        const b = base(id); const r = rec.fx[id];
        r.p.push(Math.round((b.pan ?? 0.5) * 1000)); r.t.push(Math.round((b.tilt ?? 0.5) * 1000)); r.d.push(Math.round((b.dim ?? 0) * 1000));
        const L = (rec.last[id] ||= {});
        if ((b.color || '#ffffff') !== L.c) { L.c = b.color || '#ffffff'; r.c.push([Math.round(t * 100) / 100, L.c]); }
        if ((b.gobo ?? 0) !== L.g) { L.g = b.gobo ?? 0; r.g.push([Math.round(t * 100) / 100, L.g]); }
      }
      // Grabando sobre un sonido: para sola cuando el sonido acaba.
      if (rec.soundId) { const playing = api.isPlaying(rec.soundId); if (playing) rec.sawPlay = true; else if (rec.sawPlay || t > 3) M.stopRec(); }
    }, 1000 / RATE);
    M.draw();
  };
  M.stopRec = async (silent) => {
    const rec = M.rec; if (!rec) return; clearInterval(rec.timer); M.rec = null;
    const dur = (performance.now() - rec.t0) / 1000;
    if (rec.soundId && !silent) api.stopItem(rec.soundId);
    if (silent || dur < 0.5) { M.draw(); return; }
    const snd = rec.soundId ? api.findItem(rec.soundId) : null;
    const name = await api.prompt('Nombre del movimiento grabado:', snd ? 'Movimiento de «' + snd.name + '»' : 'Movimiento ' + (C().tracks.length + 1));
    if (!name) { M.draw(); return; }
    const tr = { id: api.uid(), name, dur: Math.round(dur * 100) / 100, rate: rec.rate, fx: rec.fx, soundId: rec.soundId };
    C().tracks.push(tr); api.dirty();
    if (snd && await api.confirm(`¿Repetir este movimiento cada vez que suene «${snd.name}»?`, 'Se guarda en el botón: al lanzar el sonido, las cabezas harán lo mismo que acabas de grabar, a la vez que el audio.')) { snd.dmxTrack = tr.id; api.dirty(); api.render?.(); }
    api.status(`⏺ Grabado «${name}» (${Math.round(dur)} s)`); M.draw();
  };
  return M;
}
