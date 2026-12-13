// Terror Sound Launcher — interfaz
// © Sergio Moral. Todos los derechos reservados.
import { AudioEngine, channelNames, shortNames, layoutName } from './audio.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const fmt = (s) => { s = Math.max(0, s || 0); const m = Math.floor(s / 60); return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };
const basename = (p) => String(p).split(/[\\/]/).pop().replace(/\.[^.]+$/, '');

const COLORS = ['#2a0a08', '#5c0d07', '#891200', '#bf190d', '#db0000', '#f54e24', '#e86400', '#ff9900', '#3a2410', '#33363a', '#1e1e1e', '#4a4a4a', '#16324f', '#1d4d2b', '#3d1a4f', '#000000'];
const ACTIONS = {
  toggle: 'Toggle (lanza / para)',
  start: 'Start (lanza otra vez)',
  restart: 'Reiniciar desde el principio',
  fadein: 'Fade in',
  toggleFade: 'Toggle con fundido',
  crossfade: 'Crossfade (funde lo que suena)',
  stop: 'Parar',
  fadeout: 'Fundir hasta parar',
};

const engine = new AudioEngine();
let state = {
  filePath: localStorage.getItem('tsl.lastProject') || null,
  project: null,
  activeCat: 0,
  editing: false,
  launchMode: 'normal',
  missing: new Set(),
};

function newProject() {
  return {
    format: 'terror-sound-launcher', version: 1, name: 'Sin título', owner: 'Sergio Moral',
    settings: { masterVolume: 100, defaultFade: 2, cols: 6, rowHeight: 92 },
    outputs: [{ id: 'out1', name: 'Principal', deviceId: 'default', volume: 100 }],
    categories: [{ id: uid(), name: 'Sonidos', color: '#bf190d', items: [] }],
  };
}
function newItem(file, p = state.project) {
  return {
    id: uid(), name: basename(file), file, color: COLORS[1], volume: 100, loop: false,
    fadeIn: 0, fadeOut: p.settings.defaultFade, autoFadeOut: false, start: 0, end: 0, speed: 1, pan: 0,
    output: p.outputs[0]?.id, route: [], left: 'toggle', right: 'toggleFade', key: '', locked: false,
  };
}
const cat = () => state.project.categories[state.activeCat] || state.project.categories[0];
const allItems = () => state.project.categories.flatMap(c => c.items);
const status = (t) => { $('#status').textContent = t; };

// ---------------- Persistencia ----------------
let draftTimer;
function dirty() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => localStorage.setItem('tsl.draft', JSON.stringify({ filePath: state.filePath, project: state.project })), 400);
  renderTitle();
}
function renderTitle() {
  $('#projectName').textContent = (state.project.name || 'Sin título') + (state.filePath ? ` — ${state.filePath}` : '');
}
async function save(saveAs = false) {
  const p = await window.tsl.saveProject({ filePath: state.filePath, data: state.project, saveAs });
  if (p) {
    state.filePath = p; localStorage.setItem('tsl.lastProject', p);
    if (!state.project.name || state.project.name === 'Sin título') state.project.name = basename(p);
    dirty(); status('Proyecto guardado: ' + p);
  }
}
async function load(path) {
  const r = await window.tsl.openProject(path);
  if (!r) return false;
  state.filePath = r.filePath; state.project = normalize(r.data); state.activeCat = 0;
  localStorage.setItem('tsl.lastProject', r.filePath);
  await afterProjectChange();
  status('Proyecto abierto: ' + r.filePath);
  return true;
}
function normalize(p) {
  const base = newProject();
  p.settings = { ...base.settings, ...(p.settings || {}) };
  if (!p.outputs?.length) p.outputs = base.outputs;
  if (!p.categories?.length) p.categories = base.categories;
  for (const c of p.categories) { c.id ||= uid(); c.items ||= []; for (const it of c.items) Object.assign(it, { ...newItem(it.file || '', p), ...it }); }
  return p;
}
async function afterProjectChange() {
  engine.stopAll(0);
  await engine.setOutputs(state.project.outputs);
  engine.setMasterVolume(state.project.settings.masterVolume);
  $('#masterVol').value = state.project.settings.masterVolume; $('#masterVal').textContent = state.project.settings.masterVolume + '%';
  await checkMissing();
  render(); dirty(); renderMeters();
  engine.preload(cat().items).then(renderGrid);
}
async function checkMissing() {
  state.missing.clear();
  await Promise.all(allItems().map(async it => { if (!it.file || !(await window.tsl.fileExists(it.file))) state.missing.add(it.id); }));
}

// ---------------- Render ----------------
function render() { renderTabs(); renderGrid(); renderPlayers(); renderTitle(); }

