// Terror Sound Launcher — interfaz
// © Sergio Moral. Todos los derechos reservados.
import { AudioEngine, channelNames, shortNames, layoutName, MOTIONS } from './audio.js';
import { Sequencer, STEP_ACTIONS } from './sequencer.js';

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
const GROUP_MODES = {
  all: 'Simultáneo (todos a la vez)',
  random: 'Aleatorio (uno al azar, nunca el mismo dos veces seguidas)',
  shuffle: 'Barajado (uno distinto cada vez hasta agotar la lista)',
  sequential: 'En orden (el siguiente cada vez)',
};
const TYPE_LABEL = { sound: 'Sonido', group: 'Grupo', sequence: 'Secuencia' };

const engine = new AudioEngine();
let state = {
  filePath: localStorage.getItem('tsl.lastProject') || null,
  project: null,
  activeCat: 0,
  editing: false,
  launchMode: 'normal',
  missing: new Set(),
  remoteClients: 0,
};

function newProject() {
  return {
    format: 'terror-sound-launcher', version: 2, name: 'Sin título', owner: 'Sergio Moral',
    settings: { masterVolume: 100, defaultFade: 2, cols: 6, rowHeight: 92, keepAwake: true },
    outputs: [{ id: 'out1', name: 'Principal', deviceId: 'default', volume: 100, role: 'main' }],
    categories: [{ id: uid(), name: 'Sonidos', color: '#bf190d', items: [] }],
  };
}
function baseItem(p = state.project) {
  return {
    id: uid(), type: 'sound', name: '', color: COLORS[1], volume: 100, loop: false,
    fadeIn: 0, fadeOut: p.settings.defaultFade, autoFadeOut: false, start: 0, end: 0, speed: 1, pan: 0,
    output: p.outputs[0]?.id, route: [], left: 'toggle', right: 'toggleFade', key: '', locked: false,
    motion: 'none', motionTime: 6, varyPitch: 0, varyVol: 0,
  };
}
function newItem(file, p = state.project) { return { ...baseItem(p), name: basename(file), file }; }
function newGroup() { return { ...baseItem(), type: 'group', name: 'Grupo nuevo', color: '#3d1a4f', mode: 'random', children: [], delayMin: 0, delayMax: 0, left: 'start' }; }
function newSequence() { return { ...baseItem(), type: 'sequence', name: 'Secuencia nueva', color: '#1d4d2b', steps: [], repeat: 0, left: 'toggle', right: 'fadeout' }; }

const cat = () => state.project.categories[state.activeCat] || state.project.categories[0];
const allItems = () => state.project.categories.flatMap(c => c.items);
const findItem = (id) => allItems().find(x => x.id === id);
const status = (t) => { $('#status').textContent = t; };

// ---------------- Persistencia ----------------
let draftTimer;
function dirty() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => localStorage.setItem('tsl.draft', JSON.stringify({ filePath: state.filePath, project: state.project })), 400);
  renderTitle();
  publishState();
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
  for (const o of p.outputs) o.role ||= 'main';
  if (!p.categories?.length) p.categories = base.categories;
  for (const c of p.categories) {
    c.id ||= uid(); c.items ||= [];
    for (const it of c.items) {
      const def = it.type === 'group' ? newGroup() : it.type === 'sequence' ? newSequence() : newItem(it.file || '', p);
      Object.assign(it, { ...def, ...it });
    }
  }
  return p;
}
async function afterProjectChange() {
  sequencer.stopAllRuns(0);
  engine.stopAll(0);
  await engine.setOutputs(state.project.outputs);
  engine.setMasterVolume(state.project.settings.masterVolume);
  $('#masterVol').value = state.project.settings.masterVolume; $('#masterVal').textContent = state.project.settings.masterVolume + '%';
  window.tsl.keepAwake(state.project.settings.keepAwake !== false);
  await checkMissing();
  if (cat().hidden && !state.editing) state.activeCat = Math.max(0, state.project.categories.findIndex(c => !c.hidden));
  render(); dirty(); renderMeters();
  engine.preload(cat().items).then(renderGrid);
}
async function checkMissing() {
  state.missing.clear();
  await Promise.all(allItems().filter(it => it.type === 'sound').map(async it => {
    if (!it.file || !(await window.tsl.fileExists(it.file))) state.missing.add(it.id);
  }));
}

// ---------------- Render ----------------
function render() { renderTabs(); renderGrid(); renderPlayers(); renderTitle(); renderGo(); publishState(); }

function visibleCats() { return state.project.categories.map((c, i) => ({ c, i })).filter(x => state.editing || !x.c.hidden); }

function renderTabs() {
  const el = $('#tabs'); el.innerHTML = '';
  for (const { c, i } of visibleCats()) {
    const t = document.createElement('div');
    t.className = 'tab' + (i === state.activeCat ? ' active' : '') + (c.hidden ? ' hidden-cat' : '');
    t.style.setProperty('--tab-color', c.color || '#33363a');
    t.textContent = `${c.hidden ? '🔒 ' : ''}${c.name} (${c.items.length})`;
    t.title = c.hidden ? 'Categoría oculta (biblioteca): solo se ve en modo edición y no aparece en el mando' : '';
    t.onclick = () => { state.activeCat = i; renderTabs(); renderGrid(); engine.preload(c.items).then(renderGrid); };
    t.ondblclick = () => state.editing && editCategory(i);
    t.oncontextmenu = (e) => { e.preventDefault(); if (state.editing) editCategory(i); };
    // Soltar un botón sobre una pestaña lo mueve a esa categoría (Ctrl = copia).
    t.ondragover = (e) => { if (dragItemId) { e.preventDefault(); t.classList.add('drop-target'); } };
    t.ondragleave = () => t.classList.remove('drop-target');
    t.ondrop = (e) => {
      t.classList.remove('drop-target');
      if (!dragItemId) return; e.preventDefault(); e.stopPropagation();
      const from = cat(); const idx = from.items.findIndex(x => x.id === dragItemId);
      if (idx < 0 || c === from) return;
      if (e.ctrlKey) c.items.push({ ...structuredClone(from.items[idx]), id: uid() });
      else c.items.push(from.items.splice(idx, 1)[0]);
      dragItemId = null; dirty(); render();
    };
    el.appendChild(t);
  }
  if (state.editing) {
    const add = document.createElement('div'); add.className = 'tab add'; add.textContent = '+ Categoría';
    add.onclick = () => { state.project.categories.push({ id: uid(), name: 'Nueva categoría', color: COLORS[3], items: [] }); state.activeCat = state.project.categories.length - 1; dirty(); render(); editCategory(state.activeCat); };
    el.appendChild(add);
    const imp = document.createElement('div'); imp.className = 'tab add'; imp.textContent = '+ Desde carpeta';
    imp.onclick = importFolder; el.appendChild(imp);
  }
}

