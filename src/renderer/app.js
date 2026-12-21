// Terror Sound Launcher — interfaz
// © Sergio Moral. Todos los derechos reservados.
import { LiveMic } from './mic.js';
import { AudioEngine, channelNames, shortNames, layoutName, MOTIONS, mediaUrl } from './audio.js';
import { Sequencer, STEP_ACTIONS, SHOW_ACTIONS, needsTarget, showMasters, showSegments, trackDuration, eventSpans } from './sequencer.js';
import { Lights } from './lights.js';
import { LightSync, detectHits } from './sync-lights.js';
import { createDmx, parseQxf } from './dmx-ui.js';
import { installHelp } from './help.js';
import { createMovers } from './movers-ui.js';
import { createPhoneLinks } from './phone-links.js';
import { parseEffectText, stepsToText, EXAMPLES } from './hue-text.js';
import { createExtras, EXTRA_TYPES, isExtraType, newExtra } from './extras.js';
import { fxActive } from './audio.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Math.random().toString(36).slice(2, 10);
const fmt = (s) => { s = Math.max(0, s || 0); const m = Math.floor(s / 60); return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`; };
const basename = (p) => String(p).split(/[\\/]/).pop().replace(/\.[^.]+$/, '');

const COLORS = ['#2a0a08', '#5c0d07', '#891200', '#bf190d', '#db0000', '#f54e24', '#e86400', '#ff9900', '#3a2410', '#33363a', '#1e1e1e', '#4a4a4a', '#16324f', '#1d4d2b', '#3d1a4f', '#000000',
  // v0.11: paleta ampliada
  '#ff4d6d', '#c9184a', '#800f2f', '#ff006e', '#8338ec', '#5a189a', '#3a0ca3', '#240046', '#3a86ff', '#0077b6', '#023e8a', '#00b4d8', '#06d6a0', '#2a9d8f', '#007f5f', '#2b9348',
  '#80b918', '#aacc00', '#ffd60a', '#ffb703', '#fb8500', '#bc6c25', '#7f5539', '#582f0e', '#e9c46a', '#f4a261', '#adb5bd', '#6c757d', '#495057', '#ced4da', '#f8f9fa', '#ffffff'];
const ACTIONS = {
  toggle: 'Toggle (lanza / para)',
  start: 'Start (lanza otra vez)',
  restart: 'Reiniciar desde el principio',
  fadein: 'Fade in',
  toggleFade: 'Toggle con fundido (fade in / fade out)',
  playFadeOut: 'Lanzar / fade out (entra de golpe, sale fundiendo)',
  fadeInStop: 'Fade in / parar (entra fundiendo, para de golpe)',
  crossfade: 'Crossfade (funde lo que suena)',
  stop: 'Parar',
  fadeout: 'Fundir hasta parar',
  pause: 'Pausa / continuar',
  next: 'Siguiente pista (listas)',
};
const GROUP_MODES = {
  all: 'Simultáneo (todos a la vez)',
  random: 'Aleatorio (uno al azar, nunca el mismo dos veces seguidas)',
  shuffle: 'Barajado (uno distinto cada vez hasta agotar la lista)',
  sequential: 'En orden (el siguiente cada vez)',
};
const TYPE_LABEL = { sound: 'Sonido', group: 'Grupo', sequence: 'Secuencia', light: 'Luz', dmx: 'Luz DMX', show: 'Show', ...Object.fromEntries(Object.entries(EXTRA_TYPES).map(([k, v]) => [k, v.label])) };
const ALL_TYPES = ['sound', 'group', 'sequence', 'show', 'light', 'dmx', ...Object.keys(EXTRA_TYPES)];
// Iconos por temáticas (emojis y, donde no hay emoji, dibujos propios «svg:nombre»).
const ICON_GROUPS = [
  ['Terror', ['💀', '👻', '🎃', '🩸', '🔪', '⚰️', '🕯️', '🦇', '🕷️', '🕸️', '🧟', '🧛', '🧙', '🐺', '👁️', '⛓️', '🚪', '🪦', '🌑', '🐀', '🪓', '🧠', '😱', '👹', '👺', '🤡', '🧸', '🪆', '🩻', '☠️', '🦴', '🫀', '🧪', '💉', '🔦', '🗝️', '🪞', '📻', '🔔', '🚨', '🌀', '🧿', '🃏', '😈']],
  ['Naturaleza y clima', ['⚡', '🌩️', '⛈️', '🌧️', '☔', '💧', '🌬️', '💨', '🌪️', '☀️', '🌤️', '⛅', '☁️', '🌫️', '🌈', '❄️', '🌨️', '☃️', '🌙', '🌕', '⭐', '🌌', '🌅', '🌄', '🔥', '🌊', '🌋', '🏔️', '🌲', '🌳', '🍂', '🍁', '🌸', '🌷', '🌻', '🌿', '🍄', '🌵', '🌾', '🪨']],
  ['Animales', ['🐀', '🐁', '🐎', '🦗', '🦇', '🐦‍⬛', 'svg:gaviota', '🐅', '🦁', '🐕', '🐺', '🐈‍⬛', '🦉', '🐍', '🕷️', '🦂', '🐗', '🐄', '🐖', '🐑', '🐐', '🐓', '🦆', '🐸', '🐝', '🪰', '🦟', '🐛', '🐟', '🦈', '🐋', '🐬', '🦅', '🦜', '🐘', '🐒', '🐻', '🦊', '🐴', '🐉']],
  ['Fantasía', ['🏰', 'svg:gruta', 'svg:arroyo', 'svg:cascada', '🧚', '🪄', '✨', '🔮', '🧝', '🧜', '🧞', '🦄', '🐉', '👑', '🗡️', '🛡️', '🏹', '📜', '🧪', '💎', '🪬', '🌟', '🍄', '🧌', '🧙', '🗺️', '⚗️', '🕍', '🌙', '🪽']],
  ['Lugares', ['🏚️', '🏠', '⛪', '🏥', '🏭', '🏫', '🚇', '🚂', '🛤️', '🌉', '🏟️', '🎡', '🎢', '🎪', '⛺', '🏝️', '🏜️', '🛣️', '🚧', '🪜']],
  ['Objetos y sonidos', ['🚗', '🚑', '🚓', '🚒', '✈️', '🚁', '⚙️', '🔨', '🪚', '⛏️', '🔫', '💣', '🧨', '🔗', '📞', '☎️', '📺', '📷', '⏰', '⏱️', '🕰️', '🔑', '🚿', '🛁', '🚽', '🪑', '🛏️', '🍷', '🍽️', '🎁']],
  ['Música y show', ['🎵', '🎶', '🎹', '🎸', '🥁', '🎺', '🎻', '🎤', '🎧', '🔊', '🔈', '🔇', '📢', '💡', '🎬', '🎭', '🎟️', '🕺', '💃', '🎉', '🎊', '🪩', '❤️', '🖤', '💜', '▶️', '⏸️', '⏹️', '🔁', '🔀']],
];
const ICONS = [...new Set(ICON_GROUPS.flatMap(g => g[1]))];
// Dibujos propios para lo que no tiene emoji (se ven igual en Windows y en el móvil).
const SVG_ICONS = {
  gaviota: { label: 'Gaviota', alt: '🕊️', svg: '<path d="M2 26Q16 8 32 30Q48 8 62 26Q48 18 34 38L32 42L30 38Q16 18 2 26z" fill="#f4f6f8" stroke="#8a99a6" stroke-width="2" stroke-linejoin="round"/><path d="M2 26Q9 20 14 20" stroke="#333" stroke-width="3" fill="none"/><path d="M62 26Q55 20 50 20" stroke="#333" stroke-width="3" fill="none"/><path d="M30 40l2 6 2-6" fill="#f90"/>' },
  gruta: { label: 'Gruta', alt: '⛰️', svg: '<path d="M2 58L18 14l12 8 10-14 22 50z" fill="#6b5a4a"/><path d="M18 58c0-16 6-24 14-24s14 8 14 24z" fill="#120d0a"/><path d="M26 34l2 6 2-6 2 5 2-5" stroke="#cbb" stroke-width="1.5" fill="none"/>' },
  arroyo: { label: 'Arroyo', alt: '🏞️', svg: '<rect width="64" height="64" rx="10" fill="#2f6b2f"/><path d="M20 0c10 14-14 22 0 34s-10 20 4 30h14c-14-10 6-18-4-30S30 14 30 0z" fill="#3aa0e0"/><path d="M24 14c4 3 0 6 2 9M22 40c4 3 0 6 2 9" stroke="#bfe6ff" stroke-width="2" fill="none"/><circle cx="48" cy="20" r="5" fill="#7a6"/><circle cx="12" cy="50" r="4" fill="#7a6"/>' },
  cascada: { label: 'Cascada', alt: '🏞️', svg: '<path d="M0 10h22v44H0zM42 10h22v44H42z" fill="#5a4a3a"/><path d="M22 6h20v46H22z" fill="#4ab0f0"/><path d="M26 8v40M32 8v42M38 8v40" stroke="#dff3ff" stroke-width="2"/><ellipse cx="32" cy="54" rx="22" ry="7" fill="#9ad8ff"/><circle cx="20" cy="52" r="3" fill="#fff"/><circle cx="44" cy="53" r="3" fill="#fff"/>' },
};
const svgIcon = (name, cls) => { const s = SVG_ICONS[name]; return s ? `<span class="${cls} svgicon" title="${s.label}"><svg viewBox="0 0 64 64" width="1em" height="1em">${s.svg}</svg></span>` : ''; };

const engine = new AudioEngine();
engine.onFade = (p) => { if (!p.fadeStop) return; const box = document.querySelector(`.player[data-pid="${p.id}"] .wave`); if (box) drawWave(box, p); };
let extras = null; // funciones de la pestaña «Más» (extras.js), se crea más abajo
let state = {
  filePath: localStorage.getItem('tsl.lastProject') || null,
  project: null,
  activeCat: 0,
  editing: false,
  launchMode: 'normal',
  missing: new Set(),
  sel: new Set(),    // botones seleccionados en modo edición (cambios en todos a la vez)
  selectMode: false,
  library: [],    // efectos de luz guardados para todos los proyectos
  monitor: false, // todo suena solo por los auriculares
  remoteClients: 0,
};

function newProject() {
  const d = state.defaults;
  const p = {
    format: 'terror-sound-launcher', version: 2, name: 'Sin título', owner: 'Sergio Moral',
    settings: { masterVolume: 100, defaultFade: 2, cols: 6, rowHeight: 92, keepAwake: true },
    outputs: [{ id: 'out1', name: 'Principal', deviceId: 'default', volume: 100, role: 'main' }],
    categories: [{ id: uid(), name: 'Sonidos', color: '#bf190d', items: [] }],
    hueEffects: [],
  };
  if (d?.settings) p.settings = { ...p.settings, ...structuredClone(d.settings), masterVolume: d.settings.masterVolume ?? 100 };
  if (d?.outputs?.length) p.outputs = structuredClone(d.outputs);
  return p;
}
function baseItem(p = state.project) {
  return {
    id: uid(), type: 'sound', name: '', color: COLORS[1], volume: 100, loop: false,
    fadeIn: 0, fadeOut: p.settings.defaultFade, autoFadeOut: false, start: 0, end: 0, speed: 1, pan: 0,
    output: p.outputs[0]?.id, route: [], left: 'toggle', right: 'toggleFade', key: '', locked: false,
    motion: 'none', motionTime: 6, varyPitch: 0, varyVol: 0, icon: '', hue: null,
  };
}
function newItem(file, p = state.project) { return { ...baseItem(p), name: basename(file), file }; }
function newGroup() { return { ...baseItem(), type: 'group', name: 'Grupo nuevo', color: '#3d1a4f', mode: 'random', children: [], delayMin: 0, delayMax: 0, left: 'start' }; }
function newSequence() { return { ...baseItem(), type: 'sequence', name: 'Secuencia nueva', color: '#1d4d2b', steps: [], repeat: 0, left: 'toggle', right: 'fadeout' }; }
function newDmx() { return { ...baseItem(), type: 'dmx', name: 'Luz DMX', color: '#5c0d07', icon: '🎛', dmx: { effect: 'color', fixtures: ['all'], color: '#ff0000', intensity: 100, speed: 1 }, left: 'toggle', right: 'stop' }; }
function newLight() { return { ...baseItem(), type: 'light', name: 'Relámpago', color: '#16324f', icon: '⚡', hue: { effect: 'flashShort', lights: ['all'], color: '#ff0000', speed: 1 }, left: 'toggle', right: 'stop' }; }
function newShow() { return { ...baseItem(), type: 'show', name: 'Show', color: '#5c0d07', icon: '🎬', master: '', events: [], duration: 0, repeat: 0, left: 'toggle', right: 'fadeout' }; }
const newOfType = (t, p) => t === 'group' ? newGroup() : t === 'sequence' ? newSequence() : t === 'light' ? newLight() : t === 'dmx' ? newDmx() : t === 'show' ? newShow() : isExtraType(t) ? newExtra(t, baseItem(p)) : newItem('', p);

const cat = () => state.project.categories[state.activeCat] || state.project.categories[0];
const allItems = () => state.project.categories.flatMap(c => c.items);
const findItem = (id) => allItems().find(x => x.id === id);
const status = (t) => { $('#status').textContent = t; };

// ---------------- Persistencia ----------------
let draftTimer;
// Cambios sin guardar: se compara el proyecto con cómo estaba al abrirlo o guardarlo.
const projJson = (p) => JSON.stringify(p, (k, v) => (k === 'libCopies' ? undefined : v));
function markSaved() { state.savedJson = projJson(state.project); state.unsaved = false; renderTitle(); }
function checkUnsaved() { state.unsaved = state.savedJson != null ? projJson(state.project) !== state.savedJson : !!(state.filePath || allItems().length); return state.unsaved; }
function dirty() {
  clearTimeout(draftTimer);
  draftTimer = setTimeout(() => { localStorage.setItem('tsl.draft', JSON.stringify({ filePath: state.filePath, project: state.project })); checkUnsaved(); renderTitle(); syncGlobalKeys(); }, 400);
  renderTitle();
  publishState();
  if (state.editing) extras?.snapshot();
}
function renderTitle() {
  $('#projectName').textContent = (state.unsaved ? '● ' : '') + (state.project.name || 'Sin título') + (state.filePath ? ` — ${state.filePath}` : '') + (state.unsaved ? '  (sin guardar)' : '');
}
// Resultado de guardar: ruta, o { filePath, moved, name } si la carpeta del proyecto se ha creado,
// renombrado o movido (se actualizan las rutas de sonidos e imágenes que había dentro).
function applySaveResult(r) {
  if (typeof r === 'string') return r;
  if (r.name) state.project.name = r.name;
  if (r.moved) {
    const { from, to } = r.moved; const sep = from.includes('\\') ? '\\' : '/';
    const fix = (x) => { if (!x) return x; const a = String(x); return a.toLowerCase().startsWith((from + sep).toLowerCase()) ? to + a.slice(from.length) : a; };
    for (const it of allItems()) {
      if (it.file) { const n = fix(it.file); if (n !== it.file) { engine.forget(it.file); it.file = n; } }
      if (it.icon?.startsWith('img:')) it.icon = 'img:' + fix(it.icon.slice(4));
      for (const t of it.tracks || []) if (t && typeof t === 'object' && t.file) t.file = fix(t.file);
    }
    for (const c of state.project.categories) for (const im of c.images || []) im.file = fix(im.file);
    const S = state.project.settings; if (S.background) S.background = fix(S.background);
    applyBackground();
  }
  return r.filePath;
}
async function save(saveAs = false) {
  snapshotLibraryEffects();
  let res;
  try { res = await window.tsl.saveProject({ filePath: state.filePath, data: state.project, saveAs }); } catch (e) { res = { error: e.message }; }
  if (!res) return;
  if (res.error) {
    status('✖ No se pudo guardar el proyecto: ' + res.error);
    await window.tsl.confirm({ message: 'No se pudo guardar el proyecto', detail: `${state.filePath || ''}\n\n${res.error}\n\nPrueba con «Guardar como» (Ctrl+Mayús+S) en otra carpeta.`, buttons: ['Entendido'] });
    return;
  }
  const p = applySaveResult(res);
  const moved = typeof res === 'object' && res.moved;
  state.filePath = p; localStorage.setItem('tsl.lastProject', p); extras.addRecent(p);
  if (!state.project.name || state.project.name === 'Sin título') state.project.name = basename(p);
  markSaved(); dirty(); status('Proyecto guardado: ' + p);
  // Guardar = copiar a la carpeta del proyecto todo lo que use (sonidos, imágenes de botones, fondo)
  // y enlazar el proyecto a esas copias. Se puede desactivar en ⚙ Configuración.
  if (state.project.settings.copyOnSave === false || state.project.settings.localCopy === 'off') return;
  const files = projectFiles();
  if (!files.length) { status(`✔ Proyecto guardado: ${p}`); return; }
  const r = await window.tsl.syncProjectFiles({ projectFile: p, mode: state.project.settings.localCopy, files: files.map(f => ({ path: f.path, kind: f.kind })) });
  if (!r || r.error) { status('Proyecto guardado, pero no se pudieron copiar los archivos: ' + (r?.error || '')); return; }
  let changed = 0; files.forEach((f, i) => { if (r.map[i] && r.map[i] !== f.path) { f.set(r.map[i]); engine.forget(f.path); changed++; } });
  if (changed) {
    await window.tsl.saveProject({ filePath: p, data: state.project, saveAs: false, noRename: true });
    markSaved(); await checkMissing(); render(); engine.preload(cat().items).then(renderGrid);
  }
  status(`✔ Proyecto guardado: ${p}${moved ? ` · carpeta renombrada: ${moved.to}` : ''}${r.copied ? ` · ${r.copied} archivo(s) copiados a ${r.dir}` : ' · todos los archivos ya estaban en su carpeta'}${r.missing?.length ? ` · ⚠ ${r.missing.length} no encontrados` : ''}`);
}
// Antes de abrir otro proyecto: guardar el actual, cancelar o abrir sin guardar.
async function askSaveChanges(msg = '¿Guardar el proyecto actual antes de abrir el otro?', yes = 'Guardar y abrir', no = 'Abrir sin guardar') {
  if (!checkUnsaved()) return true;
  const r = await window.tsl.confirm({ message: msg, detail: `Proyecto abierto: ${state.project?.name || 'Sin título'}`, buttons: [yes, 'Cancelar', no] });
  if (r === 1) return false;
  if (r === 0) await save();
  return true;
}
// Copia dentro del proyecto los efectos de luz de tu biblioteca que usa, para que viajen con él.
function snapshotLibraryEffects() {
  const used = new Set(); const scan = (o) => { if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (k === 'effect' && typeof v === 'string' && v.startsWith('lib:')) used.add(v.slice(4)); else scan(v); } };
  scan(state.project.categories);
  state.project.libCopies = [...used].map(id => state.library.find(e => e.id === id) || state.project.libCopies?.find(e => e.id === id)).filter(Boolean).map(e => structuredClone(e));
}
async function load(path) {
  let r;
  try { r = await window.tsl.openProject(path); } catch (e) { r = { error: e.message, filePath: path }; }
  if (!r) return false;
  if (r.error) {
    status('No se pudo abrir el proyecto: ' + r.error);
    await window.tsl.confirm({ message: 'No se pudo abrir el proyecto', detail: `${r.filePath || ''}\n\n${r.error}`, buttons: ['Entendido'] });
    return false;
  }
  state.filePath = r.filePath; state.project = normalize(r.data); state.activeCat = 0;
  const saved = projJson(state.project);
  // ¿Hay cambios de este mismo proyecto que no se llegaron a guardar (borrador)? Se ofrecen al abrirlo.
  let recovered = false;
  const draft = (() => { try { return JSON.parse(localStorage.getItem('tsl.draft') || 'null'); } catch { return null; } })();
  if (draft?.project && samePath(draft.filePath, r.filePath)) {
    let dp = null; try { dp = normalize(structuredClone(draft.project)); } catch {}
    if (dp && projJson(dp) !== saved && await window.tsl.confirm({ message: 'Este proyecto tiene cambios que no se guardaron', detail: `${r.filePath}\n\nLa última vez se hicieron cambios (${countItems(dp)} botones) que no llegaron a guardarse en el archivo (${countItems(state.project)} botones). ¿Quieres recuperarlos?`, buttons: ['Recuperar los cambios', 'Abrir lo guardado'] }) === 0) { state.project = dp; recovered = true; }
  }
  localStorage.removeItem('tsl.draft');
  localStorage.setItem('tsl.lastProject', r.filePath); extras.addRecent(r.filePath);
  state.savedJson = saved;
  await afterProjectChange();
  checkUnsaved(); renderTitle();
  status(recovered ? '✔ Cambios recuperados. Pulsa Guardar (Ctrl+S) para conservarlos en el archivo.' : 'Proyecto abierto: ' + r.filePath);
  return true;
}
const samePath = (a, b) => !!a && !!b && String(a).replace(/\\/g, '/').toLowerCase() === String(b).replace(/\\/g, '/').toLowerCase();
const countItems = (p) => (p.categories || []).reduce((n, c) => n + (c.items?.length || 0), 0);
function normalize(p) {
  const base = newProject();
  p.settings = { ...base.settings, ...(p.settings || {}) };
  if (!p.outputs?.length) p.outputs = base.outputs;
  for (const o of p.outputs) o.role ||= 'main';
  if (!p.categories?.length) p.categories = base.categories;
  p.hueEffects ||= [];
  // v0.7: por defecto se copia SIEMPRE todo a la carpeta del proyecto (antes solo lo de discos externos).
  if (!p.settings.localCopy || (p.settings.localCopy === 'external' && !p.settings.localCopyV7)) p.settings.localCopy = 'always';
  p.settings.localCopyV7 = true;
  for (const c of p.categories) {
    c.id ||= uid(); c.items ||= [];
    for (const it of c.items) {
      const def = it.type === 'sound' || !it.type ? newItem(it.file || '', p) : newOfType(it.type, p);
      Object.assign(it, { ...def, ...it });
    }
  }
  return p;
}
async function rescueOtherDraft(asked) {
  let d = null; try { d = JSON.parse(localStorage.getItem('tsl.draft') || 'null'); } catch {}
  if (!d?.project || samePath(d.filePath, asked)) return;
  let dp; try { dp = normalize(structuredClone(d.project)); } catch { return; }
  const disk = d.filePath ? await window.tsl.openProject(d.filePath).catch(() => null) : null;
  if (disk && !disk.error && projJson(normalize(disk.data)) === projJson(dp)) return;
  if (!countItems(dp) && !disk) return;
  const r = await window.tsl.confirm({ message: `El proyecto «${dp.name || 'Sin título'}» tiene cambios sin guardar`, detail: `${d.filePath || '(nunca se guardó)'}\n\n¿Guardarlos antes de abrir el otro proyecto?`, buttons: ['Guardar cambios', 'Descartarlos'] });
  if (r !== 0) return;
  const res = await window.tsl.saveProject({ filePath: d.filePath, data: dp, saveAs: !d.filePath });
  const p = res && !res.error ? (typeof res === 'string' ? res : res.filePath) : null;
  if (p) status('✔ Cambios guardados en ' + p);
}
async function afterProjectChange() {
  sequencer.stopAllRuns(0);
  engine.stopAll(0);
  await engine.setOutputs(state.project.outputs);
  engine.setMasterVolume(state.project.settings.masterVolume);
  applyRoomVolumes(); renderRooms(); dmx.sync();
  $('#masterVol').value = state.project.settings.masterVolume; $('#masterVal').textContent = state.project.settings.masterVolume + '%';
  window.tsl.keepAwake(state.project.settings.keepAwake !== false);
  await checkMissing();
  if (cat().hidden && !state.editing) state.activeCat = Math.max(0, state.project.categories.findIndex(c => !c.hidden));
  applyBackground();
  render(); dirty(); renderMeters();
  engine.preload(cat().items).then(renderGrid);
  autoAudioProfile();
  extras.applySettings(); extras.resetHistory(); extras.renderPanel(); extras.renderFavs();
  applyNormalOnOpen(); phoneLinks.sync();
  delete $('#clockBoard').dataset.placed; extras.renderClock();
  // Si quedaba abierta la lista de «no encontrados» del proyecto anterior, se cierra (o se rehace).
  const rl = $('#dlgCategory'); if (rl.open && rl.dataset.relink) { rl.close(); delete rl.dataset.relink; }
  if (state.missing.size) relinkDialog(); else ensureLocalCopy();
}
async function checkMissing() {
  state.missing.clear();
  await Promise.all(allItems().filter(it => it.type === 'sound').map(async it => {
    if (!it.file || !(await window.tsl.fileExists(it.file))) state.missing.add(it.id);
  }));
}

// ---------------- Render ----------------
function render() { renderTabs(); renderGrid(); renderPlayers(); renderTitle(); renderGo(); publishState(); extras?.renderFavs(); }

function visibleCats() { return state.project.categories.map((c, i) => ({ c, i })).filter(x => state.editing || !x.c.hidden); }

let dragCatIdx = null;
// Mueve la categoría «from» delante (o detrás) de la «to»; la categoría abierta sigue abierta.
function moveCategory(from, to, after = false) {
  const cats = state.project.categories; if (from === to || !cats[from] || !cats[to]) return;
  const active = cats[state.activeCat]; const moving = cats[from]; const target = cats[to];
  cats.splice(from, 1); let k = cats.indexOf(target) + (after ? 1 : 0); cats.splice(k, 0, moving);
  state.activeCat = Math.max(0, cats.indexOf(active)); dirty(); render();
  status(`↔ Categoría «${moving.name}» movida`);
}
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
    // Mantener un botón arrastrado encima de la pestaña la abre, para soltarlo en el sitio exacto.
    if (state.editing) {
      // Mover categorías: arrastra la pestaña y suéltala delante o detrás de otra.
      t.draggable = true;
      t.ondragstart = (e) => { dragCatIdx = i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', 'cat'); t.classList.add('dragging-cat'); };
      t.ondragend = () => { dragCatIdx = null; document.querySelectorAll('.tab.cat-before,.tab.cat-after,.tab.dragging-cat').forEach(x => x.classList.remove('cat-before', 'cat-after', 'dragging-cat')); };
    }
    t.ondragover = (e) => {
      if (dragCatIdx != null) {
        e.preventDefault(); const r = t.getBoundingClientRect(); const after = e.clientX > r.left + r.width / 2;
        t.classList.toggle('cat-after', after); t.classList.toggle('cat-before', !after); return;
      }
      if (!dragItemId) return; e.preventDefault(); e.dataTransfer.dropEffect = e.ctrlKey ? 'copy' : 'move';
      if (!t.classList.contains('drop-target')) { t.classList.add('drop-target'); clearTimeout(tabHoverT); if (i !== state.activeCat) tabHoverT = setTimeout(() => { state.activeCat = i; renderTabs(); renderGrid(); }, 700); }
    };
    t.ondragleave = () => { t.classList.remove('drop-target', 'cat-before', 'cat-after'); clearTimeout(tabHoverT); };
    t.ondrop = (e) => {
      if (dragCatIdx != null) {
        e.preventDefault(); e.stopPropagation(); const r = t.getBoundingClientRect();
        moveCategory(dragCatIdx, i, e.clientX > r.left + r.width / 2); dragCatIdx = null; return;
      }
      t.classList.remove('drop-target'); clearTimeout(tabHoverT);
      if (!dragItemId) return; e.preventDefault(); e.stopPropagation();
      dropItem(c, e.ctrlKey, { end: true });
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
  renderShowTab();
}
// Pestaña del show en marcha: siempre la última, separada; lleva a la categoría de su botón.
function renderShowTab() {
  const el = $('#tabs'); if (!el) return;
  el.querySelector('.showtabs')?.remove();
  const runs = [...sequencer.runs.values()].filter(r => r.show && r.seq.id !== 'showedit' && findItem(r.seq.id));
  if (!runs.length) return;
  const box = document.createElement('div'); box.className = 'showtabs';
  for (const r of runs) {
    const t = document.createElement('div'); t.className = 'tab showtab' + (r.paused ? ' paused' : ''); t.dataset.show = r.seq.id;
    t.title = 'Show en marcha: pulsa para ir a su botón';
    t.innerHTML = `<span>${r.paused ? '⏸' : '🎬'} ${esc(r.seq.name)}</span> <b class="st-time"></b>`;
    t.onclick = () => goToItem(r.seq.id);
    box.appendChild(t);
  }
  el.appendChild(box); updateShowTimes();
}
function goToItem(id) {
  const i = state.project.categories.findIndex(c => c.items.some(x => x.id === id)); if (i < 0) return;
  if (state.project.categories[i].hidden && !state.editing) return;
  state.activeCat = i; renderTabs(); renderGrid();
  const pad = document.querySelector(`.pad[data-id="${id}"]`);
  if (pad) { pad.scrollIntoView({ block: 'center', behavior: 'smooth' }); pad.classList.remove('flash'); void pad.offsetWidth; pad.classList.add('flash'); }
}
const fmtShow = (t) => { t = Math.max(0, t || 0); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = Math.floor(t % 60); return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(x).padStart(2, '0'); };
// Tiempo transcurrido y restante del show: en su botón, en su pestaña y en el Modo Show.
function updateShowTimes() {
  for (const r of sequencer.runs.values()) {
    if (!r.show || !r.clock) continue;
    const t = r.clock(), d = r.duration || 0; const txt = `${fmtShow(t)} · -${fmtShow(Math.max(0, d - t))}`;
    const pad = document.querySelector(`.pad[data-id="${r.seq.id}"] .showtime`); if (pad) pad.textContent = (r.paused ? '⏸ ' : '▶ ') + txt;
    const tab = document.querySelector(`.showtab[data-show="${r.seq.id}"] .st-time`); if (tab) tab.textContent = txt;
  }
  for (const el of document.querySelectorAll('.pad .showtime')) if (!sequencer.runs.get(el.closest('.pad').dataset.id)?.show) el.textContent = '';
}
// Botones que suenan porque los ha lanzado un show (no por su cuenta): id → nombre del show.
function fromShowMap() {
  const m = new Map();
  for (const r of sequencer.runs.values()) {
    if (!r.show) continue;
    const name = r.seq.name;
    for (const sg of r.segs || []) if (sg.player && engine.players.has(sg.player.id)) m.set(sg.item.id, name);
    (r.seq.events || []).forEach(e => { const ti = e.target && findItem(e.target); if (ti && isActive(ti)) m.set(e.target, name); });
  }
  for (const p of engine.players.values()) { const par = p.parent && findItem(p.parent); if (par?.type === 'show' && !p.stopping) m.set(p.item.id, par.name); }
  return m;
}

let tickN = 0;
let dragItemId = null, dragFromCat = null, hoverItemId = null, tabHoverT = 0;
function isActive(it, depth = 0) {
  if (!it) return false;
  if (engine.isPlaying(it.id) || sequencer.isRunning(it.id) || lights.isRunning(it.id) || dmx.isRunning(it.id) || extras.isActive(it)) return true;
  // Una secuencia sigue «encendida» mientras suene o luzca algo que lanzó.
  return depth < 4 && [...(sequencer.children.get(it.id) || [])].some(k => isActive(findItem(k), depth + 1));
}
// Icono del botón: emoji o imagen propia.
function iconHtml(icon, cls = 'icon') {
  if (!icon) return '';
  if (icon.startsWith('svg:')) return svgIcon(icon.slice(4), cls);
  if (icon.startsWith('img:')) return `<img class="${cls}" src="${esc(mediaUrl(icon.slice(4)))}" alt="" draggable="false">`;
  return `<span class="${cls}">${esc(icon)}</span>`;
}
function renderGrid() {
  const g = $('#grid'); g.innerHTML = '';
  const s = state.project.settings;
  g.style.setProperty('--cols', s.cols); g.style.setProperty('--row-h', s.rowHeight + 'px');
  const c = cat();
  const waiting = new Set(sequencer.waiting().map(w => w.id));
  const free = c.layout === 'free';
  renderEditBar();
  const makePad = (it) => {
    const d = document.createElement('div');
    d.className = 'pad';
    d.dataset.id = it.id;
    d.style.setProperty('--pad-color', it.color);
    if (state.missing.has(it.id)) d.classList.add('missing');
    if (isActive(it)) d.classList.add('playing');
    if (waiting.has(it.id)) d.classList.add('waiting');
    const badges = [];
    if (it.type === 'group') badges.push(`<span class="badge type" title="${esc(GROUP_MODES[it.mode])}">${it.mode === 'all' ? '⧉ SIMULT.' : it.mode === 'sequential' ? '→ ORDEN' : '🎲 AZAR'} ${it.children?.length || 0}</span>`);
    if (it.type === 'light') badges.push(`<span class="badge type" title="${esc(lights.label(it.hue?.effect))} · ${esc(lights.lightNames(it.hue?.lights))}">💡 LUZ</span>`);
    if (it.type === 'show') badges.push(`<span class="badge type" title="Línea de tiempo con ${it.events?.length || 0} eventos">🎬 SHOW ${it.events?.length || 0}</span>`);
    if (it.type === 'show') d.classList.add('is-show');
    if (isExtraType(it.type)) badges.push(`<span class="badge type" title="${esc(EXTRA_TYPES[it.type].label)}">${EXTRA_TYPES[it.type].icon} ${esc(it.type === 'net' ? (it.netMode || 'osc').toUpperCase() : it.type === 'qlc' ? 'QLC+' : it.type === 'video' ? (/\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(it.file || '') ? 'IMAGEN' : 'VÍDEO') : it.type === 'playlist' ? 'LISTA ' + (it.tracks?.length || 0) : it.type === 'tts' ? 'VOZ' : it.type === 'run' ? 'PROGRAMA' : it.type === 'mic' ? (it.micAction === 'onoff' ? 'MICRO' : it.micAction === 'mute' ? 'SILENCIO' : 'VOZ' + (it.hold ? ' ⏺' : '')) : 'ENLACE')}</span>`);
    if (it.fav) badges.push('<span class="badge" title="Favorito">⭐</span>');
    if (it.midi) badges.push(`<span class="badge" title="MIDI: ${esc(extras.midiName(it.midi))}">🎹</span>`);
    if (it.type === 'sound' && fxActive(it.fx)) badges.push('<span class="badge" title="Con efectos de audio">🎛</span>');
    if (it.type === 'sound' && Number(it.duck) > 0) badges.push(`<span class="badge" title="Baja a los demás un ${it.duck}% mientras suena">⇩${it.duck}%</span>`);
    if (it.xf) badges.push(`<span class="badge" title="Crossfader">${it.xf}</span>`);
    if (roomOf(it.room)) badges.push(`<span class="badge room" style="--rc:${roomOf(it.room).color || '#bf190d'}" title="Sala">🚪 ${esc(roomOf(it.room).name)}</span>`);
    if (it.type === 'sound' && it.lightSync?.mode) badges.push(`<span class="badge" title="${it.lightSync.mode === 'marks' ? 'Relámpagos en los golpes' : 'Luces según el volumen'}">⚡</span>`);
    if (it.type === 'sound' && it.hue?.effect) badges.push(`<span class="badge" title="Lanza también: ${esc(lights.label(it.hue.effect))}">💡</span>`);
    if (it.type === 'sequence') badges.push(it.pressMode === 'step'
      ? `<span class="badge type" title="Paso a paso: cada pulsación hace el siguiente paso">⏭ PASO ${sequencer.stepInfo(it)}</span>`
      : `<span class="badge type" title="Secuencia de ${it.steps?.length || 0} pasos">▶▶ SEC ${it.steps?.length || 0}${Number(it.repeat) === -1 ? ' ↻' : ''}</span>`);
    if (it.type === 'sound') {
      const info = engine.info.get(it.file);
      const out = engine.output(it.output);
      if (VIDEO_RE.test(it.file || '')) badges.push('<span class="badge video" title="Sonido de un archivo de vídeo">🎞 VÍDEO</span>');
      if (info && info.channels > 2) badges.push(`<span class="badge surround" title="Archivo multicanal: cada canal sale por su altavoz">${layoutName(info.channels)}</span>`);
      else if (info?.channels === 2) badges.push('<span class="badge chans" title="Archivo estéreo (2 canales)">ESTÉREO</span>');
      else if (info?.channels === 1) badges.push('<span class="badge chans" title="Archivo mono (1 canal)">MONO</span>');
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
    if (it.locked) badges.push('<span class="badge" title="Protegido: no le afectan Parar todo ni Fundir todo">🛡</span>');
    if (isMonitorLocked(it.id)) { d.classList.add('mlocked'); badges.push('<span class="badge mlock" title="Bloqueado mientras monitorizas: ya sonaba para el público">🔒</span>'); }
    if (it.key) badges.push(`<span class="badge key">${esc(it.key)}</span>`);
    if (it.icon) d.classList.add('has-icon');
    // Imagen propia: de fondo con el texto encima (por defecto), o pequeña encima / debajo del texto.
    const img = it.icon?.startsWith('img:'); const mode = img ? (it.iconMode || 'bg') : 'top';
    if (img && mode === 'bg') d.classList.add('img-bg');
    const ico = img && mode === 'bg' ? iconHtml(it.icon, 'bgimg') : iconHtml(it.icon);
    d.innerHTML = mode === 'bottom'
      ? `<div class="meta">${badges.join('')}</div><div class="name">${esc(it.name)}</div>${ico}<div class="progress"></div>`
      : `${mode === 'bg' ? ico : ''}<div class="meta">${badges.join('')}</div>${mode === 'bg' ? '' : ico}<div class="name">${esc(it.name)}</div><div class="progress"></div>`;
    if (it.type === 'show') d.insertAdjacentHTML('beforeend', '<div class="showtime"></div>');
    d.insertAdjacentHTML('beforeend', '<div class="fromshow" title="Lo está reproduciendo un show"></div>');
    if (mode === 'bottom') d.classList.add('img-bottom');
    d.onmousedown = (e) => {
      if (state.editing || e.button === 1) return;
      e.preventDefault();
      if (e.altKey && e.button === 0) return preview(it);
      if (e.button === 0 && isHold(it)) { holdStart(it); window.addEventListener('mouseup', () => holdEnd(it), { once: true }); return; }
      trigger(it, e.button === 2 ? it.right : it.left);
    };
    d.oncontextmenu = (e) => { e.preventDefault(); if (state.editing) padMenu(e, it); };
    d.onmouseenter = () => { hoverItemId = it.id; }; d.onmouseleave = () => { if (hoverItemId === it.id) hoverItemId = null; };
    d.onclick = (e) => { if (!state.editing) return; if (state.selectMode || e.ctrlKey || e.shiftKey || e.metaKey) toggleSel(it.id, e.shiftKey); else editAny(it); };
    if (state.editing && state.sel.has(it.id)) d.classList.add('selected');
    d.draggable = state.editing;
    d.ondragstart = (e) => { dragItemId = it.id; dragFromCat = c; e.dataTransfer.effectAllowed = 'copyMove'; e.dataTransfer.setData('text/plain', it.id); d.classList.add('dragging-me'); };
    d.ondragend = () => { dragItemId = null; dragFromCat = null; d.classList.remove('dragging-me'); clearTimeout(tabHoverT); };
    // Soltar sobre la mitad izquierda = colocarlo delante; mitad derecha = detrás (entre dos botones).
    // En el centro de un botón (colocación libre) se intercambian, como antes.
    const zone = (e) => { const r = d.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width; return free && x > 0.3 && x < 0.7 ? 'swap' : x < 0.5 ? 'before' : 'after'; };
    const clearDrop = () => d.classList.remove('drag-over', 'drop-before', 'drop-after');
    d.ondragover = (e) => {
      if (!dragItemId || dragItemId === it.id) return;
      e.preventDefault(); e.dataTransfer.dropEffect = e.ctrlKey ? 'copy' : 'move';
      const z = zone(e); d.classList.toggle('drag-over', z === 'swap'); d.classList.toggle('drop-before', z === 'before'); d.classList.toggle('drop-after', z === 'after');
    };
    d.ondragleave = clearDrop;
    d.ondrop = (e) => {
      const z = zone(e); clearDrop();
      if (!dragItemId) return; e.preventDefault(); e.stopPropagation();
      if (free) dropItem(c, e.ctrlKey, z === 'swap' ? { pos: it.pos } : { pos: z === 'before' ? it.pos : it.pos + 1, insert: true });
      else { const list = c.items; const k = list.indexOf(it); const next = list.slice(k + 1).find(x => x.id !== dragItemId);
        dropItem(c, e.ctrlKey, z === 'before' ? { before: it.id } : next ? { before: next.id } : { end: true }); }
    };
    return d;
  };
  if (free) {
    // Colocación libre: cada botón en su casilla; los huecos se ven (y aceptan botones) en modo edición.
    assignFreePositions(c);
    const cols = Math.max(1, Number(s.cols) || 6);
    const byPos = new Map(c.items.map(it => [it.pos, it]));
    const last = c.items.reduce((m, it) => Math.max(m, it.pos), -1);
    const cells = (Math.floor(last / cols) + 1 + (state.editing ? 1 : 0)) * cols;
    for (let i = 0; i < cells; i++) {
      const it = byPos.get(i);
      if (it) { g.appendChild(makePad(it)); continue; }
      const slot = document.createElement('div'); slot.className = 'slot'; slot.dataset.pos = i;
      if (state.editing) {
        slot.title = 'Hueco libre: suelta aquí un botón · clic derecho para pegar';
        slot.ondragover = (e) => { if (dragItemId) { e.preventDefault(); slot.classList.add('drag-over'); } };
        slot.ondragleave = () => slot.classList.remove('drag-over');
        slot.ondrop = (e) => { slot.classList.remove('drag-over'); if (!dragItemId) return; e.preventDefault(); e.stopPropagation(); dropItem(c, e.ctrlKey, { pos: i }); };
        slot.oncontextmenu = (e) => { e.preventDefault(); slotMenu(e, i); };
        slot.ondblclick = () => addChooser(i);
      }
      g.appendChild(slot);
    }
  } else c.items.forEach(it => g.appendChild(makePad(it)));
  if (state.editing || c.items.length === 0) {
    const add = document.createElement('div'); add.className = 'pad add'; add.textContent = '+'; add.title = 'Añadir sonidos, un grupo o una secuencia (o arrastra archivos aquí)';
    add.onclick = () => addChooser();
    add.oncontextmenu = (e) => { e.preventDefault(); slotMenu(e, null); };
    add.ondragover = (e) => { if (dragItemId) { e.preventDefault(); add.classList.add('drag-over'); } };
    add.ondragleave = () => add.classList.remove('drag-over');
    add.ondrop = (e) => { add.classList.remove('drag-over'); if (!dragItemId) return; e.preventDefault(); e.stopPropagation(); dropItem(c, e.ctrlKey, { end: true }); };
    g.appendChild(add);
  }
  renderImages(c);
  requestAnimationFrame(() => layoutPlaying());
}

// ---------------- Imágenes en el tapiz (planos, croquis…) ----------------
// Cada categoría puede tener imágenes libres: c.images = [{ id, file, x, y, w, h, keep, front }] en píxeles
// dentro de la zona de los botones. En modo edición se arrastran y se redimensionan desde sus esquinas
// (proporcional por defecto; Mayús invierte). Si la imagen está a un lado, los botones le dejan sitio.
function imgReserve(c, wrapW) {
  let left = 0, right = 0;
  for (const im of c.images || []) {
    if (im.front) continue;
    if (im.x + im.w / 2 < wrapW / 2) left = Math.max(left, im.x + im.w + 10);
    else right = Math.max(right, wrapW - im.x + 10);
  }
  return { left: Math.min(left, wrapW * 0.8), right: Math.min(right, wrapW * 0.8) };
}
function applyImgReserve(c) {
  const wrap = $('#gridWrap'), g = $('#grid'); if (!wrap || !g) return;
  const W = wrap.clientWidth; const r = imgReserve(c, W);
  g.style.marginLeft = r.left ? Math.max(0, r.left - 10) + 'px' : '';
  g.style.marginRight = r.right ? Math.max(0, r.right - 10) + 'px' : '';
  // «Sonando» en el escritorio también se aparta de la imagen (y si aun así coincide, va por delante).
  const mp = $('#mainPlaying'); if (mp) { mp.style.marginLeft = g.style.marginLeft; mp.style.marginRight = g.style.marginRight; }
}
function renderImages(c) {
  const wrap = $('#gridWrap'); if (!wrap) return;
  wrap.querySelectorAll('.pimg').forEach(x => x.remove());
  applyImgReserve(c);
  for (const im of c.images || []) {
    const d = document.createElement('div'); d.className = 'pimg' + (state.editing ? ' edit' : '') + (im.front ? ' front' : ''); d.dataset.img = im.id;
    const place = () => { d.style.left = im.x + 'px'; d.style.top = im.y + 'px'; d.style.width = im.w + 'px'; d.style.height = im.h + 'px'; };
    place();
    d.innerHTML = `<img src="${esc(mediaUrl(im.file))}" alt="" draggable="false">` + (state.editing ? ['nw', 'ne', 'sw', 'se'].map(k => `<i class="hd ${k}" data-h="${k}"></i>`).join('') : '');
    const img = d.querySelector('img');
    img.onload = () => { if (!im.ratio && img.naturalWidth) { im.ratio = img.naturalWidth / img.naturalHeight; if (im.autoSize) { im.h = Math.round(im.w / im.ratio); delete im.autoSize; place(); applyImgReserve(c); dirty(); } } };
    if (state.editing) {
      d.title = 'Arrastra para mover · tira de las esquinas para cambiar el tamaño (Mayús: sin mantener la proporción) · clic derecho: opciones';
      d.onpointerdown = (e) => {
        if (e.button !== 0) return; e.preventDefault(); d.setPointerCapture(e.pointerId);
        const h = e.target.dataset?.h; const sx = e.clientX, sy = e.clientY; const o = { x: im.x, y: im.y, w: im.w, h: im.h };
        const ratio = im.ratio || (o.w / o.h);
        d.classList.add('moving');
        d.onpointermove = (ev) => {
          const dx = ev.clientX - sx, dy = ev.clientY - sy;
          if (!h) { im.x = Math.max(0, Math.round(o.x + dx)); im.y = Math.max(0, Math.round(o.y + dy)); }
          else {
            let w = o.w + (h.includes('e') ? dx : -dx), hh = o.h + (h.includes('s') ? dy : -dy);
            const keep = (im.keep !== false) !== ev.shiftKey;
            if (keep) { if (Math.abs(dx) >= Math.abs(dy) * ratio) hh = w / ratio; else w = hh * ratio; }
            w = Math.max(40, Math.round(w)); hh = Math.max(30, Math.round(keep ? w / ratio : hh));
            im.x = Math.max(0, h.includes('w') ? o.x + o.w - w : o.x); im.y = Math.max(0, h.includes('n') ? o.y + o.h - hh : o.y); im.w = w; im.h = hh;
          }
          place();
        };
        d.onpointerup = () => { d.onpointermove = null; d.onpointerup = null; d.classList.remove('moving'); applyImgReserve(c); dirty(); };
      };
      d.oncontextmenu = (e) => { e.preventDefault(); e.stopPropagation(); imageMenu(e, c, im); };
    }
    wrap.appendChild(d);
  }
}
function copyImageTo(im, target, move = false, from = null) {
  const cp = move ? im : { ...structuredClone(im), id: uid() };
  if (move && from) from.images = from.images.filter(x => x !== im);
  target.images = target.images || []; target.images.push(cp); dirty(); render();
  status(`🖼 Imagen ${move ? 'movida' : 'copiada'} a «${target.name}»`);
}
function pasteImage() {
  if (!state.imgClip) return; const c = cat(); const cp = { ...structuredClone(state.imgClip), id: uid() };
  if ((c.images || []).some(x => x.x === cp.x && x.y === cp.y)) { cp.x += 24; cp.y += 24; }
  c.images = c.images || []; c.images.push(cp); dirty(); render(); status('🖼 Imagen pegada');
}
function imageMenu(e, c, im) {
  const others = state.project.categories.filter(x => x !== c);
  showMenu(e, [
    { label: '📋 Copiar imagen (pégala con clic derecho en otra categoría)', run: () => { state.imgClip = structuredClone(im); status('🖼 Imagen copiada: ve a otra categoría y clic derecho › Pegar imagen'); } },
    { label: '⧉ Copiar a', sub: others.map(t => ({ label: (t.hidden ? '🔒 ' : '') + t.name, run: () => copyImageTo(im, t) })) },
    { label: '➜ Mover a', sub: others.map(t => ({ label: (t.hidden ? '🔒 ' : '') + t.name, run: () => copyImageTo(im, t, true, c) })) },
    '-',
    { label: `${im.keep !== false ? '☑' : '☐'} Mantener la proporción al redimensionar`, run: () => { im.keep = im.keep === false; dirty(); } },
    { label: im.front ? '⬇ Detrás: los botones le dejan sitio' : '⬆ Delante de los botones (encima, sin apartarlos)', run: () => { im.front = !im.front; dirty(); renderImages(c); } },
    { label: '↺ Tamaño original (proporción de la imagen)', run: () => { if (im.ratio) { im.h = Math.round(im.w / im.ratio); dirty(); renderImages(c); } } },
    { label: '🖼 Cambiar la imagen…', run: async () => { const f = await window.tsl.pickImage('Imagen (plano, croquis…)'); if (f) { im.file = f; delete im.ratio; im.autoSize = true; dirty(); renderImages(c); } } },
    '-',
    { label: '🗑 Quitar la imagen', danger: true, run: () => { c.images = c.images.filter(x => x !== im); dirty(); renderImages(c); } },
  ]);
}
async function addImage(file) {
  const f = file || await window.tsl.pickImage('Imagen para el tapiz (plano, croquis…)'); if (!f) return null;
  const c = cat(); c.images = c.images || [];
  const wrap = $('#gridWrap'); const W = wrap?.clientWidth || 900;
  const w = Math.round(Math.min(420, W * 0.35));
  const im = { id: uid(), file: f, x: Math.max(0, W - w - 16), y: (wrap?.scrollTop || 0) + 10, w, h: Math.round(w * 0.7), keep: true, autoSize: true };
  c.images.push(im); dirty(); render();
  status('🖼 Imagen añadida. En modo edición arrástrala y tira de sus esquinas; clic derecho para más opciones.');
  return im;
}


// ---------------- Mover, copiar y pegar botones ----------------
// Orden de los botones de una categoría (en colocación libre, por casilla).
function orderedItems(c) { return c.layout === 'free' ? [...c.items].sort((a, b) => (a.pos ?? 1e9) - (b.pos ?? 1e9)) : c.items; }
function assignFreePositions(c) {
  const used = new Set();
  for (const it of c.items) { if (Number.isInteger(it.pos) && it.pos >= 0 && !used.has(it.pos)) used.add(it.pos); else it.pos = null; }
  let k = 0; for (const it of c.items) if (it.pos == null) { while (used.has(k)) k++; it.pos = k; used.add(k); }
}
const firstFree = (c, from = 0) => { const used = new Set(c.items.map(x => x.pos)); let k = Math.max(0, from); while (used.has(k)) k++; return k; };
const catOf = (id) => state.project.categories.find(c => c.items.some(x => x.id === id));
const cloneItem = (it) => ({ ...structuredClone(it), id: uid() });
// Suelta el botón arrastrado en la categoría c: { pos } casilla, { before } delante de otro, { end } al final.
function dropItem(c, copy, where) {
  const from = catOf(dragItemId); const it = from?.items.find(x => x.id === dragItemId);
  dragItemId = null; if (!it) return;
  placeItems(c, [it], { copy, from, ...where });
  dirty(); render();
}
// Coloca botones en una categoría (moviéndolos o copiándolos). Al mover conservan su identidad,
// así las secuencias, grupos y shows que los usan siguen funcionando.
function placeItems(c, list, { copy = false, from = null, pos = null, before = null, end = false, insert = false } = {}) {
  const placed = [];
  for (const orig of list) {
    let it = orig;
    if (copy) it = cloneItem(orig);
    else { const src = from || catOf(orig.id); if (src) { const k = src.items.indexOf(orig); if (k >= 0) src.items.splice(k, 1); } }
    if (c.layout === 'free') {
      assignFreePositions(c);
      let target = pos != null ? pos + placed.length : null;
      const occupant = target != null ? c.items.find(x => x.pos === target) : null;
      if (target == null) target = firstFree(c);
      else if (occupant && insert) {
        // Insertar: los botones seguidos a partir de esa casilla se corren uno a la derecha (hasta el primer hueco).
        const chain = []; let k = target; const at = (q) => c.items.find(x => x.pos === q);
        while (at(k)) { chain.push(at(k)); k++; }
        for (const x of chain.reverse()) x.pos += 1;
      } else if (occupant) { if (!copy && from === c && orig.pos != null) occupant.pos = orig.pos; else occupant.pos = firstFree(c, target + 1); }
      it.pos = target; c.items.push(it);
    } else {
      it.pos = null;
      const k = before ? c.items.findIndex(x => x.id === before) : -1;
      if (k >= 0 && !end) c.items.splice(k + placed.length, 0, it); else c.items.push(it);
    }
    placed.push(it);
  }
  return placed;
}
function copyItems(ids, cut = false) {
  const list = ids.map(findItem).filter(Boolean);
  if (!list.length) return;
  state.clip = { items: list.map(x => structuredClone(x)), cut: cut ? list.map(x => x.id) : null };
  status(`${cut ? '✂ Cortado' : '📋 Copiado'}: ${list.map(x => x.name).join(', ')}. Ve a otra categoría (o a un hueco) y pega con Ctrl+V o clic derecho › Pegar.`);
  renderEditBar();
}
function pasteItems(pos = null) {
  if (!state.clip?.items?.length) { status('No hay botones copiados.'); return; }
  const c = cat();
  if (state.clip.cut) {
    // Cortar y pegar = mover (mismo botón, mismo id).
    const list = state.clip.cut.map(findItem).filter(Boolean);
    placeItems(c, list, { pos }); state.clip = null;
    status(`✔ ${list.length} botón(es) movido(s) a «${c.name}»`);
  } else {
    const list = placeItems(c, state.clip.items, { copy: true, pos });
    status(`✔ ${list.length} botón(es) pegado(s) en «${c.name}»`);
  }
  dirty(); render();
}
function sortItems(by) {
  const c = cat(); const key = { name: (x) => x.name.toLowerCase(), type: (x) => (x.type || 'sound') + x.name.toLowerCase(), color: (x) => x.color + x.name.toLowerCase() }[by];
  const sorted = [...orderedItems(c)].sort((a, b) => key(a).localeCompare(key(b), 'es'));
  c.items.splice(0, c.items.length, ...sorted);
  if (c.layout === 'free') c.items.forEach((x, i) => { x.pos = i; });
  dirty(); render(); status('Botones ordenados');
}
function setLayout(mode) {
  const c = cat();
  if (mode === 'free' && c.layout !== 'free') { c.items.forEach((x, i) => { x.pos = i; }); }
  if (mode === 'auto' && c.layout === 'free') { const o = orderedItems(c); c.items.splice(0, c.items.length, ...o); c.items.forEach(x => { x.pos = null; }); }
  c.layout = mode; dirty(); render();
  status(mode === 'free' ? 'Colocación libre: arrastra cada botón a la casilla que quieras (los huecos se quedan vacíos).' : 'Colocación automática: los botones se colocan seguidos, en orden.');
}
// ---- Selección de varios botones (modo edición) ----
const selItems = () => [...state.sel].map(findItem).filter(Boolean);
function toggleSel(id, range = false) {
  if (range && state.selLast) {
    const list = orderedItems(cat()); const a = list.findIndex(x => x.id === state.selLast), z = list.findIndex(x => x.id === id);
    if (a >= 0 && z >= 0) { for (let i = Math.min(a, z); i <= Math.max(a, z); i++) state.sel.add(list[i].id); state.selLast = id; renderGrid(); return; }
  }
  if (state.sel.has(id)) state.sel.delete(id); else state.sel.add(id);
  state.selLast = id; renderGrid();
}
function selectAll() { for (const it of cat().items) state.sel.add(it.id); renderGrid(); }
function clearSel() { state.sel.clear(); state.selLast = null; renderGrid(); }
function deleteSelected() { return deleteItems(selItems().map(x => x.id)); }
async function deleteItems(idList) {
  const list = idList.map(findItem).filter(Boolean); if (!list.length) return;
  const ids = new Set(list.map(x => x.id));
  const used = allItems().filter(x => !ids.has(x.id) && ((x.children || []).some(c => ids.has(c)) || (x.steps || []).some(st => ids.has(st.target)) || (x.events || []).some(ev => ids.has(ev.target))));
  const detail = (list.length <= 12 ? list.map(x => '• ' + x.name).join('\n') : `${list.slice(0, 12).map(x => '• ' + x.name).join('\n')}\n… y ${list.length - 12} más`) + (used.length ? `\n\nOjo: los usan ${used.map(x => x.name).join(', ')}.` : '\n\nLos archivos de sonido no se borran del disco.');
  if (await window.tsl.confirm({ message: `¿Eliminar ${list.length} botón(es)?`, detail, buttons: ['Eliminar', 'Cancelar'] }) !== 0) return;
  for (const c of state.project.categories) c.items = c.items.filter(x => !ids.has(x.id));
  state.sel.clear(); dirty(); render(); status(`🗑 ${list.length} botón(es) eliminado(s) (Ctrl+Z para deshacer)`);
}
// Cambios comunes a todos los seleccionados: solo se toca lo que elijas («sin cambios» = se deja como está).
function bulkEditDialog() {
  const list = selItems(); if (!list.length) return;
  const sounds = list.filter(x => (x.type || 'sound') === 'sound');
  const dlg = document.createElement('dialog'); dlg.className = 'modal';
  const keep = '<option value="">— sin cambios —</option>';
  const yn = (n) => `<select name="${n}">${keep}<option value="1">Sí</option><option value="0">No</option></select>`;
  const outOpts = state.project.outputs.map(o => `<option value="${o.id}">${esc(o.name)}${o.role === 'preview' ? ' (preescucha)' : ''}</option>`).join('');
  dlg.innerHTML = `<form method="dialog" class="dlg"><header>✎ Cambiar <em>${list.length} botones</em></header><div class="body">
    <div class="hint">Solo se cambia lo que toques. Lo que dejes en «sin cambios» se queda como estaba en cada botón.${sounds.length < list.length ? ` Los ajustes de sonido solo se aplican a los ${sounds.length} sonidos.` : ''}</div>
    <div class="form">
      <label>Color</label><div class="inline"><label class="inline"><input type="checkbox" name="useColor"> cambiar a</label>${swatches('')}</div>
      <label>Icono</label><select name="icon">${keep}<option value="__none">Sin icono</option>${ICONS.map(e => `<option value="${e}">${e}</option>`).join('')}</select>
      <label>Imagen propia</label><select name="iconMode">${keep}<option value="bg">De fondo, con el texto encima</option><option value="top">Pequeña, encima del texto</option><option value="bottom">Pequeña, debajo del texto</option></select>
      <label>Clic izquierdo</label><select name="left">${keep}${actOpts('')}</select>
      <label>Clic derecho</label><select name="right">${keep}${actOpts('')}</select>
      <label>Protegido</label>${yn('locked')}
      <label>Favorito</label>${yn('fav')}
      <label>Añadir etiqueta</label><input type="text" name="tag" placeholder="p. ej. pasillo (vacío = sin cambios)">
      <label>Quitar tecla</label><label class="inline"><input type="checkbox" name="nokey"> Quitar la tecla rápida de todos</label>
      ${sounds.length ? `<h4 class="full">Sonidos (${sounds.length})</h4>
      <label>Volumen (%)</label><div class="inline"><input type="number" name="volume" min="0" max="150" placeholder="sin cambios" style="width:110px"><select name="volMode"><option value="set">poner este valor</option><option value="add">sumar / restar</option></select></div>
      <label>Fade in (s)</label><input type="number" name="fadeIn" min="0" step="0.1" placeholder="sin cambios">
      <label>Fade out (s)</label><input type="number" name="fadeOut" min="0" step="0.1" placeholder="sin cambios">
      <label>Fundido automático al final</label>${yn('autoFadeOut')}
      <label>Bucle</label>${yn('loop')}
      <label>Salida</label><select name="output">${keep}${outOpts}</select>
      <label>Luz con el sonido</label><select name="hue">${keep}<option value="__none">Quitar la luz</option>${effectOptions('')}</select>` : ''}
    </div></div><footer><button value="cancel">Cancelar</button><button value="ok" class="danger">Aplicar a ${list.length}</button></footer></form>`;
  document.body.appendChild(dlg);
  let color = null; const f = dlg.querySelector('form');
  bindSwatches(dlg, (c) => { color = c; f.useColor.checked = true; });
  dlg.onclose = () => {
    if (dlg.returnValue === 'ok') {
      const v = (n) => f[n] ? f[n].value : ''; const num = (n) => (f[n] && f[n].value !== '' ? Number(f[n].value) : null);
      for (const it of list) {
        if (f.useColor.checked && color) it.color = color;
        if (v('icon')) it.icon = v('icon') === '__none' ? '' : v('icon');
        if (v('iconMode')) it.iconMode = v('iconMode');
        if (v('left')) it.left = v('left'); if (v('right')) it.right = v('right');
        if (v('locked')) it.locked = v('locked') === '1';
        if (v('fav')) it.fav = v('fav') === '1';
        if (v('tag').trim()) { const t = new Set(String(it.tags || '').split(',').map(x => x.trim()).filter(Boolean)); t.add(v('tag').trim()); it.tags = [...t].join(', '); }
        if (f.nokey.checked) it.key = '';
        if ((it.type || 'sound') !== 'sound') continue;
        if (num('volume') != null) it.volume = Math.max(0, Math.min(150, v('volMode') === 'add' ? Number(it.volume ?? 100) + num('volume') : num('volume')));
        if (num('fadeIn') != null) it.fadeIn = Math.max(0, num('fadeIn'));
        if (num('fadeOut') != null) it.fadeOut = Math.max(0, num('fadeOut'));
        if (v('autoFadeOut')) it.autoFadeOut = v('autoFadeOut') === '1';
        if (v('loop')) it.loop = v('loop') === '1';
        if (v('output')) it.output = v('output');
        if (v('hue')) it.hue = v('hue') === '__none' ? null : { ...(it.hue || { lights: ['all'], speed: 1, intensity: 100 }), effect: v('hue') };
      }
      dirty(); render(); extras.renderFavs(); status(`✔ Cambios aplicados a ${list.length} botón(es)`);
    }
    dlg.remove();
  };
  dlg.showModal();
}
function renderEditBar() {
  const bar = $('#editBar'); if (!bar) return;
  bar.hidden = !state.editing; if (!state.editing) return;
  const c = cat(); const free = c.layout === 'free'; const n = state.clip?.items?.length || 0;
  bar.innerHTML = `<button data-a="undo" title="Deshacer (Ctrl+Z)">↶ Deshacer</button><button data-a="redo" title="Rehacer (Ctrl+Y)">↷</button>
    <span class="lbl">Colocación</span><div class="seg"><button data-l="auto" class="${free ? '' : 'on'}" title="Los botones se colocan seguidos, en orden">Automática</button><button data-l="free" class="${free ? 'on' : ''}" title="Cada botón en la casilla que quieras, con huecos">Libre</button></div>
    <span class="lbl">Ordenar</span><button data-s="name" title="Por nombre">A→Z</button><button data-s="type" title="Sonidos, grupos, secuencias, luces…">Tipo</button><button data-s="color">Color</button>
    <button data-a="paste" ${n ? '' : 'disabled'} title="Ctrl+V">📋 Pegar${n ? ` (${n})` : ''}</button>
    <span class="lbl">Selección</span><button data-a="selmode" class="${state.selectMode ? 'on' : ''}" title="Con esto activado, tocar un botón lo selecciona (también Ctrl+clic, o Mayús+clic para un rango)">☑ Seleccionar varios</button><button data-a="selall" title="Ctrl+A">Todos</button>
    ${state.sel.size ? `<span class="selbar"><b>${state.sel.size} seleccionado(s)</b><button data-a="bulk">✎ Cambiar en todos…</button><button data-a="bcopy">📋 Copiar</button><button data-a="bcut">✂ Cortar</button><button data-a="bdup">⧉ Duplicar</button><button data-a="bmove">➜ Mover a…</button><button data-a="bdel" class="danger">🗑 Eliminar</button><button data-a="selnone" title="Esc">✕</button></span>` : ''}
    <span class="hint" title="Arrastra un botón para moverlo (con Ctrl, para copiarlo). Suéltalo encima de una pestaña para llevarlo a otra categoría. Clic derecho: copiar, cortar, pegar, mover a…">Arrastra = mover · Ctrl = copiar · pestaña = otra categoría · clic derecho = más</span>`;
  bar.querySelectorAll('[data-l]').forEach(b => b.onclick = () => setLayout(b.dataset.l));
  bar.querySelectorAll('[data-s]').forEach(b => b.onclick = () => sortItems(b.dataset.s));
  bar.querySelector('[data-a=paste]').onclick = () => pasteItems();
  const b = (a, fn) => { const el = bar.querySelector(`[data-a=${a}]`); if (el) el.onclick = fn; };
  b('selmode', () => { state.selectMode = !state.selectMode; renderEditBar(); status(state.selectMode ? '☑ Toca los botones que quieras seleccionar (otra vez = quitar). Luego elige qué hacer con ellos arriba.' : 'Selección por toque desactivada (Ctrl+clic sigue seleccionando).'); });
  b('selall', () => selectAll());
  b('undo', () => extras.undo()); b('redo', () => extras.redo());
  b('selnone', () => clearSel());
  b('bulk', () => bulkEditDialog());
  b('bcopy', () => copyItems([...state.sel]));
  b('bcut', () => copyItems([...state.sel], true));
  b('bdup', () => { const list = selItems(); for (const it of list) placeItems(catOf(it.id) || cat(), [it], { copy: true, before: it.id, pos: (catOf(it.id) || cat()).layout === 'free' ? it.pos + 1 : null }); dirty(); render(); status(`⧉ ${list.length} botón(es) duplicado(s)`); });
  b('bmove', (e) => { const list = selItems(); showMenu(e, state.project.categories.map(c => ({ label: (c.hidden ? '🔒 ' : '') + esc(c.name), run: () => { placeItems(c, list); dirty(); render(); status(`✔ ${list.length} botón(es) movido(s) a «${c.name}»`); } }))); });
  b('bdel', () => deleteSelected());
}
// Menú contextual (clic derecho en modo edición).
function showMenu(e, entries) {
  const m = $('#ctxMenu');
  m.innerHTML = entries.map((x, i) => x === '-' ? '<hr>' : x.sub ? `<div class="sub"><span>${x.label} ▸</span><div class="subm">${x.sub.map((y, j) => `<button data-i="${i}" data-j="${j}">${esc(y.label)}</button>`).join('')}</div></div>` : `<button data-i="${i}" ${x.disabled ? 'disabled' : ''} class="${x.danger ? 'danger' : ''}">${x.label}</button>`).join('');
  m.hidden = false;
  const W = innerWidth, H = innerHeight; const r = m.getBoundingClientRect();
  m.style.left = Math.min(e.clientX, W - r.width - 8) + 'px'; m.style.top = Math.min(e.clientY, H - r.height - 8) + 'px';
  m.querySelectorAll('button').forEach(b => b.onclick = () => { m.hidden = true; const x = entries[Number(b.dataset.i)]; (b.dataset.j != null ? x.sub[Number(b.dataset.j)].run : x.run)(); });
  const close = (ev) => { if (!m.contains(ev.target)) { m.hidden = true; document.removeEventListener('mousedown', close, true); } };
  setTimeout(() => document.addEventListener('mousedown', close, true), 0);
}
// ---- Copiar y pegar atributos: todo lo de un botón (efectos, volumen, fundidos, bucle, salida, luces,
// color, icono…) salvo su sonido, para dárselo a otros botones que tienen otro sonido.
const ATTR_KEEP = ['id', 'type', 'file', 'name', 'start', 'end', 'markers', 'pos', 'key', 'midi', 'children', 'steps', 'events', 'masters', 'master', 'tracks', 'duration'];
async function redetectMarks(it) {
  if (!it.file || it.lightSync?.mode !== 'marks') return;
  const d0 = engine.info.get(it.file)?.duration || 60;
  const r = await window.tsl.mediaPeaks(it.file, Math.min(30000, Math.max(2000, Math.round(d0 * 100)))).catch(() => null);
  if (!r || r.error) return;
  it.lightSync.times = detectHits(r.peaks, r.duration, { sens: it.lightSync.sens, gap: it.lightSync.gap }); dirty();
}
function copyAttrs(it) {
  const attrs = structuredClone(it); for (const k of ATTR_KEEP) delete attrs[k];
  state.attrClip = { type: it.type || 'sound', from: it.name, attrs };
  status(`🎨 Atributos de «${it.name}» copiados. Clic derecho en otro botón › Pegar atributos.`);
}
function pasteAttrs(targets) {
  const c = state.attrClip; if (!c) return;
  const ok = targets.filter(t => (t.type || 'sound') === c.type);
  for (const t of ok) {
    for (const k of Object.keys(t)) if (!ATTR_KEEP.includes(k) && !(k in c.attrs)) delete t[k]; // lo que el original no tenía, fuera
    const keepTimes = t.lightSync?.times;
    Object.assign(t, structuredClone(c.attrs));
    // Las marcas de luz son de su sonido: en otro sonido se vuelven a detectar.
    if (t.lightSync?.mode === 'marks') { t.lightSync.times = keepTimes || []; redetectMarks(t); }
  }
  dirty(); render(); extras.renderFavs();
  status(ok.length ? `🎨 Atributos de «${c.from}» pegados en ${ok.length} botón(es)${ok.length < targets.length ? ` (${targets.length - ok.length} de otro tipo no se tocan)` : ''}` : 'Los atributos copiados son de otro tipo de botón.');
}
function padMenu(e, it) {
  const others = state.project.categories.filter(c => !c.items.includes(it));
  const targets = state.sel.size > 1 && state.sel.has(it.id) ? selItems() : [it];
  const ac = state.attrClip; const sameType = ac && ac.type === (it.type || 'sound');
  showMenu(e, [
    { label: '✎ Editar…', run: () => editAny(it) },
    { label: '🎛 Llevar a Stream Deck…', run: () => streamDeckDialog(it) },
    { label: '📲 Dar a una persona (enlace o QR)…', run: () => phoneLinks.dialog(it.id) },
    { label: '📋 Copiar <small>Ctrl+C</small>', run: () => copyItems([it.id]) },
    { label: '✂ Cortar <small>Ctrl+X</small>', run: () => copyItems([it.id], true) },
    { label: '⧉ Duplicar aquí', run: () => { placeItems(cat(), [it], { copy: true, before: it.id, pos: cat().layout === 'free' ? it.pos + 1 : null }); dirty(); render(); } },
    { label: '📥 Pegar aquí', disabled: !state.clip, run: () => pasteItems(cat().layout === 'free' ? it.pos : null) },
    '-',
    { label: '🎨 Copiar atributos <small>todo menos el sonido</small>', run: () => copyAttrs(it) },
    { label: `🖌 Pegar atributos${ac ? ` <small>de «${esc(ac.from)}»${targets.length > 1 ? ` en ${targets.length}` : ''}</small>` : ''}`, disabled: !sameType || ac.from === undefined, run: () => pasteAttrs(targets) },
    '-',
    { label: '🗑 Eliminar <small>Supr</small>', danger: true, run: () => deleteItems([it.id]) },
    '-',
    { label: '➜ Mover a', sub: others.map(c => ({ label: (c.hidden ? '🔒 ' : '') + c.name, run: () => { placeItems(c, [it]); dirty(); render(); status(`✔ «${it.name}» movido a «${c.name}»`); } })) },
    { label: '⧉ Copiar a', sub: others.map(c => ({ label: (c.hidden ? '🔒 ' : '') + c.name, run: () => { placeItems(c, [it], { copy: true }); dirty(); render(); status(`✔ Copia de «${it.name}» en «${c.name}»`); } })) },
  ].filter(x => !x.sub || x.sub.length));
}
// ---------------- Asistente de primera vez: programas complementarios ----------------
// Se abre solo la primera vez en un PC (o cuando la lista de programas cambia) si falta algo recomendado.
// Si la app empieza a usar otro programa externo, se añade en main.js (depsStatus) y se sube ASSISTANT_REV.
const ASSISTANT_REV = 4; // 3 = Tailscale (v0.19), 4 = WhatsApp del PC (v0.21)
async function depsAssistant(auto = false) {
  const st = await window.tsl.depsStatus();
  if (auto) {
    const seen = await window.tsl.assistantGet();
    if (!st.win32 || seen.rev >= ASSISTANT_REV) return null;
    if (!st.items.some(x => x.recommended && (!x.installed || x.update))) { window.tsl.assistantSet({ rev: ASSISTANT_REV }); return null; }
  }
  const dlg = document.createElement('dialog'); dlg.className = 'modal wide';
  const row = (x) => {
    const state = x.installed && !x.update ? '<b style="color:#2ecc40">✔ Instalado</b>' : x.update ? '<b style="color:var(--orange)">Hay versión nueva</b>' : x.needs ? '<span class="hint">Necesita la aplicación Stream Deck</span>' : x.available === false ? '<span class="hint">No incluido en esta copia</span>' : '<span style="color:var(--orange)">No instalado</span>';
    const can = (!x.installed || x.update) && x.available !== false;
    return `<label class="deprow" data-id="${x.id}" style="display:flex;gap:10px;align-items:flex-start;padding:8px;border:1px solid var(--line);border-radius:8px;margin-bottom:6px">
      <input type="checkbox" data-id="${x.id}" ${can ? '' : 'disabled'} ${can && (x.recommended || x.update) ? 'checked' : ''} style="margin-top:3px">
      <span style="flex:1"><b>${esc(x.name)}</b>${x.recommended ? ' <span class="hint">(recomendado)</span>' : ''}<br><span class="hint">${esc(x.why)}${x.admin ? ' Windows pedirá permiso de administrador y quizá reiniciar.' : ''}</span></span>
      <span class="dstate" style="white-space:nowrap">${state}</span></label>`;
  };
  dlg.innerHTML = `<form method="dialog" class="dlg"><header>🧰 Programas <em>complementarios</em></header><div class="body">
    <p class="hint" style="margin-top:0">Terror Sound Launcher funciona sin ellos, pero con ellos va mejor. Marca los que quieras y pulsa <b>Instalar lo marcado</b>: se descargan e instalan solos (gratis).${st.win32 ? '' : ' <b>Solo disponible en Windows.</b>'}</p>
    <div id="depList">${st.items.map(row).join('')}</div>
    <div class="hint">Puedes volver aquí cuando quieras desde ➕ Más › 🧰 Programas complementarios.</div>
  </div><footer><label class="inline" style="flex:1"><input type="checkbox" id="depNo" ${auto ? 'checked' : ''}> No volver a mostrar al abrir</label><button value="cancel">Ahora no</button><button type="button" data-a="go" class="danger" ${st.win32 ? '' : 'disabled'}>⬇ Instalar lo marcado</button></footer></form>`;
  document.body.appendChild(dlg);
  const q = (x) => dlg.querySelector(x);
  q('[data-a=go]').onclick = async () => {
    const ids = [...dlg.querySelectorAll('input[data-id]:checked')].map(c => c.dataset.id);
    // La aplicación Stream Deck va antes que su plugin.
    ids.sort((a, b) => (a === 'sdapp' ? -1 : b === 'sdapp' ? 1 : 0));
    if (!ids.length) return;
    const b = q('[data-a=go]'); b.disabled = true; let restart = false; const fails = [];
    for (const id of ids) {
      const cell = dlg.querySelector(`.deprow[data-id="${id}"] .dstate`); cell.innerHTML = '⏳ Instalando…';
      const r = await window.tsl.depsInstall(id).catch(e => ({ ok: false, error: e.message }));
      if (r.restart) restart = true;
      cell.innerHTML = r.ok ? (r.confirm ? '<b style="color:#2ecc40">✔ Acepta en Stream Deck</b>' : '<b style="color:#2ecc40">✔ Listo</b>') : r.web ? '<span style="color:var(--orange)">Abierta su página de descarga</span>' : `<span style="color:var(--red)">✖ ${esc(r.error || 'No se pudo')}</span>`;
      if (!r.ok) fails.push(id);
      dlg.querySelector(`input[data-id="${id}"]`).checked = false;
    }
    b.disabled = false; b.textContent = '⬇ Instalar lo marcado';
    status(fails.length ? '🧰 Algunos programas no se pudieron instalar solos: mira la ventana' : '🧰 Programas instalados' + (restart ? ' (el cable virtual puede necesitar reiniciar el PC)' : ''));
  };
  dlg.onclose = () => { if (q('#depNo').checked) window.tsl.assistantSet({ rev: ASSISTANT_REV }); dlg.remove(); };
  dlg.__deps = { st };
  dlg.showModal(); return dlg;
}
// ---------------- Stream Deck ----------------
// Dos formas, sin instalar nada raro: (1) acción «Sistema › Abrir» del propio Stream Deck con la orden
// del programa (--boton=<id>), funciona siempre que la app esté abierta; (2) un plugin de peticiones web
// («Web Requests», «API Ninja»…) con la dirección del mando (/api/boton/<id>), útil desde otro PC.
async function sdIconPng(it) {
  const S = 288; const cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d');
  x.fillStyle = it.color || '#891200'; x.fillRect(0, 0, S, S);
  const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, 'rgba(255,255,255,.12)'); g.addColorStop(1, 'rgba(0,0,0,.45)'); x.fillStyle = g; x.fillRect(0, 0, S, S);
  const icon = it.icon || ''; const hasIcon = !!icon;
  const load = (src) => new Promise((res) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
  try {
    if (icon.startsWith('img:')) {
      const im = await load(mediaUrl(icon.slice(4)));
      if (im) { const r = Math.max(S / im.width, S / im.height); const w = im.width * r, h = im.height * r; x.drawImage(im, (S - w) / 2, (S - h) / 2, w, h); x.fillStyle = 'rgba(0,0,0,.35)'; x.fillRect(0, S - 90, S, 90); }
    } else if (icon.startsWith('svg:') && SVG_ICONS[icon.slice(4)]) {
      const im = await load('data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="150" height="150">${SVG_ICONS[icon.slice(4)].svg}</svg>`));
      if (im) x.drawImage(im, (S - 150) / 2, 30, 150, 150);
    } else if (hasIcon) { x.font = '130px "Segoe UI Emoji", "Noto Color Emoji", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(icon, S / 2, 112); }
  } catch {}
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.shadowColor = '#000'; x.shadowBlur = 6;
  const words = String(it.name || '').split(/\s+/);
  // El nombre entero: si no cabe, la letra se hace más pequeña (y como mucho se recorta con «…»).
  const maxL = hasIcon ? 2 : 4; let fs = hasIcon ? 38 : 54; let lines = [];
  const wrap = () => { x.font = `800 ${fs}px Montserrat, sans-serif`; lines = []; let line = ''; for (const w of words) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > S - 24 && line) { lines.push(line); line = w; } else line = t; } if (line) lines.push(line); };
  wrap(); while (lines.length > maxL && fs > 24) { fs -= 2; wrap(); }
  const L = lines.slice(0, maxL); if (lines.length > maxL) L[maxL - 1] += '…'; const lh = fs * 1.1;
  const y0 = hasIcon ? S - 22 - (L.length - 1) * lh : S / 2 - (L.length - 1) * lh / 2 + fs / 3;
  L.forEach((t, i) => x.fillText(t, S / 2, y0 + i * lh, S - 16));
  try { return cv.toDataURL('image/png'); } catch { return null; }
}
async function streamDeckDialog(it) {
  const info = await window.tsl.streamdeckInfo();
  const exe = `"${info.exe}"${info.app ? ` "${info.app}"` : ''}`;
  const cmd = (extra) => `${exe} ${extra}`;
  const r = await window.tsl.remoteInfo().catch(() => null);
  const k = r?.running ? new URL(r.url).searchParams.get('k') : null;
  const api = (path) => r?.running ? `http://127.0.0.1:${r.port}/api/${path}?k=${encodeURIComponent(k)}` : '';
  const png = await sdIconPng(it);
  const dlg = document.createElement('dialog'); dlg.className = 'modal wide';
  const row = (label, val) => `<label>${label}</label><div class="inline"><input type="text" readonly value="${esc(val)}" style="flex:1;font-family:monospace;font-size:12px"><button type="button" data-copy="${esc(val)}">📋 Copiar</button></div>`;
  dlg.innerHTML = `<form method="dialog" class="dlg"><header>🎛 Stream Deck: <em>${esc(it.name)}</em></header><div class="body"><div class="form">
    <div class="full inline" style="gap:14px;align-items:flex-start">${png ? `<img src="${png}" width="96" height="96" style="border-radius:10px;flex:none">` : ''}
      <div class="hint" style="flex:1">Para lanzar este botón desde tu Stream Deck:<br>
      <b>1.</b> En la aplicación Stream Deck arrastra a una tecla la acción <b>Sistema › Abrir</b> (System › Open).<br>
      <b>2.</b> En «Aplicación / archivo» pega la <b>orden</b> de abajo (con las comillas).<br>
      <b>3.</b> En la tecla, «Elegir imagen desde archivo» y usa el icono que te guardo con <b>🖼 Guardar icono</b>.<br>
      El programa tiene que estar abierto con este proyecto: la tecla lo lanza sin traer la ventana al frente.</div></div>
    <h4 class="full">Con el plugin (recomendado)</h4>
    <label></label><div class="inline"><button type="button" data-a="sdinst">⬇ Instalar plugin de Stream Deck</button><span class="hint">Luego arrastra la acción <b>Terror Sound Launcher › Botón</b> a una tecla y elige «${esc(it.name)}» en la lista. Respuesta al instante y la tecla se ilumina mientras suena.</span></div>
    <h4 class="full">Sin plugin: orden para «Sistema › Abrir»</h4>
    ${row('Pulsar el botón', cmd('--boton=' + it.id))}
    ${row('Clic derecho', cmd('--boton=' + it.id + ' --derecho'))}
    ${row('Parar todo', cmd('--parar'))}
    ${row('Fundir todo', cmd('--fundir'))}
    ${row('GO', cmd('--go'))}
    <h4 class="full">Con un plugin de peticiones web (opcional)</h4>
    ${r?.running ? row('Dirección (GET)', api('boton/' + it.id)) + `<label></label><div class="hint">Para plugins como «Web Requests» o «API Ninja» (gratis en Elgato Marketplace). Sirve también desde otro PC de la misma red cambiando 127.0.0.1 por la IP de este PC. Necesita el 📱 Mando encendido.</div>`
      : `<label></label><div class="hint">Enciende el 📱 Mando y vuelve a abrir esta ventana para ver la dirección web (útil con plugins como «Web Requests» o desde otro PC).</div>`}
  </div></div><footer><button type="button" data-a="icon">🖼 Guardar icono (PNG)</button><span style="flex:1"></span><button value="ok">Cerrar</button></footer></form>`;
  document.body.appendChild(dlg);
  dlg.querySelectorAll('[data-copy]').forEach(b => b.onclick = async () => { await navigator.clipboard.writeText(b.dataset.copy).catch(() => {}); b.textContent = '✔ Copiado'; setTimeout(() => { b.textContent = '📋 Copiar'; }, 1500); });
  dlg.querySelector('[data-a=sdinst]').onclick = async () => { const r = await window.tsl.sdInstall(); status(r.ok ? '🎛 Abriendo el plugin: Stream Deck te preguntará si quieres instalarlo' : 'No se pudo abrir el plugin: ' + (r.error || 'no encontrado')); };
  dlg.querySelector('[data-a=icon]').onclick = async () => { if (!png) return status('No se pudo crear el icono'); const res = await window.tsl.saveSdIcon({ projectFile: state.filePath, name: it.name, data: png }); status(res.path ? '🖼 Icono guardado: ' + res.path : 'No se pudo guardar: ' + res.error); };
  dlg.onclose = () => dlg.remove();
  dlg.__sd = { png, cmd: cmd('--boton=' + it.id), api: api('boton/' + it.id) };
  dlg.showModal(); return dlg;
}
function slotMenu(e, pos) {
  showMenu(e, [
    { label: '📥 Pegar aquí', disabled: !state.clip, run: () => pasteItems(pos) },
    ...(state.imgClip ? [{ label: '🖼 Pegar imagen', run: pasteImage }] : []),
    { label: '+ Añadir botón aquí…', run: () => addChooser(pos) },
  ]);
}

function renderPlayers(rebuild = false) {
  const el = $('#players');
  if (rebuild) for (const r of [...el.querySelectorAll(':scope > [data-key]')]) r.remove(); // p. ej. al activar Monitorizar (candados)
  const list = [...engine.players.values()];
  const runs = [...sequencer.runs.values()];
  // Animación tipo «lower third»: la onda de un sonido que entra crece de izquierda a derecha; la del que
  // se va se recoge al revés, en su sitio. Las filas NO se redibujan enteras cuando entra o sale otro sonido
  // (antes se borraba y rehacía la lista y, al lanzar un show, las ondas aparecían un instante en otro
  // sitio y saltaban): cada fila se crea una vez, se actualiza en su sitio y solo se añade o se quita la que cambia.
  const want = [...runs.map(r => ['s' + r.seq.id, r]), ...list.map(p => ['p' + p.id, p])];
  const keys = new Set(want.map(w => w[0]));
  if (want.length) el.querySelector(':scope > .empty')?.remove();
  for (const row of [...el.children]) {
    const k = row.dataset.key; if (!k || keys.has(k) || row.dataset.gone) continue;
    row.dataset.gone = '1'; delete row.dataset.key;
    // Las que ya se estaban recogiendo (fundido) o las de secuencia se quitan ya; las cortadas de golpe se recogen en su sitio.
    if (row.classList.contains('leaving') || row.classList.contains('seq')) { row.remove(); continue; }
    row.classList.remove('entering', 'noanim'); row.style.setProperty('--leave', '.6s'); row.style.setProperty('--ldelay', '0s'); row.classList.add('leaving');
    setTimeout(() => row.remove(), 650);
  }
  let prev = null;
  for (const [k, obj] of want) {
    let row = el.querySelector(`:scope > [data-key="${k}"]`);
    if (!row) {
      row = k[0] === 's' ? runRow(obj) : playerRow(obj); row.dataset.key = k;
      el.insertBefore(row, prev ? prev.nextSibling : el.firstChild);
      if (k[0] === 'p') drawWave(row.querySelector('.wave'), obj);
    } else if (k[0] === 'p') updatePlayerRow(row, obj);
    prev = row;
  }
  if (!want.length && !el.querySelector(':scope > .empty')) el.insertAdjacentHTML('beforeend', '<div class="empty">Nada sonando</div>');
  el.dataset.ids = [...keys].join(',');
  layoutPlaying();
}
function runRow(r) {
  const d = document.createElement('div'); d.className = 'player seq';
  d.innerHTML = `<div class="row"><span class="t">${r.show ? '🎬' : '▶▶'} ${esc(r.seq.name)}</span><span class="time seqstep"></span>
    <button data-a="stop" class="danger" title="Parar la secuencia y fundir sus sonidos">■</button></div>`;
  d.dataset.seq = r.seq.id;
  d.querySelector('[data-a=stop]').onclick = () => sequencer.stop(r.seq.id, true, state.project.settings.defaultFade);
  return d;
}
function updatePlayerRow(d, p) {
  d.classList.toggle('solo', engine.soloId === p.id);
  const b = d.querySelector('[data-a=pause]'); if (b) b.textContent = p.pausedAt != null ? '▶' : '❚❚';
}
function playerRow(p) {
  const locked = isMonitorLocked(p.item.id) || (p.parent && isMonitorLocked(p.parent));
  const d = document.createElement('div'); d.className = 'player entering' + (engine.soloId === p.id ? ' solo' : '') + (p.preview ? ' preview' : '') + (locked ? ' mlocked' : ''); d.dataset.pid = p.id;
  // Al acabar la entrada se quita la animación (si la lista cambia de sitio no vuelve a empezar).
  d.addEventListener('animationend', (e) => { if (e.target === d && e.animationName === 'ltIn') d.classList.replace('entering', 'noanim'); });
  d.style.setProperty('--pc', p.item.color === '#000000' ? '#bf190d' : p.item.color);
  d.innerHTML = `<div class="row"><span class="t">${locked ? '<span title="Bloqueado mientras monitorizas">🔒</span> ' : ''}${p.preview ? '🎧 ' : ''}${esc(p.item.name)}</span><span class="time"></span>
    <button data-a="pause" title="Pausa / continuar (Espacio = todos)">${p.pausedAt != null ? '▶' : '❚❚'}</button><button data-a="solo" title="Solo: silencia los demás mientras está activo">S</button>
    <button data-a="fade" title="Fundir y parar" ${locked ? 'disabled' : ''}>Fade</button><button data-a="stop" class="danger" title="Parar" ${locked ? 'disabled' : ''}>■</button></div>
    <div class="wave" title="Haz clic o arrastra para llevar el sonido a ese punto" style="--lv:${engine.levelOf(p).toFixed(3)}"><canvas></canvas><i class="seg"></i>${(p.item.markers || []).map(m => `<i class="mk" data-t="${m.t}" title="📍 ${esc(m.name)} (${fmt(m.t)}) · clic = saltar" style="left:${Math.max(0, Math.min(100, m.t / fileDuration(p) * 100))}%"></i>`).join('')}<i class="hov"></i><i class="head" style="left:${(waveFrac(p, p.position()) * 100).toFixed(2)}%"></i><span class="tip"></span></div>
    <div class="row ctl"><span title="Volumen">🔊</span><input type="range" data-a="vol" min="0" max="150" value="${Math.round(p.volPct ?? p.item.volume ?? 100)}" title="Volumen de este reproductor"><span title="Velocidad y tono">⏩</span><input type="range" data-a="rate" min="50" max="200" value="${Math.round(p.rate * 100)}" title="Velocidad y tono (doble clic = normal)" class="rate"></div>`;
  d.querySelector('[data-a=solo]').onclick = () => engine.solo(p.id);
  d.querySelector('[data-a=pause]').onclick = (e) => { engine.pause(p.id); e.target.textContent = p.pausedAt != null ? '▶' : '❚❚'; };
  d.querySelectorAll('.wave .mk').forEach(m => m.onpointerdown = (e) => { e.stopPropagation(); engine.seek(p.id, Number(m.dataset.t) - p.offset); });
  d.querySelector('[data-a=fade]').onclick = () => engine.stopPlayer(p.id, Number(p.item.fadeOut) || state.project.settings.defaultFade);
  d.querySelector('[data-a=stop]').onclick = () => engine.stopPlayer(p.id, 0);
  d.querySelector('[data-a=vol]').oninput = (e) => engine.setPlayerVolume(p.id, e.target.value);
  const rate = d.querySelector('[data-a=rate]');
  rate.oninput = () => engine.setPlayerRate(p.id, rate.value / 100);
  rate.ondblclick = () => { rate.value = 100; engine.setPlayerRate(p.id, 1); };
  return d;
}
// «Sonando» en el escritorio principal: cuando hay pocos botones y sobra sitio debajo (o siempre, o nunca:
// ⚙ Configuración), la lista pasa a ocupar todo el ancho bajo los botones.
function layoutPlaying() {
  const mode = state.project?.settings?.playingMain || 'auto';
  const wrap = $('#gridWrap'), grid = $('#grid'), main = $('#mainPlaying'), pl = $('#players'); if (!wrap || !main || !pl) return;
  let want = mode === 'always';
  // Con margen (entra a partir de 240 px libres y sale por debajo de 200) para que no salte de un sitio a otro.
  if (mode === 'auto') { const free = wrap.clientHeight - grid.offsetHeight - 30; const inMain = pl.parentElement === main; want = (inMain ? free >= 200 : free >= 240) && !state.editing; }
  let moved = false;
  if (want && pl.parentElement !== main) { main.appendChild(pl); main.hidden = false; $('#sidePlayingNote').hidden = false; moved = true; }
  else if (!want && pl.parentElement === main) { $('#sidePlayingNote').after(pl); main.hidden = true; $('#sidePlayingNote').hidden = true; moved = true; }
  document.body.classList.toggle('playing-main', want);
  // Al cambiar de sitio, las filas no repiten la entrada y las ondas se redibujan a su nuevo tamaño.
  if (moved) for (const row of pl.querySelectorAll('.player[data-pid]:not([data-gone])')) { row.classList.replace('entering', 'noanim'); const p = engine.players.get(Number(row.dataset.pid)); if (p) drawWave(row.querySelector('.wave'), p); }
}
function renderPlayersValues() {
  for (const p of engine.players.values()) {
    const row = document.querySelector(`.player[data-pid="${p.id}"]`); if (!row) continue;
    const v = row.querySelector('[data-a=vol]'), r = row.querySelector('[data-a=rate]');
    if (v && document.activeElement !== v) v.value = Math.round(p.volPct ?? 100);
    if (r && document.activeElement !== r) r.value = Math.round(p.rate * 100);
  }
}
// Forma de onda de cada sonido en «Sonando»: clic o arrastrar = llevar el sonido a ese punto.
function fileDuration(p) { return engine.info.get(p.item.file)?.duration || p.end || p.duration || 1; }
function waveFrac(p, pos) { return Math.max(0, Math.min(1, (p.offset + pos) / fileDuration(p))); }
async function drawWave(box, p) {
  const total = fileDuration(p);
  const seg = box.querySelector('.seg'); seg.style.left = (p.offset / total * 100) + '%'; seg.style.width = (p.duration / total * 100) + '%';
  // Al pasar el ratón se ve a qué minuto saltarías; clic o arrastrar = saltar. Los hermanos de un mismo
  // botón (pistas de un grupo «a la vez», p. ej. un 5.1 desglosado) saltan juntos para no desincronizarse.
  const hover = (e) => {
    const r = box.getBoundingClientRect(); const f = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    box.querySelector('.hov').style.left = (f * 100) + '%'; const tip = box.querySelector('.tip'); tip.style.left = Math.max(4, Math.min(96, f * 100)) + '%'; tip.textContent = fmt(f * total);
  };
  const seekAll = (e) => {
    const r = box.getBoundingClientRect(); const t = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * total;
    for (const q of engine.players.values()) if (q === p || (p.parent && q.parent === p.parent && q.item.file && engine.info.get(q.item.file)?.duration === engine.info.get(p.item.file)?.duration)) engine.seek(q.id, t - q.offset);
  };
  box.onpointerdown = (e) => { if (e.button !== 0 || p.stopping) return; e.preventDefault(); box.setPointerCapture(e.pointerId); box.dataset.drag = '1'; seekAll(e); };
  box.onpointermove = (e) => { hover(e); if (box.dataset.drag) seekAll(e); };
  box.onpointerup = box.onpointercancel = () => { delete box.dataset.drag; };
  box.onlostpointercapture = () => { delete box.dataset.drag; };
  const peaks = await engine.peaks(p.item.file, 200);
  const cv = box.querySelector('canvas'); if (!peaks || !cv.isConnected) return;
  const w = cv.width = cv.clientWidth * devicePixelRatio || 400, h = cv.height = cv.clientHeight * devicePixelRatio || 40;
  const g = cv.getContext('2d'); g.clearRect(0, 0, w, h);
  const bw = w / peaks.length;
  // Fundidos dibujados en la onda: la entrada crece desde cero, la salida (automática o al pulsar
  // Fade) se va apagando hasta desaparecer. La parte que ya no sonará queda como una sombra.
  const env = (t) => {
    let k = 1; const r = p.rate || 1;
    if (p.fadeIn > 0 && t >= p.offset) k = Math.min(k, (t - p.offset) / (p.fadeIn * r));
    if (p.autoFade > 0) k = Math.min(k, (p.offset + p.duration - t) / (p.autoFade * r));
    if (p.fadeStop) { const t0 = p.offset + p.fadeStop.at; if (t >= t0) k = Math.min(k, (p.fadeStop.from ?? 1) * (1 - (t - t0) / Math.max(0.01, p.fadeStop.secs))); }
    return Math.max(0, Math.min(1, k));
  };
  const line = [];
  peaks.forEach((v, i) => {
    const t = (i + 0.5) / peaks.length * total; const k = env(t);
    const bh = Math.max(1, v * h * 0.95);
    if (k < 0.999) { g.fillStyle = 'rgba(255,153,0,.16)'; g.fillRect(i * bw, (h - bh) / 2, Math.max(1, bw - 0.5), bh); }
    const kh = Math.max(k > 0 ? 1 : 0, bh * k);
    g.fillStyle = k < 0.999 ? `rgba(255,${Math.round(90 + 63 * k)},${Math.round(40 * (1 - k))},${0.45 + 0.4 * k})` : 'rgba(255,153,0,.75)';
    if (kh) g.fillRect(i * bw, (h - kh) / 2, Math.max(1, bw - 0.5), kh);
    line.push([i * bw + bw / 2, k]);
  });
  if (line.some(([, k]) => k < 0.999)) {
    // Línea de la envolvente (como en un editor de audio).
    g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = Math.max(1, devicePixelRatio); g.beginPath();
    line.forEach(([x, k], i) => { const y = h * 0.04 + (1 - k) * h * 0.46; i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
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
// Qué botones están encendidos (y su progreso 0–1): lo usan la rejilla y el mando móvil.
function computePlaying() {
  const playingItems = new Map();
  for (const p of engine.players.values()) {
    const pos = p.position();
    const prog = p.duration ? pos / p.duration : 0;
    if (!p.stopping) { playingItems.set(p.item.id, prog); if (p.parent) playingItems.set(p.parent, Math.max(prog, playingItems.get(p.parent) || 0)); }
  }
  for (const r of sequencer.runs.values()) {
    if (r.show) { const t = r.clock ? r.clock() : 0; const d = Math.max(r.duration || 0, (r.from || 0) + (r.master?.duration || 0)) || 1; playingItems.set(r.seq.id, Math.min(1, t / d)); continue; }
    const n = r.seq.steps?.length || 0;
    playingItems.set(r.seq.id, n ? r.idx / n : 0);
  }
  // Botones encendidos sin sonido (luces fijas, secuencias que ya lanzaron todo pero siguen sonando o luciendo).
  for (const it of allItems()) if (!playingItems.has(it.id) && (lights.isRunning(it.id) || ((it.type === 'sequence' || isExtraType(it.type)) && isActive(it)))) playingItems.set(it.id, 1);
  return playingItems;
}
function tick() {
  const playingItems = computePlaying();
  for (const p of engine.players.values()) {
    const row = document.querySelector(`.player[data-pid="${p.id}"]`);
    if (!row) continue;
    const pos = p.position(); const prog = p.duration ? pos / p.duration : 0;
    row.querySelector('.time').textContent = p.item.loop ? `↻ ${fmt(pos)}` : `-${fmt(p.duration - pos)}`;
    const head = row.querySelector('.wave .head'); if (head) head.style.left = (waveFrac(p, pos) * 100) + '%';
    // Efecto visual del fundido en directo: la onda se apaga o se enciende con el volumen real.
    const wv = row.querySelector('.wave');
    if (wv) {
      const lv = engine.levelOf(p); const prev = p._lv ?? lv; p._lv = lv;
      wv.style.setProperty('--lv', lv.toFixed(3));
      const dir = p.stopping || lv < prev - 0.002 ? 'out' : lv > prev + 0.002 ? 'in' : (lv < 0.98 ? wv.dataset.dir || '' : '');
      wv.dataset.dir = lv < 0.98 || p.stopping ? dir : '';
    }
    row.classList.toggle('stopping', p.stopping);
    if (p.stopping && !row.classList.contains('leaving')) {
      // La salida sigue desde donde iba aunque la lista se redibuje (no vuelve a empezar).
      if (!p._leaveAt) { p._leaveAt = performance.now(); p._leaveDur = Math.max(0.5, (p.fadeStop?.secs || 0) / (p.rate || 1)); }
      row.classList.remove('entering'); row.style.setProperty('--leave', p._leaveDur + 's'); row.style.setProperty('--ldelay', -((performance.now() - p._leaveAt) / 1000) + 's'); row.classList.add('leaving');
    }
  }
  for (const r of sequencer.runs.values()) {
    const row = document.querySelector(`.player[data-seq="${r.seq.id}"] .seqstep`);
    if (!row) continue;
    if (r.show) { const t = r.clock ? r.clock() : 0; const d = Math.max(r.duration || 0, (r.from || 0) + (r.master?.duration || 0)) || 1; row.textContent = `${fmt(t)} / ${fmt(d)}`; }
    else { const n = r.seq.steps?.length || 0; row.textContent = r.waitingGo ? 'espera GO' : `paso ${Math.min(r.idx + 1, n)}/${n}`; }
  }
  const fromShow = sequencer.runs.size ? fromShowMap() : null;
  if (sequencer.runs.size) updateShowTimes();
  if (!$('#showMode').hidden && (tickN = (tickN + 1) % 6) === 0) updateShowMode();
  for (const pad of document.querySelectorAll('.pad[data-id]')) {
    const v = playingItems.get(pad.dataset.id);
    pad.classList.toggle('playing', v !== undefined);
    const fs = fromShow?.get(pad.dataset.id);
    if (pad.classList.contains('from-show') !== !!fs) { pad.classList.toggle('from-show', !!fs); const b = pad.querySelector('.fromshow'); if (b) b.textContent = fs ? '🎬 ' + fs : ''; }
    pad.querySelector('.progress').style.width = v !== undefined ? (v * 100) + '%' : '0';
  }
  for (const m of document.querySelectorAll('.meter')) {
    const o = engine.outputs.get(m.dataset.out);
    if (o) m.querySelector('i').style.width = Math.min(100, o.level() * 100) + '%';
  }
  for (const row of document.querySelectorAll('#roomsStrip .room')) row.querySelector('.rl').style.setProperty('--lv', Math.min(1, engine.roomLevel(row.dataset.room) * 1.4).toFixed(2));
  requestAnimationFrame(tick);
}

// ---------------- Salas (v0.16) ----------------
// Una sala reúne una salida, sus altavoces y sus luces. Los botones con sala suenan por ella, y cada
// sala tiene su volumen, silencio, parar y ambiente.
const rooms = () => (state.project.rooms ||= []);
const roomOf = (id) => (id ? rooms().find(r => r.id === id) : null);
function roomize(it, opts = {}) {
  const r = roomOf(it.room); if (!r || opts.outputId) return it;
  return { ...it, output: engine.outputs.has(r.output) ? r.output : it.output, route: (r.route || []).slice() };
}
// «room:@» = las luces de la sala del propio botón.
const selfRoomLights = (ids, it) => (ids || []).map(x => x === 'room:@' ? (it?.room ? 'room:' + it.room : 'all') : x);
function expandRoomLights(ids) {
  const out = [];
  for (const x of ids?.length ? ids : ['all']) {
    if (!String(x).startsWith('room:')) { out.push(x); continue; }
    const r = roomOf(String(x).slice(5)); const l = r?.lights?.length ? r.lights : [];
    if (l.includes('all')) return ['all'];
    out.push(...l);
  }
  return out.length ? [...new Set(out)] : ['none'];
}
function roomPlayers(id) { return [...engine.players.values()].filter(p => !p.preview && p.item?.room === id); }
function stopRoom(id, fade = 0) {
  for (const p of roomPlayers(id)) if (!p.stopping) engine.stopPlayer(p.id, fade);
  const r = roomOf(id); if (r?.lights?.length) for (const owner of [...lights.owners.keys()]) { const o = findItem(owner); if (o?.room === id) lights.stop(owner); }
  for (const owner of [...dmx.owners.keys()]) { const o = findItem(owner); if (o?.room === id) dmx.stop(owner); }
  status('⏹ Sala ' + (r?.name || ''));
}
function setRoomVol(id, pct, fade = 0.05) {
  const r = roomOf(id); if (!r) return; r.volume = Math.max(0, Math.min(100, Math.round(pct)));
  engine.setRoomVolume(id, r.mute ? 0 : r.volume, fade); renderRooms(true); publishState();
}
function applyRoomVolumes() { for (const r of rooms()) engine.setRoomVolume(r.id, r.mute ? 0 : (r.volume ?? 100), 0.05); }
function toggleRoomAmbient(r) {
  const a = findItem(r.ambient); if (!a) return status('Esta sala no tiene ambiente: elígelo en 🚪 Salas.');
  if (isActive(a)) stopItem(a.id, state.project.settings.defaultFade); else trigger(a, 'play', 'Ambiente de sala');
}
function renderRooms(valuesOnly = false) {
  const el = $('#roomsStrip'); if (!el) return;
  const list = rooms(); el.hidden = !list.length;
  if (valuesOnly) { for (const r of list) { const row = el.querySelector(`[data-room="${r.id}"]`); if (!row) continue; const v = row.querySelector('input[type=range]'); if (document.activeElement !== v) v.value = r.volume ?? 100; row.querySelector('.rv').textContent = (r.volume ?? 100) + '%'; row.classList.toggle('muted', !!r.mute); const a = findItem(r.ambient); row.querySelector('[data-r=amb]')?.classList.toggle('on', !!(a && isActive(a))); } return; }
  el.innerHTML = list.length ? `<div class="rooms-h"><span>🚪 Salas</span><button type="button" data-r="allamb" title="Lanzar los ambientes de todas las salas que no estén sonando">▶ Ambientes</button><button type="button" data-r="cfg" title="Configurar salas">⚙</button></div>` + list.map(r => `<div class="room" data-room="${r.id}" style="--rc:${r.color || '#bf190d'}">
      <span class="rn" title="${esc(r.name)}">${esc(r.name)}</span><i class="rl"></i>
      <input type="range" min="0" max="100" value="${r.volume ?? 100}" title="Volumen de la sala"><span class="rv">${r.volume ?? 100}%</span>
      <button type="button" data-r="mute" title="Silenciar la sala">🔇</button>${r.ambient ? '<button type="button" data-r="amb" title="Ambiente de la sala (lanzar / parar)">🌫</button>' : ''}<button type="button" data-r="stop" title="Parar todo lo de esta sala (con fundido)">⏹</button></div>`).join('') : '';
  el.querySelector('[data-r=cfg]')?.addEventListener('click', roomsDialog);
  el.querySelector('[data-r=allamb]')?.addEventListener('click', () => { for (const r of list) { const a = findItem(r.ambient); if (a && !isActive(a)) trigger(a, 'play', 'Ambiente de sala'); } });
  for (const row of el.querySelectorAll('.room')) {
    const r = roomOf(row.dataset.room);
    row.querySelector('input[type=range]').oninput = (e) => { setRoomVol(r.id, Number(e.target.value)); dirty(); };
    row.querySelector('[data-r=mute]').onclick = () => { r.mute = !r.mute; setRoomVol(r.id, r.volume ?? 100, 0.3); dirty(); };
    row.querySelector('[data-r=stop]').onclick = () => stopRoom(r.id, state.project.settings.defaultFade);
    row.querySelector('[data-r=amb]')?.addEventListener('click', () => toggleRoomAmbient(r));
  }
  renderRooms(true);
}
function roomsDialog() {
  const dlg = document.createElement('dialog'); dlg.className = 'modal';
  const list = structuredClone(rooms());
  const outOpts = (sel) => state.project.outputs.filter(o => o.role !== 'preview').map(o => `<option value="${o.id}" ${o.id === sel ? 'selected' : ''}>${esc(o.name)}</option>`).join('');
  const draw = () => {
    dlg.innerHTML = `<form method="dialog" class="dlg"><header>🚪 <em>Salas</em></header><div class="body">
      <div class="hint">Una sala es una zona del pasaje con sus altavoces y sus luces. En cada botón eliges «Sala» en lugar de salida y altavoces: si cambias de local, solo cambias aquí la sala. Cada sala tiene volumen, silencio, parar y ambiente en el panel de la derecha, en secuencias y en shows.</div>
      <div class="rooms-edit">${list.map((r, i) => {
        const out = engine.output(r.output) || engine.output(); const n = out?.channels || 2;
        return `<div class="room-edit" data-i="${i}" style="--rc:${r.color || '#bf190d'}">
          <div class="inline"><input type="color" data-k="color" value="${r.color || '#bf190d'}"><input type="text" data-k="name" value="${esc(r.name)}" style="flex:1" placeholder="Nombre de la sala"><button type="button" data-a="test" title="Suena un pitido por los altavoces de esta sala">🔈 Probar</button><button type="button" data-a="del" title="Borrar la sala">🗑</button></div>
          <div class="form">
            <label>Salida</label><select data-k="output">${outOpts(r.output)}</select>
            <label>Altavoces</label><div class="chgrid">${channelNames(n).map((nm, c) => `<label><input type="checkbox" data-ch="${c}" ${(r.route || []).includes(c) ? 'checked' : ''}> ${nm}</label>`).join('')}<span class="hint">sin marcar = todos los de la salida</span></div>
            <label>Luces</label><div class="inline"><span class="hint" style="flex:1">${esc(r.lights?.length ? lights.lightNames(r.lights) : 'ninguna')}</span><button type="button" data-a="lights">Elegir…</button></div>
            <label>Aparatos DMX</label><div class="inline"><span class="hint" style="flex:1">${esc(r.dmx?.length ? dmx.names(r.dmx) : 'ninguno')}</span><button type="button" data-a="dmxfix">Elegir…</button></div>
            <label>Ambiente</label><select data-k="ambient">${itemOptions(r.ambient || '', { types: ['sound', 'group', 'playlist'], empty: '— sin ambiente —' })}</select>
          </div></div>`;
      }).join('') || '<div class="hint">Todavía no hay salas.</div>'}</div>
      <div class="inline"><button type="button" data-a="add">+ Añadir sala</button></div>
    </div><footer><button value="cancel">Cancelar</button><button value="ok" class="danger">Guardar</button></footer></form>`;
    dlg.querySelector('[data-a=add]').onclick = () => { list.push({ id: uid(), name: 'Sala ' + (list.length + 1), color: COLORS[(list.length + 2) % COLORS.length], output: state.project.outputs.find(o => o.role !== 'preview')?.id, route: [], lights: [], volume: 100 }); draw(); };
    for (const box of dlg.querySelectorAll('.room-edit')) {
      const r = list[Number(box.dataset.i)];
      box.querySelectorAll('[data-k]').forEach(x => x.onchange = () => { r[x.dataset.k] = x.value; if (x.dataset.k === 'output') { r.route = []; draw(); } if (x.dataset.k === 'color') box.style.setProperty('--rc', x.value); });
      box.querySelectorAll('[data-ch]').forEach(x => x.onchange = () => { r.route = [...box.querySelectorAll('[data-ch]:checked')].map(y => Number(y.dataset.ch)); });
      box.querySelector('[data-a=del]').onclick = () => { list.splice(list.indexOf(r), 1); draw(); };
      box.querySelector('[data-a=test]').onclick = () => engine.testTone?.(r.output, r.route || []);
      box.querySelector('[data-a=lights]').onclick = () => pickLights(r.lights, (ids) => { r.lights = ids; draw(); });
      box.querySelector('[data-a=dmxfix]').onclick = () => dmx.pickFixtures(r.dmx || [], (ids) => { r.dmx = ids.includes('all') ? dmx.cfg().fixtures.map(f => f.id) : ids; draw(); });
    }
  };
  draw(); document.body.appendChild(dlg);
  dlg.onclose = () => {
    if (dlg.returnValue === 'ok') {
      const gone = rooms().filter(r => !list.some(x => x.id === r.id)).map(r => r.id);
      state.project.rooms = list;
      for (const it of allItems()) if (gone.includes(it.room)) it.room = '';
      applyRoomVolumes(); dirty(); renderRooms(); renderGrid(); status('✔ Salas guardadas');
    }
    dlg.remove();
  };
  dlg.showModal();
}
// Elegir varias luces Hue (para salas).
function pickLights(cur = [], onDone) {
  if (!lights.list.length) { status('No hay luces Hue: vincula el puente en 💡 Luces › Philips Hue.'); return; }
  const dlg = document.createElement('dialog'); dlg.className = 'modal';
  dlg.innerHTML = `<form method="dialog" class="dlg"><header>💡 Luces de la sala</header><div class="body"><div class="list">${lights.list.map(l => `<label class="inline"><input type="checkbox" value="${l.id}" ${cur.includes(l.id) || cur.includes('all') ? 'checked' : ''}> ${esc(l.name)}</label>`).join('')}</div></div><footer><button value="cancel">Cancelar</button><button value="ok" class="danger">Aceptar</button></footer></form>`;
  document.body.appendChild(dlg);
  dlg.onclose = () => { if (dlg.returnValue === 'ok') { const ids = [...dlg.querySelectorAll('input:checked')].map(x => x.value); onDone(ids.length === lights.list.length ? ['all'] : ids); } dlg.remove(); };
  dlg.showModal();
}

// ---------------- Lanzar ----------------
async function playItem(it, opts = {}) {
  if (isExtraType(it.type)) return extras.play(it, opts);
  if (it.type === 'group') return sequencer.playGroup(it, opts);
  if (it.type === 'sequence') { sequencer.adopt(opts.parent, it.id); if (!sequencer.isRunning(it.id)) sequencer.start(it); return []; }
  if (it.type === 'show') { sequencer.adopt(opts.parent, it.id); if (!sequencer.isRunning(it.id)) sequencer.startShow(it); return []; }
  if (it.type === 'light') { if (!state.monitor) await lights.start(opts.parent || it.id, it.hue); return []; }
  if (it.type === 'dmx') { if (!state.monitor) await dmx.start(opts.parent || it.id, Number(opts.fadeIn) > 0 ? { ...it.dmx, fadeIn: Number(opts.fadeIn) } : it.dmx, it); return []; }
  // Monitorizar: todo lo que se lance suena solo por la salida de preescucha (auriculares).
  if (state.monitor && engine.previewOutput() && !opts.outputId) opts = { ...opts, outputId: engine.previewOutput().cfg.id, monitor: true };
  if (!it.file || state.missing.has(it.id)) { status('No se encuentra el archivo: ' + it.file); return []; }
  // «Volumen del próximo» (Más › Mezcla): solo para el siguiente sonido que se lance.
  if (state.nextVolume != null && !opts.outputId && !opts.parent) { opts = { ...opts, volume: state.nextVolume }; state.nextVolume = null; extras.renderMix(); }
  // Sonido con luz: el efecto Hue arranca a la vez que el sonido.
  if (it.hue?.effect && !opts.outputId && !state.monitor) {
    const owner = opts.parent || it.id;
    lights.start(owner, { ...it.hue, lights: selfRoomLights(it.hue.lights, it) });
    if (it.hue.stopWithSound) opts = { ...opts, onEnd: () => setTimeout(() => { if (!engine.isPlaying(it.id)) lights.stop(owner); }, 0) };
  }
  // Sonido con luz DMX a la vez.
  if (it.dmx?.effect && !opts.outputId && !state.monitor) {
    const owner = opts.parent || it.id; dmx.start(owner, it.dmx, it);
    if (it.dmx.stopWithSound) { const prev = opts.onEnd; opts = { ...opts, onEnd: () => { prev?.(); setTimeout(() => { if (!engine.isPlaying(it.id)) dmx.stop(owner); }, 0); } }; }
  }
  try { const p = await engine.play(roomize(it, opts), { ...opts, room: opts.outputId ? null : roomOf(it.room)?.id }); status(`▶ ${it.name}${roomOf(it.room) && !opts.outputId ? ' · 🚪 ' + roomOf(it.room).name : ''}`); return [p]; }
  catch (e) { status(`Error al reproducir «${it.name}»: ${e.message}`); return []; }
}
function stopItem(id, fade = 0) {
  const it = findItem(id);
  if (isExtraType(it?.type)) return extras.stop(id, fade);
  if (it?.type === 'sequence' || it?.type === 'show') sequencer.stop(id, true, fade || state.project.settings.defaultFade);
  else if (it?.type === 'light') lights.stop(id);
  else if (it?.type === 'dmx') dmx.stop(id, fade);
  else if (it?.type === 'group') { engine.stopItem(id, fade); lights.stop(id); dmx.stop(id); }
  else { engine.stopItem(id, fade); if (it?.hue?.effect && it.hue.stopWithSound) lights.stop(id); if (it?.dmx?.effect && it.dmx.stopWithSound) dmx.stop(id); }
}
function stopEverything(fade = 0, exceptSeq = null) {
  // Monitorizando: lo que ya sonaba para el público está bloqueado (🔒) y no se para.
  const ml = (id) => isMonitorLocked(id);
  for (const [id, run] of [...sequencer.runs]) if (id !== exceptSeq && !run.seq.locked && !ml(id)) sequencer.stop(id, false);
  if (state.monitor) { for (const p of [...engine.players.values()]) if (!p.stopping && !p.item.locked && !ml(p.item.id) && !(p.parent && ml(p.parent))) engine.stopPlayer(p.id, fade); }
  else engine.stopAll(fade);
  if (!state.monitor) extras.stopAll(fade);
  // Parar todo a mano también para los efectos de luz (salvo los protegidos) y las deja como estaban.
  if (!exceptSeq) for (const owner of [...lights.owners.keys()]) if (!findItem(owner)?.locked && !ml(owner)) lights.stop(owner);
  if (!exceptSeq) for (const owner of [...dmx.owners.keys()]) if (!findItem(owner)?.locked && !ml(owner)) dmx.stop(owner);
}
// ---------------- Candado de Monitorizar ----------------
// Al activar Monitorizar, lo que ya sonaba (o lucía) para el público queda bloqueado hasta desactivarlo.
const isMonitorLocked = (id) => !!(state.monitor && state.monitorLocked?.has(id));

async function trigger(it, action, how = null) {
  engine.resumeAll();
  if (how) extras.log(it, how); else if (!['stop', 'fadeout'].includes(action)) extras.log(it);
  // Enlace: hace lo mismo que si pulsaras el botón original.
  if (it.type === 'link') { const t = findItem(it.target); if (t && t.type !== 'link') return trigger(t, action, how || 'Enlace'); status('El enlace no apunta a ningún botón'); return; }
  if (action === 'pause') return extras.pause(it);
  if (action === 'next') { if (it.type === 'playlist') return extras.next(it); action = 'restart'; }
  if (isMonitorLocked(it.id)) { status(`🔒 «${it.name}» está bloqueado mientras monitorizas: ya sonaba para el público. Desactiva Monitorizar para tocarlo.`); return; }
  const fade = Number(it.fadeOut) || state.project.settings.defaultFade;
  const fadeIn = Number(it.fadeIn) || state.project.settings.defaultFade;
  const playing = isActive(it);
  if (it.type === 'light') {
    if (['stop', 'fadeout'].includes(action) || (playing && ['toggle', 'toggleFade', 'playFadeOut', 'fadeInStop'].includes(action))) return lights.stop(it.id);
    if (action === 'restart') lights.stop(it.id, false);
    if (state.monitor) { status('🎧 Monitorizando: las luces no se disparan'); return; }
    status(`💡 ${it.name}`);
    return lights.start(it.id, it.hue);
  }
  if (it.type === 'sequence' && it.pressMode === 'step') {
    if (['stop', 'fadeout'].includes(action)) { sequencer.resetSteps(it.id); return sequencer.stop(it.id, true, action === 'fadeout' ? fade : 0.05); }
    if (action === 'restart') sequencer.resetSteps(it.id);
    return sequencer.stepPress(it);
  }
  if (it.type === 'sequence' || it.type === 'show') {
    const begin = () => it.type === 'show' ? sequencer.startShow(it) : sequencer.start(it);
    if (['stop'].includes(action)) return sequencer.stop(it.id, true, 0.05);
    if (['fadeout'].includes(action)) return sequencer.stop(it.id, true, fade);
    if (['restart'].includes(action)) { sequencer.stop(it.id, true, 0.05); return begin(); }
    if (playing) return sequencer.stop(it.id, true, ['toggleFade', 'playFadeOut'].includes(action) ? fade : 0.05);
    if (action === 'crossfade' || state.launchMode === 'cross') stopEverything(fadeIn);
    return begin();
  }
  // Modos globales del panel lateral
  if (state.launchMode !== 'normal' && ['toggle', 'start', 'restart', 'fadein', 'toggleFade', 'playFadeOut', 'fadeInStop', 'crossfade'].includes(action)) {
    if (playing && ['toggle', 'toggleFade', 'playFadeOut', 'fadeInStop'].includes(action)) { stopItem(it.id, action === 'fadeInStop' ? 0 : fade); return; }
    if (state.launchMode === 'cross') stopEverything(fadeIn);
    return playItem(it, { fadeIn });
  }
  switch (action) {
    case 'toggle': return playing ? stopItem(it.id, 0) : playItem(it, { fadeIn: Number(it.fadeIn) || 0 });
    case 'toggleFade': return playing ? stopItem(it.id, fade) : playItem(it, { fadeIn });
    case 'playFadeOut': return playing ? stopItem(it.id, fade) : playItem(it, { fadeIn: 0 });
    case 'fadeInStop': return playing ? stopItem(it.id, 0) : playItem(it, { fadeIn });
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

function setMaster(v) {
  v = Math.max(0, Math.min(100, Math.round(v)));
  state.project.settings.masterVolume = v; $('#masterVol').value = v; $('#masterVal').textContent = v + '%'; engine.setMasterVolume(v); dirty();
}
let masterAnim = 0;
function fadeMaster(to, secs) {
  cancelAnimationFrame(masterAnim);
  const from = state.project.settings.masterVolume, t0 = performance.now();
  if (!secs) return setMaster(to);
  const stepF = () => { const k = Math.min(1, (performance.now() - t0) / (secs * 1000)); setMaster(from + (to - from) * k); if (k < 1) masterAnim = requestAnimationFrame(stepF); };
  stepF();
}
const stepBadges = (s) => [s.chance != null && Number(s.chance) < 100 ? ` ${s.chance}%` : '', Number(s.times) > 1 ? ` ×${s.times}` : '', s.disabled ? ' off' : ''].join('');
const lights = new Lights({
  onChange: () => { for (const pad of document.querySelectorAll('.pad[data-id]')) { const it = findItem(pad.dataset.id); if (it) pad.classList.toggle('playing', isActive(it)); } },
  onLog: (m) => status(m),
});
lights.customOf = (ref) => { const [pre, id] = String(ref).split(':'); return pre === 'lib' ? (state.library.find(e => e.id === id) || state.project?.libCopies?.find(e => e.id === id)) : (state.project?.hueEffects || []).find(e => e.id === id); };
lights.expand = (ids) => expandRoomLights(ids);
async function askText(message, def = '') {
  const d = document.createElement('dialog'); d.className = 'modal';
  d.innerHTML = `<form method="dialog" class="dlg"><header>${esc(message)}</header><div class="body"><input type="text" id="askV" value="${esc(def)}" style="width:100%"></div><footer><button value="cancel">Cancelar</button><button value="ok" class="danger">Aceptar</button></footer></form>`;
  document.body.appendChild(d); d.showModal(); d.querySelector('#askV').select();
  return new Promise(res => { d.onclose = () => { const v = d.returnValue === 'ok' ? d.querySelector('#askV').value.trim() : ''; d.remove(); res(v); }; });
}
const dmx = createDmx({ state, esc, status: (m) => status(m), dirty: () => dirty(), uid, COLORS, rooms: () => rooms(), roomOf: (id) => roomOf(id),
  prompt: askText, confirm: async (message, detail) => (await window.tsl.confirm({ message, detail, buttons: ['Sí', 'No'] })) === 0, choose: async (msg, opts) => { const r = await window.tsl.confirm({ message: msg, buttons: [...opts, 'Cancelar'] }); return r >= 0 && r < opts.length ? r : null; },
  onChange: () => { for (const pad of document.querySelectorAll('.pad[data-id]')) { const it = findItem(pad.dataset.id); if (it) pad.classList.toggle('playing', isActive(it)); } },
  // «Mis efectos de luz» son los mismos para Hue y DMX (v0.18).
  customOf: (ref) => lights.customOf(ref), effectsDialog: () => effectsDialog(), openManual: (go) => openManual('', go),
  customList: () => [...(state.project.hueEffects || []).map(e => ({ id: 'custom:' + e.id, label: '🎛 ' + e.name })), ...state.library.map(e => ({ id: 'lib:' + e.id, label: '⭐ ' + e.name }))] });
// Botones de susto por persona (enlace o QR con un solo botón).
const phoneLinks = createPhoneLinks({ state, findItem: (id) => findItem(id), itemOptions: (...a) => itemOptions(...a), dirty: () => dirty(), status: (m) => status(m), uid });
phoneLinks.onPress = (l) => handleRemote({ cmd: 'susto', id: l.itemId, mode: l.mode, from: '📲 ' + (l.person || l.label) });
dmx.movers = createMovers({ esc, status: (m) => status(m), dirty: () => dirty(), uid, prompt: askText, render: () => render(), findItem,
  sounds: () => allItems().filter(i => i.type === 'sound' && i.file), play: (it) => playItem(it), stopItem: (id) => stopItem(id, 0.3), isPlaying: (id) => engine.isPlaying(id),
  confirm: async (message, detail) => (await window.tsl.confirm({ message, detail, buttons: ['Sí', 'No'] })) === 0 }, dmx);
// Un efecto de luz Hue con «también en DMX»: lanza a la vez el equivalente en los aparatos DMX.
{
  const start0 = lights.start.bind(lights), stop0 = lights.stop.bind(lights);
  lights.start = async (owner, cfg) => {
    if (cfg?.dmxAlso?.length && !state.monitor && dmx.hasFixtures()) { const d = dmx.fromHue(cfg); if (d) dmx.start(owner, { ...d, fixtures: cfg.dmxAlso }, findItem(owner)); }
    if (cfg?.effect === 'storm' && cfg.storm?.freq === 'sound') {
      // Fondo azul tenue (fijo: los relámpagos de los truenos caen encima y vuelven a él).
      if (!state.monitor) stormSound(owner, cfg);
      cfg = { ...cfg, effect: 'color', color: '#1b2f8f', intensity: Math.max(1, Math.round((Number(cfg.intensity) || 100) * 0.25)), storm: undefined };
    }
    return cfg?.lights?.[0] === 'none' ? null : start0(owner, cfg);
  };
  lights.stop = (owner, restore) => { if (dmx.isRunning(owner)) dmx.stop(owner); stopStormSound(owner); return stop0(owner, restore); };
}
// Tormenta «siguiendo el sonido de los truenos»: suena el sonido elegido y cada golpe fuerte (trueno) lanza un
// relámpago en las mismas luces (Hue y DMX). Si ese sonido ya tiene marcas de golpes, se usan esas.
const stormPlayers = new Map(); // dueño -> id del reproductor
async function stormSound(owner, cfg) {
  const snd = findItem(cfg.storm.sound); if (!snd || snd.type !== 'sound' || snd.id === owner) return;
  stopStormSound(owner);
  const ls0 = snd.lightSync?.mode === 'marks' && snd.lightSync.times?.length ? snd.lightSync : { mode: 'level', style: 'hits', sens: 55, gap: 0.6, effect: 'flashLong', color: '#ffffff' };
  const ls = { ...ls0, lights: cfg.lights?.length ? cfg.lights : ['all'], dmxFixtures: cfg.dmxAlso || [], intensity: Number(cfg.intensity) || 100 };
  const ps = await playItem({ ...snd, hue: null, dmx: null, lightSync: ls }, { parent: owner });
  const p = ps?.[0]; if (p?.id != null) stormPlayers.set(owner, p.id);
}
function stopStormSound(owner) {
  const pid = stormPlayers.get(owner); if (pid == null) return; stormPlayers.delete(owner);
  if (engine.players.has(pid)) engine.stopPlayer(pid, 1.5);
}
// Cabezas móviles en la onda de un sonido (v0.18): escenas en un momento exacto y movimiento grabado.
const dmxCueSt = new Map();
setInterval(() => {
  if (!dmx.hasFixtures()) return;
  const seen = new Set();
  for (const p of engine.players.values()) {
    const it = p.item; if (!it || p.preview || p.monitor || state.monitor || (!it.dmxCues?.length && !it.dmxTrack)) continue;
    seen.add(p.id); const pos = p.position(); let s = dmxCueSt.get(p.id);
    if (!s) { s = { last: pos - 0.06, itemId: it.id }; dmxCueSt.set(p.id, s); }
    if (pos < s.last - 0.25 || pos > s.last + 1.5) { s.last = pos - 0.001; s.trackAt = null; } // salto en la onda
    for (const c of it.dmxCues || []) if (c.t > s.last && c.t <= pos && c.posId) dmx.start(it.id + ':cue', { effect: 'scene', posId: c.posId, fade: Number(c.fade) || 0, fixtures: ['all'] }, it);
    if (it.dmxTrack && (s.trackAt == null || Math.abs((pos - s.trackAt) - (performance.now() / 1000 - s.trackT0)) > 0.3)) {
      dmx.stop(it.id + ':trk'); s.trackAt = pos; s.trackT0 = performance.now() / 1000;
      dmx.start(it.id + ':trk', { effect: 'track', trackId: it.dmxTrack, fixtures: ['all'], offset: pos }, it);
    }
    s.last = pos;
  }
  for (const [id, s] of dmxCueSt) if (!seen.has(id)) { dmxCueSt.delete(id); if (s.itemId && !engine.isPlaying(s.itemId)) dmx.stop(s.itemId + ':trk'); }
}, 50);
const lightSync = new LightSync({ engine, lights, dmx, hue: window.tsl.hue, allowed: () => !state.monitor, resolve: (ids, it) => selfRoomLights(ids, it) });
const sequencer = new Sequencer({
  engine, findItem, playItem, stopItem,
  stopAll: (fade, except) => stopEverything(fade, except),
  light: (owner, st) => state.monitor ? null : lights.start(owner, st),
  extra: (owner, st) => {
    if (st.action === 'master') fadeMaster(Number(st.value ?? 50), Number(st.fade) || 0);
    if (st.action === 'roomVol' && roomOf(st.room)) { const r = roomOf(st.room); r.mute = false; setRoomVol(r.id, Number(st.value ?? 50), Number(st.fade) || 0.05); }
    if (st.action === 'roomStop' && roomOf(st.room)) stopRoom(st.room, Number(st.fade) || 0);
    if (st.action === 'dmx' && !state.monitor) dmx.start(owner, { ...st, effect: st.effect || 'flashShort', fixtures: st.fixtures?.length ? st.fixtures : ['all'] });
    if (st.action === 'tab') { const i = state.project.categories.findIndex(c => c.id === st.tab); if (i >= 0) { state.activeCat = i; render(); } }
    if (st.action === 'black') window.tsl.screenCmd({ op: 'black', fade: Number(st.fade) || 1 });
    if (st.action === 'pause') { const t = findItem(st.target); if (t) extras.pause(t); }
    if (st.action === 'next') { const t = findItem(st.target); if (t) extras.next(t); }
  },
  lightStop: (owner, restore, all) => { if (all) { lights.stopAll(restore); dmx.stopAll(); } else { lights.stop(owner, restore); dmx.stop(owner); } },
  onChange: () => { renderPlayers(); renderGo(); renderShowTab(); for (const pad of document.querySelectorAll('.pad[data-id]')) pad.classList.toggle('waiting', sequencer.waiting().some(w => w.id === pad.dataset.id)); },
});
engine.onChange = () => renderPlayers();
// Limitador: mientras suene un show con límite, todas las salidas quedan con ese techo (el más bajo si hay varios).
const showLimits = new Map();
sequencer.onLimit = (id, db) => { if (db == null) showLimits.delete(id); else showLimits.set(id, db); applyLimit(); };
function applyLimit() {
  const vals = [...showLimits.values()]; const proj = state.project?.settings?.limit;
  if (proj !== '' && proj != null) vals.push(Number(proj));
  engine.setLimit(vals.length ? Math.min(...vals) : null);
}
const mic = new LiveMic(engine);
mic.onChange = () => { try { renderGrid(); } catch {} };
extras = createExtras({
  mic, channelNames,
  state, engine, sequencer, lights, findItem, allItems, status, dirty, esc, fmt, uid, basename,
  isActive: (it) => isActive(it), trigger: (it, a, how) => trigger(it, a, how), playItem: (it, o) => playItem(it, o), playSound: (it, o) => playItem(it, o),
  stopItem: (id, f) => stopItem(id, f), stopEverything: (f) => stopEverything(f), go: () => sequencer.go(), setMaster: (v) => setMaster(v),
  depsAssistant: (x) => depsAssistant(x),
  render: () => render(), renderGrid: () => renderGrid(), itemOptions: (a, b) => itemOptions(a, b), baseItem: () => baseItem(),
  flash: (id) => { const pd = document.querySelector(`.pad[data-id="${id}"]`); if (pd) { pd.classList.add('flash'); setTimeout(() => pd.classList.remove('flash'), 300); } },
  addItem: (x) => { cat().items.push(x); dirty(); render(); },
  addSound: async (file, name) => { const it = newItem(file); it.name = name; cat().items.push(it); dirty(); await checkMissing(); render(); engine.preload([it]).then(renderGrid); },
  setProject: (p) => { state.project = normalize(p); },
  openRecent: async (f) => { if (await askSaveChanges()) await load(f); },
  helpers: { commonFields: (it) => commonFields(it), commonFooter: () => commonFooter(), bindSwatches: (d, f) => bindSwatches(d, f), keyCapture: (d, k, f) => keyCapture(d, k, f), bindIcon: (d, it) => bindIcon(d, it), bindCommon: (d, it, c, n) => bindCommon(d, it, c, n) },
});

// ---------------- Añadir ----------------
async function addFiles(files, pos = null) {
  if (!files?.length) return;
  const c = cat();
  if (c.layout === 'free') { assignFreePositions(c); placeItems(c, files.map(f => newItem(f)), { copy: false, pos }); }
  else for (const f of files) c.items.push(newItem(f));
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
function addChooser(pos = null) {
  const put = (x) => { if (pos != null && cat().layout === 'free' && !cat().items.some(y => y.pos === pos)) x.pos = pos; cat().items.push(x); return x; };
  const dlg = $('#dlgCategory');
  dlg.innerHTML = `<form method="dialog" class="dlg"><header>Añadir <em>botón</em></header><div class="body chooser">
    <button value="sound"><b>📂 Sonidos con el explorador</b><span>Uno o varios archivos (WAV 5.1, MP3, OGG, FLAC…). También puedes arrastrarlos a la rejilla.</span></button>
    <button value="search"><b>🔍 Buscar sonido tecleando</b><span>Escribe parte del nombre y aparecen al instante los sonidos de tus carpetas (⚙ Configuración › Buscador). Puedes escucharlos al pasar el ratón.</span></button>
    <button value="group"><b>🎲 Grupo</b><span>Un botón que lanza un sonido al azar de una lista (gritos variados) o varios a la vez.</span></button>
    <button value="sequence"><b>▶▶ Secuencia (cues con GO)</b><span>Pasos uno tras otro o a la vez, con esperas aleatorias, GO, bucles, fundidos y luces: «cuervo cada 10–30 s», «susto → espera → golpe».</span></button>
    <button value="show"><b>🎬 Show (línea de tiempo)</b><span>Una pista y eventos en segundos exactos: el relámpago justo en el trueno, un grito a los 2:35, apagón al final…</span></button>
    <button value="image"><b>🖼 Imagen (plano, croquis…)</b><span>Una imagen en el tapiz, al lado de los botones: la mueves donde quieras y la agrandas tirando de las esquinas.</span></button>
    <button value="dmx"><b>🎛 Luz DMX (focos, humo, cabezas móviles)</b><span>Un efecto en tus aparatos DMX: color, relámpago, estrobo, humo, posición o movimiento de una cabeza móvil…</span></button>
    <button value="light"><b>💡 Luz Philips Hue</b><span>Un botón de efecto de luz: relámpagos, fluorescente roto, latido rojo, tormenta, apagón…</span></button>
    <h4>Más tipos</h4>
    ${Object.entries(EXTRA_TYPES).map(([k, v]) => `<button value="${k}" class="more"><b>${v.icon} ${esc(v.label)}</b><span>${esc(v.desc)}</span></button>`).join('')}
  </div><footer><button value="cancel">Cancelar</button></footer></form>`;
  dlg.onclose = async () => {
    const v = dlg.returnValue;
    if (v === 'sound') { addFiles(await window.tsl.pickAudio(), pos); }
    if (v === 'search') soundSearch(pos);
    if (v === 'image') addImage();
    if (v === 'group') { const g = put(newGroup()); dirty(); render(); editGroup(g, true); }
    if (v === 'sequence') { const s = put(newSequence()); dirty(); render(); editSequence(s, true); }
    if (v === 'show') { const s = put(newShow()); dirty(); render(); editShow(s, true); }
    if (v === 'light') { const s = put(newLight()); dirty(); render(); editLight(s, true); }
    if (v === 'dmx') { const s = put(newDmx()); dirty(); render(); editDmx(s, true); }
    if (isExtraType(v)) { const s = put(newExtra(v, baseItem())); dirty(); render(); extras.editExtra(s, true); }
  };
  dlg.returnValue = ''; dlg.showModal();
}
// ---------------- Buscador de sonidos (tipo «Everything») ----------------
const fileName = (p) => String(p).split(/[\\/]/).pop();
const normTxt = (t) => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
async function searchFolders() { return (await window.tsl.storeGet('buscador'))?.folders || []; }
async function setSearchFolders(folders) { const cur = (await window.tsl.storeGet('buscador')) || {}; await window.tsl.storeSet('buscador', { ...cur, folders }); }
async function addSearchFolder() { const d = await window.tsl.chooseDir('Carpeta donde buscar sonidos'); if (!d) return false; const f = await searchFolders(); if (!f.includes(d)) { f.push(d); await setSearchFolders(f); } return true; }
async function soundSearch(pos = null) {
  const dlg = document.createElement('dialog'); dlg.className = 'modal wide';
  let hoverOn = localStorage.getItem('tsl.searchHover') !== '0';
  dlg.innerHTML = `<form method="dialog" class="dlg"><header>🔍 Buscar <em>sonido</em></header><div class="body">
    <div class="inline"><input type="search" id="sq" placeholder="Escribe parte del nombre: trueno, grito mujer, puerta…" style="flex:1;font-size:16px;padding:8px 10px" autofocus>
      <button type="button" id="sHover" class="${hoverOn ? 'on' : ''}" title="Escuchar cada sonido al pasar el ratón por encima">🎧 Escuchar al pasar</button></div>
    <div class="inline"><span class="hint" id="sInfo" style="flex:1">Leyendo las carpetas…</span><button type="button" data-a="folders">📁 Carpetas…</button><button type="button" data-a="reindex" title="Vuelve a leer las carpetas (si has añadido sonidos nuevos)">↻ Volver a leer</button></div>
    <div class="inline evbar" id="sEv" hidden></div>
    <div class="sres" id="sRes"></div>
  </div><footer><button type="button" data-a="explorer" class="left">📂 Usar el explorador…</button><button value="cancel">Cancelar</button><button type="button" data-a="add" class="danger" disabled>Añadir</button></footer></form>`;
  document.body.appendChild(dlg);
  const q = (x) => dlg.querySelector(x);
  let all = [], norm = [], shown = [], hi = 0; const picked = new Set();
  // Lo ya leído aparece al instante; lo que se está leyendo del disco va llegando y se puede buscar mientras.
  let pending = new Set(), folderCount = 0, missingTxt = '', seen = new Set(), drawT = 0;
  const addFiles2 = (files) => { for (const f of files) if (!seen.has(f)) { seen.add(f); all.push(f); const n = fileName(f); norm.push([normTxt(n), normTxt(f)]); } };
  const info = () => { const el = q('#sInfo'); if (!el) return; el.textContent = `${all.length.toLocaleString('es')} sonidos en ${folderCount} carpeta(s)${pending.size ? ' · leyendo el disco… (ya puedes buscar; la primera vez tarda, luego es instantáneo)' : ''}${missingTxt}`; };
  const soon = () => { if (drawT) return; drawT = setTimeout(() => { drawT = 0; info(); draw(); }, 300); };
  const off = window.tsl.onSoundIndex?.((m) => {
    if (m.files) { addFiles2(m.files); soon(); }
    if (m.done) { doneSince.add(m.folder); if (pending.has(m.folder)) { pending.delete(m.folder); if (!pending.size) load(false); else soon(); } }
  });
  let doneSince = new Set();
  // ⚡ Everything: si está instalado, se le pregunta a él (instantáneo, también en discos externos).
  let ev = false, evFiles = [], evSeq = 0, evT = 0, evFolders = [];
  const evAsk = () => {
    clearTimeout(evT); const words = q('#sq').value.trim().split(/\s+/).filter(Boolean);
    if (!words.length) { evFiles = []; draw(); return; }
    evT = setTimeout(async () => {
      const my = ++evSeq; const r = await window.tsl.everythingSearch({ words, folders: evFolders, max: 400 });
      if (my !== evSeq || !dlg.open) return;
      if (!r.ok) { ev = false; evBar({ ok: false, installed: true, code: r.code }); load(); return; }
      evFiles = r.files; draw();
    }, 90);
  };
  const evBar = (st) => {
    const bar = q('#sEv'); if (!bar) return; bar.hidden = false;
    if (st.ok) { bar.innerHTML = `<span class="hint" style="color:#7fd1ff">⚡ Buscando con <b>Everything</b>: al instante${evFolders.length ? ', en tus carpetas del buscador' : ', en todos tus discos (elige carpetas en 📁 Carpetas… para acotar)'}.</span>`; return; }
    bar.innerHTML = st.installed
      ? `<span class="hint" style="flex:1;color:var(--orange)">Everything está instalado pero no responde${st.code === 8 ? ' (no está abierto)' : ''}. Ábrelo y vuelve a abrir el buscador; mientras, busco yo leyendo las carpetas.</span>`
      : `<span class="hint" style="flex:1;color:var(--orange)">Para que la búsqueda sea instantánea (como en Everything), instala <b>Everything</b> (gratis). Mientras, busco yo leyendo las carpetas, que la primera vez tarda.</span><button type="button" data-a="evinst" class="danger">⚡ Instalar Everything</button>`;
    const b = bar.querySelector('[data-a=evinst]');
    if (b) b.onclick = async () => {
      if (await window.tsl.confirm({ message: '¿Instalar Everything?', detail: 'Es un buscador gratuito de voidtools. Se instala con el instalador de programas de Windows (winget) y se queda abierto en segundo plano junto al reloj. Si Windows no tiene winget, se abre su página de descarga.', buttons: ['Instalar', 'Cancelar'] }) !== 0) return;
      b.disabled = true; b.textContent = 'Instalando… (puede tardar un minuto)';
      const r = await window.tsl.everythingInstall();
      if (r.web) { b.textContent = 'Instálalo desde la página que se ha abierto'; return; }
      if (!r.ok) { b.textContent = 'No se pudo instalar'; return; }
      b.textContent = 'Instalado. Preparando…'; await new Promise(res => setTimeout(res, 2500)); startEv();
    };
  };
  const startEv = async () => {
    evFolders = await searchFolders();
    const st = await window.tsl.everythingStatus?.().catch(() => null) || { ok: false, installed: false };
    if (!dlg.open) return false;
    if (st.reason) return false; // fuera de Windows: no se ofrece
    evBar(st);
    if (st.ok) { ev = true; q('#sInfo').textContent = ''; evAsk(); return true; }
    return false;
  };
  const load = async (force = false) => {
    if (ev) { evAsk(); return; }
    const folders = await searchFolders(); folderCount = folders.length;
    if (!folders.length) { all = []; norm = []; seen = new Set(); q('#sInfo').innerHTML = 'Todavía no has elegido carpetas para el buscador. Pulsa <b>📁 Carpetas…</b> (se guardan para todos los proyectos).'; draw(); return; }
    all = []; norm = []; seen = new Set(); doneSince = new Set();
    const r = await window.tsl.soundIndex(folders, force);
    addFiles2(r.files); // (lo que ya llegó leyendo el disco se conserva)
    const finished = [...doneSince]; pending = new Set((r.pending || []).filter(f => !doneSince.has(f)));
    if (finished.length && !pending.size && (r.pending || []).length) return load(false); // terminó de leer mientras preguntábamos
    missingTxt = r.missing.length ? ` · no se encuentra: ${r.missing.join(', ')}` : '';
    info(); draw();
  };
  const stopPrev = () => { clearTimeout(hoverT); engine.stopItem('searchprev'); };
  let hoverT = 0;
  const preview = (file) => {
    clearTimeout(hoverT); if (!hoverOn) return;
    hoverT = setTimeout(() => { engine.stopItem('searchprev'); const out = engine.previewOutput()?.cfg.id || state.project.outputs[0]?.id; engine.resumeAll(); engine.play({ id: 'searchprev', name: basename(file), file, volume: 100, output: out, color: '#16324f' }, { outputId: engine.previewOutput()?.cfg.id }).catch(() => {}); }, 120);
  };
  const draw = () => {
    const words = normTxt(q('#sq').value.trim()).split(/\s+/).filter(Boolean);
    const hits = [];
    if (ev) {
      // Everything ya ha filtrado: aquí solo se ordenan (primero los que lo tienen en el nombre).
      evFiles.forEach((f, i) => { const n = normTxt(fileName(f)); hits.push([words.every(w => n.includes(w)) ? (n.startsWith(words[0] || '') ? 0 : 1) : 2, i]); });
      hits.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
      shown = hits.slice(0, 300).map(h => evFiles[h[1]]);
    } else if (words.length) {
      for (let i = 0; i < all.length && hits.length < 5000; i++) { const [n, f] = norm[i]; if (words.every(w => f.includes(w))) hits.push([words.every(w => n.includes(w)) ? (n.startsWith(words[0]) ? 0 : 1) : 2, i]); }
      hits.sort((a, b) => a[0] - b[0] || norm[a[1]][0].localeCompare(norm[b[1]][0]));
    }
    if (!ev) shown = hits.slice(0, 300).map(h => all[h[1]]);
    hi = Math.min(hi, Math.max(0, shown.length - 1));
    const box = q('#sRes');
    box.innerHTML = !words.length ? `<div class="hint">${all.length || ev ? 'Empieza a escribir…' : ''}</div>` : shown.length
      ? shown.map((f, i) => `<div class="sr${i === hi ? ' hi' : ''}${picked.has(f) ? ' on' : ''}" data-i="${i}"><span class="ck">${picked.has(f) ? '☑' : '☐'}</span><b>${esc(fileName(f))}</b><span class="sp">${esc(f.slice(0, f.length - fileName(f).length))}</span></div>`).join('') + (hits.length > shown.length ? `<div class="hint">… y ${(hits.length - shown.length).toLocaleString('es')} más: escribe algo más concreto</div>` : '')
      : `<div class="hint">${pending.size ? 'Buscando… todavía estoy leyendo las carpetas.' : 'Ningún sonido coincide.'}</div>`;
    box.querySelectorAll('.sr').forEach(r => {
      const f = shown[Number(r.dataset.i)];
      r.onmouseenter = () => { hi = Number(r.dataset.i); box.querySelectorAll('.sr.hi').forEach(x => x.classList.remove('hi')); r.classList.add('hi'); preview(f); };
      r.onclick = () => { if (picked.has(f)) picked.delete(f); else picked.add(f); draw(); };
      r.ondblclick = () => { picked.add(f); finish(); };
    });
    box.onmouseleave = () => stopPrev();
    const b = q('[data-a=add]'); b.disabled = !picked.size && !shown.length; b.textContent = picked.size ? `Añadir ${picked.size} sonido(s)` : 'Añadir el marcado';
  };
  const finish = () => { const list = picked.size ? [...picked] : shown[hi] ? [shown[hi]] : []; stopPrev(); dlg.close(); if (list.length) addFiles(list, pos); };
  q('#sq').oninput = () => { hi = 0; if (ev) evAsk(); else draw(); };
  q('#sq').onkeydown = (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); hi = Math.max(0, Math.min(shown.length - 1, hi + (e.key === 'ArrowDown' ? 1 : -1))); draw(); q('.sr.hi')?.scrollIntoView({ block: 'nearest' }); if (shown[hi]) preview(shown[hi]); }
    if (e.key === 'Enter') { e.preventDefault(); finish(); }
  };
  q('#sHover').onclick = () => { hoverOn = !hoverOn; localStorage.setItem('tsl.searchHover', hoverOn ? '1' : '0'); q('#sHover').classList.toggle('on', hoverOn); if (!hoverOn) stopPrev(); };
  q('[data-a=add]').onclick = finish;
  q('[data-a=folders]').onclick = () => searchFoldersDialog(async () => { if (ev) { evFolders = await searchFolders(); evBar({ ok: true }); evAsk(); } else load(true); });
  q('[data-a=reindex]').onclick = () => { if (ev) evAsk(); else load(true); };
  q('[data-a=explorer]').onclick = async () => { stopPrev(); dlg.close(); addFiles(await window.tsl.pickAudio(), pos); };
  dlg.onclose = () => { stopPrev(); off?.(); clearTimeout(drawT); dlg.remove(); };
  dlg.showModal(); q('#sq').focus();
  dlg.__search = { load, draw, get shown() { return shown; }, preview, finish, picked }; // para pruebas automáticas
  // Primero Everything; si no está, el índice propio.
  // Vuelve con la última búsqueda escrita (seleccionada, para escribir otra encima).
  const lastQ = localStorage.getItem('tsl.searchLast') || '';
  if (lastQ) { q('#sq').value = lastQ; q('#sq').select(); }
  q('#sq').addEventListener('input', () => localStorage.setItem('tsl.searchLast', q('#sq').value.trim()));
  if (!(await startEv())) await load();
  return dlg;
}
// Al arrancar, el índice del buscador se prepara en segundo plano (si una carpeta aún no se ha leído).
setTimeout(() => { depsAssistant(true).catch(() => {}); }, 2500);
setTimeout(async () => { try { const f = await searchFolders(); if (!f.length) return; const st = await window.tsl.everythingStatus?.(); if (!st?.ok) window.tsl.soundIndex(f, false); } catch {} }, 4000);
// Carpetas del buscador (para todos los proyectos): se eligen aquí o en ⚙ Configuración.
async function searchFoldersDialog(onChange) {
  const dlg = document.createElement('dialog'); dlg.className = 'modal';
  const draw = async () => {
    const f = await searchFolders();
    dlg.innerHTML = `<form method="dialog" class="dlg"><header>📁 Carpetas del <em>buscador</em></header><div class="body">
      <div class="hint">El buscador de sonidos mira en estas carpetas y en todas sus subcarpetas. Se guardan para todos los proyectos.</div>
      <div class="list">${f.map((x, i) => `<div class="li"><span style="word-break:break-all">📁 ${esc(x)}</span><button type="button" data-rm="${i}">✕ Quitar</button></div>`).join('') || '<div class="hint">Ninguna carpeta todavía.</div>'}</div>
      <div class="inline"><button type="button" data-a="add">+ Añadir carpeta…</button></div>
    </div><footer><button value="ok" class="danger">Guardar y cerrar</button></footer></form>`;
    dlg.querySelector('[data-a=add]').onclick = async () => { if (await addSearchFolder()) { draw(); onChange?.(); } };
    dlg.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => { const l = await searchFolders(); l.splice(Number(b.dataset.rm), 1); await setSearchFolders(l); draw(); onChange?.(); });
  };
  document.body.appendChild(dlg); await draw();
  dlg.onclose = () => dlg.remove(); dlg.showModal();
}
const VIDEO_RE = /\.(mp4|mkv|vob|mpg|mpeg|m2ts|ts|avi|mov|wmv|m4v)$/i;
const AUDIO_RE = /\.(wav|mp3|ogg|flac|m4a|aac|aif|aiff|opus|webm|ac3|eac3|vob|dts|mkv|mka|mp4|mpg|mpeg|m2ts|ts|wma)$/i;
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
const swatches = (sel) => `<div class="swatches">${COLORS.map(c => `<i style="background:${c}" data-c="${c}" class="${c === sel ? 'on' : ''}"></i>`).join('')}<label class="swfree" title="Cualquier color"><input type="color" value="${/^#[0-9a-f]{6}$/i.test(sel || '') ? sel : '#891200'}"> Otro…</label></div>`;
function bindSwatches(dlg, set) {
  dlg.querySelectorAll('.swatches i').forEach(s => s.onclick = () => { set(s.dataset.c); dlg.querySelectorAll('.swatches i').forEach(x => x.classList.toggle('on', x === s)); });
  dlg.querySelectorAll('.swatches .swfree input').forEach(inp => inp.oninput = () => { set(inp.value); dlg.querySelectorAll('.swatches i').forEach(x => x.classList.remove('on')); });
}
function itemOptions(sel, { exclude, types = ALL_TYPES, empty = '' } = {}) {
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
  <label>Icono</label><div class="iconpick"><div class="inline"><span class="icon-prev">${iconHtml(it.icon) || '—'}</span><button type="button" data-a="iconemo">Emojis…</button><button type="button" data-a="iconimg">Imagen propia…</button><button type="button" data-a="noicon">Sin icono</button></div><div class="emojis" hidden><div class="icon-tabs">${ICON_GROUPS.map(([g], k) => `<button type="button" data-g="${k}" class="${k ? '' : 'on'}">${g}</button>`).join('')}</div>${ICON_GROUPS.map(([, list], k) => `<div class="icon-set" data-g="${k}" ${k ? 'hidden' : ''}>${list.map(e => `<i data-e="${e}" title="${e.startsWith('svg:') ? SVG_ICONS[e.slice(4)]?.label : ''}">${e.startsWith('svg:') ? svgIcon(e.slice(4), 'ic') : e}</i>`).join('')}</div>`).join('')}</div></div>
  <label>Imagen propia</label><select name="iconMode" title="Solo para iconos de imagen">
    <option value="bg" ${(it.iconMode || 'bg') === 'bg' ? 'selected' : ''}>De fondo, con el texto encima</option>
    <option value="top" ${it.iconMode === 'top' ? 'selected' : ''}>Pequeña, encima del texto</option>
    <option value="bottom" ${it.iconMode === 'bottom' ? 'selected' : ''}>Pequeña, debajo del texto</option></select>
  <label>Clic izquierdo</label><select name="left">${actOpts(it.left)}</select>
  <label>Clic derecho</label><select name="right">${actOpts(it.right)}</select>
  <label>Tecla</label><div class="inline"><span class="keycap">${esc(it.key) || 'ninguna'}</span><button type="button" data-a="nokey">Quitar</button><span class="hint">Mayús + tecla = acción del clic derecho</span></div>
  <label>Protegido</label><label class="inline"><input type="checkbox" name="locked" ${it.locked ? 'checked' : ''}> No le afectan «Parar todo», «Fundir todo» ni los crossfades (ambientes de fondo)</label>
  <label>Favorito y etiquetas</label><div class="inline"><label class="inline"><input type="checkbox" name="fav" ${it.fav ? 'checked' : ''}> ⭐ En la barra de favoritos</label><input type="text" name="tags" value="${esc(it.tags || '')}" placeholder="etiquetas: grito, pasillo…" style="flex:1"></div>
  <label>MIDI</label><div class="inline"><span class="midicap" data-midi='${esc(JSON.stringify(it.midi || null))}'>${esc(extras.midiName(it.midi))}</span><button type="button" data-a="midilearn">🎹 Aprender</button><button type="button" data-a="midinone">Quitar</button><span class="hint">pulsa la tecla o pad del aparato MIDI</span></div>`;
function commonFooter() {
  return `<footer><button type="button" class="danger left" data-a="del">Eliminar</button><button type="button" data-a="dup">Duplicar</button>
    <button type="button" data-a="test">▶ Probar</button><button type="button" data-a="stoptest" title="Parar la prueba">■ Parar</button><button value="cancel">Cancelar</button><button value="ok" class="danger">Guardar</button></footer>`;
}
// Selector de icono: devuelve una función que da el icono elegido.
function bindIcon(dlg, it) {
  let icon = it.icon || '';
  const prev = $('.icon-prev', dlg);
  const show = () => { prev.innerHTML = iconHtml(icon) || '—'; };
  dlg.querySelectorAll('.emojis i').forEach(i => i.onclick = () => { icon = i.dataset.e; show(); $('.emojis', dlg).hidden = true; });
  dlg.querySelectorAll('.icon-tabs button').forEach(b => b.onclick = () => { dlg.querySelectorAll('.icon-tabs button').forEach(x => x.classList.toggle('on', x === b)); dlg.querySelectorAll('.icon-set').forEach(x => { x.hidden = x.dataset.g !== b.dataset.g; }); });
  $('[data-a=iconemo]', dlg).onclick = () => { $('.emojis', dlg).hidden = !$('.emojis', dlg).hidden; };
  $('[data-a=iconimg]', dlg).onclick = async () => { const f = await window.tsl.pickImage('Imagen para el botón'); if (f) { icon = 'img:' + f; show(); } };
  $('[data-a=noicon]', dlg).onclick = () => { icon = ''; show(); };
  return () => icon;
}
// ---------- Campos de luz Hue (botón de luz, sonido con luz, pasos y eventos) ----------
// Grupos de efectos (cada uno en su apartado del desplegable para no agobiar).
const FX_GROUPS = [['terror', '🩸 Terror'], ['strobe', '✴ Estrobos'], ['party', '🪩 Fiesta y discoteca'], ['motion', '🎠 Carruseles y persecuciones'], ['ambient', '🌿 Naturaleza y clima'], ['calm', '🛋 Calma y luz normal']];
const fxGroupLabel = (g) => (FX_GROUPS.find(x => x[0] === g) || FX_GROUPS[0])[1];
const fxGroupOf = (id) => lights.effects.find(e => e.id === id)?.group || '';
const effectOptions = (sel, empty) => (empty ? `<option value="">${empty}</option>` : '')
  + FX_GROUPS.map(([g, label]) => { const list = lights.effects.filter(e => (e.group || 'terror') === g && e.kind !== 'restore'); return list.length ? `<optgroup label="${label}">${list.map(e => `<option value="${e.id}" ${e.id === sel ? 'selected' : ''}>${esc(e.label)}</option>`).join('')}</optgroup>` : ''; }).join('')
  + `<optgroup label="Otros">${lights.effects.filter(e => e.kind === 'restore').map(e => `<option value="${e.id}" ${e.id === sel ? 'selected' : ''}>${esc(e.label)}</option>`).join('')}</optgroup>`
  + ((state.project.hueEffects || []).length ? `<optgroup label="Mis efectos (este proyecto)">${state.project.hueEffects.map(e => `<option value="custom:${e.id}" ${'custom:' + e.id === sel ? 'selected' : ''}>🎛 ${esc(e.name)}</option>`).join('')}</optgroup>` : '')
  + (state.library.length ? `<optgroup label="Mi biblioteca">${state.library.map(e => `<option value="lib:${e.id}" ${'lib:' + e.id === sel ? 'selected' : ''}>⭐ ${esc(e.name)}</option>`).join('')}</optgroup>` : '');
function lightsSelectOptions(selIds, { self = false } = {}) {
  const sel = (selIds?.length ? selIds : ['all']).join(',');
  let html = `<option value="all" ${sel === 'all' ? 'selected' : ''}>Todas las luces</option>`;
  if (self) html += `<option value="room:@" ${sel === 'room:@' ? 'selected' : ''}>Las de la sala del botón</option>`;
  if (rooms().length) html += `<optgroup label="Salas">${rooms().map(r => `<option value="room:${r.id}" ${sel === 'room:' + r.id ? 'selected' : ''}>🚪 ${esc(r.name)}</option>`).join('')}</optgroup>`;
  if (lights.groups.length) html += `<optgroup label="Habitaciones / zonas">${lights.groups.map(g => `<option value="${g.lights.join(',')}" ${sel === g.lights.join(',') ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</optgroup>`;
  if (lights.list.length) html += `<optgroup label="Luces">${lights.list.map(l => `<option value="${l.id}" ${sel === l.id ? 'selected' : ''}>${esc(l.name)}${l.reachable ? '' : ' (sin conexión)'}</option>`).join('')}</optgroup>`;
  if (sel !== 'all' && !sel.startsWith('room:') && !lights.groups.some(g => g.lights.join(',') === sel) && !lights.list.some(l => l.id === sel)) html += `<option value="${esc(sel)}" selected>Varias: ${esc(lights.lightNames(selIds))}</option>`;
  return html;
}
function hueFields(cfg = {}, { withStop = false, withHold = false } = {}) {
  const sb = cfg.strobe || {};
  const warn = lights.paired ? '' : `<label></label><div class="hint" style="color:var(--orange)">Philips Hue todavía no está vinculado. Vincúlalo en <b>💡 Luces › Philips Hue</b> (arriba). Puedes dejarlo preparado igualmente.</div>`;
  const fixed = cfg.mode === 'fixed' || (cfg.mode == null && cfg.effect === 'color');
  const FIXC = ['#ffffff', '#ffd9a0', '#ff9900', '#ff0000', '#bf190d', '#00ff00', '#00b4ff', '#3a3aff', '#8a2be2', '#ff00aa'];
  return `<label>Tipo de luz</label><div class="seg huetabs"><button type="button" data-hm="fx" class="${fixed ? '' : 'on'}">✨ Efecto de luz</button><button type="button" data-hm="fixed" class="${fixed ? 'on' : ''}">🎨 Luz fija</button><input type="hidden" name="hueMode" value="${fixed ? 'fixed' : 'fx'}"></div>
    <label class="hm-fx">Efecto de luz</label><select name="hueEffect" class="hm-fx">${effectOptions(fixed ? '' : cfg.effect, withStop ? '— sin luz —' : '')}</select>
    <label class="hm-fixed">Color fijo</label><div class="inline hm-fixed"><input type="color" name="hueFixColor" value="${esc(cfg.color || '#ffd9a0')}" title="Cualquier color">${FIXC.map(c => `<i class="fixsw" data-fc="${c}" style="background:${c}" title="${c}"></i>`).join('')}</div>
    <label>${dmx.hasFixtures() ? 'Luces Hue' : 'Luces'}</label><div class="inline"><select name="hueLights" style="flex:1">${lightsSelectOptions(cfg.lights, { self: withStop })}</select><button type="button" data-a="huemulti">Elegir varias…</button></div>
    <label>Intensidad</label><div class="inline"><input type="range" name="hueInt" min="1" max="100" value="${cfg.intensity ?? 100}" style="flex:1"><b>${cfg.intensity ?? 100}%</b></div>
    <label class="hm-fx">Color · velocidad</label><div class="inline hm-fx"><input type="color" name="hueColor" value="${esc(cfg.color || '#ff0000')}" title="Para «Color fijo elegido» y «Pulso del color elegido»"> velocidad <input type="number" name="hueSpeed" min="0.25" max="4" step="0.25" value="${cfg.speed || 1}" style="width:70px"> × <button type="button" data-a="huefx">🎛 Mis efectos…</button></div>
    <label class="only-strobe">Estrobo</label><div class="inline only-strobe"><span title="0 = sin fin (hasta que lo pares)">destellos <input type="number" name="sbCount" min="0" max="500" placeholder="sin fin" value="${sb.count ?? ''}" style="width:72px"></span> <span>por segundo <input type="number" name="sbRate" min="0.5" max="10" step="0.5" value="${sb.rate ?? 4}" style="width:64px"></span> <span>color <input type="color" name="sbColor" value="${esc(sb.color || '#ffffff')}"></span></div>
    <label class="only-storm">Frecuencia</label><div class="inline only-storm"><select name="stormFreq" style="flex:1"><option value="normal" ${(cfg.storm?.freq || 'normal') === 'normal' ? 'selected' : ''}>Básica (un relámpago cada 4–14 s)</option><option value="rare" ${cfg.storm?.freq === 'rare' ? 'selected' : ''}>Poco frecuente (cada 12–35 s)</option><option value="sound" ${cfg.storm?.freq === 'sound' ? 'selected' : ''}>Siguiendo el sonido de los truenos</option></select></div>
    <label class="only-storm storm-snd">Sonido de truenos</label><div class="inline only-storm storm-snd"><select name="stormSound" style="flex:1;min-width:200px">${itemOptions(cfg.storm?.sound || '', { types: ['sound'], empty: '— elige el sonido de la tormenta —' })}</select><span class="hint" style="flex:1">suena a la vez y cada trueno fuerte lanza un relámpago</span></div>
    <label class="only-strobe"></label><div class="hint only-strobe">Hue no es un estrobo profesional: con 1 luz llega a unos 4-5 destellos por segundo; con más luces el programa baja el ritmo para no atascar el puente.</div>
    ${withHold ? `<label class="hm-fx">Modo</label><label class="inline hm-fx"><input type="checkbox" name="hueHold" ${cfg.hold ? 'checked' : ''}> Solo <b>mientras lo mantienes pulsado</b> (ratón, tecla o móvil): al soltar, para y vuelve la luz de antes</label>` : ''}
    <label>Al terminar</label><div class="inline"><label class="inline"><input type="checkbox" name="hueRestore" ${cfg.restoreAfter !== false ? 'checked' : ''}> volver a como estaban las luces</label> con fundido de <input type="number" name="hueRestFade" min="0" max="30" step="0.5" value="${cfg.restoreFade ?? 2}" style="width:64px"> s</div>
    <label>Duración</label><div class="inline"><input type="number" name="hueDur" min="0" step="0.5" placeholder="hasta apagarlo" value="${Number(cfg.duration) > 0 ? cfg.duration : ''}" style="width:110px"> s <span class="hint">Para efectos en bucle o fijos: al pasar ese tiempo se apagan solos y vuelven las luces de antes.</span></div>
    ${dmx.hasFixtures() && !withStop ? `<label>También en DMX</label><div class="inline"><select name="hueDmx" style="flex:1"><option value="">— no (solo Hue) —</option>${dmx.fixtureOptions(cfg.dmxAlso?.length ? cfg.dmxAlso : ['__none'], { self: true })}</select><span class="hint hue-dmxnote"></span></div>
      <label class="hue-dmxint">Intensidad DMX</label><div class="inline hue-dmxint"><input type="range" name="hueDmxInt" min="1" max="100" value="${cfg.dmxIntensity ?? cfg.intensity ?? 100}" style="flex:1"><span class="hueDmxIntV" style="min-width:42px">${cfg.dmxIntensity ?? cfg.intensity ?? 100}%</span><label class="inline" title="Si lo marcas, los focos DMX usan la misma intensidad que las luces Hue"><input type="checkbox" name="hueDmxSame" ${cfg.dmxIntensity == null ? 'checked' : ''}> igual que Hue</label></div>` : ''}
    ${withStop ? `<label></label><label class="inline"><input type="checkbox" name="hueStop" ${cfg.stopWithSound ? 'checked' : ''}> Parar el efecto y restaurar las luces cuando termine o pares el sonido</label>` : ''}${warn}`;
}
function bindHue(dlg) {
  const f = dlg.querySelector('form');
  f.hueInt.oninput = () => { f.hueInt.nextElementSibling.textContent = f.hueInt.value + '%'; };
  const isFixed = () => f.hueMode.value === 'fixed';
  const syncStrobe = () => {
    const on = !isFixed() && fxGroupOf(f.hueEffect.value) === 'strobe'; dlg.querySelectorAll('.only-strobe').forEach(x => { x.style.display = on ? '' : 'none'; });
    const st = !isFixed() && f.hueEffect.value === 'storm'; dlg.querySelectorAll('.only-storm').forEach(x => { x.style.display = st && (!x.classList.contains('storm-snd') || f.stormFreq.value === 'sound') ? '' : 'none'; });
  };
  f.stormFreq.addEventListener('change', syncStrobe);
  // Pestañas «Efecto de luz» / «Luz fija».
  const syncMode = () => {
    dlg.querySelectorAll('.huetabs [data-hm]').forEach(b => b.classList.toggle('on', b.dataset.hm === f.hueMode.value));
    dlg.querySelectorAll('.hm-fx').forEach(x => { x.style.display = isFixed() ? 'none' : ''; });
    dlg.querySelectorAll('.hm-fixed').forEach(x => { x.style.display = isFixed() ? '' : 'none'; });
    syncStrobe(); syncDmx();
  };
  const syncDmx = () => {
    const on = !!f.hueDmx?.value; dlg.querySelectorAll('.hue-dmxint').forEach(x => { x.style.display = on ? '' : 'none'; });
    if (f.hueDmxInt) { if (f.hueDmxSame.checked) f.hueDmxInt.value = f.hueInt.value; f.hueDmxInt.disabled = f.hueDmxSame.checked; dlg.querySelector('.hueDmxIntV').textContent = f.hueDmxInt.value + '%'; }
    const n = dlg.querySelector('.hue-dmxnote'); if (!n) return; n.textContent = !f.hueDmx.value ? '' : dmx.hueHasDmx(f.hueEffect.value, f.hueMode.value) ? '✔ mismo efecto en los focos DMX' : '⚠ este efecto solo existe en Hue'; };
  f.hueDmx?.addEventListener('change', syncDmx); f.hueEffect.addEventListener('change', syncDmx);
  f.hueDmxInt?.addEventListener('input', syncDmx); f.hueDmxSame?.addEventListener('change', syncDmx); f.hueInt.addEventListener('input', syncDmx);
  dlg.querySelectorAll('.huetabs [data-hm]').forEach(b => b.onclick = () => { f.hueMode.value = b.dataset.hm; syncMode(); });
  dlg.querySelectorAll('.fixsw').forEach(x => x.onclick = () => { f.hueFixColor.value = x.dataset.fc; });
  f.hueEffect.addEventListener('change', syncStrobe); syncMode();
  $('[data-a=huefx]', dlg).onclick = () => effectsDialog(() => { const v = f.hueEffect.value; f.hueEffect.innerHTML = effectOptions(v, f.hueEffect.querySelector('option[value=""]') ? '— sin luz —' : ''); });
  $('[data-a=huemulti]', dlg).onclick = () => {
    if (!lights.list.length) {
      const msg = 'No hay luces Hue: vincula el puente en 💡 Luces › Philips Hue.'; status(msg);
      if (!dlg.querySelector('.multi-none')) { const n = document.createElement('div'); n.className = 'hint multi-none'; n.style.cssText = 'color:var(--orange);grid-column:2'; n.textContent = '⚠ ' + msg; f.hueLights.parentElement.after(n); }
      return;
    }
    const cur = f.hueLights.value.split(',');
    const box = document.createElement('div'); box.className = 'multi-pop';
    box.innerHTML = lights.list.map(l => `<label class="inline"><input type="checkbox" value="${l.id}" ${cur.includes(l.id) || cur[0] === 'all' ? 'checked' : ''}> ${esc(l.name)}</label>`).join('') + '<button type="button">Aceptar</button>';
    f.hueLights.parentElement.after(box);
    box.querySelector('button').onclick = () => {
      const ids = [...box.querySelectorAll('input:checked')].map(x => x.value);
      f.hueLights.innerHTML = lightsSelectOptions(ids.length === lights.list.length ? ['all'] : ids); box.remove();
    };
  };
  const dmxAlso = () => f.hueDmx?.value ? (f.hueDmx.value === 'all' ? ['all'] : f.hueDmx.value.split(',')) : undefined;
  // Intensidad propia de los focos DMX (vacía = la misma que las Hue).
  const dmxInt = () => f.hueDmx?.value && f.hueDmxInt && !f.hueDmxSame.checked ? Number(f.hueDmxInt.value) || 100 : undefined;
  return () => {
    const v = f.hueLights.value;
    if (isFixed()) return { dmxAlso: dmxAlso(), dmxIntensity: dmxInt(), mode: 'fixed', effect: 'color', lights: v === 'all' ? ['all'] : v.split(','), color: f.hueFixColor.value, speed: 1, intensity: Number(f.hueInt.value) || 100, stopWithSound: f.hueStop ? f.hueStop.checked : undefined,
      hold: undefined, restoreAfter: f.hueRestore.checked, restoreFade: Math.max(0, Number(f.hueRestFade.value) || 0), duration: Number(f.hueDur.value) || 0 };
    const strobe = fxGroupOf(f.hueEffect.value) === 'strobe' ? { count: f.sbCount.value === '' ? '' : Number(f.sbCount.value), rate: Number(f.sbRate.value) || 4, color: f.sbColor.value } : undefined;
    return { dmxAlso: dmxAlso(), dmxIntensity: dmxInt(), mode: 'fx', storm: f.hueEffect.value === 'storm' ? { freq: f.stormFreq.value, sound: f.stormFreq.value === 'sound' ? f.stormSound.value || undefined : undefined } : undefined, effect: f.hueEffect.value, lights: v === 'all' ? ['all'] : v.split(','), color: f.hueColor.value, speed: Number(f.hueSpeed.value) || 1, intensity: Number(f.hueInt.value) || 100, stopWithSound: f.hueStop ? f.hueStop.checked : undefined,
      strobe, hold: f.hueHold ? f.hueHold.checked : undefined, restoreAfter: f.hueRestore.checked, restoreFade: Math.max(0, Number(f.hueRestFade.value) || 0), duration: Number(f.hueDur.value) || 0 };
  };
}

// ---------------- Luces que siguen al sonido (v0.16) ----------------
const flashEffectOptions = (sel) => lights.effects.filter(e => e.kind === 'once').map(e => `<option value="${e.id}" ${e.id === (sel || 'flashShort') ? 'selected' : ''}>${esc(e.label)}</option>`).join('');
function lightSyncFields(c = {}) {
  const m = c.mode || '';
  return `<h4 class="full">⚡ Luces que siguen al sonido</h4>
    <label>Modo</label><select name="lsMode"><option value="" ${!m ? 'selected' : ''}>No</option><option value="marks" ${m === 'marks' ? 'selected' : ''}>Relámpagos en los golpes (marcas en la onda)</option><option value="level" ${m === 'level' ? 'selected' : ''}>En directo, según el volumen</option></select>
    <label class="ls ls-level">Cómo</label><select class="ls ls-level" name="lsStyle"><option value="follow" ${c.style !== 'hits' ? 'selected' : ''}>El brillo sube y baja con el volumen</option><option value="hits" ${c.style === 'hits' ? 'selected' : ''}>Un destello cada vez que hay un golpe fuerte</option></select>
    <label class="ls ls-sens">Sensibilidad</label><div class="inline ls ls-sens"><span class="hint">pocos</span><input type="range" name="lsSens" min="0" max="100" value="${c.sens ?? 50}" style="flex:1"><span class="hint">muchos</span><span class="ls ls-marks"><button type="button" data-a="lsdetect">🔍 Detectar golpes</button></span></div>
    <label class="ls ls-marks">Marcas</label><div class="ls ls-marks lswave"><canvas width="640" height="70"></canvas><div class="hint"><span class="lscount"></span> Clic = añadir una marca · clic derecho = quitarla · Ctrl + clic derecho = quitarlas todas · rueda = zoom.</div></div>
    <label class="ls ls-flash">Separación mínima</label><div class="inline ls ls-flash"><input type="number" name="lsGap" min="0.05" max="5" step="any" value="${c.gap ?? 0.35}" style="width:80px"> s <span class="hint">entre dos destellos</span></div>
    <label class="ls ls-marks">Adelanto</label><div class="inline ls ls-marks"><input type="number" name="lsLead" min="0" max="600" step="10" value="${c.lead ?? 150}" style="width:80px"> ms <span class="hint">las bombillas Hue tardan 0,1–0,2 s en reaccionar: se lanzan un poco antes</span></div>
    <label class="ls ls-flash">Efecto</label><select class="ls ls-flash" name="lsEffect">${flashEffectOptions(c.effect)}</select>
    <label class="ls ls-follow">Brillo mín · máx</label><div class="inline ls ls-follow"><input type="number" name="lsMin" min="0" max="100" value="${c.min ?? 5}" style="width:70px"> % → <input type="number" name="lsMax" min="1" max="100" value="${c.max ?? 100}" style="width:70px"> %</div>
    <label class="ls ls-on">Luces Hue</label><select class="ls ls-on" name="lsLights">${dmx.hasFixtures() ? `<option value="none" ${c.lights?.[0] === 'none' ? 'selected' : ''}>— ninguna (solo DMX) —</option>` : ''}${lightsSelectOptions(c.lights, { self: true })}</select>
    ${dmx.hasFixtures() ? `<label class="ls ls-on">Aparatos DMX</label><select class="ls ls-on" name="lsDmx"><option value="" ${!c.dmxFixtures?.length ? 'selected' : ''}>— ninguno (solo Hue) —</option>${dmx.fixtureOptions(c.dmxFixtures?.length ? c.dmxFixtures : ['__none'], { self: true })}</select>${dmx.cfg().fixtures.some(dmx.isMover) ? `<label class="ls ls-on"></label><label class="inline ls ls-on"><input type="checkbox" name="lsMovers" ${c.dmxMovers ? 'checked' : ''}> 🎯 Las cabezas móviles saltan a otro sitio en cada golpe (con un fogonazo)</label>` : ''}` : ''}
    <label class="ls ls-on">Color · intensidad</label><div class="inline ls ls-on"><input type="color" name="lsColor" value="${c.color || '#ffffff'}"><input type="range" name="lsInt" min="10" max="100" value="${c.intensity ?? 100}" style="flex:1"><span class="hint">el color solo se usa en «según el volumen»</span></div>
    <label class="ls ls-on"></label><div class="hint ls ls-on">Funciona también cuando el sonido lo lanza un show, una secuencia o un grupo, y con «▶ Probar». No se enciende en Monitorizar.</div>`;
}
function bindLightSync(dlg, getFile, init) {
  const f = dlg.querySelector('form'); const cv = dlg.querySelector('.lswave canvas');
  let times = [...(init?.times || [])]; let peaks = null; let dur = 0; let zoom = 1, view0 = 0; // rueda = zoom
  const sync = () => {
    const m = f.lsMode.value; const st = f.lsStyle.value;
    const show = { 'ls-on': !!m, 'ls-level': m === 'level', 'ls-marks': m === 'marks', 'ls-sens': m === 'marks' || (m === 'level' && st === 'hits'), 'ls-flash': m === 'marks' || (m === 'level' && st === 'hits'), 'ls-follow': m === 'level' && st !== 'hits' };
    dlg.querySelectorAll('.ls').forEach(x => { const on = [...x.classList].filter(c => c.startsWith('ls-')).some(c => show[c]); x.style.display = on ? '' : 'none'; });
    if (m === 'marks') loadWave();
  };
  const draw = () => {
    if (!cv) return; const w = cv.clientWidth || 640; cv.width = w; const h = cv.height; const g = cv.getContext('2d');
    g.fillStyle = '#111'; g.fillRect(0, 0, w, h);
    const span = dur / zoom;
    if (peaks) { g.fillStyle = '#7a1c14'; const n = peaks.length; for (let x = 0; x < w; x++) { const v = peaks[Math.floor((view0 + x / w * span) / (dur || 1) * n)] || 0; g.fillRect(x, h / 2 - v * h / 2, 1, Math.max(1, v * h)); } }
    else { g.fillStyle = '#888'; g.font = '12px Montserrat'; g.fillText('Leyendo la forma de onda…', 10, h / 2); }
    g.fillStyle = '#ffcc00'; for (const t of times) { const x = dur ? (t - view0) / span * w : 0; if (x >= -2 && x <= w + 2) g.fillRect(x - 1, 0, 2, h); }
    if (zoom > 1) { g.fillStyle = '#ddd'; g.font = '10px Montserrat'; g.fillText(`${zoom.toFixed(zoom < 10 ? 1 : 0)}× · ${fmtT(view0)}–${fmtT(view0 + span)}`, 6, 11); }
    const lc = dlg.querySelector('.lscount'); if (lc) lc.textContent = times.length ? `${times.length} marca${times.length > 1 ? 's' : ''}.` : 'Sin marcas: pulsa «Detectar golpes».';
  };
  let loadedFor = null;
  const loadWave = async () => {
    const file = getFile(); if (!file || loadedFor === file) return draw(); loadedFor = file; peaks = null; draw();
    const d0 = engine.info.get(file)?.duration || 60;
    const r = await window.tsl.mediaPeaks(file, Math.min(30000, Math.max(2000, Math.round(d0 * 100)))).catch(() => null);
    if (!r || r.error) { loadedFor = null; const lc = dlg.querySelector('.lscount'); if (lc) lc.textContent = 'No se pudo leer la forma de onda.'; return; }
    const mx = Math.max(0.05, ...r.peaks); peaks = r.peaks.map(v => v / mx); dur = r.duration; draw();
  };
  const detect = async () => {
    await loadWave(); if (!peaks) return;
    times = detectHits(peaks, dur, { sens: Number(f.lsSens.value), gap: Number(f.lsGap.value) }); draw();
    status(times.length ? `⚡ ${times.length} golpes encontrados. Muévelos o quítalos en la onda si hace falta.` : 'No he encontrado golpes: sube la sensibilidad.');
  };
  dlg.querySelector('[data-a=lsdetect]').onclick = detect;
  f.lsMode.onchange = async () => { sync(); if (f.lsMode.value === 'marks' && !times.length) { await loadWave(); if (peaks) detect(); } };
  f.lsStyle.onchange = sync;
  if (cv) {
    const tAt = (e) => { const r = cv.getBoundingClientRect(); return Math.max(0, Math.min(dur, view0 + (e.clientX - r.left) / r.width * (dur / zoom))); };
    cv.addEventListener('wheel', (e) => { if (!dur) return; e.preventDefault(); const r = cv.getBoundingClientRect(); const fr = (e.clientX - r.left) / r.width; const t = view0 + fr * (dur / zoom);
      zoom = Math.max(1, Math.min(64, zoom * (e.deltaY < 0 ? 1.25 : 0.8))); view0 = Math.max(0, Math.min(dur - dur / zoom, t - fr * (dur / zoom))); draw(); }, { passive: false });
    cv.onclick = (e) => { if (!dur) return; times.push(Math.round(tAt(e) * 100) / 100); times.sort((a, b) => a - b); draw(); };
    cv.oncontextmenu = (e) => { e.preventDefault(); if (e.ctrlKey) { times = []; return draw(); } if (!dur || !times.length) return; const t = tAt(e); const tol = (dur / zoom) * 8 / (cv.clientWidth || 640); let k = -1, best = 1e9; times.forEach((x, i) => { if (Math.abs(x - t) < best) { best = Math.abs(x - t); k = i; } }); if (best <= tol) { times.splice(k, 1); draw(); } };
  }
  sync();
  return () => {
    const m = f.lsMode.value; if (!m) return null;
    const v = f.lsLights.value;
    return { mode: m, style: f.lsStyle.value, sens: Number(f.lsSens.value), gap: Number(f.lsGap.value) || 0.35, lead: Number(f.lsLead.value) || 0, effect: f.lsEffect.value, min: Number(f.lsMin.value), max: Number(f.lsMax.value),
      lights: v === 'all' ? ['all'] : v.split(','), dmxFixtures: f.lsDmx?.value ? (f.lsDmx.value === 'all' ? ['all'] : f.lsDmx.value.split(',')) : (f.lsDmx ? [] : init?.dmxFixtures || []), color: f.lsColor.value, intensity: Number(f.lsInt.value) || 100, dmxMovers: f.lsMovers ? f.lsMovers.checked : !!init?.dmxMovers, times: m === 'marks' ? times : (init?.times || []) };
  };
}

// Parar lo que haya lanzado «Probar» (sonido, grupo, secuencia, show, luz o extra).
function stopTest(it) {
  engine.stopItem('preview'); sequencer.stop('preview', true, 0.2); sequencer.stop('showedit', true, 0.2);
  lights.stop('preview', true); lights.stop('fxtest', true); dmx.stop('preview');
  if (it?.id && isActive(it)) stopItem(it.id, 0.3);
  if (it?.id && isExtraType(it.type)) extras.stop?.(it.id, 0);
}
function bindCommon(dlg, it, collect, isNew) {
  const st = dlg.querySelector('[data-a=stoptest]'); if (st && !st.onclick) st.onclick = () => stopTest(it);
  const mc = dlg.querySelector('.midicap');
  dlg.querySelector('[data-a=midilearn]').onclick = () => { mc.textContent = 'Pulsa en el aparato MIDI…'; extras.midiLearn((m) => { mc.dataset.midi = JSON.stringify(m); mc.textContent = extras.midiName(m); }); };
  dlg.querySelector('[data-a=midinone]').onclick = () => { mc.dataset.midi = 'null'; mc.textContent = '—'; };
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
    extras.midiCancel();
    if (dlg.returnValue === 'ok' && dlg.querySelector('[name=iconMode]')) it.iconMode = dlg.querySelector('[name=iconMode]').value;
    if (dlg.returnValue === 'ok' && dlg.querySelector('[name=fav]')) {
      it.fav = dlg.querySelector('[name=fav]').checked; it.tags = dlg.querySelector('[name=tags]').value.trim();
      try { it.midi = JSON.parse(dlg.querySelector('.midicap').dataset.midi || 'null'); } catch { it.midi = null; }
      dirty(); extras.renderFavs(); renderGrid();
    }
    if (isNew && dlg.returnValue === 'cancel') { const items = cat().items; const i = items.indexOf(it); if (i >= 0) items.splice(i, 1); dirty(); render(); }
  }, { once: true });
}
function editAny(it) { if (isExtraType(it.type)) return extras.editExtra(it); if (it.type === 'group') editGroup(it); else if (it.type === 'sequence') editSequence(it); else if (it.type === 'show') editShow(it); else if (it.type === 'light') editLight(it); else if (it.type === 'dmx') editDmx(it); else editItem(it); }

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
      <label>Sala</label><div class="inline"><select name="room" style="flex:1"><option value="">— ninguna: elijo salida y altavoces —</option>${rooms().map(r => `<option value="${r.id}" ${r.id === it.room ? 'selected' : ''}>🚪 ${esc(r.name)}</option>`).join('')}</select><button type="button" data-a="rooms" title="Crear o cambiar salas">🚪 Salas…</button></div>
      <label class="noroom">Salida</label><select name="output" class="noroom">${outOpts}</select>
      <label class="inroom"></label><div class="hint inroom" id="roomInfo"></div>
      <h4 class="full only51 noroom">Altavoces y movimiento</h4>
      <label class="only51">Movimiento surround</label><div class="inline only51"><select name="motion" style="flex:1">${motOpts}</select><input type="number" name="motionTime" min="0.5" step="0.5" value="${it.motionTime || 6}" style="width:80px" title="Segundos por recorrido"> s</div>
      <label class="only51"></label><div class="hint only51">El sonido (mezclado a mono) se desplaza entre los altavoces: perfecto para algo que rodea al público o pasa por detrás. Necesita una salida 5.1/7.1 (en estéreo va de izquierda a derecha).</div>
      <label class="only51 noroom">Altavoces fijos</label><div id="routeBox" class="full only51 noroom"></div>
      <label>Panorama (estéreo)</label><input type="range" name="pan" min="-100" max="100" value="${it.pan || 0}">
      <h4 class="full">Reproducción</h4>
      <label>Bucle</label><div class="inline"><label class="inline"><input type="checkbox" name="loop" ${it.loop ? 'checked' : ''}> Repetir en bucle</label>
        <label class="inline loopx" title="El final se va apagando mientras vuelve a entrar el principio: la vuelta del bucle no se nota"><input type="checkbox" name="loopX" ${Number(it.loopXfade) > 0 ? 'checked' : ''}> fundir el final con el principio</label>
        <span class="loopx"><input type="number" name="loopXfade" min="0.2" max="10" step="0.1" value="${Number(it.loopXfade) > 0 ? it.loopXfade : 1.5}" style="width:64px"> s</span></div>
      <label>Fade in (s)</label><input type="number" name="fadeIn" min="0" step="0.1" value="${it.fadeIn}">
      <label>Fade out (s)</label><div class="inline"><input type="number" name="fadeOut" min="0" step="0.1" value="${it.fadeOut}" style="width:90px"><label class="inline"><input type="checkbox" name="autoFadeOut" ${it.autoFadeOut ? 'checked' : ''}> fundir solo al final</label></div>
      <label>Inicio / fin (s)</label><div class="inline"><input type="number" name="start" min="0" step="0.01" value="${it.start}" style="width:90px"> → <input type="number" name="end" min="0" step="0.01" value="${it.end}" style="width:90px"><span class="hint">0 = hasta el final</span><button type="button" data-a="wedit">✂ Editor de forma de onda…</button></div>
      <label>Marcadores</label><div class="hint" id="mkinfo">${(it.markers || []).length ? (it.markers || []).map(m => esc(m.name) + ' ' + fmt(m.t)).join(' · ') : 'ninguno (se ponen en el editor; salen en «Sonando» para saltar a ellos)'}</div>
      <h4 class="full">🎛 Efectos y mezcla</h4>
      <label>Efectos de audio</label><div class="inline"><span class="fxsum hint">${fxActive(it.fx) ? (it.fx.preset ? 'Preajuste: ' + esc(it.fx.preset) : 'Efectos personalizados') : 'Sin efectos'}</span><button type="button" data-a="fx">🎛 Efectos…</button></div>
      <label>Ducking</label><div class="inline">mientras suena, los demás bajan un <input type="number" name="duck" min="0" max="95" step="5" value="${it.duck || 0}" style="width:64px"> % <span class="hint">(0 = no; ideal para voces y avisos)</span></div>
      <label>Crossfader</label><select name="xf"><option value="" ${!it.xf ? 'selected' : ''}>No le afecta</option><option value="A" ${it.xf === 'A' ? 'selected' : ''}>Lado A</option><option value="B" ${it.xf === 'B' ? 'selected' : ''}>Lado B</option></select>
      <label>Velocidad</label><input type="number" name="speed" min="0.25" max="4" step="0.05" value="${it.speed || 1}">
      <label>Variación aleatoria</label><div class="inline">tono ± <input type="number" name="varyPitch" min="0" max="50" step="1" value="${it.varyPitch || 0}" style="width:64px"> % · volumen ± <input type="number" name="varyVol" min="0" max="12" step="0.5" value="${it.varyVol || 0}" style="width:64px"> dB</div>
      <label></label><div class="hint">Cada vez suena un poco distinto: ideal para gritos, golpes y pasos repetidos.</div>
      <h4 class="full">💡 Luz Philips Hue a la vez que el sonido</h4>
      ${hueFields(it.hue || {}, { withStop: true })}
      ${dmx.hasFixtures() ? `<h4 class="full">🎛 Luz DMX a la vez que el sonido</h4>${dmx.fields(it.dmx || {}, { withStop: true })}` : ''}
      ${dmx.hasFixtures() ? cueFields(it) : ''}
      ${lightSyncFields(it.lightSync || {})}
    </div></div>
    ${commonFooter()}</form>`;
  const f = dlg.querySelector('form');
  let color = it.color, key = it.key, file = it.file, route = [...(it.route || [])];
  const getLs = bindLightSync(dlg, () => file, it.lightSync);
  const getDx = dmx.hasFixtures() ? dmx.bind(dlg) : () => it.dmx || null;
  const getCues = dmx.hasFixtures() ? bindCues(dlg, it) : () => ({ dmxCues: it.dmxCues, dmxTrack: it.dmxTrack });
  let fx = it.fx || null; let markers = [...(it.markers || [])];
  bindSwatches(dlg, (c) => { color = c; });
  keyCapture(dlg, key, (k) => { key = k; });
  const getIcon = bindIcon(dlg, it);
  const getHue = bindHue(dlg);
  const syncLoop = () => { dlg.querySelectorAll('.loopx').forEach(x => { x.style.display = f.loop.checked ? '' : 'none'; }); f.loopXfade.disabled = !f.loopX.checked; };
  f.loop.addEventListener('change', syncLoop); f.loopX.addEventListener('change', syncLoop); syncLoop();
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
      <div class="chgrid"><label style="font-weight:700;color:var(--orange)" title="El sonido sale a la vez por todos los altavoces${n === 6 ? ' (los 5 y el subwoofer)' : ''}"><input type="checkbox" data-all ${route.length === n ? 'checked' : ''}> Todos</label>${channelNames(n).map((nm, i) => `<label><input type="checkbox" data-ch="${i}" ${route.includes(i) ? 'checked' : ''}> ${nm}</label>`).join('')}</div>`;
    const box = $('#routeBox', dlg); const all = box.querySelector('[data-all]');
    const read = () => { route = [...box.querySelectorAll('input[data-ch]:checked')].map(x => Number(x.dataset.ch)); all.checked = route.length === n; };
    box.querySelectorAll('input[data-ch]').forEach(cb => cb.onchange = read);
    all.onchange = () => { box.querySelectorAll('input[data-ch]').forEach(cb => { cb.checked = all.checked; }); read(); };
  };
  f.output.onchange = () => { route = []; renderRoute(); showInfo(); };
  const syncRoom = () => {
    const r = roomOf(f.room.value);
    dlg.querySelectorAll('.noroom').forEach(x => x.classList.toggle('roomhide', !!r));
    dlg.querySelectorAll('.inroom').forEach(x => x.classList.toggle('roomhide', !r));
    if (r) { const out = engine.output(r.output); $('#roomInfo', dlg).innerHTML = `Suena por <b>${esc(out?.cfg.name || 'la salida principal')}</b> · ${r.route?.length ? channelNames(out?.channels || 2).filter((_, c) => r.route.includes(c)).join(', ') : 'todos sus altavoces'}${r.lights?.length ? ' · luces: ' + esc(lights.lightNames(r.lights)) : ''}.`; if (engine.outputs.has(r.output) && f.output.value !== r.output) { f.output.value = r.output; showInfo(); } }
  };
  f.room.onchange = syncRoom;
  dlg.querySelector('[data-a=rooms]').onclick = () => roomsDialog();
  renderRoute(); showInfo(); syncRoom();
  dlg.querySelector('[data-a=file]').onclick = async () => {
    const fs = await window.tsl.pickAudio(); if (fs[0]) { file = fs[0]; engine.forget(file); $('.fpath', dlg).textContent = file; showInfo(); }
  };
  const collect = () => ({
    ...it, name: f.name.value.trim() || basename(file), file, color, volume: Number(f.volumeN.value), output: f.output.value, route, room: f.room.value,
    pan: Number(f.pan.value), loop: f.loop.checked, loopXfade: f.loop.checked && f.loopX.checked ? Math.max(0.2, Number(f.loopXfade.value) || 1.5) : 0, fadeIn: Number(f.fadeIn.value), fadeOut: Number(f.fadeOut.value), autoFadeOut: f.autoFadeOut.checked,
    start: Number(f.start.value), end: Number(f.end.value), speed: Number(f.speed.value) || 1, left: f.left.value, right: f.right.value, key, locked: f.locked.checked,
    motion: f.motion.value, motionTime: Number(f.motionTime.value) || 6, varyPitch: Number(f.varyPitch.value) || 0, varyVol: Number(f.varyVol.value) || 0,
    icon: getIcon(), hue: getHue().effect ? getHue() : null, lightSync: getLs(), dmx: getDx(), ...getCues(),
    fx, markers, duck: Number(f.duck.value) || 0, xf: f.xf.value,
  });
  dlg.querySelector('[data-a=fx]').onclick = () => extras.fxDialog(fx, (v) => { fx = v; $('.fxsum', dlg).textContent = fxActive(fx) ? (fx.preset ? 'Preajuste: ' + fx.preset : 'Efectos personalizados') : 'Sin efectos'; }, () => ({ ...collect(), loop: false }));
  dlg.querySelector('[data-a=wedit]').onclick = () => extras.waveEditor({ ...collect() }, (r) => { f.start.value = r.start; f.end.value = r.end; markers = r.markers; $('#mkinfo', dlg).textContent = markers.length ? markers.map(m => m.name + ' ' + fmt(m.t)).join(' · ') : 'ninguno'; });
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
  const childVol = { ...(it.childVol || {}) };
  let glights = [...(it.lightIds || [])];
  dlg.innerHTML = `<form method="dialog" class="dlg">
    <header>Editar <em>grupo</em></header>
    <div class="body"><div class="form">
      ${commonFields(it)}
      <label>Modo</label><select name="mode">${Object.entries(GROUP_MODES).map(([k, v]) => `<option value="${k}" ${k === it.mode ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <label>Retraso aleatorio (s)</label><div class="inline"><input type="number" name="delayMin" min="0" step="0.1" value="${it.delayMin || 0}" style="width:80px"> a <input type="number" name="delayMax" min="0" step="0.1" value="${it.delayMax || 0}" style="width:80px"><span class="hint">solo en «Simultáneo»: cada sonido entra con su propio retraso</span></div>
      <h4 class="full">Sonidos del grupo</h4>
      <div class="full inline"><select id="addChild" style="flex:1">${itemOptions('', { exclude: it.id, types: ALL_TYPES.filter(t => t !== 'light' && t !== 'link'), empty: '— elige un sonido (o vídeo, voz, QLC+…) para añadirlo —' })}</select><select id="addCat" style="width:200px"><option value="">+ Toda una categoría…</option>${state.project.categories.map((c, i) => `<option value="${i}">${esc((c.hidden ? '🔒 ' : '') + c.name)}</option>`).join('')}</select></div>
      <div class="full list" id="kids"></div>
      <div class="full hint">Volumen: vacío = el del propio botón; escribe un número (0–150) para que en este grupo suene a otro volumen.</div>
      <h4 class="full">💡 Luces del grupo</h4>
      <div class="full hint">Se encienden cada vez que lanzas el grupo y se apagan con él (las luces vuelven a como estaban). Elige botones de luz que ya hayas creado.</div>
      <div class="full inline"><select id="addLight" style="flex:1">${itemOptions('', { types: ['light'], empty: '— elige un botón de luz para añadirlo —' })}</select></div>
      <div class="full list" id="glights"></div>
    </div></div>${commonFooter()}</form>`;
  const f = dlg.querySelector('form');
  let color = it.color, key = it.key;
  bindSwatches(dlg, (c) => { color = c; }); keyCapture(dlg, key, (k) => { key = k; });
  const getIcon = bindIcon(dlg, it);
  const draw = () => {
    $('#kids', dlg).innerHTML = children.length ? children.map((id, i) => { const x = findItem(id); return `<div class="li"><span>${i + 1}. ${esc(x?.name || '(eliminado)')}</span>${x?.type === 'sound' ? `<input type="number" data-vol="${esc(id)}" min="0" max="150" placeholder="${x.volume ?? 100}" value="${childVol[id] ?? ''}" title="Volumen en este grupo (vacío = el del botón: ${x.volume ?? 100} %)" style="width:68px">%` : ''}<button type="button" data-up="${i}">↑</button><button type="button" data-rm="${i}">✕</button></div>`; }).join('')
      : '<div class="hint">Añade sonidos con el desplegable. Truco: guárdalos en una categoría oculta para que no ocupen la rejilla.</div>';
    $('#kids', dlg).querySelectorAll('[data-vol]').forEach(inp => inp.oninput = () => { if (inp.value === '') delete childVol[inp.dataset.vol]; else childVol[inp.dataset.vol] = Math.max(0, Math.min(150, Number(inp.value))); });
    $('#glights', dlg).innerHTML = glights.map((id, i) => `<div class="li"><span>💡 ${esc(findItem(id)?.name || '(eliminado)')}</span><button type="button" data-lrm="${i}">✕</button></div>`).join('') || '<div class="hint">Sin luces.</div>';
    $('#glights', dlg).querySelectorAll('[data-lrm]').forEach(b => b.onclick = () => { glights.splice(Number(b.dataset.lrm), 1); draw(); });
    $('#kids', dlg).querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { children.splice(Number(b.dataset.rm), 1); draw(); });
    $('#kids', dlg).querySelectorAll('[data-up]').forEach(b => b.onclick = () => { const i = Number(b.dataset.up); if (i > 0) { [children[i - 1], children[i]] = [children[i], children[i - 1]]; draw(); } });
  };
  $('#addChild', dlg).onchange = (e) => { if (e.target.value) { children.push(e.target.value); e.target.value = ''; draw(); } };
  $('#addLight', dlg).onchange = (e) => { if (e.target.value && !glights.includes(e.target.value)) glights.push(e.target.value); e.target.value = ''; draw(); };
  $('#addCat', dlg).onchange = (e) => {
    const c = state.project.categories[Number(e.target.value)]; e.target.value = '';
    if (!c) return;
    for (const x of c.items) if (x.type === 'sound' && !children.includes(x.id)) children.push(x.id);
    draw();
  };
  draw();
  const collect = () => ({ ...it, name: f.name.value.trim() || 'Grupo', color, key, left: f.left.value, right: f.right.value, locked: f.locked.checked,
    mode: f.mode.value, delayMin: Number(f.delayMin.value) || 0, delayMax: Number(f.delayMax.value) || 0, children: [...children], icon: getIcon(),
    childVol: Object.fromEntries(Object.entries(childVol).filter(([k]) => children.includes(k))), lightIds: [...glights] });
  dlg.querySelector('[data-a=test]').onclick = () => { const g = collect(); g.id = 'preview'; engine.stopItem('preview'); sequencer.playGroup(g, { parent: 'preview' }); };
  bindCommon(dlg, it, collect, isNew);
  dlg.onclose = () => { engine.stopItem('preview'); lights.stop('preview'); if (dlg.returnValue === 'ok') { Object.assign(it, collect()); dirty(); render(); } };
  dlg.returnValue = ''; dlg.showModal();
}

// ---------------- Diálogo de secuencia ----------------
function editSequence(it, isNew = false) {
  const dlg = $('#dlgItem');
  let steps = structuredClone(it.steps || []);
  dlg.innerHTML = `<form method="dialog" class="dlg wide">
    <header>Editar <em>secuencia</em> (cues)</header>
    <div class="body"><div class="form">
      ${commonFields(it)}
      <label>Al pulsar</label><select name="pressMode">
        <option value="run" ${it.pressMode !== 'step' ? 'selected' : ''}>Ejecuta la secuencia entera</option>
        <option value="step" ${it.pressMode === 'step' ? 'selected' : ''}>Paso a paso: cada pulsación hace el siguiente paso (y vuelve a empezar)</option>
      </select>
      <label>Repetir</label><select name="repeat">
        <option value="0" ${Number(it.repeat) === 0 ? 'selected' : ''}>Una vez</option>
        <option value="-1" ${Number(it.repeat) === -1 ? 'selected' : ''}>En bucle hasta que la pares</option>
        ${[1, 2, 3, 5, 10].map(n => `<option value="${n}" ${Number(it.repeat) === n ? 'selected' : ''}>${n + 1} veces</option>`).join('')}
      </select>
    </div>
    <h4>Pasos</h4>
    <div class="hint">Cada paso: espera un tiempo aleatorio entre mín. y máx., y después hace su acción. «GO» = espera a que pulses GO (Enter, botón GO o el móvil). «Hasta el final» = no sigue hasta que termine el sonido. «A la vez que el anterior» = sale junto con el paso de arriba (varios botones y luces a la vez; cada uno puede tener su retraso).</div>
    <div id="steps" class="steps"></div>
    <div class="inline"><button type="button" data-a="add">+ Añadir paso</button><button type="button" data-a="crow">Plantilla: sonido a intervalos aleatorios</button><button type="button" data-a="scare">Plantilla: susto con GO</button><button type="button" data-a="thunder">Plantilla: trueno + relámpago</button></div>
    </div>${commonFooter()}</form>`;
  const f = dlg.querySelector('form');
  let color = it.color, key = it.key;
  bindSwatches(dlg, (c) => { color = c; }); keyCapture(dlg, key, (k) => { key = k; });
  const getIcon = bindIcon(dlg, it);
  const draw = () => {
    const box = $('#steps', dlg);
    box.innerHTML = steps.length ? '' : '<div class="hint">Sin pasos todavía.</div>';
    steps.forEach((s, i) => {
      const row = document.createElement('div'); row.className = 'step';
      row.className = 'step' + (s.with ? ' with' : '');
      row.innerHTML = `<span class="n">${s.with ? '⇉' : i + 1}</span>
        <select data-k="action">${Object.entries(STEP_ACTIONS).map(([k, v]) => `<option value="${k}" ${k === s.action ? 'selected' : ''}>${v}</option>`).join('')}</select>
        ${targetCell(s, it.id)}
        <label title="Espera aleatoria antes del paso (segundos)">⏱ <input type="number" data-k="delayMin" min="0" step="0.1" value="${s.delayMin || 0}">–<input type="number" data-k="delayMax" min="0" step="0.1" value="${s.delayMax || 0}"> s</label>
        <label title="Duración del fundido">fade <input type="number" data-k="fade" min="0" step="0.1" value="${s.fade ?? 2}"></label>
        <label><input type="checkbox" data-k="waitGo" ${s.waitGo ? 'checked' : ''}> GO</label>
        <label><input type="checkbox" data-k="waitEnd" ${s.waitEnd ? 'checked' : ''}> hasta el final</label>
        ${i > 0 ? `<label title="Se ejecuta junto con el paso anterior (cada uno con su propia espera)"><input type="checkbox" data-k="with" ${s.with ? 'checked' : ''}> a la vez que el anterior</label>` : ''}
        <button type="button" data-a="more" title="Más opciones del paso">⋯${stepBadges(s)}</button><button type="button" data-a="up">↑</button><button type="button" data-a="rm">✕</button>
        <div class="step-more" ${s._open ? '' : 'hidden'}>
          <label title="El paso solo ocurre a veces"><input type="number" data-k="chance" min="0" max="100" value="${s.chance ?? 100}" style="width:58px">% de probabilidad</label>
          <label title="Repetir este paso">repetir <input type="number" data-k="times" min="1" max="99" value="${s.times || 1}" style="width:52px"> veces</label>
          <label title="Volumen solo para este paso (sonidos)">vol. <input type="number" data-k="vol" min="0" max="150" value="${s.vol ?? ''}" placeholder="—" style="width:58px">%</label>
          <label><input type="checkbox" data-k="skipIfPlaying" ${s.skipIfPlaying ? 'checked' : ''}> saltar si ya está sonando</label>
          <label><input type="checkbox" data-k="disabled" ${s.disabled ? 'checked' : ''}> desactivado</label>
          <input type="text" data-k="note" value="${esc(s.note || '')}" placeholder="Nota (p. ej. «cuando entre el grupo»)" style="flex:1;min-width:180px">
        </div>`;
      if (s.disabled) row.classList.add('off');
      row.querySelector('[data-a=more]').onclick = () => { s._open = !s._open; row.querySelector('.step-more').hidden = !s._open; };
      bindRow(row, s, draw);
      row.querySelector('[data-a=up]').onclick = () => { if (i > 0) { [steps[i - 1], steps[i]] = [steps[i], steps[i - 1]]; draw(); } };
      row.querySelector('[data-a=rm]').onclick = () => { steps.splice(i, 1); draw(); };
      box.appendChild(row);
    });
  };
  const newStep = (o = {}) => ({ action: 'play', target: '', delayMin: 0, delayMax: 0, fade: 2, waitGo: false, waitEnd: false, ...o });
  dlg.querySelector('[data-a=add]').onclick = () => { steps.push(newStep()); draw(); };
  dlg.querySelector('[data-a=crow]').onclick = () => { steps = [newStep({ delayMin: 10, delayMax: 30, waitEnd: true })]; f.repeat.value = '-1'; draw(); status('Elige el sonido del paso 1. Sonará cada 10–30 s hasta que pares la secuencia.'); };
  dlg.querySelector('[data-a=scare]').onclick = () => { steps = [newStep({ action: 'play', waitGo: true }), newStep({ action: 'play', delayMin: 1, delayMax: 3 }), newStep({ action: 'fadeAll', waitGo: true, fade: 3 })]; f.repeat.value = '0'; draw(); status('Plantilla: GO → susto → 1–3 s → golpe → GO → fundir todo. Elige los sonidos.'); };
  dlg.querySelector('[data-a=thunder]').onclick = () => { steps = [newStep({ action: 'play', delayMin: 6, delayMax: 20 }), newStep({ action: 'light', effect: 'flashLong', lights: ['all'], with: true, delayMin: 0, delayMax: 0, waitEnd: false })]; f.repeat.value = '-1'; draw(); status('Plantilla: trueno + relámpago a la vez, cada 6–20 s. Elige el sonido del trueno en el paso 1.'); };
  draw();
  const collect = () => ({ ...it, name: f.name.value.trim() || 'Secuencia', color, key, left: f.left.value, right: f.right.value, locked: f.locked.checked, repeat: Number(f.repeat.value), steps: structuredClone(steps).map(({ _open, ...x }) => x), icon: getIcon(), pressMode: f.pressMode.value });
  dlg.querySelector('[data-a=test]').onclick = () => { const s = collect(); dlg.returnValue = 'ok'; Object.assign(it, s); dlg.close(); sequencer.start(it); };
  bindCommon(dlg, it, collect, isNew);
  dlg.onclose = () => { if (dlg.returnValue === 'ok') { Object.assign(it, collect()); dirty(); render(); } };
  dlg.returnValue = ''; dlg.showModal();
}

// ---------- Celdas compartidas de pasos (secuencias) y eventos (shows) ----------
function targetCell(s, excludeId) {
  if (s.action === 'light') {
    return `<select data-k="effect" title="Efecto de luz">${effectOptions(s.effect || 'flashShort')}</select>
      <select data-k="lightsSel" title="Qué luces">${lightsSelectOptions(s.lights)}</select>
      <input type="color" data-k="color" value="${esc(s.color || '#ff0000')}" title="Color (para efectos de color elegido)">
      <label title="Intensidad">💡<input type="number" data-k="intensity" min="1" max="100" value="${s.intensity ?? 100}" style="width:58px">%</label>`;
  }
  if (s.action === 'master') return `<label>al <input type="number" data-k="value" min="0" max="100" value="${s.value ?? 50}" style="width:62px">%</label>`;
  if (s.action === 'dmx') {
    return `<select data-k="effect" title="Efecto DMX">${dmx.effectOptions(s.effect || 'flashShort')}</select>
      <select data-k="dxFixSel" title="Qué aparatos">${dmx.fixtureOptions(s.fixtures)}</select>
      ${s.effect === 'scene' ? `<select data-k="posId" title="Escena">${dmx.cfg().positions.map(p => `<option value="${p.id}" ${p.id === s.posId ? 'selected' : ''}>🎬 ${esc(p.name)}</option>`).join('') || '<option value="">(sin escenas)</option>'}</select><label title="Fundido desde donde estén">↗<input type="number" data-k="fade" min="0" max="60" step="0.5" value="${s.fade ?? 1}" style="width:52px">s</label>`
      : s.effect === 'track' ? `<select data-k="trackId" title="Movimiento grabado">${dmx.cfg().tracks.map(t => `<option value="${t.id}" ${t.id === s.trackId ? 'selected' : ''}>⏺ ${esc(t.name)}</option>`).join('') || '<option value="">(sin grabaciones)</option>'}</select>`
      : `<input type="color" data-k="color" value="${esc(s.color || '#ffffff')}" title="Color">`}
      <label title="Intensidad">💡<input type="number" data-k="intensity" min="1" max="100" value="${s.intensity ?? 100}" style="width:58px">%</label>
      <label title="Segundos (humo, fundido o apagado automático; vacío = hasta parar)">⏱<input type="number" data-k="duration" min="0" step="0.5" value="${s.duration ?? ''}" style="width:58px">s</label>`;
  }
  if ((s.action === 'roomVol' || s.action === 'roomStop') && !roomOf(s.room)) s.room = rooms()[0]?.id;
  if (s.action === 'roomVol' || s.action === 'roomStop') return `<select data-k="room">${rooms().map(r => `<option value="${r.id}" ${r.id === s.room ? 'selected' : ''}>🚪 ${esc(r.name)}</option>`).join('') || '<option value="">(crea salas en 🚪 Salas)</option>'}</select>${s.action === 'roomVol' ? `<label>al <input type="number" data-k="value" min="0" max="100" value="${s.value ?? 50}" style="width:62px">%</label>` : ''}`;
  if (s.action === 'tab') return `<select data-k="tab">${state.project.categories.map((c, i) => `<option value="${c.id}" ${c.id === s.tab ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>`;
  return `<select data-k="target" ${needsTarget(s.action) ? '' : 'disabled'}>${itemOptions(s.target, { exclude: excludeId, empty: '— elige —' })}</select>`;
}
function bindRow(row, s, redraw) {
  row.querySelectorAll('[data-k]').forEach(inp => inp.onchange = () => {
    const k = inp.dataset.k;
    if (k === 'lightsSel') { s.lights = inp.value === 'all' ? ['all'] : inp.value.split(','); return; }
    if (k === 'dxFixSel') { s.fixtures = inp.value === 'all' ? ['all'] : inp.value.split(','); return; }
    s[k] = inp.type === 'checkbox' ? inp.checked : inp.type === 'number' ? (inp.value === '' ? undefined : Number(inp.value)) : inp.value;
    if (k === 'disabled') row.classList.toggle('off', inp.checked);
    if (k === 'action') { if (s.action === 'light' && !s.effect) { s.effect = 'flashShort'; s.lights = ['all']; } redraw(); }
    if (k === 'effect' && s.action === 'dmx') { if (s.effect === 'scene' && !s.posId) s.posId = dmx.cfg().positions[0]?.id; if (s.effect === 'track' && !s.trackId) s.trackId = dmx.cfg().tracks[0]?.id; redraw(); }
    if (k === 'with') redraw();
  });
}

// ---------------- Diálogo de botón de luz ----------------
function editLight(it, isNew = false) {
  const dlg = $('#dlgItem');
  dlg.innerHTML = `<form method="dialog" class="dlg"><header>Botón de <em>luz</em> · Philips Hue${dmx.hasFixtures() ? ' y DMX' : ''}</header>
    <div class="body"><div class="form">${commonFields(it)}
      <h4 class="full">Efecto</h4>${hueFields(it.hue || {}, { withHold: true })}
      <label></label><div class="hint">Los efectos «en bucle» siguen hasta que vuelves a pulsar el botón, pulsas PARAR TODO o «Luces normales». Al pararlos, las luces vuelven a como estaban. Los relámpagos se restauran solos.</div>
    </div></div>${commonFooter()}</form>`;
  const f = dlg.querySelector('form');
  let color = it.color, key = it.key;
  bindSwatches(dlg, (c) => { color = c; }); keyCapture(dlg, key, (k) => { key = k; });
  const getIcon = bindIcon(dlg, it); const getHue = bindHue(dlg);
  const collect = () => ({ ...it, name: f.name.value.trim() || 'Luz', color, key, left: f.left.value, right: f.right.value, locked: f.locked.checked, icon: getIcon(), hue: getHue() });
  dlg.querySelector('[data-a=test]').onclick = () => { lights.stop('preview', true); lights.start('preview', getHue()); };
  bindCommon(dlg, it, collect, isNew);
  dlg.onclose = () => { lights.stop('preview', true); if (dlg.returnValue === 'ok') { Object.assign(it, collect()); dirty(); render(); } };
  dlg.returnValue = ''; dlg.showModal();
}

// ---------------- Escenas de cabezas móviles en la onda del sonido (v0.18) ----------------
function cueFields(it) {
  const C = dmx.cfg();
  return `<h4 class="full">🎬 Cabezas móviles en la onda</h4>
    <label>Escenas</label><div class="cues"><div class="cuelist"></div>
      <div class="inline"><button type="button" data-a="cueadd">＋ Añadir escena</button><button type="button" data-a="cuenow" title="Pulsa ▶ Probar y, cuando llegue el momento, pulsa aquí">⏱ Añadir en el punto que suena ahora</button><button type="button" data-a="movers">🎯 Panel de cabezas…</button></div>
      <div class="hint">«En el segundo 12, cabezas a «Centro escenario» con fundido de 2 s». Las escenas (posición, color, intensidad y gobo) se crean en 🎯 Cabezas móviles.</div></div>
    <label>Movimiento grabado</label><select name="dmxTrack"><option value="">— ninguno —</option>${C.tracks.map(t => `<option value="${t.id}" ${t.id === it.dmxTrack ? 'selected' : ''}>⏺ ${esc(t.name)} (${Math.round(t.dur)} s)</option>`).join('')}</select>`;
}
function bindCues(dlg, it) {
  let cues = structuredClone(it.dmxCues || []); const box = dlg.querySelector('.cuelist'); const C = dmx.cfg();
  const draw = () => {
    cues.sort((a, b) => a.t - b.t);
    box.innerHTML = cues.map((c, i) => `<div class="inline cue"><input type="text" data-t="${i}" value="${fmtT(c.t)}" style="width:84px" title="minutos:segundos"><select data-p="${i}" style="flex:1">${C.positions.map(p => `<option value="${p.id}" ${p.id === c.posId ? 'selected' : ''}>🎬 ${esc(p.name)}</option>`).join('') || '<option value="">(sin escenas)</option>'}</select> fundido <input type="number" data-f="${i}" min="0" max="30" step="0.5" value="${c.fade ?? 1}" style="width:56px"> s <button type="button" data-x="${i}">✕</button></div>`).join('') || '<div class="hint">Sin escenas en la onda.</div>';
    box.querySelectorAll('[data-t]').forEach(x => x.onchange = () => { cues[Number(x.dataset.t)].t = parseT(x.value); draw(); });
    box.querySelectorAll('[data-p]').forEach(x => x.onchange = () => { cues[Number(x.dataset.p)].posId = x.value; });
    box.querySelectorAll('[data-f]').forEach(x => x.onchange = () => { cues[Number(x.dataset.f)].fade = Math.max(0, Number(x.value) || 0); });
    box.querySelectorAll('[data-x]').forEach(x => x.onclick = () => { cues.splice(Number(x.dataset.x), 1); draw(); });
  };
  const add = (t) => { if (!C.positions.length) { status('Guarda antes una escena en 🎯 Cabezas móviles.'); return; } cues.push({ t: Math.round(t * 100) / 100, posId: C.positions[0].id, fade: 1 }); draw(); };
  dlg.querySelector('[data-a=cueadd]').onclick = () => add(cues.length ? cues[cues.length - 1].t + 5 : 0);
  dlg.querySelector('[data-a=cuenow]').onclick = () => { const p = [...engine.players.values()].find(x => x.id === 'preview' || x.item?.id === 'preview' || x.item?.id === it.id); if (!p) return status('Pulsa ▶ Probar y, en el momento justo, este botón.'); add(p.position()); };
  dlg.querySelector('[data-a=movers]').onclick = () => dmx.movers.open();
  draw();
  return () => ({ dmxCues: cues.length ? cues : undefined, dmxTrack: dlg.querySelector('[name=dmxTrack]')?.value || undefined });
}

// ---------------- Botón de luz DMX (v0.17) ----------------
function editDmx(it, isNew = false) {
  const dlg = $('#dlgItem');
  dlg.innerHTML = `<form method="dialog" class="dlg"><header>Botón de <em>luz DMX</em></header>
    <div class="body"><div class="form">${commonFields(it)}
      <h4 class="full">Efecto</h4>${dmx.fields(it.dmx || {}, { withHold: true })}
      <label>Fundidos</label><div class="inline">entrada <input type="number" name="dbFadeIn" min="0" max="60" step="any" value="${it.fadeIn > 0 ? it.fadeIn : ''}" placeholder="${state.project.settings.defaultFade}" style="width:70px"> s · salida <input type="number" name="dbFadeOut" min="0" max="60" step="any" value="${it.fadeOut > 0 ? it.fadeOut : ''}" placeholder="${state.project.settings.defaultFade}" style="width:70px"> s <span class="hint" style="flex:1">para «Toggle con fundido», «Fade in» y «Parar con fundido». Vacío: el del proyecto.</span></div>
      <label></label><div class="hint">${dmx.hasFixtures() ? 'Los efectos en bucle y los colores fijos siguen hasta que vuelves a pulsar el botón, PARAR TODO o «Luces normales». Los relámpagos y el humo acaban solos.' : '⚠ Aún no hay aparatos DMX: añádelos en <b>🎛 DMX › Configurar</b>.'}</div>
    </div></div>${commonFooter()}</form>`;
  const f = dlg.querySelector('form');
  let color = it.color, key = it.key;
  bindSwatches(dlg, (c) => { color = c; }); keyCapture(dlg, key, (k) => { key = k; });
  const getIcon = bindIcon(dlg, it); const getDmx = dmx.bind(dlg);
  const collect = () => ({ ...it, name: f.name.value.trim() || 'Luz DMX', color, key, left: f.left.value, right: f.right.value, locked: f.locked.checked, icon: getIcon(), dmx: getDmx(), fadeIn: Math.max(0, Number(f.dbFadeIn.value) || 0), fadeOut: f.dbFadeOut.value === '' ? 0 : Math.max(0, Number(f.dbFadeOut.value) || 0) });
  dlg.querySelector('[data-a=test]').onclick = () => { dmx.stop('preview'); dmx.start('preview', getDmx(), it); };
  bindCommon(dlg, it, collect, isNew);
  dlg.onclose = () => { dmx.stop('preview'); if (dlg.returnValue === 'ok') { Object.assign(it, collect()); dirty(); render(); } };
  dlg.returnValue = ''; dlg.showModal();
}

// ---------------- Diálogo de show (línea de tiempo) ----------------
const fmtT = (t) => { t = Math.max(0, Number(t) || 0); const m = Math.floor(t / 60); return `${m}:${(t % 60).toFixed(2).padStart(5, '0')}`; };
const TL_ZOOMS = [1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64];
// Zoom con la rueda del ratón en una línea de tiempo con barra de desplazamiento: el punto que está
// debajo del puntero se queda debajo del puntero.
function wheelZoom(wrap, e, zoom, redraw) {
  e.preventDefault();
  const r = wrap.getBoundingClientRect(); const px = e.clientX - r.left;
  const frac = (wrap.scrollLeft + px) / Math.max(1, wrap.scrollWidth);
  let k = TL_ZOOMS.findIndex(z => z >= zoom - 1e-6); if (k < 0) k = TL_ZOOMS.length - 1;
  k = Math.max(0, Math.min(TL_ZOOMS.length - 1, k + (e.deltaY < 0 ? 1 : -1)));
  const z = TL_ZOOMS[k]; redraw(z);
  wrap.scrollLeft = Math.max(0, frac * wrap.scrollWidth - px);
  return z;
}
const parseT = (v) => { v = String(v).trim().replace(',', '.'); if (v.includes(':')) { const [m, sec] = v.split(':'); return (Number(m) || 0) * 60 + (Number(sec) || 0); } return Number(v) || 0; };
// Qué hace un show al llegar a su final (barra FIN): parar, fundir, o volver al principio (con o sin fundido).
function showEndMode(it) { if (Number(it.repeat) === -1) return Number(it.loopFade) > 0 ? 'loopFade' : 'loop'; return Number(it.endFade ?? 3) > 0 ? 'fade' : 'stop'; }
function editShow(it, isNew = false) {
  const dlg = $('#dlgItem');
  let events = structuredClone(it.events || []);
  // Pistas maestras: varias, en orden, cada una fundiéndose con la anterior.
  let masters = structuredClone(showMasters(it)).map(m => ({ id: m.id, xfade: Number(m.xfade) || 0, dur: Number(m.dur) || 0 }));
  const trackInfo = new Map(); // id -> { peaks, dur }
  let head = 0, zoom = 1; const sel = new Set(); // eventos seleccionados (índices tras ordenar)
  let markEffect = localStorage.getItem('tsl.markEffect') || 'flashShort';
  const tmpId = 'showedit';
  const LIMITS = [['', 'Sin limitar'], ['-0.5', '−0,5 dB (techo muy alto)'], ['-1', '−1 dB (recomendado)'], ['-2', '−2 dB'], ['-3', '−3 dB'], ['-5', '−5 dB (más margen)'], ['-6', '−6 dB']];
  dlg.innerHTML = `<form method="dialog" class="dlg wide"><header>Show · <em>línea de tiempo</em></header>
    <div class="body"><div class="form">${commonFields(it)}
      <label>Pistas maestras</label><div class="full"><div id="masters" class="masters"></div><div class="inline"><select id="addMaster" style="flex:1">${itemOptions('', { types: ['sound'], empty: '+ Añadir pista maestra…' })}</select><span class="hint">Suenan una detrás de otra; cada una entra fundiéndose con la anterior durante los segundos que pongas.</span></div></div>
      <label>Final del show</label><div class="inline" style="flex-wrap:nowrap"><span>en</span><input type="text" name="maxDur" placeholder="al acabar todo" value="${Number(it.maxDur) > 0 ? fmtT(Number(it.maxDur)) : ''}" style="width:110px;flex:0 0 auto" title="min:seg o segundos; vacío = cuando acabe el sonido más largo">
        <select name="endMode" style="width:auto;flex:1 1 auto;min-width:0" title="Qué pasa al llegar a la barra FIN">${(() => { const m = showEndMode(it); return [['fade', 'Fundir y parar'], ['stop', 'Parar en seco'], ['loopFade', 'Volver al principio fundiendo'], ['loop', 'Volver al principio (corte seco)']].map(([v, l]) => `<option value="${v}" ${m === v ? 'selected' : ''}>${l}</option>`).join(''); })()}</select>
        <span class="end-sec" style="white-space:nowrap;flex:0 0 auto">fundido <input type="number" name="endSec" min="0" step="0.5" value="${Number(it.repeat) === -1 ? (it.loopFade ?? 0) : (it.endFade ?? 3)}" style="width:64px"> s</span>
        <input type="hidden" name="repeat"><input type="hidden" name="loopFade"><input type="hidden" name="endFade"></div>
      <label></label><div class="hint">Arrastra la barra <b style="color:#db0000">FIN</b> de la línea de tiempo para elegir dónde acaba el show. Vacío: acaba con el sonido más largo.</div>
      <label>Limitar volumen</label><div class="inline"><select name="limit">${LIMITS.map(([v, l]) => `<option value="${v}" ${String(it.limit ?? '') === v ? 'selected' : ''}>${l}</option>`).join('')}</select><span class="hint">Limitador en directo mientras suena el show: el audio nunca pasa de ese techo (no pica ni distorsiona).</span></div>
    </div>
    <h4>Línea de tiempo</h4>
    <div class="hint"><b>Espacio</b> = escuchar desde la línea blanca / pausar ahí. Clic en la línea de tiempo = mover la línea (también en pausa o mientras suena; se arrastra). <b>Rueda del ratón</b> encima = zoom. ← → = mover 1 s (Mayús = 5 s), Inicio = al principio. <b>Arrastra las marcas</b> para moverlas; clic en una marca = seleccionarla (Ctrl = varias, Mayús = rango). Mientras suena: <b>M</b> = marca de luz, <b>N</b> = marca vacía. Con marcas seleccionadas: <b>Ctrl+D</b> duplica en el cabezal y <b>Supr</b> las borra.</div>
    <div class="tl-tools inline">
      <button type="button" data-a="play" class="tl-play">▶ Probar desde el cabezal</button><button type="button" data-a="pauseplay" title="Pausar / continuar la prueba">⏸ Pausar</button><button type="button" data-a="stopplay" class="danger" title="Parar la prueba">■ Parar</button>
      <span class="tl-time" id="tlTime">0:00.00</span>
      <label class="inline">Zoom <select id="tlZoom">${TL_ZOOMS.map(z => `<option value="${z}">${z}×</option>`).join('')}</select></label>
      <label class="inline">Tecla M = <select id="markFx">${effectOptions(markEffect)}</select></label>
    </div>
    <div class="tl-wrap" id="tlWrap"><canvas id="tl" height="130"></canvas></div>
    <div class="inline"><button type="button" data-a="addev">+ Evento en el cabezal</button><button type="button" data-a="addflash">⚡ Relámpago en el cabezal</button><button type="button" data-a="addend">⬛ Apagón + fundir todo en el cabezal</button>
      <span class="tl-sel" id="tlSel"></span><span class="hint" id="tlInfo"></span></div>
    <div id="events" class="steps"></div>
    </div>${commonFooter()}</form>`;
  const f = dlg.querySelector('form');
  let color = it.color, key = it.key;
  bindSwatches(dlg, (c) => { color = c; }); keyCapture(dlg, key, (k) => { key = k; });
  const getIcon = bindIcon(dlg, it);
  // «Final del show» → los campos que usa el reproductor (repeat, loopFade, endFade).
  const syncEnd = () => {
    const m = f.endMode.value; if ((m === 'fade' || m === 'loopFade') && !(Number(f.endSec.value) > 0)) f.endSec.value = 3;
    const sec = Math.max(0, Number(f.endSec.value) || 0);
    f.repeat.value = m === 'loop' || m === 'loopFade' ? -1 : 0; f.loopFade.value = m === 'loopFade' ? sec : 0; f.endFade.value = m === 'fade' ? sec : 0;
    dlg.querySelector('.end-sec').style.visibility = m === 'fade' || m === 'loopFade' ? '' : 'hidden';
  };
  syncEnd();
  const canvas = $('#tl', dlg), wrap = $('#tlWrap', dlg);
  const segments = () => showSegments({ masters }, findItem, { info: new Map([...trackInfo].map(([id, t]) => [findItem(id)?.file, { duration: t.full }])) });
  const mEnd = () => { const sg = segments(); const l = sg[sg.length - 1]; return l ? l.start + l.dur : 0; };
  const maxDurV = () => { const v = f?.maxDur?.value.trim(); return v ? Math.max(0, parseT(v)) : 0; };
  // Sonidos que lanzan los eventos: se dibujan debajo de las maestras, con su forma de onda y lo que duran.
  const evInfo = new Map(); // id del botón -> { peaks, full }
  const evEngine = () => ({ info: new Map([...evInfo].map(([id, t]) => [findItem(id)?.file, { duration: t.full }])) });
  const clips = () => {
    const sp = eventSpans(events, findItem, evEngine()); const out = [];
    sp.forEach((x, i) => { if (x) out.push({ i, ev: events[i], item: x.item, dur: x.dur, loop: x.loop }); });
    return out;
  };
  const loadEv = async (id) => {
    if (!id || evInfo.has(id)) return; const m = findItem(id); if (!m?.file || m.type !== 'sound') return;
    evInfo.set(id, { peaks: null, full: engine.info.get(m.file)?.duration || 0 });
    if (!evInfo.get(id).full) { const d0 = await window.tsl.mediaDuration?.(m.file).catch(() => 0); if (d0 > 0 && !evInfo.get(id).peaks) { evInfo.set(id, { peaks: null, full: d0 }); if (dlg.open) drawTl(); } }
    const r = await window.tsl.mediaPeaks(m.file, 1500).catch(() => null);
    if (!r || r.error) return;
    const mx = Math.max(0.05, ...r.peaks); evInfo.set(id, { peaks: r.peaks.map(v => v / mx), full: r.duration }); if (dlg.open) drawTl();
  };
  const loadEvAll = () => events.forEach(e => { if (['play', 'playFade'].includes(e.action)) loadEv(e.target); });
  // Lo que dura todo lo cargado (maestras, eventos y sus sonidos): el más largo manda.
  // (un sonido en bucle cuenta una vuelta entera: antes no contaba y la línea se quedaba en 20 s)
  const natural = () => Math.max(mEnd(), ...events.map(e => e.t + 2), ...clips().map(c => c.ev.t + c.dur), 10);
  // La línea de tiempo enseña siempre todo, también lo que queda detrás de la barra FIN (para poder moverla).
  const duration = () => Math.max(natural(), maxDurV());
  const endAt = () => maxDurV() || natural();
  const evColor = (e) => (e.action === 'light' || e.action === 'dmx') ? '#ffcc00' : e.action === 'lightStop' ? '#7fa7ff' : ['stop', 'fade', 'fadeAll', 'stopAll'].includes(e.action) ? '#db0000' : '#ff9900';
  const SEG_COLORS = ['#5c0d07', '#16324f', '#1d4d2b', '#3d1a4f', '#5a3a10'];
  const xOf = (t) => (t / duration()) * canvas.width;
  const drawTl = () => {
    const w = Math.max(wrap.clientWidth - 2, 300) * zoom; canvas.width = w; canvas.style.width = w + 'px';
    const d = duration();
    // Carriles para los sonidos de los eventos (si se solapan, uno debajo de otro).
    const cl = clips(); const laneEnd = []; const LH = 22, H0 = 130;
    for (const c of cl) { const end = c.loop ? d : c.ev.t + c.dur; let ln = laneEnd.findIndex(t => t <= c.ev.t + 0.01); if (ln < 0) { ln = laneEnd.length; laneEnd.push(0); } laneEnd[ln] = end; c.lane = ln; c.end = Math.min(d, end); }
    canvas.height = H0 + (laneEnd.length ? laneEnd.length * LH + 6 : 0);
    const g = canvas.getContext('2d'), h = canvas.height;
    g.fillStyle = '#0d0d0d'; g.fillRect(0, 0, w, h);
    for (const c of cl) {
      const x0 = (c.ev.t / d) * w, x1 = (c.end / d) * w, y = H0 + 2 + c.lane * LH, hh = LH - 4;
      const col = c.item.color && c.item.color !== '#000000' ? c.item.color : '#ff9900';
      g.fillStyle = col + '55'; g.fillRect(x0, y, Math.max(2, x1 - x0), hh);
      const inf = evInfo.get(c.item.id);
      if (inf?.peaks && inf.full) {
        g.fillStyle = col; const n = inf.peaks.length; const st = Number(c.item.start) || 0; const sp = Number(c.item.speed) > 0 ? Number(c.item.speed) : 1;
        for (let x = Math.max(0, Math.floor(x0)); x < x1; x++) {
          let tt = ((x - x0) / Math.max(1, x1 - x0)) * (c.end - c.ev.t) * sp; if (c.loop && c.dur > 0) tt %= c.dur * sp;
          const i = Math.floor(((st + tt) / inf.full) * n); if (i >= n) break;
          const v = inf.peaks[i] * (hh / 2 - 1); g.fillRect(x, y + hh / 2 - v, 1, v * 2 || 1);
        }
      }
      g.fillStyle = '#fff'; g.font = 'bold 10px Montserrat, sans-serif'; g.fillText(`${c.i + 1}. ${c.item.name}${c.loop ? ' ↻' : ''}`, x0 + 3, y + 11);
    }
    segments().forEach((sg, k) => {
      const inf = trackInfo.get(sg.item.id); const x0 = (sg.start / d) * w, x1 = ((sg.start + sg.dur) / d) * w;
      g.fillStyle = SEG_COLORS[k % SEG_COLORS.length] + '55'; g.fillRect(x0, 14, x1 - x0, H0 - 28);
      if (inf?.peaks) {
        g.fillStyle = ['#b3260f', '#2d6fb5', '#2f9a52', '#8a3fb5', '#c98a1e'][k % 5];
        const n = inf.peaks.length; const off = (Number(sg.item.start) || 0) / (inf.full || 1);
        for (let x = Math.max(0, Math.floor(x0)); x < x1; x++) {
          const tt = ((x - x0) / (x1 - x0)) * sg.dur; const i = Math.floor((off + tt / (inf.full || 1)) * n); if (i >= n) break;
          // Envolvente de los fundidos entre pistas.
          let k2 = 1; if (sg.xfade && tt < sg.xfade) k2 = tt / sg.xfade;
          const nx = segments()[k + 1]; if (nx?.xfade && tt > sg.dur - nx.xfade) k2 = Math.min(k2, (sg.dur - tt) / nx.xfade);
          const v = inf.peaks[i] * (H0 / 2 - 16) * k2; g.fillRect(x, H0 / 2 - v, 1, v * 2 || 1);
        }
      }
      g.fillStyle = '#ddd'; g.font = 'bold 10px Montserrat, sans-serif'; g.fillText(`${k + 1}. ${sg.item.name}`, x0 + 4, 11);
      if (sg.xfade) { g.fillStyle = 'rgba(255,255,255,.12)'; g.fillRect(x0, 14, (sg.xfade / d) * w, H0 - 28); }
    });
    g.fillStyle = '#777'; g.font = '10px Montserrat, sans-serif';
    const step = d / zoom > 2400 ? 300 : d / zoom > 1200 ? 120 : d / zoom > 600 ? 60 : d / zoom > 120 ? 10 : d / zoom > 30 ? 5 : 1;
    for (let t = 0; t <= d; t += step) { const x = (t / d) * w; g.fillRect(x, H0 - 10, 1, 10); g.fillText(fmtT(t).replace(/\.\d+$/, ''), x + 2, H0 - 1); }
    events.forEach((e, i) => {
      const x = (e.t / d) * w; const on = sel.has(i);
      g.fillStyle = evColor(e); g.fillRect(x - (on ? 2 : 1), 14, on ? 4 : 2, h - 26);
      // Asa para arrastrar (triángulo arriba) y número.
      g.beginPath(); g.moveTo(x - 6, 14); g.lineTo(x + 6, 14); g.lineTo(x, 24); g.closePath(); g.fill();
      if (on) { g.strokeStyle = '#7fd1ff'; g.lineWidth = 2; g.strokeRect(x - 7, 13, 14, h - 24); }
      g.fillStyle = on ? '#7fd1ff' : '#fff'; g.font = 'bold 10px Montserrat, sans-serif'; g.fillText(String(i + 1), x + 5, 34);
    });
    // Barra FIN (se arrastra): lo de detrás queda en sombra y el fundido final se ve como degradado.
    { const te = endAt(), xc = (te / d) * w; const mode = f.endMode.value; const sec = Math.max(0, Number(f.endSec.value) || 0);
      const ef = mode === 'stop' || mode === 'loop' ? 0 : sec; const xe = (Math.max(0, te - ef) / d) * w;
      if (xc > xe + 1) { const grd = g.createLinearGradient(xe, 0, xc, 0); grd.addColorStop(0, 'rgba(0,0,0,0)'); grd.addColorStop(1, 'rgba(0,0,0,.75)'); g.fillStyle = grd; g.fillRect(xe, 14, xc - xe, h - 28); }
      if (xc < w) { g.fillStyle = 'rgba(0,0,0,.72)'; g.fillRect(xc, 0, w - xc, h); }
      const set = !!maxDurV(); g.fillStyle = set ? '#db0000' : '#888'; g.fillRect(Math.min(w - 3, xc - 1.5), 0, 3, h);
      const lbl = (mode === 'loop' || mode === 'loopFade' ? '↻ ' : '■ ') + 'FIN ' + fmtT(te).replace(/\.\d+$/, '');
      g.font = 'bold 11px Montserrat, sans-serif'; const tw = g.measureText(lbl).width + 10; const lx = Math.max(0, Math.min(w - tw, xc - tw / 2));
      g.fillRect(lx, h - 16, tw, 16); g.fillStyle = '#fff'; g.fillText(lbl, lx + 5, h - 4); }
    const hx = (head / d) * w; g.fillStyle = '#fff'; g.fillRect(hx - 1, 0, 2, h);
    g.beginPath(); g.moveTo(hx - 6, 0); g.lineTo(hx + 6, 0); g.lineTo(hx, 9); g.closePath(); g.fill();
    $('#tlTime', dlg).textContent = fmtT(head) + ' / ' + fmtT(duration());
    $('#tlSel', dlg).innerHTML = sel.size ? `<b>${sel.size} seleccionada(s)</b> <button type="button" data-a="dupsel">⧉ Duplicar en el cabezal</button><button type="button" data-a="delsel" class="danger">✕ Borrar</button><button type="button" data-a="nosel">Quitar selección</button>` : '';
    $('[data-a=dupsel]', dlg)?.addEventListener('click', dupSel); $('[data-a=delsel]', dlg)?.addEventListener('click', delSel); $('[data-a=nosel]', dlg)?.addEventListener('click', () => { sel.clear(); redraw(); });
  };
  const loadTrack = async (id) => {
    if (trackInfo.has(id)) return; const m = findItem(id); if (!m?.file) return;
    trackInfo.set(id, { peaks: null, full: engine.info.get(m.file)?.duration || 0 });
    const setDur = (d0) => { const mm = masters.find(x => x.id === id); if (mm) mm.dur = trackDuration(m, { info: new Map([[m.file, { duration: d0 }]]) }); };
    if (!trackInfo.get(id).full) { const d0 = await window.tsl.mediaDuration?.(m.file).catch(() => 0); if (d0 > 0 && !trackInfo.get(id).peaks) { trackInfo.set(id, { peaks: null, full: d0 }); setDur(d0); if (dlg.open) { drawTl(); drawMasters(); } } }
    const r = await window.tsl.mediaPeaks(m.file, 4000);
    if (r.error) { $('#tlInfo', dlg).textContent = 'Sin forma de onda: ' + r.error; return; }
    const mx = Math.max(0.05, ...r.peaks); trackInfo.set(id, { peaks: r.peaks.map(v => v / mx), full: r.duration });
    const mm = masters.find(x => x.id === id); if (mm) mm.dur = trackDuration(m, { info: new Map([[m.file, { duration: r.duration }]]) });
    drawTl(); drawMasters();
  };
  const drawMasters = () => {
    const box = $('#masters', dlg);
    const sg = segments();
    box.innerHTML = masters.length ? masters.map((m, k) => { const item = findItem(m.id); const s2 = sg.find(x => x.item.id === m.id); return `<div class="mrow" data-k="${k}">
      <span class="n">${k + 1}</span><span class="nm">${esc(item?.name || '(botón borrado)')}</span><span class="hint">${s2 ? `${fmtT(s2.start)} → ${fmtT(s2.start + s2.dur)}` : ''}</span>
      ${k > 0 ? `<label title="Fundido con la pista anterior">⤫ fundido <input type="number" data-x min="0" step="0.5" value="${m.xfade || 0}" style="width:64px"> s</label>` : '<span class="hint">(empieza el show)</span>'}
      <button type="button" data-up ${k ? '' : 'disabled'}>▲</button><button type="button" data-down ${k < masters.length - 1 ? '' : 'disabled'}>▼</button><button type="button" data-rm>✕</button></div>`; }).join('') : '<div class="hint">Sin pista maestra (solo eventos).</div>';
    box.querySelectorAll('.mrow').forEach(r => {
      const k = Number(r.dataset.k);
      r.querySelector('[data-x]')?.addEventListener('change', (e) => { masters[k].xfade = Math.max(0, Number(e.target.value) || 0); drawMasters(); drawTl(); });
      r.querySelector('[data-up]').onclick = () => { [masters[k - 1], masters[k]] = [masters[k], masters[k - 1]]; drawMasters(); drawTl(); };
      r.querySelector('[data-down]').onclick = () => { [masters[k + 1], masters[k]] = [masters[k], masters[k + 1]]; drawMasters(); drawTl(); };
      r.querySelector('[data-rm]').onclick = () => { masters.splice(k, 1); drawMasters(); drawTl(); };
    });
  };
  $('#addMaster', dlg).onchange = (e) => { const id = e.target.value; e.target.value = ''; if (!id) return; masters.push({ id, xfade: masters.length ? 3 : 0, dur: 0 }); drawMasters(); loadTrack(id); drawTl(); };
  // ---- Ratón en la línea de tiempo: cabezal, marcas (arrastrar / seleccionar) ----
  const tAt = (e) => { const r = canvas.getBoundingClientRect(); return Math.max(0, ((e.clientX - r.left) / r.width) * duration()); };
  const hitEvent = (e) => { const r = canvas.getBoundingClientRect(); const px = (e.clientX - r.left) * (canvas.width / r.width); let best = -1, bd = 7; events.forEach((ev, i) => { const dd = Math.abs(xOf(ev.t) - px); if (dd < bd) { bd = dd; best = i; } }); return best; };
  let drag = null;
  canvas.onpointerdown = (e) => {
    if (e.button !== 0) return; canvas.setPointerCapture(e.pointerId);
    const i = hitEvent(e); const r = canvas.getBoundingClientRect(); const px = (e.clientX - r.left) * (canvas.width / r.width); const nearHead = Math.abs(xOf(head) - px) < 6;
    if (!nearHead && Math.abs(xOf(endAt()) - px) < 7) { drag = { kind: 'end' }; return; }
    if (i >= 0 && !nearHead) {
      if (e.shiftKey && sel.size) { const ts = [...sel].map(k => events[k].t); const a = Math.min(...ts, events[i].t), b = Math.max(...ts, events[i].t); events.forEach((ev, k) => { if (ev.t >= a && ev.t <= b) sel.add(k); }); }
      else if (e.ctrlKey || e.metaKey) { if (sel.has(i)) sel.delete(i); else sel.add(i); }
      else if (!sel.has(i)) { sel.clear(); sel.add(i); }
      drag = { kind: 'ev', t0: tAt(e), orig: new Map([...sel].map(k => [k, events[k].t])), moved: false };
    } else {
      if (!e.ctrlKey) sel.clear();
      drag = { kind: 'head' }; head = tAt(e);
    }
    redraw();
  };
  canvas.onpointermove = (e) => {
    const i = hitEvent(e); const rr = canvas.getBoundingClientRect(); const nearEnd = Math.abs(xOf(endAt()) - (e.clientX - rr.left) * (canvas.width / rr.width)) < 7;
    canvas.style.cursor = drag?.kind === 'ev' ? 'grabbing' : drag?.kind === 'end' || nearEnd ? 'ew-resize' : i >= 0 ? 'grab' : 'col-resize';
    if (!drag) return;
    if (drag.kind === 'end') { const t = Math.max(1, Math.min(duration(), tAt(e))); f.maxDur.value = fmtT(Math.round(t * 10) / 10); drawTl(); $('#tlTime', dlg).textContent = 'FIN ' + fmtT(t); return; }
    if (drag.kind === 'head') { head = tAt(e); drawTl(); return; }
    const dt = tAt(e) - drag.t0; drag.moved = drag.moved || Math.abs(dt) > 0.01;
    const minT = Math.min(...drag.orig.values()); const d2 = Math.max(-minT, dt);
    for (const [k, t] of drag.orig) events[k].t = Number((t + d2).toFixed(2));
    drawTl(); $('#tlTime', dlg).textContent = '⇔ ' + (d2 >= 0 ? '+' : '') + d2.toFixed(2) + ' s';
  };
  canvas.onpointerup = canvas.onpointercancel = () => { const was = drag?.kind; if (drag?.kind === 'ev' && drag.moved) resort(); drag = null; drawTl(); if (was === 'head') dlg.__seekAfterDrag?.(); };
  // Al reordenar por tiempo, la selección sigue a sus eventos.
  const resort = () => { const picked = new Set([...sel].map(k => events[k])); events.sort((a, b) => a.t - b.t); sel.clear(); events.forEach((ev, k) => { if (picked.has(ev)) sel.add(k); }); drawEvents(); };
  const dupSel = () => {
    if (!sel.size) return; const list = [...sel].map(k => events[k]).sort((a, b) => a.t - b.t);
    const t0 = list[0].t; const span = list[list.length - 1].t - t0;
    let at = head; if (at >= t0 && at <= t0 + span + 0.01) at = t0 + span + 1; // si el cabezal está encima, justo después
    const copies = list.map(ev => ({ ...structuredClone(ev), t: Number((at + ev.t - t0).toFixed(2)) }));
    events.push(...copies); sel.clear(); events.sort((a, b) => a.t - b.t); events.forEach((ev, k) => { if (copies.includes(ev)) sel.add(k); });
    redraw(); status(`⧉ ${copies.length} evento(s) duplicado(s) en ${fmtT(at)}`);
  };
  const delSel = () => { if (!sel.size) return; events = events.filter((_, k) => !sel.has(k)); sel.clear(); redraw(); };
  f.maxDur.onchange = () => drawTl(); f.endMode.onchange = f.endSec.onchange = f.endSec.oninput = () => { syncEnd(); drawTl(); };
  $('#tlZoom', dlg).onchange = (e) => { zoom = Number(e.target.value); drawTl(); };
  wrap.addEventListener('wheel', (e) => { if (e.shiftKey) return; zoom = wheelZoom(wrap, e, zoom, (z) => { zoom = z; $('#tlZoom', dlg).value = String(z); drawTl(); }); }, { passive: false });
  $('#markFx', dlg).onchange = (e) => { markEffect = e.target.value; localStorage.setItem('tsl.markEffect', markEffect); };
  const newEv = (o = {}) => ({ t: Number(head.toFixed(2)), action: 'play', target: '', fade: 2, ...o });
  const sortEv = () => resort();
  const drawEvents = () => {
    loadEvAll();
    const box = $('#events', dlg); box.innerHTML = events.length ? '' : '<div class="hint">Sin eventos todavía.</div>';
    events.forEach((ev, i) => {
      const row = document.createElement('div'); row.className = 'step' + (sel.has(i) ? ' sel' : '');
      const isPlay = ['play', 'playFade'].includes(ev.action);
      row.innerHTML = `<input type="checkbox" data-sel ${sel.has(i) ? 'checked' : ''} title="Seleccionar (para duplicar, mover o borrar)"><span class="n" style="color:${evColor(ev)}">${i + 1}</span>
        <input type="text" data-t value="${fmtT(ev.t)}" title="Momento (min:seg.cent o segundos)" style="width:84px">
        <select data-k="action">${Object.entries(SHOW_ACTIONS).map(([k, v]) => `<option value="${k}" ${k === ev.action ? 'selected' : ''}>${v}</option>`).join('')}</select>
        ${targetCell(ev, it.id)}
        ${isPlay ? `<label title="Volumen de este evento (vacío = el del botón)">🔊 <input type="number" data-k="vol" min="0" max="150" placeholder="—" value="${ev.vol ?? ''}" style="width:60px">%</label>` : ''}
        <label title="Duración del fundido">fade <input type="number" data-k="fade" min="0" step="0.1" value="${ev.fade ?? 2}"></label>
        <button type="button" data-a="go" title="Llevar el cabezal aquí">⏵</button><button type="button" data-a="dup" title="Duplicar en el cabezal">⧉</button><button type="button" data-a="rm">✕</button>`;
      bindRow(row, ev, () => { drawEvents(); drawTl(); });
      $('[data-k=target]', row)?.addEventListener('change', () => { loadEv(ev.target); drawTl(); });
      $('[data-sel]', row).onchange = (e) => { if (e.target.checked) sel.add(i); else sel.delete(i); row.classList.toggle('sel', e.target.checked); drawTl(); };
      $('[data-t]', row).onchange = (e) => { ev.t = Math.max(0, parseT(e.target.value)); sortEv(); drawTl(); };
      $('[data-a=go]', row).onclick = () => seekTo(ev.t);
      $('[data-a=dup]', row).onclick = () => { sel.clear(); sel.add(i); dupSel(); };
      $('[data-a=rm]', row).onclick = () => { events.splice(i, 1); sel.clear(); redraw(); };
      box.appendChild(row);
    });
  };
  const redraw = () => { drawEvents(); drawTl(); };
  const addAt = (o) => { events.push(newEv(o)); sortEv(); drawTl(); };
  $('[data-a=addev]', dlg).onclick = () => addAt({});
  $('[data-a=addflash]', dlg).onclick = () => addAt({ action: 'light', effect: 'flashLong', lights: ['all'] });
  $('[data-a=addend]', dlg).onclick = () => { addAt({ action: 'light', effect: 'blackout', lights: ['all'] }); addAt({ action: 'fadeAll', fade: 3 }); };
  const collect = () => ({ ...it, name: f.name.value.trim() || 'Show', color, key, left: f.left.value, right: f.right.value, locked: f.locked.checked, icon: getIcon(),
    masters: structuredClone(masters), master: masters[0]?.id || '', repeat: Number(f.repeat.value), limit: f.limit.value, maxDur: maxDurV(), loopFade: Math.max(0, Number(f.loopFade.value) || 0), endFade: Math.max(0, Number(f.endFade.value) || 0), events: structuredClone(events).sort((a, b) => a.t - b.t), duration: maxDurV() || natural() });
  // Escucha con los eventos reales, desde la línea blanca (cabezal). Espacio = escuchar / pausar ahí.
  // En pausa la línea se puede mover: al continuar, suena desde donde la dejes.
  let raf = 0, playTok = 0;
  const follow = () => {
    cancelAnimationFrame(raf);
    const st = sequencer.showTime(tmpId);
    if (!st) { setPauseLbl(); drawTl(); return; }
    if (!drag && !sequencer.isPaused(tmpId)) head = st.t;
    drawTl(); raf = requestAnimationFrame(follow);
  };
  const setPauseLbl = () => { const b = $('[data-a=pauseplay]', dlg); if (b) b.textContent = sequencer.isPaused(tmpId) ? '▶ Continuar' : '⏸ Pausar'; };
  const stopPlay = () => { playTok++; cancelAnimationFrame(raf); sequencer.stop(tmpId, true, 0.3); setPauseLbl(); };
  const playFrom = async (t) => {
    stopPlay(); const tok = playTok; engine.resumeAll(); head = Math.max(0, t);
    const tmp = { ...collect(), id: tmpId, repeat: 0 };
    await sequencer.startShow(tmp, { from: head });
    if (tok !== playTok || !dlg.open) { if (tok === playTok) sequencer.stop(tmpId, true, 0.05); return; }
    setPauseLbl(); follow();
  };
  const pausedAt = () => sequencer.isPaused(tmpId) ? sequencer.showTime(tmpId)?.t : null;
  // Pausar: se queda la línea donde estaba sonando. Continuar: si has movido la línea, suena desde allí.
  const togglePlay = () => {
    if (!sequencer.isRunning(tmpId)) return playFrom(head);
    if (!sequencer.isPaused(tmpId)) { sequencer.pauseShow(tmpId, true); head = sequencer.showTime(tmpId)?.t ?? head; setPauseLbl(); drawTl(); return; }
    const at = pausedAt();
    if (at != null && Math.abs(at - head) < 0.03) { sequencer.pauseShow(tmpId, false); setPauseLbl(); follow(); return; }
    return playFrom(head);
  };
  // Mover la línea mientras suena = seguir sonando desde allí.
  const seekTo = (t) => { head = Math.max(0, Math.min(duration(), t)); if (sequencer.isRunning(tmpId) && !sequencer.isPaused(tmpId)) playFrom(head); else drawTl(); };
  dlg.__seekAfterDrag = () => { if (sequencer.isRunning(tmpId) && !sequencer.isPaused(tmpId)) playFrom(head); };
  $('[data-a=play]', dlg).onclick = () => playFrom(head);
  $('[data-a=pauseplay]', dlg).onclick = () => { if (sequencer.isRunning(tmpId)) togglePlay(); };
  $('[data-a=stopplay]', dlg).onclick = stopPlay;
  const typing = (e) => e.target.matches?.('input:not([type=checkbox]):not([type=radio]):not([type=range]), select, textarea, [contenteditable]') || !!$('.keycap.listening', dlg);
  const onKey = (e) => {
    if (!dlg.open || typing(e)) return;
    if (e.code === 'Space') { e.preventDefault(); e.stopPropagation(); if (!e.repeat) togglePlay(); return; }
    if (e.code === 'Home') { e.preventDefault(); return seekTo(0); }
    if ((e.code === 'ArrowLeft' || e.code === 'ArrowRight') && !e.ctrlKey && !e.altKey) { e.preventDefault(); return seekTo(head + (e.code === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 5 : 1)); }
    if (sel.size && e.ctrlKey && e.code === 'KeyD') { e.preventDefault(); e.stopPropagation(); return dupSel(); }
    if (sel.size && (e.code === 'Delete' || e.code === 'Backspace')) { e.preventDefault(); e.stopPropagation(); return delSel(); }
    if (!sequencer.isRunning(tmpId) || sequencer.isPaused(tmpId)) return;
    const t = sequencer.showTime(tmpId)?.t; if (t == null) return;
    if (e.code === 'KeyM') { e.preventDefault(); events.push({ t: Number(t.toFixed(2)), action: 'light', effect: markEffect, lights: ['all'], fade: 2 }); sortEv(); status(`Marca de luz en ${fmtT(t)}`); }
    if (e.code === 'KeyN') { e.preventDefault(); events.push({ t: Number(t.toFixed(2)), action: 'play', target: '', fade: 2 }); sortEv(); status(`Marca en ${fmtT(t)}: elige qué lanza`); }
  };
  // Que el Espacio no «pulse» también el botón o la casilla que tenga el foco.
  const onKeyUp = (e) => { if (dlg.open && e.code === 'Space' && !typing(e)) { e.preventDefault(); e.stopPropagation(); } };
  window.addEventListener('keydown', onKey, true); window.addEventListener('keyup', onKeyUp, true);
  drawMasters(); drawEvents(); masters.forEach(m => loadTrack(m.id)); setTimeout(drawTl, 30);
  dlg.querySelector('[data-a=test]').onclick = () => playFrom(head);
  bindCommon(dlg, it, collect, isNew);
  dlg.onclose = () => {
    stopPlay(); window.removeEventListener('keydown', onKey, true); window.removeEventListener('keyup', onKeyUp, true); delete dlg.__seekAfterDrag;
    if (dlg.returnValue === 'ok') { Object.assign(it, collect()); dirty(); render(); }
  };
  dlg.returnValue = ''; dlg.showModal();
  dlg.__show = { sel, events: () => events, masters: () => masters, setHead: (t) => { head = t; drawTl(); }, head: () => head, zoom: () => zoom, dupSel, segments, togglePlay, playFrom, seekTo };  // para pruebas automáticas
}

// ---------------- Philips Hue: vincular el puente ----------------
async function hueDialog() {
  const dlg = $('#dlgOutputs');
  const draw = async (msg = '') => {
    await lights.refresh().catch(() => {});
    dlg.innerHTML = `<form method="dialog" class="dlg"><header>💡 Philips <em>Hue</em></header><div class="body">
      ${lights.paired ? `<div class="hint">Conectado al puente <b>${esc(lights.ip)}</b>. ${lights.list.length} luces.</div>
        <div class="list">${lights.list.map(l => `<div class="li"><span>${esc(l.name)} ${l.reachable ? '' : '<i style="color:var(--red)">(sin conexión)</i>'} ${l.color ? '🎨' : '⚪'}</span><button type="button" data-flash="${l.id}">⚡ Probar</button></div>`).join('') || '<div class="hint">No se han encontrado luces.</div>'}</div>
        <div class="inline"><button type="button" data-a="fxed">🎛 Mis efectos</button><button type="button" data-a="panel">🎚 Panel en directo</button><button type="button" data-a="flashall">⚡ Relámpago en todas</button><button type="button" data-a="restore">↩ Luces normales</button><button type="button" data-a="refresh">Actualizar</button><button type="button" class="danger" data-a="forget">Olvidar este puente</button></div>`
      : `<div class="hint">El PC y el puente Hue tienen que estar en la <b>misma red</b> (WiFi o cable). 1) Pulsa «Buscar puente» o escribe su IP (la ves en la app Hue › Ajustes › Puentes Hue). 2) <b>Pulsa el botón redondo del puente</b> y en menos de 30 s dale a «Vincular».</div>
        <div class="form"><label>IP del puente</label><div class="inline"><input type="text" id="hueIp" placeholder="192.168.1.20" value="${esc(lights.ip || '')}" style="flex:1"><button type="button" data-a="discover">Buscar puente</button></div>
        <label></label><div id="found" class="inline"></div>
        <label></label><button type="button" class="danger" data-a="pair">Vincular (después de pulsar el botón del puente)</button></div>`}
      <div class="hint" id="hueMsg" style="color:var(--orange)">${esc(msg)}</div>
      <div class="hint">Las luces se controlan en tu red local, sin internet. Hue admite unas 10 órdenes por segundo: con muchas luces los efectos rápidos (fluorescente, estroboscopio) se reparten entre ellas.</div>
    </div><footer><button value="ok" class="danger">Cerrar</button></footer></form>`;
    const q = (s) => dlg.querySelector(s);
    q('[data-a=discover]')?.addEventListener('click', async () => {
      q('#hueMsg').textContent = 'Buscando…';
      const r = await window.tsl.hue.discover();
      if (r.error || !r.length) { q('#hueMsg').textContent = 'No he encontrado ningún puente. Escribe su IP a mano.'; return; }
      q('#found').innerHTML = r.map(b => `<button type="button" data-ip="${esc(b.ip)}">${esc(b.ip)}</button>`).join('');
      q('#found').querySelectorAll('[data-ip]').forEach(b => b.onclick = () => { q('#hueIp').value = b.dataset.ip; });
      if (r.length === 1) q('#hueIp').value = r[0].ip;
      q('#hueMsg').textContent = `Encontrado(s): ${r.length}. Ahora pulsa el botón del puente y «Vincular».`;
    });
    q('[data-a=pair]')?.addEventListener('click', async () => {
      const ip = q('#hueIp').value.trim(); if (!ip) { q('#hueMsg').textContent = 'Escribe la IP del puente.'; return; }
      q('#hueMsg').textContent = 'Vinculando…';
      const r = await window.tsl.hue.pair(ip);
      if (r.ok) { status('💡 Philips Hue vinculado'); draw('¡Vinculado! Ya puedes usar luces en los botones.'); }
      else q('#hueMsg').textContent = r.error || 'No se pudo vincular';
    });
    dlg.querySelectorAll('[data-flash]').forEach(b => b.onclick = () => lights.start('test', { effect: 'flashShort', lights: [b.dataset.flash] }));
    q('[data-a=fxed]')?.addEventListener('click', () => { dlg.close(); effectsDialog(); });
    q('[data-a=panel]')?.addEventListener('click', () => { dlg.close(); toggleHuePanel(true); });
    q('[data-a=flashall]')?.addEventListener('click', () => lights.start('test', { effect: 'flashLong', lights: ['all'] }));
    q('[data-a=restore]')?.addEventListener('click', () => normalLights());
    q('[data-a=refresh]')?.addEventListener('click', () => draw());
    q('[data-a=forget]')?.addEventListener('click', async () => { if (await window.tsl.confirm({ message: '¿Olvidar el puente Hue?', detail: 'Tendrás que volver a vincularlo.' }) === 0) { await window.tsl.hue.forget(); draw(); } });
  };
  await draw();
  dlg.onclose = () => render();
  dlg.returnValue = ''; dlg.showModal();
}

// ---------------- Tarjeta de sonido: perfiles 5.1 / estéreo ----------------
let profiles = null;
async function applyAudioProfile(profile, { quiet = false } = {}) {
  if (window.tsl.platform !== 'win32' || !profile || profile === 'none') return null;
  const r = await window.tsl.audio.applyProfile(profile);
  if (r.error || !r.ok) { if (!quiet) status('Tarjeta: ' + (r.error || 'no se pudo aplicar')); return r; }
  // Reabre las salidas «Predeterminado de Windows» para que usen la nueva.
  for (const o of engine.outputs.values()) if ((o.cfg.deviceId || 'default') === 'default') await o.open();
  engine.decoded.clear(); renderMeters(); renderGrid();
  const want = profiles?.[profile]?.channels || 0;
  const got = r.device?.channels || 0;
  r.mismatch = want && got && got < want;
  status(`🔌 Salida: ${r.device.name} · ${got ? got + ' canales' : ''}${r.mismatch ? ' — ¡falta poner la tarjeta en 5.1!' : ''}`);
  return r;
}
async function autoAudioProfile() {
  const p = state.project.settings.audioProfile;
  if (!p || p === 'none' || window.tsl.platform !== 'win32') return;
  profiles ||= await window.tsl.audio.profiles();
  const r = await applyAudioProfile(p, { quiet: true });
  if (r?.mismatch) audioProfileDialog(r);
}
async function audioProfileDialog(last = null) {
  profiles ||= await window.tsl.audio.profiles();
  const dlg = $('#dlgOutputs');
  const set = state.project.settings;
  const win = window.tsl.platform === 'win32';
  const draw = async (res = last) => {
    let devs = [];
    if (win) { const d = await window.tsl.audio.devices(); devs = Array.isArray(d) ? d : []; }
    const prof = profiles[set.audioProfile || 'none'];
    dlg.innerHTML = `<form method="dialog" class="dlg"><header>🔌 Tarjeta de <em>sonido</em> del proyecto</header><div class="body">
      <div class="hint">Elige cómo sale el sonido en este proyecto. Al abrirlo, el programa pone como salida de Windows la que toca (óptica o analógica de la Sound Blaster X4) y al cerrar el programa vuelve a dejar la que había.</div>
      <div class="form"><label>Montaje</label><select id="prof">${Object.entries(profiles).map(([k, v]) => `<option value="${k}" ${k === (set.audioProfile || 'none') ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}</select></div>
      ${res?.device ? `<div class="hint">Salida actual: <b>${esc(res.device.name)}</b> · ${res.device.channels || '?'} canales ${res.mismatch ? '<b style="color:var(--red)">— la tarjeta no está en 5.1</b>' : '✔'}</div>` : ''}
      ${prof?.steps?.length ? `<h4>Pasos en Creative App (una vez por montaje)</h4><ol class="checklist">${prof.steps.map(s => `<li>${esc(s)}</li>`).join('')}</ol>` : ''}
      ${win ? `<h4>Salidas de Windows</h4><div class="list">${devs.map(d => `<div class="li"><span>${d.default ? '★ ' : ''}${esc(d.name)}</span><span class="hint">${d.channels || '?'} canales</span></div>`).join('') || '<div class="hint">No se pudieron leer.</div>'}</div>` : '<div class="hint">El cambio automático de salida solo funciona en Windows.</div>'}
      <div class="hint">Creative App no permite que otros programas cambien sus ajustes (5.1, Dolby Digital Live…). Por eso, si falta algo, el programa te avisa y te abre Creative App con los pasos a la vista. Con la tarjeta ya en 5.1, el cambio entre óptico y analógico sí es automático.</div>
    </div><footer><button type="button" class="left" data-a="creative">Abrir Creative App</button><button type="button" data-a="mmsys">Sonido de Windows</button><button type="button" data-a="apply">Aplicar ahora</button><button value="ok" class="danger">Cerrar</button></footer></form>`;
    $('#prof', dlg).onchange = (e) => { set.audioProfile = e.target.value; dirty(); draw(null); };
    $('[data-a=apply]', dlg).onclick = async () => { const r = await applyAudioProfile(set.audioProfile); draw(r); };
    $('[data-a=mmsys]', dlg).onclick = () => window.tsl.audio.open('mmsys');
    $('[data-a=creative]', dlg).onclick = async () => {
      let lnk = localStorage.getItem('tsl.creativeLnk');
      let ok = await window.tsl.audio.open('creative', lnk);
      if (!ok) { lnk = await window.tsl.audio.pickShortcut(); if (lnk) { localStorage.setItem('tsl.creativeLnk', lnk); ok = await window.tsl.audio.open('creative', lnk); } }
      if (!ok) status('No pude abrir Creative App. Elige su acceso directo.');
    };
  };
  await draw();
  dlg.onclose = () => render();
  dlg.returnValue = ''; if (!dlg.open) dlg.showModal();
}

// ---------------- Aspecto: fondo de pantalla ----------------
// Borde de los botones que están en marcha (sonido o luz): color y pulso configurables.
function applyActiveStyle() {
  const s = state.project.settings; const c = /^#[0-9a-f]{6}$/i.test(s.activeColor || '') ? s.activeColor : '#2f8cff';
  document.documentElement.style.setProperty('--act', c);
  document.documentElement.style.setProperty('--act-speed', (Number(s.activeSpeed) || 1.1) + 's');
  document.body.classList.toggle('act-pulse', s.activePulse !== false);
  document.body.classList.toggle('act-custom', s.activeStyle !== 'classic');
}
const VIDEO_BG = /\.(mp4|webm|mov|m4v|mkv|ogv)$/i;
const isVideoBg = (f) => VIDEO_BG.test(String(f || ''));
// Proyecto en estéreo o en 5.1 (⚙ Configuración): en estéreo todo sale a 2 canales y se ocultan
// las opciones de altavoces, movimiento surround y matriz; en 5.1 se muestran.
function applyFormat() {
  const f = state.project.settings.format === 'stereo' ? 'stereo' : '51';
  document.body.classList.toggle('fmt-stereo', f === 'stereo'); document.body.classList.toggle('fmt-51', f === '51');
  if (engine.forceStereo !== (f === 'stereo')) {
    engine.forceStereo = f === 'stereo'; engine.stopAll(0);
    Promise.all([...engine.outputs.values()].map(o => o.open())).then(() => { engine.decoded?.clear?.(); renderMeters(); renderGrid(); });
  }
}
function applyBackground() {
  const s = state.project.settings, w = $('#gridWrap'), v = $('#bgVideo');
  const dim = Math.max(0, Math.min(95, Number(s.bgDim ?? 55))) / 100;
  const video = s.background && isVideoBg(s.background);
  // Vídeo de fondo: detrás de los botones, en bucle y sin sonido, con el mismo oscurecido.
  if (video) {
    const url = mediaUrl(s.background);
    if (v.dataset.src !== url) { v.dataset.src = url; v.src = url; }
    v.hidden = false; v.style.objectFit = s.bgFit === 'tile' ? 'contain' : 'cover'; v.play().catch(() => {});
    w.style.backgroundImage = ''; w.style.backgroundColor = `rgba(0,0,0,${dim})`; w.classList.add('has-bg');
  } else {
    if (!v.hidden) { v.pause(); v.removeAttribute('src'); delete v.dataset.src; v.load(); v.hidden = true; }
    w.style.backgroundColor = '';
    if (s.background) {
      w.style.backgroundImage = `linear-gradient(rgba(0,0,0,${dim}), rgba(0,0,0,${dim})), url("${mediaUrl(s.background)}")`;
      w.style.backgroundSize = s.bgFit === 'tile' ? 'auto' : 'cover'; w.style.backgroundRepeat = s.bgFit === 'tile' ? 'repeat' : 'no-repeat';
      w.style.backgroundPosition = 'center'; w.classList.add('has-bg');
    } else { w.style.backgroundImage = ''; w.classList.remove('has-bg'); }
  }
  document.body.classList.toggle('video-bg', !!video);
  document.documentElement.style.setProperty('--icon-size', (Number(s.iconSize) || 34) + 'px');
  document.documentElement.style.setProperty('--pad-alpha', s.background ? (Number(s.padAlpha ?? 85) / 100) : 1);
  applyActiveStyle(); applyFormat();
  if (!$('#showMode').hidden) renderShowMode();
}
function appearanceDialog() {
  const dlg = $('#dlgOutputs'); const s = state.project.settings;
  const draw = () => {
    dlg.innerHTML = `<form method="dialog" class="dlg"><header>🖼 Aspecto del <em>proyecto</em></header><div class="body"><div class="form">
      <label>Fondo de pantalla</label><div class="inline"><span class="fileinfo" style="flex:1;word-break:break-all">${s.background ? (isVideoBg(s.background) ? '🎞 ' : '🖼 ') : ''}${esc(s.background || 'ninguno')}</span><button type="button" data-a="bg">Elegir imagen o vídeo…</button><button type="button" data-a="nobg">Quitar</button></div>
      <label></label><div class="hint">El vídeo se repite en bucle y sin sonido detrás de los botones (también en el Modo Show). En el móvil se ve el fondo solo si es una imagen.</div>
      <label>Oscurecer fondo</label><div class="inline"><input type="range" id="bgDim" min="0" max="95" value="${s.bgDim ?? 55}" style="flex:1"><span id="bgDimV">${s.bgDim ?? 55}%</span></div>
      <label>Ajuste</label><select id="bgFit"><option value="cover" ${s.bgFit !== 'tile' ? 'selected' : ''}>Llenar la pantalla</option><option value="tile" ${s.bgFit === 'tile' ? 'selected' : ''}>Mosaico</option></select>
      <label>Opacidad de botones</label><div class="inline"><input type="range" id="padA" min="30" max="100" value="${s.padAlpha ?? 85}" style="flex:1"><span id="padAV">${s.padAlpha ?? 85}%</span></div>
      <label>Tamaño de iconos</label><div class="inline"><input type="range" id="icoS" min="16" max="96" value="${s.iconSize ?? 34}" style="flex:1"><span id="icoSV">${s.iconSize ?? 34}px</span></div>
      <label></label><div class="hint">Los iconos se ponen en cada botón (modo Editar › clic en el botón › Icono): emojis de terror o tu propia imagen (PNG con transparencia queda genial).</div>
      <label>Botón en marcha</label><select id="actStyle"><option value="color" ${s.activeStyle !== 'classic' ? 'selected' : ''}>Borde de color propio</option><option value="classic" ${s.activeStyle === 'classic' ? 'selected' : ''}>Rojo clásico (como antes)</option></select>
      <label>Color del borde</label><div class="inline"><input type="color" id="actColor" value="${esc(s.activeColor || '#2f8cff')}"><label class="inline"><input type="checkbox" id="actPulse" ${s.activePulse !== false ? 'checked' : ''}> Pulsante</label> velocidad <input type="range" id="actSpeed" min="0.4" max="3" step="0.1" value="${Number(s.activeSpeed) || 1.1}" style="flex:1"><span id="actSpeedV">${Number(s.activeSpeed) || 1.1} s</span></div>
      <label></label><div class="inline"><span class="hint">Así se ve:</span><div class="pad playing act-demo" style="--pad-color:#5c0d07;min-height:44px;width:140px"><div class="name">Grito</div><div class="progress" style="width:40%"></div></div></div>
    </div></div><footer><button value="ok" class="danger">Cerrar</button></footer></form>`;
    $('[data-a=bg]', dlg).onclick = async () => { const f = await window.tsl.pickBackground(); if (f) { s.background = f; dirty(); applyBackground(); draw(); } };
    $('[data-a=nobg]', dlg).onclick = () => { s.background = ''; dirty(); applyBackground(); draw(); };
    $('#bgDim', dlg).oninput = (e) => { s.bgDim = Number(e.target.value); $('#bgDimV', dlg).textContent = s.bgDim + '%'; applyBackground(); dirty(); };
    $('#bgFit', dlg).onchange = (e) => { s.bgFit = e.target.value; applyBackground(); dirty(); };
    $('#padA', dlg).oninput = (e) => { s.padAlpha = Number(e.target.value); $('#padAV', dlg).textContent = s.padAlpha + '%'; applyBackground(); dirty(); };
    $('#actStyle', dlg).onchange = (e) => { s.activeStyle = e.target.value; applyActiveStyle(); dirty(); };
    $('#actColor', dlg).oninput = (e) => { s.activeColor = e.target.value; applyActiveStyle(); dirty(); };
    $('#actPulse', dlg).onchange = (e) => { s.activePulse = e.target.checked; applyActiveStyle(); dirty(); };
    $('#actSpeed', dlg).oninput = (e) => { s.activeSpeed = Number(e.target.value); $('#actSpeedV', dlg).textContent = s.activeSpeed + ' s'; applyActiveStyle(); dirty(); };
    $('#icoS', dlg).oninput = (e) => { s.iconSize = Number(e.target.value); $('#icoSV', dlg).textContent = s.iconSize + 'px'; document.documentElement.style.setProperty('--icon-size', s.iconSize + 'px'); dirty(); };
  };
  draw();
  dlg.onclose = () => render();
  dlg.returnValue = ''; dlg.showModal();
}

// ---------------- Mis efectos de luz (editor) ----------------
// Efectos del proyecto (custom:ID) y de la biblioteca personal, comunes a todos los proyectos (lib:ID).
let libSaveT = 0;
const saveLibrary = () => { clearTimeout(libSaveT); libSaveT = setTimeout(() => window.tsl.storeSet('efectos', state.library), 300); };
function effectsDialog(onDone) {
  const dlg = $('#dlgCategory');
  const proj = state.project.hueEffects;
  let cur = proj[0] || state.library[0] || null;
  const where = (e) => proj.includes(e) ? proj : state.library;
  const draw = () => {
    const opt = (e, pre) => `<option value="${pre}:${e.id}" ${cur === e ? 'selected' : ''}>🎛 ${esc(e.name)}</option>`;
    dlg.innerHTML = `<form method="dialog" class="dlg wide fxdlg"><header>🎛 Mis <em>efectos</em> de luz</header><div class="body">
      <div class="hint">Escribe órdenes sencillas en español, una por línea. Es gratis y sin internet: el programa entiende su propio lenguaje y, si te equivocas, te sugiere cómo escribirlo. Haz clic en cualquier ejemplo de la derecha para añadirlo.</div>
      <div class="inline"><select id="fxSel" style="flex:1">${proj.length ? `<optgroup label="Este proyecto">${proj.map(e => opt(e, 'custom')).join('')}</optgroup>` : ''}${state.library.length ? `<optgroup label="Mi biblioteca (todos los proyectos)">${state.library.map(e => opt(e, 'lib')).join('')}</optgroup>` : ''}${!proj.length && !state.library.length ? '<option value="">(todavía no hay efectos)</option>' : ''}</select>
        <button type="button" data-a="new">+ Nuevo</button><button type="button" data-a="dup" ${cur ? '' : 'disabled'}>Duplicar</button><button type="button" class="danger" data-a="del" ${cur ? '' : 'disabled'}>Borrar</button></div>
      ${cur ? `<div class="form"><label>Nombre</label><input type="text" id="fxName" value="${esc(cur.name)}">
        <label>Guardado en</label><div class="hint">${where(cur) === proj ? 'Este proyecto' : '⭐ Tu biblioteca: disponible en todos tus proyectos'}</div>
        <label>Probar en</label><div class="inline"><select id="fxLights" style="flex:1">${dmx.hasFixtures() ? '<option value="none">— ninguna luz Hue —</option>' : ''}${lightsSelectOptions(['all'])}</select>${dmx.hasFixtures() ? `<select id="fxDmx" style="flex:1"><option value="">— ningún aparato DMX —</option>${dmx.fixtureOptions(['all'])}</select>` : ''}</div>
        <label></label><div class="hint">El mismo efecto vale para las <b>Hue</b> y para los focos y cabezas <b>DMX</b>: al usarlo en un botón eliges dónde. En DMX los cambios rápidos (relámpagos, parpadeos) salen al instante.${dmx.hasFixtures() ? ' Para cabezas móviles: «posición Centro» (una escena guardada) y «gobo 2».' : ''}</div></div>
        <div class="fx-cols"><div><textarea id="fxText" rows="13" spellcheck="false">${esc(cur.text ?? stepsToText(cur))}</textarea><div id="fxLines" class="fx-lines"></div></div>
          <div class="fx-side">${EXAMPLES.map(([t, ex]) => `<b>${esc(t)}</b>${ex.map(x => `<code data-ins="${esc(x)}" title="Añadir">${esc(x)}</code>`).join('')}`).join('')}
          <b>Ejemplos completos</b>${Object.keys(FX_EXAMPLES).map(k => `<code data-ex="${esc(k)}">${esc(k)}</code>`).join('')}</div></div>
        <div class="inline"><button type="button" data-a="test">▶ Probar</button><button type="button" data-a="stop">■ Parar</button>
          ${where(cur) === proj ? '<button type="button" data-a="tolib">⭐ Guardar en mi biblioteca</button>' : '<button type="button" data-a="toproj">Copiar a este proyecto</button>'}</div>` : '<div class="hint">Pulsa «+ Nuevo» para crear tu primer efecto.</div>'}
    </div><footer><button type="button" class="left" data-a="imp">⬇ Importar…</button><button type="button" data-a="exp" ${cur ? '' : 'disabled'}>⬆ Exportar este</button><button type="button" data-a="manage">📚 Gestionar mi biblioteca…</button><button type="button" data-a="expall">⬆ Exportar biblioteca</button><button value="ok" class="danger">Cerrar</button></footer></form>`;
    const q = (x) => dlg.querySelector(x);
    q('#fxSel').onchange = (e) => { saveCur(); const [pre, id] = e.target.value.split(':'); cur = (pre === 'lib' ? state.library : proj).find(x => x.id === id) || null; draw(); };
    q('[data-a=new]').onclick = () => { saveCur(); cur = { id: uid(), name: 'Efecto ' + (proj.length + 1), text: 'rojo 100% en 1 s\nespera 0,5 s\napaga en 1 s\nespera 0,5-2 s\nbucle' }; proj.push(cur); compile(); draw(); };
    q('[data-a=dup]').onclick = () => { saveCur(); const c = { ...structuredClone(cur), id: uid(), name: cur.name + ' (copia)' }; where(cur).push(c); cur = c; persist(); draw(); };
    q('[data-a=del]').onclick = async () => {
      if (await window.tsl.confirm({ message: `¿Borrar «${cur.name}»?`, detail: 'Los botones que lo usen se quedarán sin luz.' }) !== 0) return;
      const l = where(cur); l.splice(l.indexOf(cur), 1); persist(); cur = proj[0] || state.library[0] || null; draw();
    };
    q('[data-a=imp]').onclick = async () => {
      const d = await window.tsl.importJson({ title: 'Efectos de luz', ext: 'tslfx' }); if (!d) return;
      const list = d.error ? null : (d.effects || (d.steps ? [d] : null));
      if (!list) { status(d.error || 'Ese archivo no tiene efectos de luz.'); return; }
      const clash = list.filter(e => state.library.some(x => x.name.trim().toLowerCase() === String(e.name || '').trim().toLowerCase()));
      let mode = 'copy';
      if (clash.length) {
        const r = await window.tsl.confirm({ message: `${clash.length} efecto(s) ya existen en tu biblioteca con el mismo nombre`, detail: clash.map(e => '· ' + e.name).join('\n') + '\n\n¿Sobrescribirlos o añadirlos como copias?', buttons: ['Sobrescribir', 'Cancelar', 'Añadir como copias'] });
        if (r === 1) return; mode = r === 0 ? 'over' : 'copy';
      }
      for (const e of list) {
        const same = state.library.find(x => x.name.trim().toLowerCase() === String(e.name || '').trim().toLowerCase());
        if (same && mode === 'over') Object.assign(same, { ...e, id: same.id });
        else state.library.push({ ...e, id: uid(), name: same ? uniqueName(e.name, state.library) : e.name });
      }
      saveLibrary(); cur = state.library[state.library.length - 1]; status(`⬇ ${list.length} efecto(s) importados a tu biblioteca`); draw();
    };
    const exp = (effects, name) => window.tsl.exportJson({ title: 'Efectos de luz', name, ext: 'tslfx', data: { format: 'tsl-effects', version: 1, author: 'Sergio Moral', effects: effects.map(({ id, ...e }) => e) } }).then(f => f && status('⬆ Exportado: ' + f));
    q('[data-a=exp]').onclick = () => { saveCur(); exp([cur], cur.name + '.tslfx'); };
    q('[data-a=expall]').onclick = () => { saveCur(); exp(state.library.length ? state.library : proj, 'Mis efectos.tslfx'); };
    q('[data-a=manage]').onclick = () => { saveCur(); manageLibrary(() => { cur = proj.includes(cur) || state.library.includes(cur) ? cur : (proj[0] || state.library[0] || null); draw(); }); };
    if (!cur) return;
    const ta = q('#fxText');
    ta.oninput = () => {
      const r = compile();
      q('#fxLines').innerHTML = `<div class="${r.errors.length ? 'bad' : 'good'}">${r.errors.length ? '⚠ Revisa las líneas marcadas' : `✔ ${cur.steps.length} pasos${cur.loop ? ', en bucle' : cur.repeat > 1 ? `, se repite ${cur.repeat} veces` : ''}`}</div>`
        + (r.info || []).filter(x => !x.ok || x.as).map(x => x.ok
          ? `<div class="good">Línea ${x.n}: entendido como <code data-fix="${x.n}" data-to="${esc(x.as)}">${esc(x.as)}</code></div>`
          : `<div class="bad">${esc(x.msg)}. Ejemplos: <code>rojo 80% en 2 s</code> · <code>espera 0,5 s</code> · <code>apaga en 3 s</code></div>`).join('');
      q('#fxLines').querySelectorAll('[data-fix]').forEach(c => c.onclick = () => {
        const lines = ta.value.split('\n'); let k = 0;
        ta.value = lines.map(l => (l.trim() && !l.trim().startsWith('//') && ++k === Number(c.dataset.fix)) ? c.dataset.to : l).join('\n'); ta.oninput();
      });
    };
    q('#fxName').oninput = () => { cur.name = q('#fxName').value; persist(); };
    q('[data-a=test]').onclick = () => { compile(); lights.stop('fxtest', true); const v = q('#fxLights').value; const dv = q('#fxDmx')?.value; lights.start('fxtest', { effect: (where(cur) === proj ? 'custom:' : 'lib:') + cur.id, lights: v === 'all' ? ['all'] : v.split(','), dmxAlso: dv ? (dv === 'all' ? ['all'] : dv.split(',')) : undefined }); };
    q('[data-a=stop]').onclick = () => lights.stop('fxtest', true);
    q('[data-a=tolib]')?.addEventListener('click', async () => {
      saveCur();
      // Mismo nombre que uno de tu biblioteca: pregunta si sobrescribirlo.
      const same = state.library.find(e => e.name.trim().toLowerCase() === cur.name.trim().toLowerCase());
      if (same) {
        const r = await window.tsl.confirm({ message: `Ya tienes «${same.name}» en tu biblioteca. ¿Quieres sobrescribirlo?`, detail: 'Sobrescribir cambia ese efecto en todos tus proyectos (los botones que lo usan siguen funcionando). «Guardar como copia» lo añade con otro nombre.', buttons: ['Sobrescribir', 'Cancelar', 'Guardar como copia'] });
        if (r === 1) return;
        if (r === 0) { Object.assign(same, { ...structuredClone(cur), id: same.id, name: same.name }); saveLibrary(); status(`⭐ «${same.name}» sobrescrito en tu biblioteca`); return draw(); }
        state.library.push({ ...structuredClone(cur), id: uid(), name: uniqueName(cur.name, state.library) });
      } else state.library.push({ ...structuredClone(cur), id: uid() });
      saveLibrary(); status(`⭐ «${cur.name}» guardado en tu biblioteca: ya sale en todos tus proyectos`); draw();
    });
    q('[data-a=toproj]')?.addEventListener('click', () => { saveCur(); const c = { ...structuredClone(cur), id: uid() }; proj.push(c); cur = c; dirty(); draw(); });
    dlg.querySelectorAll('[data-ins]').forEach(c => c.onclick = () => { ta.value = ta.value.replace(/\s*$/, '') + (ta.value.trim() ? '\n' : '') + c.dataset.ins; ta.oninput(); ta.focus(); });
    dlg.querySelectorAll('[data-ex]').forEach(c => c.onclick = () => { ta.value = FX_EXAMPLES[c.dataset.ex]; ta.oninput(); });
    ta.oninput();
  };
  const persist = () => { if (cur && state.library.includes(cur)) saveLibrary(); dirty(); };
  const compile = () => {
    if (!cur) return { errors: [] };
    const txt = dlg.querySelector('#fxText')?.value ?? cur.text ?? '';
    const r = parseEffectText(txt);
    Object.assign(cur, { text: txt, steps: r.steps, loop: r.loop, repeat: r.repeat }); persist();
    return r;
  };
  const saveCur = () => { if (cur && dlg.querySelector('#fxText')) compile(); };
  draw();
  dlg.onclose = () => { saveCur(); lights.stop('fxtest', true); onDone?.(); render(); };
  dlg.returnValue = ''; dlg.showModal();
}
const uniqueName = (name, list) => { let k = 2, n = `${name} (${k})`; while (list.some(x => x.name.toLowerCase() === n.toLowerCase())) n = `${name} (${++k})`; return n; };
// Tu biblioteca de efectos de luz: ver, renombrar, borrar (uno o varios) y exportar.
function manageLibrary(onBack) {
  const dlg = $('#dlgCategory');
  const usedBy = (id) => allItems().filter(it => JSON.stringify(it).includes('lib:' + id)).map(it => it.name);
  const draw = () => {
    dlg.innerHTML = `<form method="dialog" class="dlg wide"><header>📚 Mi <em>biblioteca</em> de efectos</header><div class="body">
      <div class="hint">Tus efectos guardados, disponibles en todos tus proyectos. Marca los que quieras borrar o exportar. Los efectos de fábrica no se pueden borrar.</div>
      <div class="list">${state.library.map((e, i) => { const u = usedBy(e.id); return `<div class="li"><label class="inline" style="flex:1"><input type="checkbox" data-ck="${i}"> 🎛 <input type="text" data-rn="${i}" value="${esc(e.name)}" style="flex:1"></label>${u.length ? `<i class="hint" title="${esc(u.join(', '))}">en uso (${u.length})</i>` : ''}<button type="button" data-x="${i}" title="Exportar">⬆</button><button type="button" class="danger" data-del="${i}" title="Borrar">✕</button></div>`; }).join('') || '<div class="hint">Tu biblioteca está vacía. Guarda efectos con «⭐ Guardar en mi biblioteca».</div>'}</div>
    </div><footer><button type="button" class="left danger" data-a="delsel">Borrar marcados</button><button type="button" data-a="expsel">⬆ Exportar marcados</button><button type="button" data-a="back">← Volver</button></footer></form>`;
    const ask = async (list) => {
      const u = list.flatMap(e => usedBy(e.id));
      return await window.tsl.confirm({ message: list.length === 1 ? `¿Borrar «${list[0].name}» de tu biblioteca?` : `¿Borrar ${list.length} efectos de tu biblioteca?`, detail: u.length ? `Lo usan en este proyecto: ${[...new Set(u)].join(', ')}. Esos botones seguirán funcionando con la copia guardada en el proyecto.` : 'No se puede deshacer (si lo exportaste antes, puedes volver a importarlo).' }) === 0;
    };
    const remove = (list) => { snapshotLibraryEffects(); state.library = state.library.filter(e => !list.includes(e)); saveLibrary(); dirty(); draw(); status(`🗑 ${list.length} efecto(s) borrados de tu biblioteca`); };
    dlg.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => { const e = state.library[Number(b.dataset.del)]; if (await ask([e])) remove([e]); });
    dlg.querySelectorAll('[data-rn]').forEach(inp => inp.onchange = () => { const e = state.library[Number(inp.dataset.rn)]; const n = inp.value.trim(); if (n) { e.name = n; saveLibrary(); } });
    const marked = () => [...dlg.querySelectorAll('[data-ck]:checked')].map(c => state.library[Number(c.dataset.ck)]);
    const exp = (effects, name) => window.tsl.exportJson({ title: 'Efectos de luz', name, ext: 'tslfx', data: { format: 'tsl-effects', version: 1, author: 'Sergio Moral', effects: effects.map(({ id, ...e }) => e) } }).then(f => f && status('⬆ Exportado: ' + f));
    dlg.querySelectorAll('[data-x]').forEach(b => b.onclick = () => { const e = state.library[Number(b.dataset.x)]; exp([e], e.name + '.tslfx'); });
    dlg.querySelector('[data-a=delsel]').onclick = async () => { const l = marked(); if (!l.length) return status('Marca primero los efectos que quieras borrar.'); if (await ask(l)) remove(l); };
    dlg.querySelector('[data-a=expsel]').onclick = () => { const l = marked(); if (!l.length) return status('Marca primero los efectos que quieras exportar.'); exp(l, l.length === 1 ? l[0].name + '.tslfx' : 'Mis efectos.tslfx'); };
    dlg.querySelector('[data-a=back]').onclick = () => onBack();
  };
  draw();
}
const FX_EXAMPLES = {
  'Sirena lejana': 'rojo 100% en 0,5 s\nespera 0,6 s\nrojo 10% en 0,5 s\nespera 0,6 s\nbucle',
  'Cebador roto': 'blanco frío 100%\nespera 0,05-0,2 s\napaga\nespera 0,05-0,4 s\n3 veces\nblanco frío 90%\nespera 1-3 s\nbucle',
  'Algo pasa por las luces': 'apaga\nespera 0,3 s\nmorado 100% por turnos espera 0,25 s 6 veces\napaga\nespera 2-5 s\nbucle',
  'Susto rojo': 'apaga\nespera 1,5 s\nrojo 100%\nespera 0,15 s\napaga\nespera 0,1 s\nrojo 100%',
};

// ---------------- Panel de luces en directo ----------------
async function toggleHuePanel(force) {
  const p = $('#huePanel');
  const open = force ?? p.hidden;
  p.hidden = !open;
  if (!open) return;
  await lights.refresh().catch(() => {});
  const L = lights.list;
  const linked = new Set(hueLinked());
  p.innerHTML = `<header><b>🎚 Luces en directo</b><button type="button" data-a="close" title="Cerrar">✕</button></header>
    ${!lights.paired ? (dmx.hasFixtures() ? '' : '<div class="hint">Philips Hue no está vinculado y no hay aparatos DMX. Configúralos en 💡 Luces.</div>') : `
    <div class="hp-row all"><span>Todas</span><i></i><input type="checkbox" data-all="on" checked title="Encender / apagar todas"><input type="range" data-all="bri" min="1" max="100" value="80"><input type="color" data-all="color" value="#ff0000"></div>
    ${L.map(l => `<div class="hp-row ${linked.has(l.id) ? 'linked' : ''}" data-id="${l.id}"><span title="${esc(l.name)}">${esc(l.name)}</span><button type="button" class="hp-link" data-k="link" title="Enlazar: lo que hagas en una luz enlazada (encender, intensidad, color o efecto) pasa en todas las enlazadas">${linked.has(l.id) ? '🔗' : '⛓'}</button><input type="checkbox" data-k="on" ${l.state?.on ? 'checked' : ''}><input type="range" data-k="bri" min="1" max="100" value="${Math.round((l.state?.bri || 127) / 2.54)}"><input type="color" data-k="color" value="${hueHex(l.state)}" ${l.color ? '' : 'disabled'}></div>`).join('')}
    <div class="hp-fx"><select id="hpFx">${effectOptions('flashLong')}</select><select id="hpTo" title="En qué luces">${hueTargets()}</select><button type="button" data-a="fx">Lanzar</button></div>
    <div class="hp-fx"><span class="hint" style="flex:1">🔗 = enlazadas (${linked.size}). Cambiar una cambia todas.</span><button type="button" data-a="unlink" ${linked.size ? '' : 'disabled'}>Desenlazar</button><button type="button" data-a="normal">↩ Normal</button><button type="button" data-a="normalcfg" title="Configurar «Luces normales»">⚙</button></div>`}${dmx.panelHtml()}`;
  p.querySelector('[data-a=close]').onclick = () => toggleHuePanel(false);
  dmx.panelBind(p);
  if (!lights.paired) return;
  // Copia en pantalla lo que se manda a las luces enlazadas.
  const mirror = (ids, k, v) => ids.forEach(x => { const r = p.querySelector(`.hp-row[data-id="${x}"]`); if (!r) return; const el = r.querySelector(`[data-k=${k}]`); if (k === 'on') el.checked = v; else if (!el.disabled) el.value = v; if (k !== 'on') r.querySelector('[data-k=on]').checked = true; });
  p.querySelectorAll('.hp-row[data-id]').forEach(row => {
    const id = row.dataset.id;
    row.querySelector('[data-k=link]').onclick = () => { toggleHueLink(id); toggleHuePanel(true); };
    row.querySelector('[data-k=on]').onchange = (e) => mirror(hueSet(id, e.target.checked ? { on: true } : { on: false }), 'on', e.target.checked);
    row.querySelector('[data-k=bri]').oninput = (e) => mirror(hueSet(id, { on: true, briPct: Number(e.target.value), transitiontime: 1 }), 'bri', e.target.value);
    row.querySelector('[data-k=color]').oninput = (e) => mirror(hueSet(id, { on: true, color: e.target.value, transitiontime: 1 }), 'color', e.target.value);
  });
  const each = (fn) => p.querySelectorAll('.hp-row[data-id]').forEach(r => fn(r.dataset.id, r));
  p.querySelector('[data-all=on]').onchange = (e) => each((id, r) => { r.querySelector('[data-k=on]').checked = e.target.checked; lights.set(id, { on: e.target.checked }); });
  p.querySelector('[data-all=bri]').oninput = (e) => each((id, r) => { r.querySelector('[data-k=bri]').value = e.target.value; lights.set(id, { on: true, briPct: Number(e.target.value), transitiontime: 1 }); });
  p.querySelector('[data-all=color]').oninput = (e) => each((id, r) => { const c = r.querySelector('[data-k=color]'); if (!c.disabled) { c.value = e.target.value; lights.set(id, { on: true, color: e.target.value, transitiontime: 1 }); } });
  p.querySelector('[data-a=fx]').onclick = () => hueEffect($('#hpFx').value, $('#hpTo').value);
  p.querySelector('[data-a=unlink]').onclick = () => { state.project.settings.hueLinked = []; dirty(); publishState(); toggleHuePanel(true); };
  p.querySelector('[data-a=normal]').onclick = () => normalLights();
  p.querySelector('[data-a=normalcfg]').onclick = () => normalLightsDialog();
}
// Al abrir el programa o un proyecto: se ponen solas las «Luces normales» configuradas.
let normalOpenDone = '';
function applyNormalOnOpen() {
  const cfg = normalCfg();
  if (cfg.mode !== 'custom' || !cfg.effect || cfg.onOpen === false || (!lights.paired && !dmx.hasFixtures())) return;
  const key = (state.filePath || '') + JSON.stringify(cfg); if (normalOpenDone === key) return; normalOpenDone = key;
  normalLights(); status('💡 Luces normales puestas al abrir: ' + normalLabel(cfg));
}
// Color aproximado (#rrggbb) de una luz Hue a partir de su estado xy.
function hueHex(st) {
  if (st?.mobileColor) return st.mobileColor;
  if (!st?.xy) return '#ffd9a0';
  const [x, y] = st.xy; const z = 1 - x - y; const Y = 1; const X = (Y / y) * x; const Z = (Y / y) * z;
  let r = X * 1.656492 - Y * 0.354851 - Z * 0.255038, g = -X * 0.707196 + Y * 1.655397 + Z * 0.036152, b = X * 0.051713 - Y * 0.121364 + Z * 1.011530;
  const m = Math.max(r, g, b, 1e-6); [r, g, b] = [r, g, b].map(v => Math.max(0, v / m)).map(v => v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);
  return '#' + [r, g, b].map(v => Math.round(Math.min(1, v) * 255).toString(16).padStart(2, '0')).join('');
}
// ---- Luces enlazadas (candado del panel en directo, también desde el móvil) ----
const hueLinked = () => (state.project.settings.hueLinked || []).filter(id => !lights.list.length || lights.list.some(l => l.id === id));
const huePeers = (id) => { const l = hueLinked(); return l.includes(id) ? l : [id]; };
function toggleHueLink(id) {
  const l = new Set(state.project.settings.hueLinked || []); if (l.has(id)) l.delete(id); else l.add(id);
  state.project.settings.hueLinked = [...l]; dirty(); publishState();
}
// Cambia una luz y, si está enlazada, todas las enlazadas. Devuelve a cuáles se ha mandado.
function hueSet(id, st) { const ids = huePeers(id); ids.forEach(x => lights.set(x, st)); return ids; }
function hueTargets(sel = 'all') {
  const l = hueLinked();
  return `<option value="all" ${sel === 'all' ? 'selected' : ''}>en todas</option>${l.length ? `<option value="linked" ${sel === 'linked' ? 'selected' : ''}>en las enlazadas 🔗 (${l.length})</option>` : ''}`
    + lights.list.map(x => `<option value="${x.id}" ${sel === x.id ? 'selected' : ''}>en ${esc(x.name)}${l.includes(x.id) ? ' 🔗' : ''}</option>`).join('');
}
// Lanza un efecto en todas, en las enlazadas o en una luz (si está enlazada, en todas las enlazadas).
function hueEffect(effect, to = 'all') {
  if (!effect) return;
  const ids = to === 'all' ? ['all'] : to === 'linked' ? hueLinked() : huePeers(to);
  if (!ids.length) return;
  lights.stop('panel', false); lights.start('panel', { effect, lights: ids });
  status(`💡 ${lights.label(effect)} · ${lights.lightNames(ids)}`);
}

// ---------------- Pestaña «💡 Luces» (v0.19.1): Hue, DMX, cabezas y todo lo de luces en un sitio ----------------
async function lightsHub() {
  const dlg = $('#dlgOutputs');
  const C = dmx.cfg(); const nFix = C.fixtures?.length || 0; const movers = (C.fixtures || []).filter(f => /pan|tilt/.test(JSON.stringify(dmx.profile(f.profile)?.channels || ''))).length;
  const hueSt = lights.paired ? `✔ Vinculado · ${lights.list.length} luces` : 'Sin vincular';
  const dmxSt = `${dmx.status?.connected ? '✔ Interfaz conectada' : 'Interfaz sin conectar'} · ${nFix} aparato(s)`;
  const cards = [
    ['hue', '💡 Philips Hue', `${hueSt}. Vincular el puente, ver y probar las luces.`],
    ['dmx', '🎛 DMX', `${dmxSt}. Interfaz USB, focos, humo, estrobos, biblioteca de aparatos y panel en directo.`],
    ['movers', '🎯 Cabezas móviles', `${movers ? movers + ' cabeza(s)' : 'Sin cabezas móviles'}. Apuntar con el ratón, escenas, calibrar y grabar movimientos.`],
    ['fx', '🎛 Mis efectos de luz', 'Crear tus efectos para Hue y DMX escribiéndolos en español.'],
    ['panel', '🎚 Panel en directo', 'Encender, apagar, color e intensidad de cada luz Hue y lanzar efectos.'],
    ['normal', '↩ Luces normales', `${normalLabel()}. Configurar qué luces (Hue, DMX o las dos) y cómo quedan.`],
  ];
  dlg.innerHTML = `<form method="dialog" class="dlg wide"><header>💡 <em>Luces</em></header><div class="body">
    <div class="hint">Todo lo de luces en un sitio: elige qué quieres configurar.</div>
    <div class="lh-grid">${cards.map(([k, t, d]) => `<button type="button" class="lh-card" data-lh="${k}"><b>${t}</b><span>${esc(d)}</span></button>`).join('')}</div>
  </div><footer><button type="button" class="left" data-a="now">💡 Poner luces normales ahora</button><button value="ok">Cerrar</button></footer></form>`;
  const go = { hue: () => hueDialog(), dmx: () => dmx.dialog(), movers: () => dmx.movers.open(), fx: () => effectsDialog(), panel: () => toggleHuePanel(true), normal: () => normalLightsDialog() };
  dlg.querySelectorAll('[data-lh]').forEach(b => b.onclick = () => { dlg.close(); go[b.dataset.lh](); });
  dlg.querySelector('[data-a=now]').onclick = () => normalLights();
  dlg.onclose = () => {}; dlg.returnValue = '';
  if (!dlg.open) dlg.showModal();
}

// ---------------- Botón «Luces normales» (configurable) ----------------
// Por defecto para los efectos y deja las luces como estaban. Se puede configurar (⚙ Configuración)
// para que, además, ponga un efecto, ambiente o color con su intensidad en las luces elegidas.
// mode: 'restore' | 'custom'; hueMode: pestaña de la luz ('fx' efecto o 'fixed' luz fija).
// Arreglo v0.19.2: antes, al guardar, la pestaña de la luz («fx»/«fixed») pisaba el modo «custom» y el botón
// solo devolvía las luces a como estaban. Los proyectos guardados así se leen como «poner esta luz».
const normalCfg = () => {
  const c = state.project.settings.normalLights || { mode: 'restore' };
  if ((c.mode === 'fx' || c.mode === 'fixed') && c.effect) return { ...c, hueMode: c.mode, mode: 'custom' };
  return c;
};
function normalLabel(cfg = normalCfg()) {
  const tg = { hue: 'Solo Hue', dmx: 'Solo DMX', both: 'Hue y DMX' }[normalTargets(cfg)];
  if (cfg.mode !== 'custom' || !cfg.effect) return `${tg}: parar los efectos y dejar las luces como estaban`;
  return `${tg}: ${lights.label(cfg.effect)}${cfg.effect === 'color' ? ` (${cfg.color})` : ''} · ${cfg.intensity ?? 100}%${normalTargets(cfg) !== 'dmx' ? ' · ' + lights.lightNames(cfg.lights) : ''}`;
}
// cfg.targets: 'hue' | 'dmx' | 'both' (qué luces toca el botón). Sin elegir: las dos.
const normalTargets = (cfg = normalCfg()) => cfg.targets || 'both';
function normalLights() {
  const cfg = normalCfg(); const tg = normalTargets(cfg);
  const useHue = tg !== 'dmx', useDmx = tg !== 'hue' && dmx.hasFixtures();
  if (useHue) lights.stopAll(true);
  if (useDmx) dmx.stopAll();
  if (cfg.mode === 'custom' && cfg.effect) {
    // Tras devolver las luces a como estaban, se aplica lo configurado.
    if (useHue && cfg.lights?.[0] !== 'none') setTimeout(() => lights.start('__normal', { ...cfg, mode: cfg.hueMode, dmxAlso: undefined }), 700);
    if (useDmx) { const d = dmx.fromHue({ ...cfg, mode: cfg.hueMode, dmxIntensity: cfg.dmxIntensity ?? cfg.intensity }); if (d) dmx.start('__normal', { ...d, duration: 0, fixtures: cfg.dmxFixtures?.length ? cfg.dmxFixtures : ['all'] }); }
    status('💡 Luces normales: ' + normalLabel(cfg));
  } else status('💡 Luces normales');
  if (tg !== 'hue' && !dmx.hasFixtures()) status('⚠ Luces normales: este proyecto no tiene focos DMX. Añádelos en 💡 Luces › DMX › Configurar.');
}
function normalLightsDialog(onDone) {
  const dlg = document.createElement('dialog'); dlg.className = 'modal';
  const cfg0 = normalCfg(); const cfg = { ...cfg0, mode: cfg0.hueMode || (cfg0.effect === 'color' ? 'fixed' : 'fx'), nlMode: cfg0.mode, dmxAlso: cfg0.dmxFixtures || (dmx.hasFixtures() ? ['all'] : undefined) };
  dlg.innerHTML = `<form method="dialog" class="dlg"><header>💡 Configurar <em>luces normales</em></header><div class="body"><div class="form">
    <label>Qué luces</label><select id="nlTargets"><option value="both" ${normalTargets(cfg) === 'both' ? 'selected' : ''}>Hue y DMX</option><option value="hue" ${normalTargets(cfg) === 'hue' ? 'selected' : ''}>Solo Philips Hue</option><option value="dmx" ${normalTargets(cfg) === 'dmx' ? 'selected' : ''}>Solo DMX</option></select>
    <label>Al pulsarlo</label><select id="nlMode"><option value="restore" ${cfg.nlMode !== 'custom' ? 'selected' : ''}>Parar los efectos y dejar las luces como estaban</option><option value="custom" ${cfg.nlMode === 'custom' ? 'selected' : ''}>Parar los efectos y poner esta luz:</option></select>
    <div class="full nl-custom" style="display:contents">${hueFields({ effect: 'normal', intensity: 100, ...cfg, ...(cfg.effect ? {} : { effect: 'normal' }) })}</div>
    <label></label><div class="hint" id="nlWarn" style="color:var(--orange)"></div>
    <label>Al abrir</label><label class="inline"><input type="checkbox" id="nlOpen" ${cfg.onOpen !== false ? 'checked' : ''}> Ponerlas automáticamente al abrir el programa o este proyecto</label>
    <label></label><div class="hint">Elige un ambiente o efecto, o «🎨 Color fijo elegido» con el color e intensidad que quieras. En DMX se pone el mismo color o efecto en los aparatos de «También en DMX» (todos si no eliges) con su intensidad. Vale para el botón «💡 Luces normales» del panel derecho, el del panel de luces y el del móvil.</div>
  </div></div><footer><button type="button" class="left" data-a="try">▶ Probar</button><button value="cancel">Cancelar</button><button value="ok" class="danger">Guardar</button></footer></form>`;
  document.body.appendChild(dlg);
  const get = bindHue(dlg);
  const f = dlg.querySelector('form'), nlMode = dlg.querySelector('#nlMode'), nlTg = dlg.querySelector('#nlTargets');
  const row = (el) => el ? [el.closest('.inline') || el, (el.closest('.inline') || el).previousElementSibling] : [];
  const sync = () => {
    const tg = nlTg.value, custom = nlMode.value === 'custom';
    // Los campos de la luz siempre se pueden tocar: al tocarlos se elige «poner esta luz».
    dlg.querySelectorAll('.nl-custom > *').forEach(x => { x.style.opacity = custom ? '' : '.55'; });
    row(f.hueLights).forEach(x => { if (x) x.style.display = tg === 'dmx' ? 'none' : ''; });
    if (f.hueDmx) { const [d, l] = row(f.hueDmx); d.style.display = l.style.display = tg === 'hue' ? 'none' : ''; l.textContent = tg === 'dmx' ? 'Focos DMX' : 'También en DMX'; if (tg === 'hue') dlg.querySelectorAll('.hue-dmxint').forEach(x => { x.style.display = 'none'; }); else f.hueDmx.dispatchEvent(new Event('change')); }
    const w = [];
    if (tg !== 'hue' && !dmx.hasFixtures()) w.push('⚠ Este proyecto no tiene focos DMX: añádelos en 💡 Luces › DMX › Configurar (los aparatos DMX se guardan en cada proyecto).');
    if (tg !== 'dmx' && !lights.paired) w.push('⚠ Philips Hue no está vinculado: vincúlalo en 💡 Luces › Philips Hue.');
    if (!custom) w.push('Ahora el botón solo para los efectos. Si cambias algo de la luz de arriba, pasa a «poner esta luz».');
    dlg.querySelector('#nlWarn').textContent = w.join(' ');
  };
  const toCustom = (e) => { if (e.target.closest('.nl-custom') && nlMode.value !== 'custom') { nlMode.value = 'custom'; sync(); } };
  dlg.querySelector('.nl-custom').addEventListener('click', (e) => { if (e.target.closest('button')) toCustom(e); });
  dlg.querySelector('.nl-custom').addEventListener('change', toCustom);
  dlg.querySelector('.nl-custom').addEventListener('input', toCustom);
  nlMode.onchange = sync; nlTg.onchange = sync; sync();
  const collect = () => { const h = get(); delete h.stopWithSound; delete h.hold; const dx = h.dmxAlso; delete h.dmxAlso; const hueMode = h.mode; delete h.mode; return { ...h, hueMode, mode: dlg.querySelector('#nlMode').value, targets: dlg.querySelector('#nlTargets').value, dmxFixtures: dx?.length ? dx : undefined, onOpen: dlg.querySelector('#nlOpen').checked }; };
  dlg.querySelector('[data-a=try]').onclick = () => { const prev = state.project.settings.normalLights; state.project.settings.normalLights = collect(); normalLights(); state.project.settings.normalLights = prev; };
  dlg.onclose = () => {
    if (dlg.returnValue === 'ok') { state.project.settings.normalLights = collect(); dirty(); status('✔ «Luces normales»: ' + normalLabel()); }
    dlg.remove(); onDone?.();
  };
  dlg.showModal();
}

// ---------------- Configuración del proyecto, predeterminados y plantillas ----------------
async function configDialog() {
  const dlg = $('#dlgOutputs'); const s = state.project.settings;
  let templates = (await window.tsl.storeGet('plantillas')) || [];
  const saveT = () => window.tsl.storeSet('plantillas', templates);
  const draw = (msg = '') => {
    dlg.innerHTML = `<form method="dialog" class="dlg"><header>⚙ <em>Configuración</em></header><div class="body">
      <h4>Este proyecto</h4><div class="form">
        <label>Nombre</label><input type="text" id="cName" value="${esc(state.project.name)}">
        <label>Fundido por defecto (s)</label><input type="number" id="cFade" min="0" step="0.1" value="${s.defaultFade}">
        <label>Columnas · alto de botón</label><div class="inline"><input type="number" id="cCols" min="1" max="16" value="${s.cols}" style="width:70px"> columnas · <input type="number" id="cRowH" min="40" max="240" value="${s.rowHeight}" style="width:80px"> px</div>
        <label>Copia local</label><select id="cLocal">
          <option value="always" ${(s.localCopy || 'always') === 'always' ? 'selected' : ''}>Siempre: copiar todo a la carpeta del proyecto (recomendado)</option>
          <option value="external" ${s.localCopy === 'external' ? 'selected' : ''}>Solo lo que esté en discos externos o USB</option>
          <option value="off" ${s.localCopy === 'off' ? 'selected' : ''}>No copiar</option></select>
        <label></label><div class="hint">Copia los sonidos, iconos y fondos a «Escritorio › proyecto _ ${esc(state.project.name || 'nombre')}» y el proyecto pasa a usar esa copia: así los sonidos suenan al instante aunque estén en un disco lento.</div>
        <label>Al guardar</label><label class="inline"><input type="checkbox" id="cCopySave" ${s.copyOnSave !== false ? 'checked' : ''}> Copiar a la carpeta del proyecto todos sus sonidos, imágenes y fondos (y los efectos de luz que usa)</label>
        <label>Tipo de proyecto</label><select id="cFormat"><option value="51" ${s.format !== 'stereo' ? 'selected' : ''}>5.1 (surround: altavoces, movimientos y matriz)</option><option value="stereo" ${s.format === 'stereo' ? 'selected' : ''}>Estéreo (2 canales; oculta las opciones de surround)</option></select>
        <label></label><div class="hint">${s.format === 'stereo' ? 'En estéreo, los archivos 5.1 se mezclan a izquierda y derecha.' : `Salida principal: ${esc(layoutName(engine.output()?.channels || 2))}. ${(engine.output()?.channels || 2) < 6 ? '⚠ La tarjeta solo ofrece ' + (engine.output()?.channels || 2) + ' canales: revisa 🔌 Tarjeta.' : '✔ La tarjeta ofrece los 6 canales.'}`}</div>
        <label>«Sonando» en el escritorio</label><select id="cPlayMain"><option value="auto" ${(s.playingMain || 'auto') === 'auto' ? 'selected' : ''}>Automático: debajo de los botones si caben y sobra sitio</option><option value="always" ${s.playingMain === 'always' ? 'selected' : ''}>Siempre debajo de los botones (todo el ancho)</option><option value="never" ${s.playingMain === 'never' ? 'selected' : ''}>Nunca: en la columna de la derecha</option></select>
        <label>Aspecto</label><div class="inline"><span class="hint" style="flex:1">Fondo de pantalla, iconos, colores y reloj.</span><button type="button" data-a="look">🖼 Aspecto…</button></div>
        <label>Luces normales</label><div class="inline"><span class="hint" style="flex:1">${esc(normalLabel())}</span><button type="button" data-a="normalcfg" class="danger">💡 Configurar luces normales…</button></div>
        <label>Teclas globales</label><select id="cGKeys"><option value="off" ${(s.globalKeys || 'off') === 'off' ? 'selected' : ''}>No: las teclas solo funcionan con la ventana delante</option><option value="safe" ${s.globalKeys === 'safe' ? 'selected' : ''}>Sí, solo F1–F24, teclado numérico y Ctrl/Alt + tecla (recomendado)</option><option value="all" ${s.globalKeys === 'all' ? 'selected' : ''}>Sí, todas las teclas (las letras dejan de escribirse en otros programas)</option></select>
        <label>GO · Parar todo</label><div class="inline gkeys"><span class="keycap" data-k="globalGo">${esc(s.globalGo || '') || 'ninguna'}</span><span class="keycap" data-k="globalStop">${esc(s.globalStop || '') || 'ninguna'}</span><button type="button" data-a="nogkeys">Quitar</button></div>
        <label></label><div class="hint">Con teclas globales, un teclado numérico inalámbrico o un puntero de presentaciones lanza los botones aunque el programa esté minimizado o detrás de otra ventana. Las teclas de GO y Parar todo solo actúan como globales.${state.globalFailed?.length ? ` <b style="color:var(--orange)">⚠ Ocupadas por otro programa: ${esc(state.globalFailed.join(', '))}</b>` : ''}</div>
        <label>Pantalla encendida</label><label class="inline"><input type="checkbox" id="cAwake" ${s.keepAwake !== false ? 'checked' : ''}> Evitar que el PC se suspenda durante el espectáculo</label>
      </div>
      <h4>Buscador de sonidos <small class="hint">(para todos los proyectos)</small></h4>
      <div class="inline"><span class="hint" id="cSearchF" style="flex:1">…</span><button type="button" data-a="searchf">📁 Elegir carpetas…</button></div>
      <h4>Llevar el proyecto a otro PC</h4>
      <div class="hint">«Compilar» crea una carpeta con el proyecto y una copia de todos sus sonidos, iconos, fondo y efectos de luz. En el otro PC se abre con «Abrir». Si allí falta algún sonido, el programa te pregunta dónde está y lo vuelve a enlazar.</div>
      <div class="inline"><button type="button" data-a="pack">📦 Compilar proyecto…</button><button type="button" data-a="relink">🔗 Buscar sonidos no encontrados (${state.missing.size})</button></div>
      <h4>Proyectos nuevos</h4>
      <div class="hint">Los proyectos nuevos empiezan con estos ajustes: salidas de audio, fundido, rejilla, montaje de la tarjeta, fondo, iconos y copia local.</div>
      <div class="inline"><button type="button" data-a="setdef">Usar los ajustes de este proyecto en los nuevos</button><button type="button" data-a="resetdef">Volver a los de fábrica</button></div>
      <h4>Plantillas</h4>
      <div class="hint">Una plantilla es un proyecto de partida (con sus botones, categorías y efectos). Se puede pasar a otras personas.</div>
      <div class="list">${templates.map((t, i) => `<div class="li"><span>📁 ${esc(t.name)} <i class="hint">${esc(t.date || '')}</i></span><button type="button" data-use="${i}">Nuevo desde esta</button><button type="button" data-exp="${i}">⬆</button><button type="button" data-rm="${i}">✕</button></div>`).join('') || '<div class="hint">Sin plantillas todavía.</div>'}</div>
      <div class="inline"><button type="button" data-a="savet">+ Guardar este proyecto como plantilla</button><label class="inline"><input type="checkbox" id="tOnly"> solo ajustes (sin botones)</label><button type="button" data-a="impt">⬇ Importar plantilla…</button></div>
      <div class="hint" style="color:var(--orange)">${esc(msg)}</div>
    </div><footer><button value="ok" class="danger">Cerrar</button></footer></form>`;
    const q = (x) => dlg.querySelector(x);
    const showSF = async () => { const f = await searchFolders(); const el = q('#cSearchF'); if (el) el.textContent = f.length ? f.join(' · ') : 'Sin carpetas: elige dónde tienes tus sonidos para poder buscarlos tecleando al añadir un botón.'; };
    showSF(); q('[data-a=searchf]').onclick = () => searchFoldersDialog(showSF);
    q('#cName').oninput = (e) => { state.project.name = e.target.value; dirty(); };
    q('#cFade').onchange = (e) => { s.defaultFade = Number(e.target.value) || 0; dirty(); };
    q('#cCols').onchange = (e) => { s.cols = Math.max(1, Math.min(16, Number(e.target.value) || 6)); dirty(); renderGrid(); };
    q('#cRowH').onchange = (e) => { s.rowHeight = Math.max(40, Math.min(240, Number(e.target.value) || 92)); dirty(); renderGrid(); };
    q('#cLocal').onchange = (e) => { s.localCopy = e.target.value; dirty(); if (s.localCopy !== 'off') ensureLocalCopy(); };
    q('#cCopySave').onchange = (e) => { s.copyOnSave = e.target.checked; dirty(); };
    q('#cAwake').onchange = (e) => { s.keepAwake = e.target.checked; window.tsl.keepAwake(e.target.checked); dirty(); };
    q('#cFormat').onchange = (e) => { s.format = e.target.value; dirty(); applyFormat(); setTimeout(() => draw(), 400); };
    q('#cPlayMain').onchange = (e) => { s.playingMain = e.target.value; dirty(); layoutPlaying(); };
    q('#cGKeys').onchange = (e) => { s.globalKeys = e.target.value; dirty(); syncGlobalKeys(); };
    dlg.querySelectorAll('.gkeys .keycap').forEach(kc => kc.onclick = () => {
      kc.classList.add('listening'); kc.textContent = 'Pulsa una tecla…';
      const h = (e) => { e.preventDefault(); e.stopPropagation(); window.removeEventListener('keydown', h, true); if (e.key !== 'Escape') { s[kc.dataset.k] = (e.shiftKey ? 'Shift+' : '') + normKey(e); dirty(); syncGlobalKeys(); } kc.classList.remove('listening'); kc.textContent = s[kc.dataset.k] || 'ninguna'; };
      window.addEventListener('keydown', h, true);
    });
    q('[data-a=nogkeys]').onclick = () => { s.globalGo = ''; s.globalStop = ''; dirty(); syncGlobalKeys(); draw(); };
    q('[data-a=normalcfg]').onclick = () => normalLightsDialog(() => draw());
    q('[data-a=look]').onclick = () => { dlg.close(); appearanceDialog(); };
    q('[data-a=pack]').onclick = () => { dlg.close(); packProject(); };
    q('[data-a=relink]').onclick = () => { if (!state.missing.size) return draw('✔ No falta ningún sonido.'); dlg.close(); relinkDialog(); };
    q('[data-a=setdef]').onclick = async () => { await window.tsl.storeSet('predeterminado', { settings: structuredClone(s), outputs: structuredClone(state.project.outputs) }); state.defaults = { settings: structuredClone(s), outputs: structuredClone(state.project.outputs) }; draw('✔ Los proyectos nuevos usarán estos ajustes.'); };
    q('[data-a=resetdef]').onclick = async () => { await window.tsl.storeSet('predeterminado', null); state.defaults = null; draw('✔ Ajustes de fábrica para los proyectos nuevos.'); };
    q('[data-a=savet]').onclick = async () => {
      const p = structuredClone(state.project);
      if (q('#tOnly').checked) { p.categories = [{ id: uid(), name: 'Sonidos', color: '#bf190d', items: [] }]; }
      const t = { name: state.project.name || 'Plantilla', date: new Date().toLocaleDateString('es-ES'), project: p };
      const k = templates.findIndex(x => x.name.trim().toLowerCase() === t.name.trim().toLowerCase());
      if (k >= 0) {
        const r = await window.tsl.confirm({ message: `Ya tienes una plantilla «${templates[k].name}». ¿Quieres sobrescribirla?`, buttons: ['Sobrescribir', 'Cancelar', 'Guardar como copia'] });
        if (r === 1) return; if (r === 0) templates[k] = t; else templates.push({ ...t, name: uniqueName(t.name, templates) });
      } else templates.push(t);
      await saveT(); draw('✔ Plantilla guardada.');
    };
    q('[data-a=impt]').onclick = async () => {
      const d = await window.tsl.importJson({ title: 'Plantilla de proyecto', ext: 'tsltpl' }); if (!d) return;
      if (d.error || !d.project) return draw(d.error || 'Ese archivo no es una plantilla.');
      templates.push({ name: d.name || 'Plantilla importada', date: d.date || '', project: d.project }); await saveT(); draw('✔ Plantilla importada.');
    };
    dlg.querySelectorAll('[data-use]').forEach(b => b.onclick = async () => {
      if (await window.tsl.confirm({ message: 'Crear un proyecto nuevo desde esta plantilla?', detail: 'Guarda antes el actual si tiene cambios.' }) !== 0) return;
      dlg.close(); await createNewProject(templates[Number(b.dataset.use)].project);
    });
    dlg.querySelectorAll('[data-exp]').forEach(b => b.onclick = () => { const t = templates[Number(b.dataset.exp)]; window.tsl.exportJson({ title: 'Plantilla de proyecto', name: t.name + '.tsltpl', ext: 'tsltpl', data: { format: 'tsl-template', ...t } }); });
    dlg.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => { templates.splice(Number(b.dataset.rm), 1); await saveT(); draw(); });
  };
  draw();
  dlg.onclose = () => { renderTitle(); render(); };
  dlg.returnValue = ''; dlg.showModal();
}
async function startNew(from = null) {
  const p = from ? normalize(structuredClone(from)) : newProject();
  if (from) { p.name = 'Sin título'; for (const c of p.categories) c.id = uid(); }
  state.filePath = null; state.project = p; state.activeCat = 0; localStorage.removeItem('tsl.lastProject');
  state.savedJson = null;
  await afterProjectChange();
}

// ---------------- Monitorizar por auriculares ----------------
function toggleMonitor(force) {
  const on = force ?? !state.monitor;
  if (on && !engine.previewOutput()) { status('Para monitorizar, añade en «Salidas» una salida con el rol «Preescucha (auriculares)».'); editOutputs(); return; }
  state.monitor = on;
  state.monitorLocked = new Set();
  if (on) {
    for (const it of allItems()) if (isActive(it)) state.monitorLocked.add(it.id);
    for (const p of engine.players.values()) if (!p.stopping) { state.monitorLocked.add(p.item.id); if (p.parent) state.monitorLocked.add(p.parent); }
    for (const id of sequencer.runs.keys()) state.monitorLocked.add(id);
  }
  renderPlayers(true); renderGrid();
  document.body.classList.toggle('monitoring', on);
  $('#btnMonitor').classList.toggle('on', on);
  $('#btnMonitor').innerHTML = on ? '🎧 MONITORIZANDO <small>solo tú lo oyes · pulsa para volver</small>' : '🎧 Monitorizar <small>escuchar solo por auriculares</small>';
  status(on ? '🎧 Monitorizando: lo que pulses suena solo en tus auriculares (las luces no se disparan).' : 'Monitorización desactivada: todo vuelve a sonar para el público.');
}

// ---------------- Compilar / copia local / reenlazar ----------------
// Archivos que usa el proyecto: sonidos, iconos de imagen y fondo.
function projectFiles(p = state.project) {
  const files = [];
  for (const c of p.categories) for (const it of c.items) {
    if (it.file) files.push({ kind: 'sonidos', path: it.file, set: (v) => { it.file = v; } });
    if (it.icon?.startsWith('img:')) files.push({ kind: 'imagenes', path: it.icon.slice(4), set: (v) => { it.icon = 'img:' + v; } });
  }
  for (const c of p.categories) for (const im of c.images || []) files.push({ kind: 'imagenes', path: im.file, set: (v) => { im.file = v; } });
  if (p.settings.background) files.push({ kind: 'imagenes', path: p.settings.background, set: (v) => { p.settings.background = v; } });
  return files;
}
// Los efectos de la biblioteca que usa el proyecto se guardan dentro de él (para otro PC).
function embedLibraryEffects(p) {
  const used = new Set(); const scan = (o) => { if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (k === 'effect' && typeof v === 'string' && v.startsWith('lib:')) used.add(v.slice(4)); else scan(v); } };
  scan(p.categories);
  for (const id of used) { const e = state.library.find(x => x.id === id); if (e && !p.hueEffects.some(x => x.id === id)) p.hueEffects.push(structuredClone(e)); }
  const fix = (o) => { if (o && typeof o === 'object') for (const [k, v] of Object.entries(o)) { if (k === 'effect' && typeof v === 'string' && v.startsWith('lib:') && p.hueEffects.some(x => x.id === v.slice(4))) o[k] = 'custom:' + v.slice(4); else fix(v); } };
  fix(p.categories);
}
async function packProject() {
  const p = structuredClone(state.project); embedLibraryEffects(p);
  const files = projectFiles(p);
  status('Compilando el proyecto…');
  const r = await window.tsl.packProject({ name: state.project.name || 'Proyecto', files: files.map(f => ({ path: f.path, kind: f.kind })), ask: true });
  if (!r || r.error) { if (r?.error) status('No se pudo compilar: ' + r.error); return; }
  files.forEach((f, i) => { if (r.map[i]) f.set(r.map[i]); });
  const sv = await window.tsl.saveProject({ filePath: r.projectFile, data: p, saveAs: false, noRename: true });
  const saved = typeof sv === 'string' ? sv : sv?.filePath;
  status(`📦 Proyecto compilado en ${r.dir} (${r.copied} archivos${r.missing.length ? `, ${r.missing.length} no encontrados` : ''}). Llévate esa carpeta y ábrela con «Abrir».`);
  await window.tsl.confirm({ message: 'Proyecto compilado', detail: `Carpeta: ${r.dir}\n\nCópiala entera al otro PC (USB, nube…) y abre «${saved?.split(/[\\/]/).pop()}» con el botón Abrir.${r.missing.length ? `\n\nNo se encontraron ${r.missing.length} archivo(s): ${r.missing.slice(0, 5).join(', ')}` : ''}`, buttons: ['Entendido'] });
}
let localCopyBusy = false;
// Copia a la carpeta del proyecto lo que esté fuera de ella (según ⚙ «Copia local»).
async function ensureLocalCopy() {
  const s = state.project.settings; const mode = s.localCopy || 'always';
  if (mode === 'off' || localCopyBusy || !state.filePath || s.copyOnSave === false) return;
  const files = projectFiles();
  if (!files.length) return;
  localCopyBusy = true;
  try {
    const r = await window.tsl.syncProjectFiles({ projectFile: state.filePath, mode, files: files.map(f => ({ path: f.path, kind: f.kind })) });
    if (!r || r.error) { if (r?.error) status('Copia local: ' + r.error); return; }
    let changed = 0; files.forEach((f, i) => { if (r.map[i] && r.map[i] !== f.path) { f.set(r.map[i]); engine.forget(f.path); changed++; } });
    if (changed) {
      await window.tsl.saveProject({ filePath: state.filePath, data: state.project, saveAs: false, noRename: true });
      markSaved(); await checkMissing(); render(); engine.preload(cat().items).then(renderGrid);
      status(`✔ ${r.copied} archivo(s) copiados a la carpeta del proyecto: ${r.dir}`);
    }
  } finally { localCopyBusy = false; }
}
// Proyecto nuevo: pide nombre y lugar, y crea ya su carpeta «proyecto _ nombre» con el .tsl dentro.
function newProjectDialog() {
  return new Promise((resolve) => {
    const dlg = document.createElement('dialog'); dlg.className = 'modal';
    let base = null;
    dlg.innerHTML = `<div class="dlg"><header>Proyecto <em>nuevo</em></header><div class="body"><div class="form">
      <label>Nombre</label><input type="text" id="npName" value="Mi espectáculo" maxlength="80">
      <label>Dónde</label><select id="npWhere"><option value="desk">Escritorio</option><option value="pick">Elegir otra ubicación…</option></select>
      <p class="hint full">Se crea la carpeta <b id="npFolder"></b> con el proyecto dentro. Cada vez que guardes, los sonidos e imágenes que uses se copian ahí (los que ya estén no se repiten).</p>
      </div></div><footer><button type="button" id="npCancel">Cancelar</button><button type="button" id="npOk" class="danger">Crear</button></footer></div>`;
    document.body.appendChild(dlg);
    const name = dlg.querySelector('#npName'); const where = dlg.querySelector('#npWhere');
    const upd = () => { dlg.querySelector('#npFolder').textContent = `${base || 'Escritorio'}${base ? '/' : ' › '}proyecto _ ${name.value.trim() || 'Sin título'}`; };
    name.oninput = upd; upd();
    where.onchange = async () => { if (where.value === 'pick') { const d = await window.tsl.chooseDir('Dónde crear la carpeta del proyecto'); if (d) { base = d; where.options[1].textContent = d; } else { where.value = base ? 'pick' : 'desk'; } } else base = null; upd(); };
    const done = (v) => { dlg.close(); dlg.remove(); resolve(v); };
    dlg.querySelector('#npCancel').onclick = () => done(null);
    dlg.querySelector('#npOk').onclick = () => done({ name: name.value.trim() || 'Sin título', base: where.value === 'pick' ? base : null });
    dlg.oncancel = (e) => { e.preventDefault(); done(null); };
    dlg.showModal(); name.select();
  });
}
async function createNewProject(from = null) {
  const r = await newProjectDialog(); if (!r) return false;
  const c = await window.tsl.createProject(r);
  if (!c || c.error) { status('No se pudo crear la carpeta del proyecto: ' + (c?.error || '')); return false; }
  if (c.exists && await window.tsl.confirm({ message: 'Ya existe un proyecto con ese nombre ahí', detail: c.filePath + '\n\n¿Sustituirlo por el nuevo?', buttons: ['Sustituir', 'Cancelar'] }) !== 0) return false;
  await startNew(from);
  state.project.name = r.name; state.filePath = c.filePath;
  await save();
  return true;
}
async function relinkDialog() {
  if (!state.missing.size) return;
  const dlg = $('#dlgCategory'); dlg.dataset.relink = '1';
  dlg.addEventListener('close', () => { delete dlg.dataset.relink; }, { once: true });
  const draw = () => {
    const miss = allItems().filter(it => state.missing.has(it.id));
    if (!miss.length) { dlg.close(); status('✔ Todos los sonidos encontrados'); return; }
    dlg.innerHTML = `<form method="dialog" class="dlg"><header>🔗 Sonidos <em>no encontrados</em></header><div class="body">
      <div class="hint">Estos botones apuntan a archivos que no están en este PC. Indica dónde están: con «Buscar en una carpeta» se enlazan todos los que tengan el mismo nombre de archivo.</div>
      <div class="list">${miss.map(it => `<div class="li"><span>${esc(it.name)} <i class="hint">${esc(String(it.file).split(/[\\/]/).pop())}</i></span><button type="button" data-one="${it.id}">Buscar…</button></div>`).join('')}</div>
    </div><footer><button type="button" class="left" data-a="folder">📂 Buscar en una carpeta…</button><button value="cancel">Más tarde</button></footer></form>`;
    dlg.querySelectorAll('[data-one]').forEach(b => b.onclick = async () => {
      const it = findItem(b.dataset.one); const f = (await window.tsl.pickAudio())[0]; if (!f) return;
      const oldName = String(it.file).split(/[\\/]/).pop();
      for (const x of allItems()) if (x.file === it.file) { engine.forget(x.file); x.file = f; }
      dirty(); await checkMissing(); render(); status(`🔗 «${oldName}» enlazado`); draw();
    });
    dlg.querySelector('[data-a=folder]').onclick = async () => {
      const names = [...new Set(miss.map(it => String(it.file).split(/[\\/]/).pop()))];
      const found = await window.tsl.findFiles(names); if (!found) return;
      let n = 0; for (const it of miss) { const nm = String(it.file).split(/[\\/]/).pop(); if (found[nm]) { engine.forget(it.file); it.file = found[nm]; n++; } }
      dirty(); await checkMissing(); render(); status(`🔗 ${n} sonido(s) enlazados`); draw();
    };
  };
  draw(); dlg.returnValue = ''; if (!dlg.open) dlg.showModal();
}

// ---------------- Manual con buscador ----------------
let manualMod = null;
async function openManual(query = '', go = '') {
  manualMod ||= await import('./manual.js');
  const el = $('#manual'); el.hidden = false;
  const S = manualMod.SECTIONS;
  el.innerHTML = `<header><b>📖 Manual · Terror Sound Launcher</b><input type="search" id="manQ" placeholder="Buscar en el manual (p. ej. «relámpago», «5.1», «móvil»)" value="${esc(query)}"><button type="button" data-a="about">Acerca de</button><button type="button" data-a="close">Cerrar (Esc)</button></header>
    <div class="man-body"><nav id="manToc"></nav><article id="manArt"></article></div>`;
  const art = $('#manArt', el), toc = $('#manToc', el), q = $('#manQ', el);
  const strip = (h) => h.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  const norm = (t) => t.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const show = () => {
    const words = norm(q.value.trim()).split(/\s+/).filter(Boolean);
    const hits = S.filter(s => !words.length || words.every(w => norm(s.title + ' ' + strip(s.html)).includes(w)));
    toc.innerHTML = hits.map(s => `<a href="#" data-go="${s.id}">${esc(s.title)}</a>`).join('') || '<div class="hint">Sin resultados</div>';
    art.innerHTML = hits.map(s => `<section id="man-${s.id}"><h2>${esc(s.title)}</h2>${s.html}</section>`).join('') || `<p class="hint">No hay nada sobre «${esc(q.value)}». Prueba con otra palabra.</p>`;
    if (words.length) {
      const walker = document.createTreeWalker(art, NodeFilter.SHOW_TEXT); const nodes = []; while (walker.nextNode()) nodes.push(walker.currentNode);
      for (const n of nodes) {
        const t = n.nodeValue; const nt = norm(t); let idx = -1, len = 0;
        for (const w of words) { const i = nt.indexOf(w); if (i >= 0 && (idx < 0 || i < idx)) { idx = i; len = w.length; } }
        if (idx < 0) continue;
        const m = document.createElement('mark'); m.textContent = t.slice(idx, idx + len);
        const after = n.splitText(idx); after.nodeValue = after.nodeValue.slice(len); n.parentNode.insertBefore(m, after);
      }
    }
    toc.querySelectorAll('[data-go]').forEach(a => a.onclick = (e) => { e.preventDefault(); $('#man-' + a.dataset.go, art)?.scrollIntoView({ behavior: 'smooth' }); });
  };
  q.oninput = show; show(); q.focus();
  if (go) requestAnimationFrame(() => $('#man-' + go, art)?.scrollIntoView());
  $('[data-a=close]', el).onclick = closeManual;
  $('[data-a=about]', el).onclick = () => { closeManual(); about(); };
}
function closeManual() { $('#manual').hidden = true; }

// Teclas globales (v0.16): las teclas de los botones, GO y Parar todo responden aunque la ventana esté
// detrás o minimizada. Modo 'safe' = solo F1–F24, teclado numérico o combinaciones con Ctrl/Alt
// (una letra sola dejaría de escribirse en los demás programas).
const ACCEL_NAMES = { ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Minus: '-', Equal: '=', Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Backquote: '`',
  NumAdd: 'numadd', NumSubtract: 'numsub', NumMultiply: 'nummult', NumDivide: 'numdiv', NumDecimal: 'numdec' };
function keyToAccel(k) {
  if (!k) return null;
  const parts = k.split('+'); let base = parts.pop(); const mods = parts.map(m => m === 'Ctrl' ? 'Control' : m);
  if (/^Num\d$/.test(base)) base = 'num' + base.slice(3);
  else if (ACCEL_NAMES[base]) base = ACCEL_NAMES[base];
  else if (!/^([A-Z0-9]|F\d{1,2}|Space|Tab|Backspace|Delete|Insert|Home|End|PageUp|PageDown|Enter)$/.test(base)) return null;
  return [...mods, base].join('+');
}
const safeGlobalKey = (k) => /^F\d{1,2}$/.test(k.split('+').pop()) || /(^|\+)Num/.test(k) || /^(Ctrl|Alt)\+/.test(k);
function globalKeyList() {
  const s = state.project?.settings || {}; const mode = s.globalKeys || 'off'; if (mode === 'off') return [];
  const ok = (k) => k && (mode === 'all' || safeGlobalKey(k));
  const list = []; const used = new Set();
  const add = (k, o) => { const a = keyToAccel(k); if (!a || used.has(a)) return; used.add(a); list.push({ accel: a, ...o }); };
  if (ok(s.globalGo)) add(s.globalGo, { cmd: 'go' });
  if (ok(s.globalStop)) add(s.globalStop, { cmd: 'stopAll' });
  for (const it of allItems()) if (ok(it.key)) { add(it.key, { cmd: 'trigger', id: it.id, button: 'left' }); if (!/^Shift\+/.test(it.key)) add('Shift+' + it.key, { cmd: 'trigger', id: it.id, button: 'right' }); }
  return list;
}
let globalSig = '';
async function syncGlobalKeys(force) {
  if (!window.tsl.globalKeys) return;
  const list = globalKeyList(); const sig = JSON.stringify(list);
  if (sig === globalSig && !force) return; globalSig = sig;
  const failed = await window.tsl.globalKeys(list);
  state.globalFailed = failed || [];
  if (failed?.length) status('⚠ Estas teclas globales las está usando otro programa: ' + failed.join(', '));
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
        <div class="only51" style="display:contents">${extras.matrixFields(cfg)}</div>
        <label>Probar altavoz</label><div class="tests">${channelNames(n).map((nm, i) => `<button type="button" data-test="${i}">🔊 ${nm}</button>`).join('')}<button type="button" data-a="circle">⟳ Vuelta completa</button></div>
      </div>${idx > 0 ? '<div style="text-align:right"><button type="button" class="danger" data-a="rm">Quitar salida</button></div>' : ''}`;
      card.querySelectorAll('[data-k]').forEach(inp => inp.onchange = inp.oninput = async (e) => {
        const k = inp.dataset.k; cfg[k] = k === 'volume' ? Number(inp.value) : inp.value;
        if (k === 'deviceId') { cfg.deviceLabel = inp.selectedOptions[0]?.textContent; await engine.setOutputs(state.project.outputs); renderMeters(); draw(); }
        else if (k === 'role' && e.type === 'change') { renderMeters(); }
        else if (k === 'volume') engine.output(cfg.id)?.updateVolume();
        dirty();
      });
      card.querySelector('[data-f=matrix]').onchange = (e) => {
        cfg.matrix = e.target.value; dirty();
        if (cfg.matrix === 'custom') {
          const cm = cfg.matrixCustom ||= Array.from({ length: n }, (_, c) => [c === 0 ? 1 : 0, c === 1 ? 1 : 0]);
          const box2 = document.createElement('div'); box2.className = 'full matrix';
          box2.innerHTML = `<table><tr><th>Altavoz</th><th>Izq.</th><th>Der.</th></tr>${channelNames(n).map((nm, c) => `<tr><td>${nm}</td><td><input type="number" min="0" max="1" step="0.1" data-mc="${c},0" value="${cm[c]?.[0] ?? 0}"></td><td><input type="number" min="0" max="1" step="0.1" data-mc="${c},1" value="${cm[c]?.[1] ?? 0}"></td></tr>`).join('')}</table>`;
          e.target.after(box2);
          box2.querySelectorAll('[data-mc]').forEach(inp => inp.oninput = () => { const [c, k] = inp.dataset.mc.split(',').map(Number); (cm[c] ||= [0, 0])[k] = Number(inp.value) || 0; dirty(); });
        }
      };
      card.querySelectorAll('[data-eqo]').forEach(inp => inp.oninput = () => { cfg.eq ||= [0, 0, 0]; cfg.eq[Number(inp.dataset.eqo)] = Number(inp.value) || 0; engine.output(cfg.id)?.updateEq(); dirty(); });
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
let pubT = 0; const publishLater = () => { clearTimeout(pubT); pubT = setTimeout(publishState, 150); };
function publishState() {
  if (!state.project) return;
  // Imágenes de los botones: el PC las sirve al móvil por /img/<id> (solo estas, y con la clave).
  const imgs = {}; for (const c of state.project.categories) for (const it of c.items) if (it.icon?.startsWith('img:')) imgs[it.id] = it.icon.slice(4);
  // Fondo de pantalla del escritorio: también en el móvil (se sirve como /img/__bg).
  const S = state.project.settings;
  if (S.background && /\.(png|jpe?g|webp|gif|bmp|svg)$/i.test(S.background)) imgs.__bg = S.background;
  window.tsl.remoteImages(imgs);
  const hash = (t) => { let h = 0; for (const ch of t) h = (h * 31 + ch.charCodeAt(0)) | 0; return (h >>> 0).toString(36); };
  window.tsl.remoteState({
    master: state.project.settings.masterVolume,
    lightCap: state.lightCap ?? 100, huePaired: !!lights.paired,
    categories: state.project.categories.filter(c => !c.hidden).map(c => ({
      name: c.name, color: c.color,
      items: orderedItems(c).map(it => ({ id: it.id, type: it.type, name: it.name, color: it.color, icon: it.icon && !it.icon.startsWith('img:') ? (it.icon.startsWith('svg:') ? SVG_ICONS[it.icon.slice(4)]?.alt || '' : it.icon) : '', hold: isHold(it), img: imgs[it.id] ? hash(imgs[it.id]) : '', iconMode: it.iconMode || 'bg', tag: it.type === 'group' ? '🎲' : it.type === 'sequence' ? '▶▶' : it.type === 'show' ? '🎬' : it.type === 'light' ? '💡' : isExtraType(it.type) ? EXTRA_TYPES[it.type].icon : (it.key || ''),
        volume: it.volume, loop: !!it.loop, fadeIn: it.fadeIn, fadeOut: it.fadeOut, left: it.left, right: it.right })),
    })),
    actions: ACTIONS,
    bg: imgs.__bg ? { v: hash(imgs.__bg), dim: Math.max(0, Math.min(95, Number(S.bgDim ?? 55))), fit: S.bgFit === 'tile' ? 'tile' : 'cover', padAlpha: Number(S.padAlpha ?? 85) } : null,
    act: { color: /^#[0-9a-f]{6}$/i.test(S.activeColor || '') ? S.activeColor : '#2f8cff', pulse: S.activePulse !== false, classic: S.activeStyle === 'classic', speed: Number(S.activeSpeed) || 1.1 },
    lights: lightsForRemote(),
  });
}
// Panel de luces en directo para el móvil: luces, enlazadas y efectos.
function lightsForRemote() {
  if (!lights.paired) return { paired: false };
  const opt = (id, label, group) => ({ id, label, group });
  return {
    paired: true, linked: hueLinked(), normal: normalLabel(),
    list: lights.list.map(l => ({ id: l.id, name: l.name, on: !!l.state?.on, bri: Math.round((l.state?.bri || 127) / 2.54), color: hueHex(l.state), hasColor: !!l.color, reachable: l.reachable !== false })),
    effects: [...lights.effects.map(e => opt(e.id, e.label, e.kind === 'restore' ? 'Otros' : fxGroupLabel(e.group))),
      ...(state.project.hueEffects || []).map(e => opt('custom:' + e.id, '🎛 ' + e.name, 'Mis efectos')),
      ...state.library.map(e => opt('lib:' + e.id, '⭐ ' + e.name, 'Mi biblioteca'))],
  };
}
function publishStatus(playingItems) {
  window.tsl.remoteStatus({
    playing: [...playingItems].map(([id, progress]) => ({ id, progress })),
    waiting: sequencer.waiting(),
    players: [...engine.players.values()].filter(p => !p.stopping && (!p.preview || p.monitor)).map(p => {
      const pos = p.position();
      return { pid: p.id, key: p.item.file, name: p.item.name, color: p.item.color, loop: !!p.item.loop, remaining: (p.duration - pos) / (p.rate || 1), pos, duration: p.duration,
        offset: p.offset, total: fileDuration(p), vol: p.volPct ?? 100, rate: p.rate, monitor: !!p.monitor, locked: !!(isMonitorLocked(p.item.id) || (p.parent && isMonitorLocked(p.parent))) };
    }),
    locked: state.monitor ? [...(state.monitorLocked || [])] : [],
    time: extras.timersStatus(),
  });
}
function handleRemote(msg) {
  const fade = state.project.settings.defaultFade;
  switch (msg.cmd) {
    case 'trigger': {
      const it = findItem(msg.id); if (!it) break;
      // Con una tecla global no se sabe cuándo se suelta: los botones «mientras pulsas» se encienden y apagan con cada pulsación.
      if (msg.global && isHold(it)) { if ((it.type === 'light' && lights.isRunning(it.id)) || (it.type === 'dmx' && dmx.isRunning(it.id))) holdEnd(it); else if (it.type === 'mic' && it._gHold) { it._gHold = false; holdEnd(it); } else { if (it.type === 'mic') it._gHold = true; holdStart(it); } break; }
      trigger(it, msg.button === 'right' ? it.right : it.left, msg.from || 'Móvil'); break;
    }
    // Botón de susto de una persona (enlace del móvil): por defecto vuelve a lanzar cada vez que se pulsa,
    // aunque siga sonando (no hace falta que acabe). Con mode 'button' hace lo mismo que un clic en el botón.
    case 'susto': {
      const it = findItem(msg.id); if (!it) break;
      const action = msg.mode === 'button' ? it.left : ['sequence', 'show'].includes(it.type) ? 'restart' : 'start';
      trigger(it, action, msg.from || '📲 Móvil'); break;
    }
    case 'hold': { const it = findItem(msg.id); if (it) holdStart(it); break; }
    case 'release': { const it = findItem(msg.id); if (it) holdEnd(it); break; }
    case 'stopAll': stopEverything(0); break;
    case 'log': console.warn('[móvil]', msg.text); status('📱 Aviso del móvil: ' + msg.text); break;
    case 'fadeAll': stopEverything(fade); break;
    case 'go': sequencer.go(); break;
    case 'roomVol': { const r = roomOf(msg.room); if (r) { if (msg.mute != null) r.mute = !!msg.mute; setRoomVol(r.id, msg.value != null ? Number(msg.value) : (r.volume ?? 100), 0.1); } break; }
    case 'roomStop': if (roomOf(msg.room)) stopRoom(msg.room, state.project.settings.defaultFade); break;
    case 'roomAmb': { const r = roomOf(msg.room); if (r) toggleRoomAmbient(r); break; }
    case 'lightsNormal': normalLights(); break;
    // Panel de luces desde el móvil (mismas reglas que en el PC: las enlazadas cambian juntas).
    case 'lightSet': case 'lightAll': {
      const P = msg.st || {}; const st = {};
      if (typeof P.on === 'boolean') st.on = P.on;
      if (P.briPct != null) { st.on = true; st.briPct = Math.max(1, Math.min(100, Number(P.briPct) || 1)); st.transitiontime = 1; }
      if (/^#[0-9a-f]{6}$/i.test(P.color || '')) { st.on = true; st.color = P.color; st.transitiontime = 1; }
      if (!Object.keys(st).length) break;
      const ids = msg.cmd === 'lightAll' ? lights.list.filter(l => !st.color || l.color).map(l => l.id) : (lights.list.some(l => l.id === msg.id) ? hueSet(msg.id, st) : []);
      if (msg.cmd === 'lightAll') ids.forEach(x => lights.set(x, st));
      for (const id of ids) { const l = lights.list.find(x => x.id === id); if (!l) continue; l.state ||= {}; if (st.on != null) l.state.on = st.on; if (st.briPct) l.state.bri = Math.round(st.briPct * 2.54); if (st.color) l.state.mobileColor = st.color; }
      if (!$('#huePanel').hidden) toggleHuePanel(true);
      break;
    }
    case 'lightFx': { const ok = lights.effects.some(e => e.id === msg.effect) || /^(custom|lib):[\w-]+$/.test(String(msg.effect || '')); const to = msg.to === 'all' || msg.to === 'linked' || lights.list.some(l => l.id === msg.to) ? msg.to : 'all'; if (ok) hueEffect(msg.effect, to); break; }
    case 'lightLink': if (lights.list.some(l => l.id === msg.id)) { toggleHueLink(msg.id); if (!$('#huePanel').hidden) toggleHuePanel(true); } break;
    case 'lightUnlink': state.project.settings.hueLinked = []; dirty(); publishState(); break;
    case 'lightsRefresh': lights.refresh().catch(() => {}).then(() => publishState()); break;
    case 'stopPlayer': case 'fadePlayer': {
      const p = engine.players.get(Number(msg.pid)); if (!p) break;
      if (isMonitorLocked(p.item.id) || (p.parent && isMonitorLocked(p.parent))) { status('🔒 Bloqueado mientras monitorizas'); break; }
      engine.stopPlayer(p.id, msg.cmd === 'stopPlayer' ? 0 : (Number(p.item.fadeOut) || fade)); break;
    }
    case 'playerVol': engine.setPlayerVolume(Number(msg.pid), Math.max(0, Math.min(150, Number(msg.value) || 0))); renderPlayersValues(); break;
    case 'playerRate': engine.setPlayerRate(Number(msg.pid), Number(msg.value) || 1); renderPlayersValues(); break;
    case 'seek': engine.seek(Number(msg.pid), Number(msg.pos) || 0); break;
    case 'solo': engine.solo(Number(msg.pid)); break;
    case 'pausePlayer': engine.pause(Number(msg.pid)); break;
    case 'peaks': { const p = engine.players.get(Number(msg.pid)); if (p) engine.peaks(p.item.file, 160).then(pk => pk && window.tsl.remoteSend({ type: 'peaks', key: p.item.file, peaks: pk.map(v => Math.round(v * 100) / 100) })); break; }
    case 'editItem': {
      // Edición desde el móvil: solo campos seguros (nada de rutas de archivos).
      const it = findItem(msg.id); if (!it || !msg.patch) break;
      const P = msg.patch; const num = (v, a, b) => Math.max(a, Math.min(b, Number(v) || 0));
      if (typeof P.name === 'string' && P.name.trim()) it.name = P.name.trim().slice(0, 80);
      if (/^#[0-9a-f]{6}$/i.test(P.color || '')) it.color = P.color;
      if (ACTIONS[P.left]) it.left = P.left;
      if (ACTIONS[P.right]) it.right = P.right;
      if (it.type === 'sound') {
        if (P.volume != null) it.volume = num(P.volume, 0, 150);
        if (P.loop != null) it.loop = !!P.loop;
        if (P.fadeIn != null) it.fadeIn = num(P.fadeIn, 0, 600);
        if (P.fadeOut != null) it.fadeOut = num(P.fadeOut, 0, 600);
      }
      dirty(); render(); status(`📱 «${it.name}» editado desde el móvil (pulsa Guardar para conservarlo)`); break;
    }
    case 'master': {
      const v = Math.max(0, Math.min(100, Number(msg.value) || 0));
      state.project.settings.masterVolume = v; $('#masterVol').value = v; $('#masterVal').textContent = v + '%'; engine.setMasterVolume(v); dirty();
      if ($('#smVol')) { $('#smVol').value = v; $('#smVolV').textContent = v + '%'; }
      publishState(); break;
    }
    // Intensidad de luces (como el deslizador del Modo Show): tope para todas las luces.
    case 'lightCap': {
      const v = Math.max(1, Math.min(100, Number(msg.value) || 1)); state.lightCap = v;
      clearTimeout(handleRemote._lt); handleRemote._lt = setTimeout(() => (window.tsl.hue.cap?.(v), window.tsl.dmx?.cap?.(v)), 120);
      if ($('#smLight')) { $('#smLight').value = v; $('#smLightV').textContent = v + '%'; }
      publishState(); break;
    }
  }
}
async function startRemote(cfg) {
  const r = await window.tsl.remoteStart({ port: cfg.port, key: cfg.key });
  if (r.error) { status('Mando móvil: ' + r.error); return r; }
  state.remoteOn = true; publishState(); publishStatus(computePlaying()); $('#btnRemote').classList.add('on'); status('Mando móvil activo en ' + r.addresses[0]);
  return r;
}
async function remoteDialog() {
  const dlg = $('#dlgOutputs');
  const cfg = remoteCfg();
  const draw = async () => {
    const info = await window.tsl.remoteInfo(cfg.host);
    dlg.innerHTML = `<form method="dialog" class="dlg"><header>Mando <em>móvil</em> (Android e iPhone)</header><div class="body">
      <div class="remote-grid">
        <div class="qr">${info.running ? `<img src="${info.qr}" alt="Código QR"><div class="hint">Escanéalo con la cámara del móvil</div>` : '<div class="qr-off">Servidor parado</div>'}</div>
        <div class="form">
          <label>Estado</label><div><b style="color:${info.running ? '#2ecc40' : 'var(--grey)'}">${info.running ? 'Activo' : 'Parado'}</b> · ${state.remoteClients} móvil(es) conectado(s)</div>
          <label>Puerto</label><input type="number" id="rPort" min="1024" max="65535" value="${cfg.port}">
          <label>Clave</label><div class="inline"><input type="text" id="rKey" value="${esc(cfg.key)}" style="width:140px"><button type="button" data-a="newkey">Nueva</button></div>
          <label>Inicio automático</label><label class="inline"><input type="checkbox" id="rAuto" ${cfg.autostart ? 'checked' : ''}> Activar al abrir el programa</label>
          <label>Red del QR</label>${info.running && info.networks?.length ? `<select id="rHost">${info.networks.map(n => `<option value="${esc(n.address)}" ${n.address === info.host ? 'selected' : ''}>${esc(n.address)} · ${esc(n.label)}</option>`).join('')}</select>` : '<div class="fileinfo">—</div>'}
          <label>Dirección</label><div class="fileinfo">${info.running ? esc(`http://${info.host}:${info.port}/`) : '—'}</div>
          <label>Con datos móviles</label><div class="hint">${info.networks?.some(n => /Tailscale/.test(n.label)) ? '✔ Tailscale está activo: elige su red arriba y escanea el QR. Funciona con wifi y con datos, desde cualquier sitio, sin abrir nada a Internet. Guarda ese QR como icono en la pantalla de inicio.' : 'Con datos móviles el móvil no llega al PC (la dirección es de tu wifi). Solución segura: instala <b>Tailscale</b> (gratis) en este PC y en el móvil, con la misma cuenta. Luego vuelve aquí, elige la red «Tailscale» y escanea el QR. Ver Manual (F1) › Mando móvil.'}</div>
        </div>
      </div>
      <div class="hint" style="border-left:3px solid var(--orange);padding-left:8px"><b>¿Sin wifi en el local?</b> Activa la <b>zona wifi (hotspot / compartir internet)</b> de tu móvil, conecta el PC a esa red y pulsa «Actualizar»: elige esa red en «Red del QR» y escanéalo. El móvil y el PC hablan directamente entre ellos, así que funciona aunque no haya cobertura y casi no gasta datos. En iPhone: Ajustes › Compartir internet › «Permitir a otros conectarse». En Android: Ajustes › Zona wifi / Compartir conexión. Si el móvil no conecta, en Windows abre Configuración › Red e Internet › esa wifi y márcala como <b>red privada</b> (el cortafuegos bloquea las redes públicas).</div>
      <div class="hint">1) El móvil y el PC deben estar en la <b>misma red</b> (la wifi del local o la zona wifi del móvil). 2) La primera vez, Windows pedirá permiso en el cortafuegos: marca «Redes privadas» y acepta.
      3) Escanea el QR (o abre la dirección y escribe la clave). 4) Para tenerlo como app: en iPhone, Safari → Compartir → «Añadir a pantalla de inicio»; en Android, Chrome → ⋮ → «Instalar app».
      En el móvil: toque = acción principal, mantener pulsado = acción secundaria, y botones PARAR, FUNDIR y GO siempre a mano.</div>
    </div><footer>${info.running ? '<button type="button" class="left" data-a="stop">Detener servidor</button><button type="button" data-a="refresh">↻ Actualizar redes</button>' : '<button type="button" class="left danger" data-a="start">Activar mando</button>'}<button type="button" data-a="links" title="Un enlace o QR por persona con un solo botón grande">📲 Botones de susto por persona…</button><button value="ok">Cerrar</button></footer></form>`;
    const save = () => { cfg.host = $('#rHost', dlg)?.value || cfg.host; cfg.port = Number($('#rPort', dlg).value) || 8090; cfg.key = $('#rKey', dlg).value.trim(); cfg.autostart = $('#rAuto', dlg).checked; localStorage.setItem('tsl.remote', JSON.stringify(cfg)); };
    $('#rAuto', dlg).onchange = save;
    $('#rHost', dlg)?.addEventListener('change', (e) => { cfg.host = e.target.value; save(); draw(); });
    dlg.querySelector('[data-a=newkey]').onclick = () => { $('#rKey', dlg).value = String(Math.floor(100000 + Math.random() * 900000)); save(); };
    dlg.querySelector('[data-a=start]')?.addEventListener('click', async () => { save(); if (cfg.key.length < 4) { status('La clave debe tener al menos 4 caracteres.'); return; } await startRemote(cfg); draw(); });
    dlg.querySelector('[data-a=refresh]')?.addEventListener('click', () => draw());
    dlg.querySelector('[data-a=links]').onclick = () => phoneLinks.dialog();
    dlg.querySelector('[data-a=stop]')?.addEventListener('click', async () => { await window.tsl.remoteStop(); state.remoteOn = false; $('#btnRemote').classList.remove('on'); draw(); });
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
    if (!$('#showMode').hidden && e.code === 'Escape') { e.preventDefault(); return showMode(false); }
    if (e.code === 'F1') { e.preventDefault(); return $('#manual').hidden ? openManual() : closeManual(); }
    if (!$('#manual').hidden) { if (e.code === 'Escape') { e.preventDefault(); closeManual(); } return; }
    if (document.querySelector('dialog[open]')) return;
    if (e.ctrlKey && e.code === 'KeyM') { e.preventDefault(); return toggleMonitor(); }
    if (e.target.matches('input, select, textarea')) return;
    if (e.ctrlKey && e.code === 'KeyS') { e.preventDefault(); return save(e.shiftKey); }
    if (e.ctrlKey && e.code === 'KeyO') { e.preventDefault(); return askSaveChanges().then(ok => ok && load()); }
    if (e.ctrlKey && e.code === 'KeyE') { e.preventDefault(); return toggleEdit(); }
    if (e.ctrlKey && e.code === 'KeyF') { e.preventDefault(); return extras.search(); }
    if (state.editing && e.ctrlKey && e.code === 'KeyZ') { e.preventDefault(); return e.shiftKey ? extras.redo() : extras.undo(); }
    if (state.editing && e.ctrlKey && e.code === 'KeyY') { e.preventDefault(); return extras.redo(); }
    if (state.editing && e.ctrlKey && e.code === 'KeyA') { e.preventDefault(); return selectAll(); }
    if (state.editing && e.code === 'Escape' && state.sel.size) { e.preventDefault(); return clearSel(); }
    if (state.editing && (e.code === 'Delete') && state.sel.size) { e.preventDefault(); return deleteSelected(); }
    if (state.editing && e.ctrlKey && (e.code === 'KeyC' || e.code === 'KeyX') && state.sel.size) { e.preventDefault(); return copyItems([...state.sel], e.code === 'KeyX'); }
    if (state.editing && e.ctrlKey && (e.code === 'KeyC' || e.code === 'KeyX')) { if (hoverItemId) { e.preventDefault(); copyItems([hoverItemId], e.code === 'KeyX'); } return; }
    if (state.editing && e.ctrlKey && e.code === 'KeyV') { e.preventDefault(); const sl = document.querySelector('.slot:hover'); return pasteItems(sl ? Number(sl.dataset.pos) : (hoverItemId && cat().layout === 'free' ? findItem(hoverItemId)?.pos : null)); }
    if (e.code === 'Escape') { e.preventDefault(); stopEverything(0); return; }
    if (e.code === 'Enter' || e.code === 'NumpadEnter') { e.preventDefault(); if (!e.repeat) sequencer.go(); return; }
    if (e.code === 'Tab') {
      e.preventDefault(); const vis = visibleCats().map(x => x.i); const n = vis.length; const pos = Math.max(0, vis.indexOf(state.activeCat));
      state.activeCat = vis[(pos + (e.ctrlKey || e.shiftKey ? n - 1 : 1)) % n]; renderTabs(); renderGrid(); return;
    }
    if (e.repeat) return;
    const k = normKey(e);
    const it = cat().items.find(x => x.key === k) || allItems().find(x => x.key === k);
    if (it) { e.preventDefault(); if (isHold(it)) return holdStart(it); return trigger(it, e.shiftKey ? it.right : it.left); }
    if (e.code === 'Space' && !e.ctrlKey) { e.preventDefault(); for (const p of [...engine.players.values()]) if (!p.stopping && !p.preview) engine.pause(p.id); return; }
    if (e.code === 'KeyF' && !e.ctrlKey && !e.altKey) { stopEverything(state.project.settings.defaultFade); }
  });
}

// Botones de luz «mientras lo mantienes pulsado» (estrobos): se encienden al pulsar y paran al soltar.
const isHold = (it) => (it?.type === 'light' && !!it.hue?.hold) || (it?.type === 'dmx' && !!it.dmx?.hold) || (it?.type === 'mic' && it.micAction === 'voice' && !!it.hold);
function holdStart(it) {
  if (it.type === 'mic') { extras.log?.(it, 'mantener'); return extras.micVoice(it, true); }
  if (state.monitor) { status('🎧 Monitorizando: las luces no se disparan'); return; }
  if (it.type === 'dmx') { if (dmx.isRunning(it.id)) return; extras.log?.(it, 'mantener'); dmx.start(it.id, { ...it.dmx, duration: 0, count: 0 }, it); return; }
  if (lights.isRunning(it.id)) return;
  extras.log?.(it, 'mantener'); lights.start(it.id, { ...it.hue, strobe: { ...(it.hue.strobe || {}), count: 0 } });
}
function holdEnd(it) { if (!isHold(it)) return; if (it.type === 'mic') return extras.micVoice(it, false); if (it.type === 'dmx') return dmx.stop(it.id); lights.stop(it.id, true); }
window.addEventListener('keyup', (e) => {
  if (!state.project || document.querySelector('dialog[open]') || e.target.matches?.('input, select, textarea')) return;
  const k = normKey(e); const it = cat().items.find(x => x.key === k) || allItems().find(x => x.key === k);
  if (isHold(it)) holdEnd(it);
});
window.addEventListener('blur', () => { for (const it of allItems()) if (isHold(it)) holdEnd(it); });

function toggleEdit() {
  state.editing = !state.editing;
  if (state.editing) extras.baseline(); else { state.sel.clear(); state.selectMode = false; }
  document.body.classList.toggle('editing', state.editing);
  $('#btnEdit').classList.toggle('on', state.editing);
  $('#btnEdit').textContent = state.editing ? '✎ Editando' : '✎ Editar';
  if (!state.editing && cat().hidden) state.activeCat = Math.max(0, state.project.categories.findIndex(c => !c.hidden));
  status(state.editing ? 'Modo edición: pulsa un botón para editarlo, arrástralo para moverlo (Ctrl = copiar) o suéltalo en una pestaña; clic derecho = copiar, cortar, pegar y mover a otra categoría.' : 'Modo directo');
  render();
}

// ---------------- Modo Show: pantalla limpia con lo justo para el espectáculo ----------------
// Fondo del proyecto (imagen o vídeo), volumen general, intensidad de luces, Pausar y Detener. Esc = salir.
function showMode(on) {
  const el = $('#showMode');
  if (on) {
    el.hidden = false; document.body.classList.add('in-showmode'); renderShowMode();
    document.documentElement.requestFullscreen?.().catch(() => {});
    status('🎭 Modo Show · Esc para salir');
  } else {
    el.hidden = true; document.body.classList.remove('in-showmode');
    const v = el.querySelector('video'); if (v) { v.pause(); v.removeAttribute('src'); v.load(); }
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
}
const runningShows = () => [...sequencer.runs.values()].filter(r => r.show && r.seq.id !== 'showedit');
function renderShowMode() {
  const el = $('#showMode'); const s = state.project.settings;
  const dim = Math.max(0, Math.min(95, Number(s.bgDim ?? 55))) / 100;
  const bg = s.background ? (isVideoBg(s.background) ? `<video class="sm-bg" src="${mediaUrl(s.background)}" autoplay muted loop playsinline></video>` : `<div class="sm-bg" style="background-image:url('${mediaUrl(s.background)}');background-size:${s.bgFit === 'tile' ? 'auto' : 'cover'}"></div>`) : '<div class="sm-bg sm-nobg"></div>';
  const cap = state.lightCap ?? 100;
  el.innerHTML = `${bg}<div class="sm-dim" style="background:rgba(0,0,0,${dim})"></div>
    <div class="sm-top"><div class="sm-title">${esc(state.project.name || 'Terror Sound Launcher')}</div><div class="sm-show" id="smShow"></div><button type="button" class="sm-exit" title="Salir (Esc)">✕ Salir <small>Esc</small></button></div>
    <div class="sm-grid">
      <div class="sm-card sm-vol"><div class="sm-lbl">🔊 Volumen general</div><div class="sm-val" id="smVolV">${s.masterVolume}%</div><input type="range" id="smVol" min="0" max="100" value="${s.masterVolume}"></div>
      <div class="sm-card sm-light"><div class="sm-lbl">💡 Intensidad de luces</div><div class="sm-val" id="smLightV">${cap}%</div><input type="range" id="smLight" min="1" max="100" value="${cap}" ${lights.paired ? '' : 'disabled title="Philips Hue no está vinculado"'}></div>
      <button type="button" class="sm-card sm-btn sm-pause" id="smPause"><span class="sm-ico">⏸</span><span class="sm-lbl">Pausar show</span></button>
      <button type="button" class="sm-card sm-btn sm-stop" id="smStop"><span class="sm-ico">■</span><span class="sm-lbl">Detener show</span></button>
    </div>
    <div class="sm-foot">© Sergio Moral · Terror Sound Launcher</div>`;
  el.querySelector('.sm-exit').onclick = () => showMode(false);
  // Pinchar en la barra del show = ir a ese momento.
  $('#smShow').onpointerdown = (e) => {
    const row = e.target.closest('.sm-st[data-id]'); if (!row) return;
    const bar = row.querySelector('i'); const r = bar.getBoundingClientRect(); const run = sequencer.runs.get(row.dataset.id); if (!run) return;
    const k = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); seekShow(row.dataset.id, k * (run.duration || 0));
  };
  $('#smVol').oninput = (e) => { setMaster(Number(e.target.value)); $('#smVolV').textContent = e.target.value + '%'; publishLater(); };
  let lt = 0;
  $('#smLight').oninput = (e) => { state.lightCap = Number(e.target.value); $('#smLightV').textContent = e.target.value + '%'; clearTimeout(lt); lt = setTimeout(() => (window.tsl.hue.cap?.(state.lightCap), window.tsl.dmx?.cap?.(state.lightCap)), 120); publishLater(); };
  $('#smPause').onclick = () => {
    const shows = runningShows();
    if (shows.length) { const pause = !shows.every(r => r.paused); shows.forEach(r => sequencer.pauseShow(r.seq.id, pause)); }
    else { const ps = [...engine.players.values()].filter(p => !p.stopping && !p.preview); const pause = ps.some(p => p.pausedAt == null); ps.forEach(p => engine.pause(p.id, pause)); }
    updateShowMode();
  };
  $('#smStop').onclick = () => {
    const shows = runningShows(); const fade = state.project.settings.defaultFade;
    if (shows.length) shows.forEach(r => sequencer.stop(r.seq.id, true, fade)); else stopEverything(fade);
    updateShowMode();
  };
  updateShowMode();
}
// Saltar a un momento del show (también si estaba en pausa: sigue en pausa en el nuevo punto).
async function seekShow(id, t) {
  const run = sequencer.runs.get(id); if (!run?.show) return;
  const wasPaused = run.paused; const show = run.seq;
  await sequencer.startShow(show, { from: Math.max(0, Math.min(t, (run.duration || t) - 0.1)) });
  if (wasPaused) sequencer.pauseShow(id, true);
  status(`⏩ ${show.name}: ${fmtShow(t)}`); updateShowMode();
}
function updateShowMode() {
  const el = $('#showMode'); if (el.hidden) return;
  const shows = runningShows(); const box = $('#smShow'); if (!box) return;
  box.innerHTML = shows.length ? shows.map(r => { const t = r.clock(), d = r.duration || 0; return `<div class="sm-st ${r.paused ? 'paused' : ''}" data-id="${esc(r.seq.id)}" title="Pincha en la barra para ir a ese momento"><b>${r.paused ? '⏸' : '🎬'} ${esc(r.seq.name)}</b><span>${fmtShow(t)}</span><i style="--p:${d ? Math.min(100, t / d * 100) : 0}%"></i><span>-${fmtShow(Math.max(0, d - t))}</span></div>`; }).join('') : '<div class="sm-st idle">Ningún show en marcha</div>';
  const paused = shows.length ? shows.every(r => r.paused) : [...engine.players.values()].some(p => p.pausedAt != null);
  const pb = $('#smPause'); if (pb) { pb.classList.toggle('on', paused); pb.querySelector('.sm-ico').textContent = paused ? '▶' : '⏸'; pb.querySelector('.sm-lbl').textContent = paused ? 'Continuar show' : 'Pausar show'; }
  const sv = $('#smVol'); if (sv && document.activeElement !== sv) { sv.value = state.project.settings.masterVolume; $('#smVolV').textContent = sv.value + '%'; }
}

// ---------------- «Más» como menú desplegable de la barra superior ----------------
function toggleMore(force) {
  const d = $('#moreDrop'); const open = force ?? d.hidden;
  d.hidden = !open; $('#btnMore').classList.toggle('on', open);
  localStorage.setItem('tsl.sideTab', open ? 'more' : 'playing');
  if (open && state.project) extras.renderPanel();
}

// ---------------- Arranque ----------------
async function init() {
  $('#ver').textContent = 'v' + (await window.tsl.appInfo()).version;
  $('#btnNew').onclick = async () => {
    if (!(await askSaveChanges('¿Guardar el proyecto actual antes de crear uno nuevo?', 'Guardar y crear', 'Crear sin guardar'))) return;
    await createNewProject();
  };
  $('#btnOpen').onclick = async () => { if (await askSaveChanges()) await load(); };
  $('#btnSave').onclick = (e) => save(e.shiftKey);
  $('#btnOutputs').onclick = editOutputs;
  $('#btnRooms').onclick = roomsDialog;
  $('#btnRemote').onclick = remoteDialog;
  $('#btnLightsHub').onclick = () => lightsHub();
  $('#btnCard').onclick = () => audioProfileDialog();
  $('#btnConfig').onclick = configDialog;
  $('#btnMonitor').onclick = () => toggleMonitor();
  $('#btnManual').onclick = () => openManual();
  $('#btnSearch').onclick = () => extras.search();
  $('#btnMore').onclick = () => toggleMore(); $('#moreClose').onclick = () => toggleMore(false);
  $('#btnShowMode').onclick = () => showMode(true);
  // En pantalla completa, Esc la quita el propio sistema: al salir de ella se sale también del Modo Show.
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && !$('#showMode').hidden) showMode(false); });
  // «Más» es ahora un menú desplegable de la barra superior (antes era una pestaña junto a «Sonando»).
  const sideTab = (more) => toggleMore(more);
  // La pestaña «Más» se recuerda, pero se abre cuando ya hay proyecto: antes se dibujaba sin proyecto,
  // el arranque se cortaba y el programa (o el proyecto abierto con doble clic) aparecía vacío.
  const reopenMore = localStorage.getItem('tsl.sideTab') === 'more';
  $('#btnLights').onclick = () => normalLights();
  $('#btnHuePanel').onclick = () => toggleHuePanel();
  state.library = (await window.tsl.storeGet('efectos')) || [];
  state.defaults = await window.tsl.storeGet('predeterminado');
  lights.init().then(() => applyNormalOnOpen()).catch(e => console.warn('Hue', e));
  dmx.init().then(() => dmx.sync()).catch(e => console.warn('DMX', e));
  // Ayudas ⓘ al lado de cada opción de las ventanas.
  window.__help = installHelp({ loadManual: async () => { manualMod ||= await import('./manual.js'); return manualMod.SECTIONS; } });
  window.tsl.onMediaProgress((m) => status(`Convirtiendo «${basename(m.file)}» (5.1 sin pérdidas)… ${Math.round(m.progress * 100)}%`));
  $('#btnEdit').onclick = toggleEdit;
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
  window.tsl.onSdClients?.((n) => { state.sdClients = n; publishState(); status(n ? '🎛 Stream Deck conectado' : 'Stream Deck desconectado'); if (extras.panelOpen?.('sd')) extras.renderSd(); });
  window.tsl.onRemoteClients((n) => { state.remoteClients = n; $('#btnRemote').dataset.n = n || ''; status(n ? `📱 ${n} móvil(es) conectado(s)` : 'Mando móvil sin conexiones'); });

  // Recupera el último proyecto o el borrador (por si la app se cerró de golpe).
  let ok = false;
  // Doble clic en un .tsl: se abre ese proyecto (antes se abría el último borrador y parecía no hacer nada).
  const asked = await window.tsl.pendingOpen();
  // Antes de abrir otro proyecto con doble clic: si el borrador de la última sesión es de OTRO proyecto
  // y tenía cambios sin guardar, se ofrece guardarlos (antes se perdían y el proyecto parecía vacío).
  if (asked) await rescueOtherDraft(asked);
  if (asked) ok = await load(asked);
  const draft = ok ? null : JSON.parse(localStorage.getItem('tsl.draft') || 'null');
  if (ok) { /* ya abierto */ }
  else if (draft?.project) {
    try {
      state.project = normalize(draft.project); state.filePath = draft.filePath; ok = true;
      // Para saber si el borrador tiene cambios sin guardar, se compara con el archivo del disco.
      const disk = draft.filePath ? await window.tsl.openProject(draft.filePath).catch(() => null) : null;
      state.savedJson = disk && !disk.error ? projJson(normalize(disk.data)) : null;
    } catch { ok = false; }
  }
  else if (state.filePath) { try { ok = await load(state.filePath); } catch { ok = false; } }
  window.tsl.onOpenFile(async (f) => { if (samePath(f, state.filePath) && !checkUnsaved()) return; if (await askSaveChanges()) await load(f); });
  window.tsl.onAskClose(async () => {
    if (!checkUnsaved()) return window.tsl.closeAnswer(true);
    const r = await window.tsl.confirm({ message: '¿Guardar los cambios antes de salir?', detail: `Proyecto: ${state.project?.name || 'Sin título'}${state.filePath ? '\n' + state.filePath : ''}\n\nSi sales sin guardar, el archivo del proyecto se queda como estaba la última vez que guardaste.`, buttons: ['Guardar y salir', 'Cancelar', 'Salir sin guardar'] });
    if (r === 1) return window.tsl.closeAnswer(false);
    if (r === 0) { await save(); if (checkUnsaved()) return window.tsl.closeAnswer(false); }
    else localStorage.removeItem('tsl.draft');
    window.tsl.closeAnswer(true);
  });
  if (!ok) { state.project = newProject(); state.savedJson = projJson(state.project); }
  await afterProjectChange();
  checkUnsaved(); renderTitle();
  if (reopenMore) toggleMore(true);
  window.addEventListener('resize', () => layoutPlaying());
  const rc = remoteCfg(); if (rc.autostart) startRemote(rc);
  requestAnimationFrame(tick);
  // El mando móvil se actualiza aparte del dibujo de la ventana: así funciona aunque el PC
  // tenga la ventana minimizada o tapada (antes se quedaba con el sonido anterior).
  // Estado al móvil 4 veces por segundo mientras el mando esté activo (aunque la ventana esté minimizada).
  setInterval(() => { if (state.remoteOn || state.remoteClients > 0 || state.sdClients > 0) publishStatus(computePlaying()); }, 250);
  addEventListener('resize', () => { if (state.project) applyImgReserve(cat()); });
  window.__tsl = { mic, phoneLinks, lightsHub, newExtraFor: (t) => newExtra(t, baseItem()), depsAssistant, streamDeckDialog, sdIconPng, pasteImage, copyImageTo, addImage, moveCategory, renderImages, soundSearch, setSearchFolders, copyAttrs, pasteAttrs, applyNormalOnOpen, deleteItems, showMode, toggleMore, goToItem, editItem, editAny, applyBackground, applyFormat, layoutPlaying, extras, stopItem, engine, state, startRemote, load, createNewProject, newProjectDialog, publishState, normalize, trigger, sequencer, findItem, handleRemote, lights, newShow, newLight, newGroup, render, isActive, copyItems, pasteItems, placeItems, setLayout, sortItems, toggleMonitor, save, stopEverything, padMenu, manageLibrary, editGroup, remoteDialog, normalLights, normalLightsDialog, toggleSel, selectAll, clearSel, deleteSelected, bulkEditDialog, hueEffect, hueSet, toggleHueLink, toggleHuePanel, checkUnsaved, appearanceDialog, configDialog, roomsDialog, roomOf, stopRoom, setRoomVol, renderRooms, lightSync, globalKeyList, syncGlobalKeys, keyToAccel, afterProjectChange, editSequence, dmx, editDmx, parseQxf, holdStart, holdEnd }; // para pruebas automáticas
}
init();