function renderTabs() {
  const el = $('#tabs'); el.innerHTML = '';
  state.project.categories.forEach((c, i) => {
    const t = document.createElement('div');
    t.className = 'tab' + (i === state.activeCat ? ' active' : '');
    t.style.setProperty('--tab-color', c.color || '#33363a');
    t.textContent = `${c.name} (${c.items.length})`;
    t.onclick = () => { state.activeCat = i; renderTabs(); renderGrid(); engine.preload(c.items).then(renderGrid); };
    t.ondblclick = () => state.editing && editCategory(i);
    t.oncontextmenu = (e) => { e.preventDefault(); if (state.editing) editCategory(i); };
    // Soltar un botón sobre una pestaña lo mueve a esa categoría.
    t.ondragover = (e) => { if (dragItemId) { e.preventDefault(); t.classList.add('drop-target'); } };
    t.ondragleave = () => t.classList.remove('drop-target');
    t.ondrop = (e) => {
      t.classList.remove('drop-target');
      if (!dragItemId) return; e.preventDefault(); e.stopPropagation();
      const from = cat(); const idx = from.items.findIndex(x => x.id === dragItemId);
      if (idx < 0 || c === from) return;
      if (e.ctrlKey) c.items.push({ ...from.items[idx], id: uid() });
      else c.items.push(from.items.splice(idx, 1)[0]);
      dragItemId = null; dirty(); render();
    };
    el.appendChild(t);
  });
  if (state.editing) {
    const add = document.createElement('div'); add.className = 'tab add'; add.textContent = '+ Categoría';
    add.onclick = () => { state.project.categories.push({ id: uid(), name: 'Nueva categoría', color: COLORS[3], items: [] }); state.activeCat = state.project.categories.length - 1; dirty(); render(); editCategory(state.activeCat); };
    el.appendChild(add);
    const imp = document.createElement('div'); imp.className = 'tab add'; imp.textContent = '+ Desde carpeta';
    imp.onclick = importFolder; el.appendChild(imp);
  }
}

let dragItemId = null;
function renderGrid() {
  const g = $('#grid'); g.innerHTML = '';
  const s = state.project.settings;
  g.style.setProperty('--cols', s.cols); g.style.setProperty('--row-h', s.rowHeight + 'px');
  const c = cat();
  c.items.forEach((it) => {
    const d = document.createElement('div');
    d.className = 'pad';
    d.dataset.id = it.id;
    d.style.setProperty('--pad-color', it.color);
    if (state.missing.has(it.id)) d.classList.add('missing');
    if (engine.isPlaying(it.id)) d.classList.add('playing');
    const info = engine.info.get(it.file);
    const out = engine.output(it.output);
    const badges = [];
    if (info && info.channels > 2) badges.push(`<span class="badge surround" title="Archivo multicanal: cada canal sale por su altavoz">${layoutName(info.channels)}</span>`);
    if (it.route?.length && out) {
      const ok = it.route.filter(i => i < out.channels);
      badges.push(ok.length
        ? `<span class="badge route" title="Enviado a altavoces concretos">${ok.map(i => shortNames(out.channels)[i]).join('+')}</span>`
        : `<span class="badge route" title="Los altavoces elegidos no existen en esta salida: suena según el archivo">⚠ altavoces</span>`);
    }
    if (it.loop) badges.push('<span class="badge loop">↻</span>');
    if (state.project.outputs.length > 1 && out) badges.push(`<span class="badge">${esc(out.cfg.name)}</span>`);
    if (it.key) badges.push(`<span class="badge key">${esc(it.key)}</span>`);
    d.innerHTML = `<div class="meta">${badges.join('')}</div><div class="name">${esc(it.name)}</div><div class="progress"></div>`;
    d.onmousedown = (e) => {
      if (state.editing || e.button === 1) return;
      e.preventDefault();
      trigger(it, e.button === 2 ? it.right : it.left);
    };
    d.oncontextmenu = (e) => e.preventDefault();
    d.onclick = () => { if (state.editing) editItem(it); };
    d.draggable = state.editing;
    d.ondragstart = (e) => { dragItemId = it.id; e.dataTransfer.effectAllowed = 'copyMove'; e.dataTransfer.setData('text/plain', it.id); };
    d.ondragend = () => { dragItemId = null; };
    d.ondragover = (e) => { if (dragItemId && dragItemId !== it.id) { e.preventDefault(); d.classList.add('drag-over'); } };
    d.ondragleave = () => d.classList.remove('drag-over');
    d.ondrop = (e) => {
      d.classList.remove('drag-over');
      if (!dragItemId) return; e.preventDefault(); e.stopPropagation();
      const items = cat().items; const from = items.findIndex(x => x.id === dragItemId); const to = items.findIndex(x => x.id === it.id);
      if (from < 0 || to < 0) return;
      if (e.ctrlKey) items.splice(to, 0, { ...items[from], id: uid() });
      else { const [m] = items.splice(from, 1); items.splice(to, 0, m); }
      dragItemId = null; dirty(); renderGrid();
    };
    g.appendChild(d);
  });
  if (state.editing || c.items.length === 0) {
    const add = document.createElement('div'); add.className = 'pad add'; add.textContent = '+'; add.title = 'Añadir sonidos (o arrástralos aquí)';
    add.onclick = async () => { const files = await window.tsl.pickAudio(); addFiles(files); };
    g.appendChild(add);
  }
}