let dragItemId = null;
function isActive(it) { return engine.isPlaying(it.id) || sequencer.isRunning(it.id); }
function renderGrid() {
  const g = $('#grid'); g.innerHTML = '';
  const s = state.project.settings;
  g.style.setProperty('--cols', s.cols); g.style.setProperty('--row-h', s.rowHeight + 'px');
  const c = cat();
  const waiting = new Set(sequencer.waiting().map(w => w.id));
  c.items.forEach((it) => {
    const d = document.createElement('div');
    d.className = 'pad';
    d.dataset.id = it.id;
    d.style.setProperty('--pad-color', it.color);
    if (state.missing.has(it.id)) d.classList.add('missing');
    if (isActive(it)) d.classList.add('playing');
    if (waiting.has(it.id)) d.classList.add('waiting');
    const badges = [];
    if (it.type === 'group') badges.push(`<span class="badge type" title="${esc(GROUP_MODES[it.mode])}">${it.mode === 'all' ? '⧉ SIMULT.' : it.mode === 'sequential' ? '→ ORDEN' : '🎲 AZAR'} ${it.children?.length || 0}</span>`);
    if (it.type === 'sequence') badges.push(`<span class="badge type" title="Secuencia de ${it.steps?.length || 0} pasos">▶▶ SEC ${it.steps?.length || 0}${Number(it.repeat) === -1 ? ' ↻' : ''}</span>`);
    if (it.type === 'sound') {
      const info = engine.info.get(it.file);
      const out = engine.output(it.output);
      if (info && info.channels > 2) badges.push(`<span class="badge surround" title="Archivo multicanal: cada canal sale por su altavoz">${layoutName(info.channels)}</span>`);
      if (it.motion && it.motion !== 'none') badges.push(`<span class="badge route" title="${esc(MOTIONS[it.motion]?.label)}">⟳ mov.</span>`);
      else if (it.route?.length && out) {
        const ok = it.route.filter(i => i < out.channels);
        badges.push(ok.length
          ? `<span class="badge route" title="Enviado a altavoces concretos">${ok.map(i => shortNames(out.channels)[i]).join('+')}</span>`
          : `<span class="badge route" title="Los altavoces elegidos no existen en esta salida: suena según el archivo">⚠ altavoces</span>`);
      }
      if (it.loop) badges.push('<span class="badge loop">↻</span>');
      if (state.project.outputs.length > 1 && out) badges.push(`<span class="badge">${esc(out.cfg.name)}</span>`);
    }
    if (it.locked) badges.push('<span class="badge" title="Protegido: no le afectan Parar todo ni Fundir todo">🔒</span>');
    if (it.key) badges.push(`<span class="badge key">${esc(it.key)}</span>`);
    d.innerHTML = `<div class="meta">${badges.join('')}</div><div class="name">${esc(it.name)}</div><div class="progress"></div>`;
    d.onmousedown = (e) => {
      if (state.editing || e.button === 1) return;
      e.preventDefault();
      if (e.altKey && e.button === 0) return preview(it);
      trigger(it, e.button === 2 ? it.right : it.left);
    };
    d.oncontextmenu = (e) => e.preventDefault();
    d.onclick = () => { if (state.editing) editAny(it); };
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
      if (e.ctrlKey) items.splice(to, 0, { ...structuredClone(items[from]), id: uid() });
      else { const [m] = items.splice(from, 1); items.splice(to, 0, m); }
      dragItemId = null; dirty(); renderGrid();
    };
    g.appendChild(d);
  });
  if (state.editing || c.items.length === 0) {
    const add = document.createElement('div'); add.className = 'pad add'; add.textContent = '+'; add.title = 'Añadir sonidos, un grupo o una secuencia (o arrastra archivos aquí)';
    add.onclick = addChooser;
    g.appendChild(add);
  }
}

function renderPlayers() {
  const el = $('#players');
  const list = [...engine.players.values()];
  const runs = [...sequencer.runs.values()];
  if (!list.length && !runs.length) { el.innerHTML = '<div class="empty">Nada sonando</div>'; el.dataset.ids = ''; return; }
  const ids = runs.map(r => 's' + r.seq.id).concat(list.map(p => p.id)).join(',') + '|' + engine.soloId;
  if (el.dataset.ids === ids) return;
  el.dataset.ids = ids; el.innerHTML = '';
  for (const r of runs) {
    const d = document.createElement('div'); d.className = 'player seq';
    d.innerHTML = `<div class="row"><span class="t">▶▶ ${esc(r.seq.name)}</span><span class="time seqstep"></span>
      <button data-a="stop" class="danger" title="Parar la secuencia y fundir sus sonidos">■</button></div>`;
    d.dataset.seq = r.seq.id;
    d.querySelector('[data-a=stop]').onclick = () => sequencer.stop(r.seq.id, true, state.project.settings.defaultFade);
    el.appendChild(d);
  }
  for (const p of list) {
    const d = document.createElement('div'); d.className = 'player' + (engine.soloId === p.id ? ' solo' : '') + (p.preview ? ' preview' : ''); d.dataset.pid = p.id;
    d.style.setProperty('--pc', p.item.color === '#000000' ? '#bf190d' : p.item.color);
    d.innerHTML = `<div class="row"><span class="t">${p.preview ? '🎧 ' : ''}${esc(p.item.name)}</span><span class="time"></span>
      <button data-a="solo" title="Solo: silencia los demás mientras está activo">S</button>
      <button data-a="fade" title="Fundir y parar">Fade</button><button data-a="stop" class="danger" title="Parar">■</button></div>
      <div class="pbar"><i></i></div><input type="range" min="0" max="150" value="${p.item.volume ?? 100}" title="Volumen de este reproductor">`;
    d.querySelector('[data-a=solo]').onclick = () => engine.solo(p.id);
    d.querySelector('[data-a=fade]').onclick = () => engine.stopPlayer(p.id, Number(p.item.fadeOut) || state.project.settings.defaultFade);
    d.querySelector('[data-a=stop]').onclick = () => engine.stopPlayer(p.id, 0);
    d.querySelector('input').oninput = (e) => engine.setPlayerVolume(p.id, e.target.value);
    el.appendChild(d);
  }
}

function renderGo() {
  const w = sequencer.waiting();
  const b = $('#btnGo');
  b.classList.toggle('armed', w.length > 0);
  $('#goInfo').textContent = w.length ? `${w[0].name}: ${w[0].next}` : 'Enter';
}

function renderMeters() {
  const el = $('#meters'); el.innerHTML = '';
  for (const o of engine.outputs.values()) {
    const d = document.createElement('div'); d.className = 'meter'; d.dataset.out = o.cfg.id;
    d.innerHTML = `<span title="${esc(o.cfg.name)} · ${layoutName(o.channels)}">${o.cfg.role === 'preview' ? '🎧 ' : ''}${esc(o.cfg.name)} ${layoutName(o.channels)}</span><div class="bar"><i></i></div>`;
    el.appendChild(d);
  }
}