function renderPlayers() {
  const el = $('#players');
  const list = [...engine.players.values()];
  if (!list.length) { el.innerHTML = '<div class="empty">Nada sonando</div>'; return; }
  const ids = list.map(p => p.id).join(',');
  if (el.dataset.ids !== ids) {
    el.dataset.ids = ids; el.innerHTML = '';
    for (const p of list) {
      const d = document.createElement('div'); d.className = 'player'; d.dataset.pid = p.id;
      d.style.setProperty('--pc', p.item.color === '#000000' ? '#bf190d' : p.item.color);
      d.innerHTML = `<div class="row"><span class="t">${esc(p.item.name)}</span><span class="time"></span>
        <button data-a="fade" title="Fundir y parar">Fade</button><button data-a="stop" class="danger" title="Parar">■</button></div>
        <div class="pbar"><i></i></div><input type="range" min="0" max="100" value="${p.item.volume ?? 100}" title="Volumen de este reproductor">`;
      d.querySelector('[data-a=fade]').onclick = () => engine.stopPlayer(p.id, Number(p.item.fadeOut) || state.project.settings.defaultFade);
      d.querySelector('[data-a=stop]').onclick = () => engine.stopPlayer(p.id, 0);
      d.querySelector('input').oninput = (e) => engine.setPlayerVolume(p.id, e.target.value);
      el.appendChild(d);
    }
  }
}

function renderMeters() {
  const el = $('#meters'); el.innerHTML = '';
  for (const o of engine.outputs.values()) {
    const d = document.createElement('div'); d.className = 'meter'; d.dataset.out = o.cfg.id;
    d.innerHTML = `<span title="${esc(o.cfg.name)} · ${layoutName(o.channels)}">${esc(o.cfg.name)} ${layoutName(o.channels)}</span><div class="bar"><i></i></div>`;
    el.appendChild(d);
  }
}

// Bucle de animación: progreso de botones, reproductores y medidores.
function tick() {
  const playingItems = new Map();
  for (const p of engine.players.values()) {
    const pos = p.position();
    if (!p.stopping) playingItems.set(p.item.id, p.duration ? pos / p.duration : 0);
    const row = document.querySelector(`.player[data-pid="${p.id}"]`);
    if (row) {
      row.querySelector('.time').textContent = p.item.loop ? `↻ ${fmt(pos)}` : `-${fmt(p.duration - pos)}`;
      row.querySelector('.pbar i').style.width = (p.duration ? (pos / p.duration) * 100 : 0) + '%';
      row.classList.toggle('stopping', p.stopping);
    }
  }
  for (const pad of document.querySelectorAll('.pad[data-id]')) {
    const v = playingItems.get(pad.dataset.id);
    pad.classList.toggle('playing', v !== undefined);
    pad.querySelector('.progress').style.width = v !== undefined ? (v * 100) + '%' : '0';
  }
  for (const m of document.querySelectorAll('.meter')) {
    const o = engine.outputs.get(m.dataset.out);
    if (o) m.querySelector('i').style.width = Math.min(100, o.level() * 100) + '%';
  }
  requestAnimationFrame(tick);
}

// ---------------- Lanzar sonidos ----------------
async function trigger(it, action) {
  if (!it.file || state.missing.has(it.id)) { status('No se encuentra el archivo: ' + it.file); return; }
  engine.resumeAll();
  const fade = Number(it.fadeOut) || state.project.settings.defaultFade;
  const fadeIn = Number(it.fadeIn) || state.project.settings.defaultFade;
  const playing = engine.isPlaying(it.id);
  // Modos globales del panel lateral
  if (state.launchMode !== 'normal' && ['toggle', 'start', 'restart', 'fadein', 'toggleFade', 'crossfade'].includes(action)) {
    if (playing && (action === 'toggle' || action === 'toggleFade')) { engine.stopItem(it.id, fade); return; }
    if (state.launchMode === 'cross') engine.stopAll(fadeIn);
    return play(it, { fadeIn });
  }
  switch (action) {
    case 'toggle': return playing ? engine.stopItem(it.id, 0) : play(it, { fadeIn: Number(it.fadeIn) || 0 });
    case 'toggleFade': return playing ? engine.stopItem(it.id, fade) : play(it, { fadeIn });
    case 'start': return play(it, { fadeIn: Number(it.fadeIn) || 0 });
    case 'restart': engine.stopItem(it.id, 0); return play(it, { fadeIn: Number(it.fadeIn) || 0 });
    case 'fadein': return play(it, { fadeIn });
    case 'crossfade': engine.stopAll(fadeIn); return play(it, { fadeIn });
    case 'stop': return engine.stopItem(it.id, 0);
    case 'fadeout': return engine.stopItem(it.id, fade);
  }
}
async function play(it, opts) {
  try { await engine.play(it, opts); status(`▶ ${it.name}`); }
  catch (e) { status(`Error al reproducir «${it.name}»: ${e.message}`); }
}
engine.onChange = () => renderPlayers();

// ---------------- Añadir sonidos ----------------
async function addFiles(files) {
  if (!files?.length) return;
  const c = cat();
  for (const f of files) c.items.push(newItem(f));
  dirty(); await checkMissing(); render();
  status(`${files.length} sonido(s) añadidos a «${c.name}»`);
  engine.preload(c.items).then(renderGrid);
}
async function importFolder() {
  const r = await window.tsl.pickFolder(); if (!r) return;
  state.project.categories.push({ id: uid(), name: r.name, color: COLORS[3], items: r.files.map(f => newItem(f)) });
  state.activeCat = state.project.categories.length - 1;
  dirty(); await checkMissing(); render(); engine.preload(cat().items).then(renderGrid);
  status(`Categoría «${r.name}» creada con ${r.files.length} sonidos`);
}
const AUDIO_RE = /\.(wav|mp3|ogg|flac|m4a|aac|aif|aiff|opus|webm)$/i;
function setupDrop() {
  const wrap = $('#gridWrap'); let n = 0;
  const hasFiles = (e) => [...(e.dataTransfer?.types || [])].includes('Files');
  wrap.addEventListener('dragenter', (e) => { if (hasFiles(e)) { n++; wrap.classList.add('dragging'); } });
  wrap.addEventListener('dragleave', (e) => { if (hasFiles(e) && --n <= 0) { n = 0; wrap.classList.remove('dragging'); } });
  wrap.addEventListener('dragover', (e) => { if (hasFiles(e)) e.preventDefault(); });
  wrap.addEventListener('drop', (e) => {
    if (!hasFiles(e)) return;
    e.preventDefault(); n = 0; wrap.classList.remove('dragging');
    const files = [...e.dataTransfer.files].map(f => window.tsl.pathForFile(f)).filter(p => AUDIO_RE.test(p));
    addFiles(files);
  });
  document.addEventListener('dragover', (e) => e.preventDefault());
  document.addEventListener('drop', (e) => e.preventDefault());
}