// Bucle de animación: progreso de botones, reproductores y medidores.
let lastStatus = 0;
function tick(ts) {
  const playingItems = new Map();
  for (const p of engine.players.values()) {
    const pos = p.position();
    const prog = p.duration ? pos / p.duration : 0;
    if (!p.stopping) { playingItems.set(p.item.id, prog); if (p.parent) playingItems.set(p.parent, Math.max(prog, playingItems.get(p.parent) || 0)); }
    const row = document.querySelector(`.player[data-pid="${p.id}"]`);
    if (row) {
      row.querySelector('.time').textContent = p.item.loop ? `↻ ${fmt(pos)}` : `-${fmt(p.duration - pos)}`;
      row.querySelector('.pbar i').style.width = (prog * 100) + '%';
      row.classList.toggle('stopping', p.stopping);
    }
  }
  for (const r of sequencer.runs.values()) {
    playingItems.set(r.seq.id, r.seq.steps.length ? r.idx / r.seq.steps.length : 0);
    const row = document.querySelector(`.player[data-seq="${r.seq.id}"] .seqstep`);
    if (row) row.textContent = r.waitingGo ? 'espera GO' : `paso ${Math.min(r.idx + 1, r.seq.steps.length)}/${r.seq.steps.length}`;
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
  if (state.remoteClients > 0 && ts - lastStatus > 250) { lastStatus = ts; publishStatus(playingItems); }
  requestAnimationFrame(tick);
}

// ---------------- Lanzar ----------------
async function playItem(it, opts = {}) {
  if (it.type === 'group') return sequencer.playGroup(it, opts);
  if (it.type === 'sequence') { if (!sequencer.isRunning(it.id)) sequencer.start(it); return []; }
  if (!it.file || state.missing.has(it.id)) { status('No se encuentra el archivo: ' + it.file); return []; }
  try { const p = await engine.play(it, opts); status(`▶ ${it.name}`); return [p]; }
  catch (e) { status(`Error al reproducir «${it.name}»: ${e.message}`); return []; }
}
function stopItem(id, fade = 0) {
  const it = findItem(id);
  if (it?.type === 'sequence') sequencer.stop(id, true, fade || state.project.settings.defaultFade);
  else engine.stopItem(id, fade);
}
function stopEverything(fade = 0, exceptSeq = null) {
  for (const [id, run] of [...sequencer.runs]) if (id !== exceptSeq && !run.seq.locked) sequencer.stop(id, false);
  engine.stopAll(fade);
}

async function trigger(it, action) {
  engine.resumeAll();
  const fade = Number(it.fadeOut) || state.project.settings.defaultFade;
  const fadeIn = Number(it.fadeIn) || state.project.settings.defaultFade;
  const playing = isActive(it);
  if (it.type === 'sequence') {
    if (['stop'].includes(action)) return sequencer.stop(it.id, true, 0.05);
    if (['fadeout'].includes(action)) return sequencer.stop(it.id, true, fade);
    if (['restart'].includes(action)) { sequencer.stop(it.id, true, 0.05); return sequencer.start(it); }
    if (playing) return sequencer.stop(it.id, true, action === 'toggleFade' ? fade : 0.05);
    if (action === 'crossfade' || state.launchMode === 'cross') stopEverything(fadeIn);
    return sequencer.start(it);
  }
  // Modos globales del panel lateral
  if (state.launchMode !== 'normal' && ['toggle', 'start', 'restart', 'fadein', 'toggleFade', 'crossfade'].includes(action)) {
    if (playing && (action === 'toggle' || action === 'toggleFade')) { stopItem(it.id, fade); return; }
    if (state.launchMode === 'cross') stopEverything(fadeIn);
    return playItem(it, { fadeIn });
  }
  switch (action) {
    case 'toggle': return playing ? stopItem(it.id, 0) : playItem(it, { fadeIn: Number(it.fadeIn) || 0 });
    case 'toggleFade': return playing ? stopItem(it.id, fade) : playItem(it, { fadeIn });
    case 'start': return playItem(it, { fadeIn: Number(it.fadeIn) || 0 });
    case 'restart': stopItem(it.id, 0); return playItem(it, { fadeIn: Number(it.fadeIn) || 0 });
    case 'fadein': return playItem(it, { fadeIn });
    case 'crossfade': stopEverything(fadeIn); return playItem(it, { fadeIn });
    case 'stop': return stopItem(it.id, 0);
    case 'fadeout': return stopItem(it.id, fade);
  }
}
// Preescucha (Alt + clic): suena solo por la salida de preescucha (auriculares).
function preview(it) {
  const pv = engine.previewOutput();
  if (!pv) { status('No hay salida de preescucha. Añade una en Salidas con el rol «Preescucha».'); return; }
  if (it.type !== 'sound') { status('La preescucha es para sonidos sueltos.'); return; }
  const cur = [...engine.players.values()].find(p => p.item.id === it.id && p.preview && !p.stopping);
  if (cur) return engine.stopPlayer(cur.id, 0.1);
  engine.play(it, { outputId: pv.cfg.id }).then(() => status(`🎧 Preescucha: ${it.name}`)).catch(e => status(e.message));
}

const sequencer = new Sequencer({
  engine, findItem, playItem, stopItem,
  stopAll: (fade, except) => stopEverything(fade, except),
  onChange: () => { renderPlayers(); renderGo(); for (const pad of document.querySelectorAll('.pad[data-id]')) pad.classList.toggle('waiting', sequencer.waiting().some(w => w.id === pad.dataset.id)); },
});
engine.onChange = () => renderPlayers();

// ---------------- Añadir ----------------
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
function addChooser() {
  const dlg = $('#dlgCategory');
  dlg.innerHTML = `<form method="dialog" class="dlg"><header>Añadir <em>botón</em></header><div class="body chooser">
    <button value="sound"><b>🔊 Sonidos</b><span>Uno o varios archivos (WAV 5.1, MP3, OGG, FLAC…). También puedes arrastrarlos a la rejilla.</span></button>
    <button value="group"><b>🎲 Grupo</b><span>Un botón que lanza un sonido al azar de una lista (gritos variados) o varios a la vez.</span></button>
    <button value="sequence"><b>▶▶ Secuencia (cues con GO)</b><span>Pasos con esperas aleatorias, GO, bucles y fundidos: «cuervo cada 10–30 s», «susto → espera → golpe».</span></button>
  </div><footer><button value="cancel">Cancelar</button></footer></form>`;
  dlg.onclose = async () => {
    const v = dlg.returnValue;
    if (v === 'sound') { addFiles(await window.tsl.pickAudio()); }
    if (v === 'group') { const g = newGroup(); cat().items.push(g); dirty(); render(); editGroup(g, true); }
    if (v === 'sequence') { const s = newSequence(); cat().items.push(s); dirty(); render(); editSequence(s, true); }
  };
  dlg.returnValue = ''; dlg.showModal();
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

// ---------------- Utilidades de diálogos ----------------
const actOpts = (sel) => Object.entries(ACTIONS).map(([k, v]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${v}</option>`).join('');
const swatches = (sel) => `<div class="swatches">${COLORS.map(c => `<i style="background:${c}" data-c="${c}" class="${c === sel ? 'on' : ''}"></i>`).join('')}</div>`;
function bindSwatches(dlg, set) { dlg.querySelectorAll('.swatches i').forEach(s => s.onclick = () => { set(s.dataset.c); dlg.querySelectorAll('.swatches i').forEach(x => x.classList.toggle('on', x === s)); }); }
function itemOptions(sel, { exclude, types = ['sound', 'group', 'sequence'], empty = '' } = {}) {
  let html = empty ? `<option value="">${empty}</option>` : '';
  for (const c of state.project.categories) {
    const its = c.items.filter(x => x.id !== exclude && types.includes(x.type));
    if (!its.length) continue;
    html += `<optgroup label="${esc((c.hidden ? '🔒 ' : '') + c.name)}">${its.map(x => `<option value="${x.id}" ${x.id === sel ? 'selected' : ''}>${esc(x.name)}${x.type !== 'sound' ? ` (${TYPE_LABEL[x.type]})` : ''}</option>`).join('')}</optgroup>`;
  }
  return html;
}
function keyCapture(dlg, initial, onSet) {
  const kc = $('.keycap', dlg); let key = initial;
  kc.onclick = () => {
    kc.classList.add('listening'); kc.textContent = 'Pulsa una tecla…';
    const h = (e) => { e.preventDefault(); e.stopPropagation(); if (e.key !== 'Escape') key = normKey(e); kc.textContent = key || 'ninguna'; kc.classList.remove('listening'); onSet(key); window.removeEventListener('keydown', h, true); };
    window.addEventListener('keydown', h, true);
  };
  $('[data-a=nokey]', dlg).onclick = () => { key = ''; kc.textContent = 'ninguna'; onSet(''); };
}
const commonFields = (it) => `
  <label>Nombre</label><input type="text" name="name" value="${esc(it.name)}">
  <label>Color</label>${swatches(it.color)}
  <label>Clic izquierdo</label><select name="left">${actOpts(it.left)}</select>
  <label>Clic derecho</label><select name="right">${actOpts(it.right)}</select>
  <label>Tecla</label><div class="inline"><span class="keycap">${esc(it.key) || 'ninguna'}</span><button type="button" data-a="nokey">Quitar</button><span class="hint">Mayús + tecla = acción del clic derecho</span></div>
  <label>Protegido</label><label class="inline"><input type="checkbox" name="locked" ${it.locked ? 'checked' : ''}> No le afectan «Parar todo», «Fundir todo» ni los crossfades (ambientes de fondo)</label>`;
function commonFooter() {
  return `<footer><button type="button" class="danger left" data-a="del">Eliminar</button><button type="button" data-a="dup">Duplicar</button>
    <button type="button" data-a="test">▶ Probar</button><button value="cancel">Cancelar</button><button value="ok" class="danger">Guardar</button></footer>`;
}
function bindCommon(dlg, it, collect, isNew) {
  dlg.querySelector('[data-a=del]').onclick = async () => {
    const used = allItems().filter(x => (x.children || []).includes(it.id) || (x.steps || []).some(s => s.target === it.id));
    const detail = used.length ? `Lo usan: ${used.map(x => x.name).join(', ')}.` : 'El archivo de sonido no se borra del disco.';
    if (await window.tsl.confirm({ message: `¿Eliminar «${it.name}»?`, detail }) !== 0) return;
    for (const c of state.project.categories) { const i = c.items.indexOf(it); if (i >= 0) c.items.splice(i, 1); }
    dlg.returnValue = 'deleted'; dlg.close(); dirty(); render();
  };
  dlg.querySelector('[data-a=dup]').onclick = () => {
    const items = cat().items; items.splice(items.indexOf(it) + 1, 0, { ...structuredClone(collect()), id: uid(), name: it.name + ' (copia)' });
    dlg.returnValue = 'dup'; dlg.close(); dirty(); render();
  };
  dlg.addEventListener('close', () => {
    if (isNew && dlg.returnValue === 'cancel') { const items = cat().items; const i = items.indexOf(it); if (i >= 0) items.splice(i, 1); dirty(); render(); }
  }, { once: true });
}
function editAny(it) { if (it.type === 'group') editGroup(it); else if (it.type === 'sequence') editSequence(it); else editItem(it); }

// ---------------- Diálogo de sonido ----------------
function editItem(it) {
  const dlg = $('#dlgItem');
  const outOpts = state.project.outputs.map(o => `<option value="${o.id}" ${o.id === it.output ? 'selected' : ''}>${esc(o.name)}${o.role === 'preview' ? ' (preescucha)' : ''}</option>`).join('');
  const motOpts = Object.entries(MOTIONS).map(([k, v]) => `<option value="${k}" ${k === (it.motion || 'none') ? 'selected' : ''}>${v.label}</option>`).join('');
  dlg.innerHTML = `<form method="dialog" class="dlg">
    <header>Editar <em>sonido</em></header>
    <div class="body"><div class="form">
      ${commonFields(it)}
      <label>Archivo</label><div class="inline"><span class="fileinfo fpath" style="flex:1;word-break:break-all">${esc(it.file)}</span><button type="button" data-a="file">Cambiar…</button></div>
      <label></label><div class="fileinfo" id="finfo">Analizando archivo…</div>
      <label>Volumen (%)</label><div class="inline"><input type="range" name="volume" min="0" max="150" value="${it.volume}" style="flex:1"><input type="number" name="volumeN" min="0" max="150" value="${it.volume}" style="width:70px"></div>
      <label>Salida</label><select name="output">${outOpts}</select>
      <h4 class="full">Altavoces y movimiento</h4>
      <label>Movimiento surround</label><div class="inline"><select name="motion" style="flex:1">${motOpts}</select><input type="number" name="motionTime" min="0.5" step="0.5" value="${it.motionTime || 6}" style="width:80px" title="Segundos por recorrido"> s</div>
      <label></label><div class="hint">El sonido (mezclado a mono) se desplaza entre los altavoces: perfecto para algo que rodea al público o pasa por detrás. Necesita una salida 5.1/7.1 (en estéreo va de izquierda a derecha).</div>
      <label>Altavoces fijos</label><div id="routeBox" class="full"></div>
      <label>Panorama (estéreo)</label><input type="range" name="pan" min="-100" max="100" value="${it.pan || 0}">
      <h4 class="full">Reproducción</h4>
      <label>Bucle</label><label class="inline"><input type="checkbox" name="loop" ${it.loop ? 'checked' : ''}> Repetir en bucle</label>
      <label>Fade in (s)</label><input type="number" name="fadeIn" min="0" step="0.1" value="${it.fadeIn}">
      <label>Fade out (s)</label><div class="inline"><input type="number" name="fadeOut" min="0" step="0.1" value="${it.fadeOut}" style="width:90px"><label class="inline"><input type="checkbox" name="autoFadeOut" ${it.autoFadeOut ? 'checked' : ''}> fundir solo al final</label></div>
      <label>Inicio / fin (s)</label><div class="inline"><input type="number" name="start" min="0" step="0.01" value="${it.start}" style="width:90px"> → <input type="number" name="end" min="0" step="0.01" value="${it.end}" style="width:90px"><span class="hint">0 = hasta el final</span></div>
      <label>Velocidad</label><input type="number" name="speed" min="0.25" max="4" step="0.05" value="${it.speed || 1}">
      <label>Variación aleatoria</label><div class="inline">tono ± <input type="number" name="varyPitch" min="0" max="50" step="1" value="${it.varyPitch || 0}" style="width:64px"> % · volumen ± <input type="number" name="varyVol" min="0" max="12" step="0.5" value="${it.varyVol || 0}" style="width:64px"> dB</div>
      <label></label><div class="hint">Cada vez suena un poco distinto: ideal para gritos, golpes y pasos repetidos.</div>
    </div></div>
    ${commonFooter()}</form>`;
  const f = dlg.querySelector('form');
  let color = it.color, key = it.key, file = it.file, route = [...(it.route || [])];
  bindSwatches(dlg, (c) => { color = c; });
  keyCapture(dlg, key, (k) => { key = k; });
  f.volume.oninput = () => { f.volumeN.value = f.volume.value; };
  f.volumeN.oninput = () => { f.volume.value = f.volumeN.value; };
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
    $('#routeBox', dlg).innerHTML = `<div class="hint" style="margin-bottom:6px">Sin marcar = según el archivo (un WAV 5.1 usa sus 6 altavoces). Marca uno o varios para enviar el sonido solo ahí. Salida actual: ${layoutName(n)}.</div>
      <div class="chgrid">${channelNames(n).map((nm, i) => `<label><input type="checkbox" data-ch="${i}" ${route.includes(i) ? 'checked' : ''}> ${nm}</label>`).join('')}</div>`;
    $('#routeBox', dlg).querySelectorAll('input').forEach(cb => cb.onchange = () => {
      route = [...$('#routeBox', dlg).querySelectorAll('input:checked')].map(x => Number(x.dataset.ch));
    });
  };
  f.output.onchange = () => { route = []; renderRoute(); showInfo(); };
  renderRoute(); showInfo();
  dlg.querySelector('[data-a=file]').onclick = async () => {
    const fs = await window.tsl.pickAudio(); if (fs[0]) { file = fs[0]; engine.forget(file); $('.fpath', dlg).textContent = file; showInfo(); }
  };
  const collect = () => ({
    ...it, name: f.name.value.trim() || basename(file), file, color, volume: Number(f.volumeN.value), output: f.output.value, route,
    pan: Number(f.pan.value), loop: f.loop.checked, fadeIn: Number(f.fadeIn.value), fadeOut: Number(f.fadeOut.value), autoFadeOut: f.autoFadeOut.checked,
    start: Number(f.start.value), end: Number(f.end.value), speed: Number(f.speed.value) || 1, left: f.left.value, right: f.right.value, key, locked: f.locked.checked,
    motion: f.motion.value, motionTime: Number(f.motionTime.value) || 6, varyPitch: Number(f.varyPitch.value) || 0, varyVol: Number(f.varyVol.value) || 0,
  });
  dlg.querySelector('[data-a=test]').onclick = () => {
    const tmp = collect(); tmp.id = 'preview'; engine.stopItem('preview');
    engine.play(tmp, { fadeIn: 0 }).catch(e => status(e.message));
  };
  bindCommon(dlg, it, collect, false);
  dlg.onclose = async () => {
    engine.stopItem('preview');
    if (dlg.returnValue !== 'ok') return;
    Object.assign(it, collect()); dirty(); await checkMissing(); render();
  };
  dlg.returnValue = ''; dlg.showModal();
}

// ---------------- Diálogo de grupo ----------------
function editGroup(it, isNew = false) {
  const dlg = $('#dlgItem');
  let children = [...(it.children || [])];
  dlg.innerHTML = `<form method="dialog" class="dlg">
    <header>Editar <em>grupo</em></header>
    <div class="body"><div class="form">
      ${commonFields(it)}
      <label>Modo</label><select name="mode">${Object.entries(GROUP_MODES).map(([k, v]) => `<option value="${k}" ${k === it.mode ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <label>Retraso aleatorio (s)</label><div class="inline"><input type="number" name="delayMin" min="0" step="0.1" value="${it.delayMin || 0}" style="width:80px"> a <input type="number" name="delayMax" min="0" step="0.1" value="${it.delayMax || 0}" style="width:80px"><span class="hint">solo en «Simultáneo»: cada sonido entra con su propio retraso</span></div>
      <h4 class="full">Sonidos del grupo</h4>
      <div class="full inline"><select id="addChild" style="flex:1">${itemOptions('', { exclude: it.id, types: ['sound', 'group'], empty: '— elige un sonido para añadirlo —' })}</select><select id="addCat" style="width:200px"><option value="">+ Toda una categoría…</option>${state.project.categories.map((c, i) => `<option value="${i}">${esc((c.hidden ? '🔒 ' : '') + c.name)}</option>`).join('')}</select></div>
      <div class="full list" id="kids"></div>
    </div></div>${commonFooter()}</form>`;
  const f = dlg.querySelector('form');
  let color = it.color, key = it.key;
  bindSwatches(dlg, (c) => { color = c; }); keyCapture(dlg, key, (k) => { key = k; });
  const draw = () => {
    $('#kids', dlg).innerHTML = children.length ? children.map((id, i) => { const x = findItem(id); return `<div class="li"><span>${i + 1}. ${esc(x?.name || '(eliminado)')}</span><button type="button" data-up="${i}">↑</button><button type="button" data-rm="${i}">✕</button></div>`; }).join('')
      : '<div class="hint">Añade sonidos con el desplegable. Truco: guárdalos en una categoría oculta para que no ocupen la rejilla.</div>';
    $('#kids', dlg).querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { children.splice(Number(b.dataset.rm), 1); draw(); });
    $('#kids', dlg).querySelectorAll('[data-up]').forEach(b => b.onclick = () => { const i = Number(b.dataset.up); if (i > 0) { [children[i - 1], children[i]] = [children[i], children[i - 1]]; draw(); } });
  };
  $('#addChild', dlg).onchange = (e) => { if (e.target.value) { children.push(e.target.value); e.target.value = ''; draw(); } };
  $('#addCat', dlg).onchange = (e) => {
    const c = state.project.categories[Number(e.target.value)]; e.target.value = '';
    if (!c) return;
    for (const x of c.items) if (x.type === 'sound' && !children.includes(x.id)) children.push(x.id);
    draw();
  };
  draw();
  const collect = () => ({ ...it, name: f.name.value.trim() || 'Grupo', color, key, left: f.left.value, right: f.right.value, locked: f.locked.checked,
    mode: f.mode.value, delayMin: Number(f.delayMin.value) || 0, delayMax: Number(f.delayMax.value) || 0, children: [...children] });
  dlg.querySelector('[data-a=test]').onclick = () => { const g = collect(); g.id = 'preview'; engine.stopItem('preview'); sequencer.playGroup(g, { parent: 'preview' }); };
  bindCommon(dlg, it, collect, isNew);
  dlg.onclose = () => { engine.stopItem('preview'); if (dlg.returnValue === 'ok') { Object.assign(it, collect()); dirty(); render(); } };
  dlg.returnValue = ''; dlg.showModal();
}

// ---------------- Diálogo de secuencia ----------------
function editSequence(it, isNew = false) {
  const dlg = $('#dlgItem');
  let steps = structuredClone(it.steps || []);
  dlg.innerHTML = `<form method="dialog" class="dlg">
    <header>Editar <em>secuencia</em> (cues)</header>
    <div class="body"><div class="form">
      ${commonFields(it)}
      <label>Repetir</label><select name="repeat">
        <option value="0" ${Number(it.repeat) === 0 ? 'selected' : ''}>Una vez</option>
        <option value="-1" ${Number(it.repeat) === -1 ? 'selected' : ''}>En bucle hasta que la pares</option>
        ${[1, 2, 3, 5, 10].map(n => `<option value="${n}" ${Number(it.repeat) === n ? 'selected' : ''}>${n + 1} veces</option>`).join('')}
      </select>
    </div>
    <h4>Pasos</h4>
    <div class="hint">Cada paso: espera un tiempo aleatorio entre mín. y máx., y después hace su acción. «GO» = espera a que pulses GO (Enter, botón GO o el móvil). «Hasta el final» = no sigue hasta que termine el sonido.</div>
    <div id="steps" class="steps"></div>
    <div class="inline"><button type="button" data-a="add">+ Añadir paso</button><button type="button" data-a="crow">Plantilla: sonido a intervalos aleatorios</button><button type="button" data-a="scare">Plantilla: susto con GO</button></div>
    </div>${commonFooter()}</form>`;
  const f = dlg.querySelector('form');
  let color = it.color, key = it.key;
  bindSwatches(dlg, (c) => { color = c; }); keyCapture(dlg, key, (k) => { key = k; });
  const needsTarget = (a) => ['play', 'playFade', 'stop', 'fade'].includes(a);
  const draw = () => {
    const box = $('#steps', dlg);
    box.innerHTML = steps.length ? '' : '<div class="hint">Sin pasos todavía.</div>';
    steps.forEach((s, i) => {
      const row = document.createElement('div'); row.className = 'step';
      row.innerHTML = `<span class="n">${i + 1}</span>
        <select data-k="action">${Object.entries(STEP_ACTIONS).map(([k, v]) => `<option value="${k}" ${k === s.action ? 'selected' : ''}>${v}</option>`).join('')}</select>
        <select data-k="target" ${needsTarget(s.action) ? '' : 'disabled'}>${itemOptions(s.target, { exclude: it.id, empty: '— elige —' })}</select>
        <label title="Espera aleatoria antes del paso (segundos)">⏱ <input type="number" data-k="delayMin" min="0" step="0.1" value="${s.delayMin || 0}">–<input type="number" data-k="delayMax" min="0" step="0.1" value="${s.delayMax || 0}"> s</label>
        <label title="Duración del fundido">fade <input type="number" data-k="fade" min="0" step="0.1" value="${s.fade ?? 2}"></label>
        <label><input type="checkbox" data-k="waitGo" ${s.waitGo ? 'checked' : ''}> GO</label>
        <label><input type="checkbox" data-k="waitEnd" ${s.waitEnd ? 'checked' : ''}> hasta el final</label>
        <button type="button" data-a="up">↑</button><button type="button" data-a="rm">✕</button>`;
      row.querySelectorAll('[data-k]').forEach(inp => inp.onchange = () => {
        const k = inp.dataset.k;
        s[k] = inp.type === 'checkbox' ? inp.checked : inp.type === 'number' ? Number(inp.value) : inp.value;
        if (k === 'action') draw();
      });
      row.querySelector('[data-a=up]').onclick = () => { if (i > 0) { [steps[i - 1], steps[i]] = [steps[i], steps[i - 1]]; draw(); } };
      row.querySelector('[data-a=rm]').onclick = () => { steps.splice(i, 1); draw(); };
      box.appendChild(row);
    });
  };
  const newStep = (o = {}) => ({ action: 'play', target: '', delayMin: 0, delayMax: 0, fade: 2, waitGo: false, waitEnd: false, ...o });
  dlg.querySelector('[data-a=add]').onclick = () => { steps.push(newStep()); draw(); };
  dlg.querySelector('[data-a=crow]').onclick = () => { steps = [newStep({ delayMin: 10, delayMax: 30, waitEnd: true })]; f.repeat.value = '-1'; draw(); status('Elige el sonido del paso 1. Sonará cada 10–30 s hasta que pares la secuencia.'); };
  dlg.querySelector('[data-a=scare]').onclick = () => { steps = [newStep({ action: 'play', waitGo: true }), newStep({ action: 'play', delayMin: 1, delayMax: 3 }), newStep({ action: 'fadeAll', waitGo: true, fade: 3 })]; f.repeat.value = '0'; draw(); status('Plantilla: GO → susto → 1–3 s → golpe → GO → fundir todo. Elige los sonidos.'); };
  draw();
  const collect = () => ({ ...it, name: f.name.value.trim() || 'Secuencia', color, key, left: f.left.value, right: f.right.value, locked: f.locked.checked, repeat: Number(f.repeat.value), steps: structuredClone(steps) });
  dlg.querySelector('[data-a=test]').onclick = () => { const s = collect(); dlg.returnValue = 'ok'; Object.assign(it, s); dlg.close(); sequencer.start(it); };
  bindCommon(dlg, it, collect, isNew);
  dlg.onclose = () => { if (dlg.returnValue === 'ok') { Object.assign(it, collect()); dirty(); render(); } };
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
    <label>Color</label>${swatches(c.color)}
    <label>Oculta</label><label class="inline"><input type="checkbox" name="hidden" ${c.hidden ? 'checked' : ''}> Categoría biblioteca: solo se ve en modo edición y no sale en el mando (para los sonidos que usan grupos y secuencias)</label>
    <label>Botones</label><label class="inline"><input type="checkbox" name="paint"> Dar a todos sus botones el color de la categoría</label>
    <label>Ordenar</label><div class="inline"><button type="button" data-a="az">A → Z</button><button type="button" data-a="za">Z → A</button></div>
  </div></div><footer>
    <button type="button" class="danger left" data-a="del">Eliminar categoría</button>
    <button value="cancel">Cancelar</button><button value="ok" class="danger">Guardar</button></footer></form>`;
  let color = c.color;
  bindSwatches(dlg, (x) => { color = x; });
  dlg.querySelector('[data-a=az]').onclick = () => { c.items.sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true })); dirty(); render(); };
  dlg.querySelector('[data-a=za]').onclick = () => { c.items.sort((a, b) => b.name.localeCompare(a.name, 'es', { numeric: true })); dirty(); render(); };
  dlg.querySelector('[data-a=del]').onclick = async () => {
    if (state.project.categories.length < 2) { status('Debe quedar al menos una categoría'); return; }
    if (await window.tsl.confirm({ message: `¿Eliminar la categoría «${c.name}» y sus ${c.items.length} botones?`, detail: 'Los archivos de sonido no se borran del disco.' }) !== 0) return;
    state.project.categories.splice(i, 1); state.activeCat = 0; dlg.close(); dirty(); render();
  };
  dlg.onclose = () => {
    if (dlg.returnValue !== 'ok') return;
    c.name = dlg.querySelector('[name=name]').value.trim() || c.name; c.color = color; c.hidden = dlg.querySelector('[name=hidden]').checked;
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
    dlg.innerHTML = `<form method="dialog" class="dlg"><header>Salidas de <em>audio</em> y ajustes</header><div class="body">
      <div class="hint">Cada salida va a una tarjeta o dispositivo. Para WAV 5.1, la tarjeta debe estar en <b>5.1</b> en Windows (Configuración de sonido → dispositivo → Configurar altavoces).
      <b>Ojo con S/PDIF (óptico/coaxial):</b> solo lleva estéreo sin comprimir; el 5.1 por S/PDIF depende de que el driver lo codifique (Dolby Digital Live/DTS). Si no salen 6 canales, usa la salida analógica de la tarjeta.
      Rol «Preescucha»: Alt + clic en un botón lo escucha solo por ahí (auriculares).</div>
      <div id="outs" style="display:flex;flex-direction:column;gap:10px"></div>
      <div class="form"><label>Fundido por defecto (s)</label><input type="number" id="defFade" min="0" step="0.1" value="${state.project.settings.defaultFade}">
      <label>Columnas de la rejilla</label><input type="number" id="cols" min="1" max="16" value="${state.project.settings.cols}">
      <label>Alto de botón (px)</label><input type="number" id="rowH" min="40" max="240" value="${state.project.settings.rowHeight}">
      <label>Pantalla encendida</label><label class="inline"><input type="checkbox" id="awake" ${state.project.settings.keepAwake !== false ? 'checked' : ''}> Evitar que el PC apague la pantalla o se suspenda durante el espectáculo</label></div>
    </div><footer><button type="button" class="left" data-a="add">+ Añadir salida</button><button type="button" data-a="refresh">Actualizar dispositivos</button><button value="ok" class="danger">Cerrar</button></footer></form>`;
    const box = $('#outs', dlg);
    state.project.outputs.forEach((cfg, idx) => {
      const o = engine.outputs.get(cfg.id);
      const n = o ? o.channels : 2;
      const card = document.createElement('div'); card.className = 'out-card' + (cfg.role === 'preview' ? ' preview' : '');
      const devOpts = [`<option value="default">Predeterminado de Windows</option>`, ...devices.filter(d => d.deviceId !== 'default').map(d =>
        `<option value="${esc(d.deviceId)}" ${d.deviceId === cfg.deviceId ? 'selected' : ''}>${esc(d.label || 'Dispositivo ' + d.deviceId.slice(0, 6))}</option>`)].join('');
      card.innerHTML = `<div class="form">
        <label>Nombre</label><input type="text" data-k="name" value="${esc(cfg.name)}">
        <label>Rol</label><select data-k="role"><option value="main" ${cfg.role !== 'preview' ? 'selected' : ''}>Principal (público)</option><option value="preview" ${cfg.role === 'preview' ? 'selected' : ''}>Preescucha (auriculares)</option></select>
        <label>Dispositivo</label><select data-k="deviceId">${devOpts}</select>
        <label>Volumen (%)</label><input type="range" data-k="volume" min="0" max="150" value="${cfg.volume ?? 100}">
        <label>Canales</label><div><b style="color:var(--orange)">${layoutName(n)}</b> (${n} canales) ${o?.error ? `<span style="color:var(--red)">${esc(o.error)}</span>` : ''}</div>
        <label>Probar altavoz</label><div class="tests">${channelNames(n).map((nm, i) => `<button type="button" data-test="${i}">🔊 ${nm}</button>`).join('')}<button type="button" data-a="circle">⟳ Vuelta completa</button></div>
      </div>${idx > 0 ? '<div style="text-align:right"><button type="button" class="danger" data-a="rm">Quitar salida</button></div>' : ''}`;
      card.querySelectorAll('[data-k]').forEach(inp => inp.onchange = inp.oninput = async (e) => {
        const k = inp.dataset.k; cfg[k] = k === 'volume' ? Number(inp.value) : inp.value;
        if (k === 'deviceId') { cfg.deviceLabel = inp.selectedOptions[0]?.textContent; await engine.setOutputs(state.project.outputs); renderMeters(); draw(); }
        else if (k === 'role' && e.type === 'change') { renderMeters(); }
        else if (k === 'volume') engine.output(cfg.id)?.updateVolume();
        dirty();
      });
      card.querySelectorAll('[data-test]').forEach(b => b.onclick = () => { engine.resumeAll(); engine.outputs.get(cfg.id)?.testChannel(Number(b.dataset.test)); });
      card.querySelector('[data-a=circle]').onclick = () => {
        engine.resumeAll(); const out = engine.outputs.get(cfg.id); if (!out) return;
        const order = { 6: [0, 2, 1, 5, 4], 8: [0, 2, 1, 7, 5, 4, 6], 4: [0, 1, 3, 2] }[out.channels] || [...Array(out.channels).keys()];
        order.forEach((ch, k) => setTimeout(() => out.testChannel(ch, 0.9), k * 1000));
      };
      card.querySelector('[data-a=rm]')?.addEventListener('click', async () => {
        state.project.outputs.splice(idx, 1);
        for (const it of allItems()) if (it.output === cfg.id) it.output = state.project.outputs[0].id;
        await engine.setOutputs(state.project.outputs); renderMeters(); dirty(); draw();
      });
      box.appendChild(card);
    });
    dlg.querySelector('[data-a=add]').onclick = async () => {
      state.project.outputs.push({ id: 'out' + uid(), name: 'Salida ' + (state.project.outputs.length + 1), deviceId: 'default', volume: 100, role: 'main' });
      await engine.setOutputs(state.project.outputs); renderMeters(); dirty(); draw();
    };
    dlg.querySelector('[data-a=refresh]').onclick = async () => { devices = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audiooutput'); for (const o of engine.outputs.values()) await o.open(); engine.decoded.clear(); renderMeters(); draw(); };
    $('#defFade', dlg).onchange = (e) => { state.project.settings.defaultFade = Number(e.target.value) || 0; dirty(); };
    $('#cols', dlg).onchange = (e) => { state.project.settings.cols = Math.max(1, Math.min(16, Number(e.target.value) || 6)); dirty(); renderGrid(); };
    $('#rowH', dlg).onchange = (e) => { state.project.settings.rowHeight = Math.max(40, Math.min(240, Number(e.target.value) || 92)); dirty(); renderGrid(); };
    $('#awake', dlg).onchange = (e) => { state.project.settings.keepAwake = e.target.checked; window.tsl.keepAwake(e.target.checked); dirty(); };
  };
  draw();
  dlg.onclose = () => render();
  dlg.returnValue = ''; dlg.showModal();
}

// ---------------- Mando móvil ----------------
const remoteCfg = () => {
  let c = JSON.parse(localStorage.getItem('tsl.remote') || 'null');
  if (!c) { c = { port: 8090, key: String(Math.floor(100000 + Math.random() * 900000)), autostart: false }; localStorage.setItem('tsl.remote', JSON.stringify(c)); }
  return c;
};
function publishState() {
  if (!state.project) return;
  window.tsl.remoteState({
    master: state.project.settings.masterVolume,
    categories: state.project.categories.filter(c => !c.hidden).map(c => ({
      name: c.name, color: c.color,
      items: c.items.map(it => ({ id: it.id, name: it.name, color: it.color, tag: it.type === 'group' ? '🎲' : it.type === 'sequence' ? '▶▶' : (it.key || '') })),
    })),
  });
}
function publishStatus(playingItems) {
  window.tsl.remoteStatus({
    playing: [...playingItems].map(([id, progress]) => ({ id, progress })),
    waiting: sequencer.waiting(),
    players: [...engine.players.values()].filter(p => !p.stopping && !p.preview).map(p => ({ pid: p.id, name: p.item.name, color: p.item.color, loop: !!p.item.loop, remaining: p.duration - p.position() })),
  });
}
function handleRemote(msg) {
  const fade = state.project.settings.defaultFade;
  switch (msg.cmd) {
    case 'trigger': { const it = findItem(msg.id); if (it) trigger(it, msg.button === 'right' ? it.right : it.left); break; }
    case 'stopAll': stopEverything(0); break;
    case 'fadeAll': stopEverything(fade); break;
    case 'go': sequencer.go(); break;
    case 'stopPlayer': engine.stopPlayer(msg.pid, 0); break;
    case 'fadePlayer': { const p = engine.players.get(msg.pid); engine.stopPlayer(msg.pid, Number(p?.item.fadeOut) || fade); break; }
    case 'master': {
      const v = Math.max(0, Math.min(100, Number(msg.value) || 0));
      state.project.settings.masterVolume = v; $('#masterVol').value = v; $('#masterVal').textContent = v + '%'; engine.setMasterVolume(v); dirty(); break;
    }
  }
}
async function startRemote(cfg) {
  const r = await window.tsl.remoteStart({ port: cfg.port, key: cfg.key });
  if (r.error) { status('Mando móvil: ' + r.error); return r; }
  publishState(); $('#btnRemote').classList.add('on'); status('Mando móvil activo en ' + r.addresses[0]);
  return r;
}
async function remoteDialog() {
  const dlg = $('#dlgOutputs');
  const cfg = remoteCfg();
  const draw = async () => {
    const info = await window.tsl.remoteInfo();
    dlg.innerHTML = `<form method="dialog" class="dlg"><header>Mando <em>móvil</em> (Android e iPhone)</header><div class="body">
      <div class="remote-grid">
        <div class="qr">${info.running ? `<img src="${info.qr}" alt="Código QR"><div class="hint">Escanéalo con la cámara del móvil</div>` : '<div class="qr-off">Servidor parado</div>'}</div>
        <div class="form">
          <label>Estado</label><div><b style="color:${info.running ? '#2ecc40' : 'var(--grey)'}">${info.running ? 'Activo' : 'Parado'}</b> · ${state.remoteClients} móvil(es) conectado(s)</div>
          <label>Puerto</label><input type="number" id="rPort" min="1024" max="65535" value="${cfg.port}">
          <label>Clave</label><div class="inline"><input type="text" id="rKey" value="${esc(cfg.key)}" style="width:140px"><button type="button" data-a="newkey">Nueva</button></div>
          <label>Inicio automático</label><label class="inline"><input type="checkbox" id="rAuto" ${cfg.autostart ? 'checked' : ''}> Activar al abrir el programa</label>
          <label>Direcciones</label><div class="fileinfo">${info.running ? info.addresses.map(esc).join('<br>') : '—'}</div>
        </div>
      </div>
      <div class="hint">1) El móvil y el PC deben estar en la <b>misma wifi</b>. 2) La primera vez, Windows pedirá permiso en el cortafuegos: marca «Redes privadas» y acepta.
      3) Escanea el QR (o abre la dirección y escribe la clave). 4) Para tenerlo como app: en iPhone, Safari → Compartir → «Añadir a pantalla de inicio»; en Android, Chrome → ⋮ → «Instalar app».
      En el móvil: toque = acción principal, mantener pulsado = acción secundaria, y botones PARAR, FUNDIR y GO siempre a mano.</div>
    </div><footer>${info.running ? '<button type="button" class="left" data-a="stop">Detener servidor</button>' : '<button type="button" class="left danger" data-a="start">Activar mando</button>'}<button value="ok">Cerrar</button></footer></form>`;
    const save = () => { cfg.port = Number($('#rPort', dlg).value) || 8090; cfg.key = $('#rKey', dlg).value.trim(); cfg.autostart = $('#rAuto', dlg).checked; localStorage.setItem('tsl.remote', JSON.stringify(cfg)); };
    $('#rAuto', dlg).onchange = save;
    dlg.querySelector('[data-a=newkey]').onclick = () => { $('#rKey', dlg).value = String(Math.floor(100000 + Math.random() * 900000)); save(); };
    dlg.querySelector('[data-a=start]')?.addEventListener('click', async () => { save(); if (cfg.key.length < 4) { status('La clave debe tener al menos 4 caracteres.'); return; } await startRemote(cfg); draw(); });
    dlg.querySelector('[data-a=stop]')?.addEventListener('click', async () => { await window.tsl.remoteStop(); $('#btnRemote').classList.remove('on'); draw(); });
  };
  await draw();
  dlg.onclose = () => {};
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
    WAV 5.1/7.1 nativos, movimiento surround, secuencias con GO, grupos aleatorios, preescucha y mando desde el móvil.</div>
    <div class="hint"><b>Atajos:</b> Esc parar todo · F fundir todo · Enter GO · Ctrl+S guardar · Ctrl+O abrir · Ctrl+E editar · Tab / Ctrl+Tab categorías · tecla asignada = clic izq. · Mayús+tecla = clic der. · Alt+clic = preescucha</div>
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
    if (e.code === 'Escape') { e.preventDefault(); stopEverything(0); return; }
    if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); if (!e.repeat) sequencer.go(); return; }
    if (e.code === 'Tab') {
      e.preventDefault(); const vis = visibleCats().map(x => x.i); const n = vis.length; const pos = Math.max(0, vis.indexOf(state.activeCat));
      state.activeCat = vis[(pos + (e.ctrlKey || e.shiftKey ? n - 1 : 1)) % n]; renderTabs(); renderGrid(); return;
    }
    if (e.repeat) return;
    const k = normKey(e);
    const it = cat().items.find(x => x.key === k) || allItems().find(x => x.key === k);
    if (it) { e.preventDefault(); return trigger(it, e.shiftKey ? it.right : it.left); }
    if (e.code === 'KeyF' && !e.ctrlKey && !e.altKey) { stopEverything(state.project.settings.defaultFade); }
  });
}

function toggleEdit() {
  state.editing = !state.editing;
  document.body.classList.toggle('editing', state.editing);
  $('#btnEdit').classList.toggle('on', state.editing);
  $('#btnEdit').textContent = state.editing ? 'Editando' : 'Editar';
  if (!state.editing && cat().hidden) state.activeCat = Math.max(0, state.project.categories.findIndex(c => !c.hidden));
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
  $('#btnRemote').onclick = remoteDialog;
  $('#btnEdit').onclick = toggleEdit;
  $('#btnAbout').onclick = about;
  $('#btnStopAll').onclick = () => stopEverything(0);
  $('#btnFadeAll').onclick = () => stopEverything(state.project.settings.defaultFade);
  $('#btnGo').onclick = () => sequencer.go();
  $('#masterVol').oninput = (e) => { state.project.settings.masterVolume = Number(e.target.value); $('#masterVal').textContent = e.target.value + '%'; engine.setMasterVolume(e.target.value); dirty(); };
  document.querySelectorAll('#launchMode button').forEach(b => b.onclick = () => {
    state.launchMode = b.dataset.mode; document.querySelectorAll('#launchMode button').forEach(x => x.classList.toggle('on', x === b));
  });
  setupDrop(); setupKeys();
  document.addEventListener('pointerdown', () => engine.resumeAll(), { capture: true });
  window.tsl.onRemoteCmd(handleRemote);
  window.tsl.onRemoteClients((n) => { state.remoteClients = n; $('#btnRemote').dataset.n = n || ''; status(n ? `📱 ${n} móvil(es) conectado(s)` : 'Mando móvil sin conexiones'); });

  // Recupera el último proyecto o el borrador (por si la app se cerró de golpe).
  let ok = false;
  const draft = JSON.parse(localStorage.getItem('tsl.draft') || 'null');
  if (draft?.project) { state.project = normalize(draft.project); state.filePath = draft.filePath; ok = true; }
  else if (state.filePath) { try { ok = await load(state.filePath); } catch { ok = false; } }
  if (!ok) state.project = newProject();
  await afterProjectChange();
  const rc = remoteCfg(); if (rc.autostart) startRemote(rc);
  requestAnimationFrame(tick);
  window.__tsl = { engine, state, trigger, sequencer, findItem, handleRemote }; // para pruebas automáticas
}
init();