// ---------------- Diálogo de botón ----------------
function editItem(it) {
  const dlg = $('#dlgItem');
  const outOpts = state.project.outputs.map(o => `<option value="${o.id}" ${o.id === it.output ? 'selected' : ''}>${esc(o.name)}</option>`).join('');
  const actOpts = (sel) => Object.entries(ACTIONS).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${v}</option>`).join('');
  dlg.innerHTML = `<form method="dialog" class="dlg">
    <header>Editar <em>botón</em></header>
    <div class="body">
      <div class="form">
        <label>Nombre</label><input type="text" name="name" value="${esc(it.name)}">
        <label>Archivo</label><div class="inline"><span class="fileinfo" style="flex:1;word-break:break-all">${esc(it.file)}</span><button type="button" data-a="file">Cambiar…</button></div>
        <label></label><div class="fileinfo" id="finfo">Analizando archivo…</div>
        <label>Color</label><div class="swatches">${COLORS.map(c => `<i style="background:${c}" data-c="${c}" class="${c === it.color ? 'on' : ''}"></i>`).join('')}</div>
        <label>Volumen (%)</label><div class="inline"><input type="range" name="volume" min="0" max="150" value="${it.volume}" style="flex:1"><input type="number" name="volumeN" min="0" max="150" value="${it.volume}" style="width:70px"></div>
        <label>Salida</label><select name="output">${outOpts}</select>
        <label>Altavoces</label><div id="routeBox" class="full"></div>
        <label>Panorama (estéreo)</label><input type="range" name="pan" min="-100" max="100" value="${it.pan || 0}">
        <label>Bucle</label><label class="inline"><input type="checkbox" name="loop" ${it.loop ? 'checked' : ''}> Repetir en bucle</label>
        <label>Fade in (s)</label><input type="number" name="fadeIn" min="0" step="0.1" value="${it.fadeIn}">
        <label>Fade out (s)</label><div class="inline"><input type="number" name="fadeOut" min="0" step="0.1" value="${it.fadeOut}" style="width:90px"><label class="inline"><input type="checkbox" name="autoFadeOut" ${it.autoFadeOut ? 'checked' : ''}> fundir solo al final</label></div>
        <label>Inicio / fin (s)</label><div class="inline"><input type="number" name="start" min="0" step="0.01" value="${it.start}" style="width:90px"> → <input type="number" name="end" min="0" step="0.01" value="${it.end}" style="width:90px"><span class="hint">0 = hasta el final</span></div>
        <label>Velocidad</label><input type="number" name="speed" min="0.25" max="4" step="0.05" value="${it.speed || 1}">
        <label>Clic izquierdo</label><select name="left">${actOpts(it.left)}</select>
        <label>Clic derecho</label><select name="right">${actOpts(it.right)}</select>
        <label>Tecla</label><div class="inline"><span class="keycap" id="keycap">${esc(it.key) || 'ninguna'}</span><button type="button" data-a="nokey">Quitar</button><span class="hint">Mayús + tecla = acción del clic derecho</span></div>
        <label>Bloqueado</label><label class="inline"><input type="checkbox" name="locked" ${it.locked ? 'checked' : ''}> No le afectan «Parar todo», «Fundir todo» ni los crossfades</label>
      </div>
    </div>
    <footer>
      <button type="button" class="danger left" data-a="del">Eliminar</button>
      <button type="button" data-a="dup">Duplicar</button>
      <button type="button" data-a="test">▶ Probar</button>
      <button value="cancel">Cancelar</button>
      <button value="ok" class="danger">Guardar</button>
    </footer></form>`;
  const f = dlg.querySelector('form');
  let color = it.color, key = it.key, file = it.file, route = [...(it.route || [])];
  f.volume.oninput = () => { f.volumeN.value = f.volume.value; };
  f.volumeN.oninput = () => { f.volume.value = f.volumeN.value; };
  dlg.querySelectorAll('.swatches i').forEach(s => s.onclick = () => { color = s.dataset.c; dlg.querySelectorAll('.swatches i').forEach(x => x.classList.toggle('on', x === s)); });
  const showInfo = async () => {
    const fi = $('#finfo', dlg);
    try {
      const inf = await engine.probe(file, f.output.value);
      if (!inf) { fi.textContent = 'No hay salida de audio disponible.'; return; }
      const out = engine.output(f.output.value);
      let txt = `<b>${layoutName(inf.channels)}</b> · ${fmt(inf.duration)} · ${inf.sampleRate} Hz.`;
      if (inf.channels > 2 && out.channels >= inf.channels) txt += ` Cada canal del archivo saldrá por su altavoz (${shortNames(inf.channels).join(' ')}).`;
      else if (inf.channels > 2) txt += ` <span style="color:var(--red)">La salida «${esc(out.cfg.name)}» solo tiene ${out.channels} canales: el sonido se mezclará. Configura la tarjeta en 5.1 en Windows.</span>`;
      fi.innerHTML = txt;
    } catch (e) { fi.textContent = 'No se pudo leer el archivo: ' + e.message; }
  };
  const renderRoute = () => {
    const out = engine.output(f.output.value); const n = out ? out.channels : 2;
    const names = channelNames(n);
    $('#routeBox', dlg).innerHTML = `<div class="hint" style="margin-bottom:6px">Sin marcar = según el archivo (un WAV 5.1 usa sus 6 altavoces). Marca uno o varios para enviar el sonido solo ahí. Salida actual: ${layoutName(n)}.</div>
      <div class="chgrid">${names.map((nm, i) => `<label><input type="checkbox" data-ch="${i}" ${route.includes(i) ? 'checked' : ''}> ${nm}</label>`).join('')}</div>`;
    $('#routeBox', dlg).querySelectorAll('input').forEach(cb => cb.onchange = () => {
      route = [...$('#routeBox', dlg).querySelectorAll('input:checked')].map(x => Number(x.dataset.ch));
    });
  };
  f.output.onchange = () => { route = []; renderRoute(); showInfo(); };
  renderRoute(); showInfo();
  const kc = $('#keycap', dlg);
  kc.onclick = () => {
    kc.classList.add('listening'); kc.textContent = 'Pulsa una tecla…';
    const h = (e) => { e.preventDefault(); e.stopPropagation(); if (e.key !== 'Escape') key = normKey(e); kc.textContent = key || 'ninguna'; kc.classList.remove('listening'); window.removeEventListener('keydown', h, true); };
    window.addEventListener('keydown', h, true);
  };
  dlg.querySelector('[data-a=nokey]').onclick = () => { key = ''; kc.textContent = 'ninguna'; };
  dlg.querySelector('[data-a=file]').onclick = async () => {
    const fs = await window.tsl.pickAudio(); if (fs[0]) { file = fs[0]; engine.forget(file); dlg.querySelector('.fileinfo').textContent = file; showInfo(); }
  };
  const collect = () => ({
    ...it, name: f.name.value.trim() || basename(file), file, color, volume: Number(f.volumeN.value), output: f.output.value, route,
    pan: Number(f.pan.value), loop: f.loop.checked, fadeIn: Number(f.fadeIn.value), fadeOut: Number(f.fadeOut.value), autoFadeOut: f.autoFadeOut.checked,
    start: Number(f.start.value), end: Number(f.end.value), speed: Number(f.speed.value) || 1, left: f.left.value, right: f.right.value, key, locked: f.locked.checked,
  });
  dlg.querySelector('[data-a=test]').onclick = () => { const tmp = collect(); tmp.id = 'preview'; engine.stopItem('preview'); engine.play(tmp, { fadeIn: 0 }).catch(e => status(e.message)); };
  dlg.querySelector('[data-a=del]').onclick = async () => {
    if (await window.tsl.confirm({ message: `¿Eliminar el botón «${it.name}»?`, detail: 'El archivo de sonido no se borra del disco.' }) !== 0) return;
    const items = cat().items; items.splice(items.indexOf(it), 1); dlg.close(); dirty(); render();
  };
  dlg.querySelector('[data-a=dup]').onclick = () => { const items = cat().items; items.splice(items.indexOf(it) + 1, 0, { ...collect(), id: uid(), name: it.name + ' (copia)' }); dlg.close(); dirty(); render(); };
  dlg.onclose = async () => {
    engine.stopItem('preview');
    if (dlg.returnValue !== 'ok') return;
    Object.assign(it, collect()); dirty(); await checkMissing(); render();
  };
  dlg.returnValue = ''; dlg.showModal();
}

function normKey(e) {
  let k = e.code.startsWith('Key') ? e.code.slice(3) : e.code.startsWith('Digit') ? e.code.slice(5) : e.code.startsWith('Numpad') ? 'Num' + e.code.slice(6) : e.code;
  if (e.ctrlKey) k = 'Ctrl+' + k;
  if (e.altKey) k = 'Alt+' + k;
  return k;
}

// ---------------- Diálogo de categoría ----------------
function editCategory(i) {
  const c = state.project.categories[i]; const dlg = $('#dlgCategory');
  dlg.innerHTML = `<form method="dialog" class="dlg"><header>Categoría</header><div class="body"><div class="form">
    <label>Nombre</label><input type="text" name="name" value="${esc(c.name)}">
    <label>Color</label><div class="swatches">${COLORS.map(x => `<i style="background:${x}" data-c="${x}" class="${x === c.color ? 'on' : ''}"></i>`).join('')}</div>
    <label>Botones</label><label class="inline"><input type="checkbox" name="paint"> Dar a todos sus botones el color de la categoría</label>
    <label>Ordenar</label><div class="inline"><button type="button" data-a="az">A → Z</button><button type="button" data-a="za">Z → A</button></div>
  </div></div><footer>
    <button type="button" class="danger left" data-a="del">Eliminar categoría</button>
    <button value="cancel">Cancelar</button><button value="ok" class="danger">Guardar</button></footer></form>`;
  let color = c.color;
  dlg.querySelectorAll('.swatches i').forEach(s => s.onclick = () => { color = s.dataset.c; dlg.querySelectorAll('.swatches i').forEach(x => x.classList.toggle('on', x === s)); });
  dlg.querySelector('[data-a=az]').onclick = () => { c.items.sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true })); dirty(); render(); };
  dlg.querySelector('[data-a=za]').onclick = () => { c.items.sort((a, b) => b.name.localeCompare(a.name, 'es', { numeric: true })); dirty(); render(); };
  dlg.querySelector('[data-a=del]').onclick = async () => {
    if (state.project.categories.length < 2) { status('Debe quedar al menos una categoría'); return; }
    if (await window.tsl.confirm({ message: `¿Eliminar la categoría «${c.name}» y sus ${c.items.length} botones?`, detail: 'Los archivos de sonido no se borran del disco.' }) !== 0) return;
    state.project.categories.splice(i, 1); state.activeCat = 0; dlg.close(); dirty(); render();
  };
  dlg.onclose = () => {
    if (dlg.returnValue !== 'ok') return;
    c.name = dlg.querySelector('[name=name]').value.trim() || c.name; c.color = color;
    if (dlg.querySelector('[name=paint]').checked) c.items.forEach(x => x.color = color);
    dirty(); render();
  };
  dlg.returnValue = ''; dlg.showModal();
}

// ---------------- Diálogo de salidas ----------------
async function editOutputs() {
  const dlg = $('#dlgOutputs');
  let devices = [];
  try { devices = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audiooutput'); } catch {}
  const draw = () => {
    dlg.innerHTML = `<form method="dialog" class="dlg"><header>Salidas de <em>audio</em> y altavoces</header><div class="body">
      <div class="hint">Cada salida lógica va a una tarjeta o dispositivo. Para WAV 5.1, configura la tarjeta como <b>5.1</b> en Windows
      (Configuración de sonido → dispositivo → Configurar altavoces). El programa abre la tarjeta con todos sus canales y cada canal del archivo
      sale por su altavoz. Usa los botones de prueba para identificar cada altavoz.</div>
      <div id="outs" style="display:flex;flex-direction:column;gap:10px"></div>
      <div class="form"><label>Fundido por defecto (s)</label><input type="number" id="defFade" min="0" step="0.1" value="${state.project.settings.defaultFade}">
      <label>Columnas de la rejilla</label><input type="number" id="cols" min="1" max="16" value="${state.project.settings.cols}">
      <label>Alto de botón (px)</label><input type="number" id="rowH" min="40" max="240" value="${state.project.settings.rowHeight}"></div>
    </div><footer><button type="button" class="left" data-a="add">+ Añadir salida</button><button type="button" data-a="refresh">Actualizar dispositivos</button><button value="ok" class="danger">Cerrar</button></footer></form>`;
    const box = $('#outs', dlg);
    state.project.outputs.forEach((cfg, idx) => {
      const o = engine.outputs.get(cfg.id);
      const n = o ? o.channels : 2;
      const card = document.createElement('div'); card.className = 'out-card';
      const devOpts = [`<option value="default">Predeterminado de Windows</option>`, ...devices.filter(d => d.deviceId !== 'default').map(d =>
        `<option value="${esc(d.deviceId)}" ${d.deviceId === cfg.deviceId ? 'selected' : ''}>${esc(d.label || 'Dispositivo ' + d.deviceId.slice(0, 6))}</option>`)].join('');
      card.innerHTML = `<div class="form">
        <label>Nombre</label><input type="text" data-k="name" value="${esc(cfg.name)}">
        <label>Dispositivo</label><select data-k="deviceId">${devOpts}</select>
        <label>Volumen (%)</label><input type="range" data-k="volume" min="0" max="150" value="${cfg.volume ?? 100}">
        <label>Canales</label><div><b style="color:var(--orange)">${layoutName(n)}</b> (${n} canales) ${o?.error ? `<span style="color:var(--red)">${esc(o.error)}</span>` : ''}</div>
        <label>Probar altavoz</label><div class="tests">${channelNames(n).map((nm, i) => `<button type="button" data-test="${i}">🔊 ${nm}</button>`).join('')}</div>
      </div>${idx > 0 ? '<div style="text-align:right"><button type="button" class="danger" data-a="rm">Quitar salida</button></div>' : ''}`;
      card.querySelectorAll('[data-k]').forEach(inp => inp.onchange = inp.oninput = async (e) => {
        const k = inp.dataset.k; cfg[k] = k === 'volume' ? Number(inp.value) : inp.value;
        if (k === 'deviceId') { cfg.deviceLabel = inp.selectedOptions[0]?.textContent; await engine.setOutputs(state.project.outputs); renderMeters(); draw(); }
        else if (e.type === 'input' || k === 'volume') engine.output(cfg.id)?.updateVolume();
        dirty();
      });
      card.querySelectorAll('[data-test]').forEach(b => b.onclick = () => { engine.resumeAll(); engine.outputs.get(cfg.id)?.testChannel(Number(b.dataset.test)); });
      card.querySelector('[data-a=rm]')?.addEventListener('click', async () => {
        state.project.outputs.splice(idx, 1);
        for (const it of allItems()) if (it.output === cfg.id) it.output = state.project.outputs[0].id;
        await engine.setOutputs(state.project.outputs); renderMeters(); dirty(); draw();
      });
      box.appendChild(card);
    });
    dlg.querySelector('[data-a=add]').onclick = async () => {
      state.project.outputs.push({ id: 'out' + uid(), name: 'Salida ' + (state.project.outputs.length + 1), deviceId: 'default', volume: 100 });
      await engine.setOutputs(state.project.outputs); renderMeters(); dirty(); draw();
    };
    dlg.querySelector('[data-a=refresh]').onclick = async () => { devices = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audiooutput'); for (const o of engine.outputs.values()) await o.open(); engine.decoded.clear(); renderMeters(); draw(); };
    $('#defFade', dlg).onchange = (e) => { state.project.settings.defaultFade = Number(e.target.value) || 0; dirty(); };
    $('#cols', dlg).onchange = (e) => { state.project.settings.cols = Math.max(1, Math.min(16, Number(e.target.value) || 6)); dirty(); renderGrid(); };
    $('#rowH', dlg).onchange = (e) => { state.project.settings.rowHeight = Math.max(40, Math.min(240, Number(e.target.value) || 92)); dirty(); renderGrid(); };
  };
  draw();
  dlg.onclose = () => render();
  dlg.returnValue = ''; dlg.showModal();
}

async function about() {
  const { version } = await window.tsl.appInfo();
  const dlg = $('#dlgAbout');
  dlg.innerHTML = `<form method="dialog" class="dlg"><header>Acerca de</header><div class="body about">
    <div class="logo">TERROR<span>SOUND</span>LAUNCHER</div>
    <div>Versión ${esc(version)}</div>
    <div>Propietario y autor del programa</div>
    <div class="owner">Sergio Moral</div>
    <div class="hint">Lanzador de sonidos para espectáculos, eventos y pasajes del terror.<br>
    Admite WAV 5.1/7.1 multicanal con salida a cada altavoz, varias tarjetas de sonido y envío a altavoces concretos.</div>
    <div class="hint"><b>Atajos:</b> Esc parar todo · F fundir todo · Ctrl+S guardar · Ctrl+O abrir · Ctrl+E editar · Tab / Ctrl+Tab categorías · tecla asignada = clic izq. · Mayús+tecla = clic der.</div>
    <div class="hint">© Sergio Moral. Todos los derechos reservados.</div>
  </div><footer><button value="ok" class="danger">Cerrar</button></footer></form>`;
  dlg.showModal();
}

// ---------------- Teclado ----------------
function setupKeys() {
  window.addEventListener('keydown', (e) => {
    if (document.querySelector('dialog[open]')) return;
    if (e.target.matches('input, select, textarea')) return;
    if (e.ctrlKey && e.code === 'KeyS') { e.preventDefault(); return save(e.shiftKey); }
    if (e.ctrlKey && e.code === 'KeyO') { e.preventDefault(); return load(); }
    if (e.ctrlKey && e.code === 'KeyE') { e.preventDefault(); return toggleEdit(); }
    if (e.code === 'Escape') { e.preventDefault(); engine.stopAll(0); return; }
    if (e.code === 'Tab') {
      e.preventDefault(); const n = state.project.categories.length;
      state.activeCat = (state.activeCat + (e.ctrlKey || e.shiftKey ? n - 1 : 1)) % n; renderTabs(); renderGrid(); return;
    }
    if (e.repeat) return;
    const k = normKey(e);
    const it = cat().items.find(x => x.key === k) || allItems().find(x => x.key === k);
    if (it) { e.preventDefault(); return trigger(it, e.shiftKey ? it.right : it.left); }
    if (e.code === 'KeyF' && !e.ctrlKey && !e.altKey) { engine.stopAll(state.project.settings.defaultFade); }
  });
}

function toggleEdit() {
  state.editing = !state.editing;
  document.body.classList.toggle('editing', state.editing);
  $('#btnEdit').classList.toggle('on', state.editing);
  $('#btnEdit').textContent = state.editing ? 'Editando' : 'Editar';
  status(state.editing ? 'Modo edición: pulsa un botón para editarlo, arrástralo para moverlo (Ctrl = duplicar), suelta sonidos para añadirlos.' : 'Modo directo');
  render();
}

// ---------------- Arranque ----------------
async function init() {
  $('#ver').textContent = 'v' + (await window.tsl.appInfo()).version;
  $('#btnNew').onclick = async () => {
    if (await window.tsl.confirm({ message: '¿Crear un proyecto nuevo?', detail: 'Guarda antes el actual si tiene cambios.' }) !== 0) return;
    state.filePath = null; state.project = newProject(); state.activeCat = 0; localStorage.removeItem('tsl.lastProject'); await afterProjectChange();
  };
  $('#btnOpen').onclick = () => load();
  $('#btnSave').onclick = (e) => save(e.shiftKey);
  $('#btnOutputs').onclick = editOutputs;
  $('#btnEdit').onclick = toggleEdit;
  $('#btnAbout').onclick = about;
  $('#btnStopAll').onclick = () => engine.stopAll(0);
  $('#btnFadeAll').onclick = () => engine.stopAll(state.project.settings.defaultFade);
  $('#masterVol').oninput = (e) => { state.project.settings.masterVolume = Number(e.target.value); $('#masterVal').textContent = e.target.value + '%'; engine.setMasterVolume(e.target.value); dirty(); };
  document.querySelectorAll('#launchMode button').forEach(b => b.onclick = () => {
    state.launchMode = b.dataset.mode; document.querySelectorAll('#launchMode button').forEach(x => x.classList.toggle('on', x === b));
  });
  setupDrop(); setupKeys();
  document.addEventListener('pointerdown', () => engine.resumeAll(), { capture: true });

  // Recupera el último proyecto o el borrador (por si la app se cerró de golpe).
  let ok = false;
  const draft = JSON.parse(localStorage.getItem('tsl.draft') || 'null');
  if (draft?.project) { state.project = normalize(draft.project); state.filePath = draft.filePath; ok = true; }
  else if (state.filePath) { try { ok = await load(state.filePath); } catch { ok = false; } }
  if (!ok) state.project = newProject();
  await afterProjectChange();
  requestAnimationFrame(tick);
  window.__tsl = { engine, state, trigger }; // para pruebas automáticas
}
init();
