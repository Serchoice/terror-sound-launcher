// Funciones de Sound Show 2 que se usan menos (v0.8): pestaña «Más», nuevos tipos de botón
// (vídeo/imagen, lista, QLC+, OSC/HTTP/MIDI, programa, voz, enlace), MIDI, OSC de entrada,
// temporizadores, programaciones, notas, grabar, historial, deshacer, recientes, favoritos y buscador.
// © Sergio Moral. Todos los derechos reservados.
import { FX_DEFAULT, FX_PRESETS, EQ_BANDS, MATRIX_PRESETS, fxActive } from './audio.js';

export const EXTRA_TYPES = {
  video: { label: 'Vídeo / imagen', icon: '🎞', desc: 'Un vídeo (con su sonido por la salida que elijas) o una imagen a pantalla completa en el monitor o proyector que elijas, con fundido.' },
  playlist: { label: 'Lista de reproducción', icon: '📃', desc: 'Varias pistas seguidas, en orden o al azar, en bucle y con fundido entre ellas. Clic derecho = siguiente pista.' },
  tts: { label: 'Voz (texto a voz)', icon: '🗣', desc: 'Dice en voz alta un texto con las voces de Windows, por la salida y altavoces que elijas, con efectos (voz de ultratumba…).' },
  qlc: { label: 'QLC+ (luces DMX)', icon: '🎛', desc: 'Lanza o para una función de QLC+ (escena, chaser, show) o mueve un botón/deslizador de su consola virtual.' },
  net: { label: 'OSC / HTTP / MIDI', icon: '📡', desc: 'Envía un mensaje OSC, abre una dirección web (HTTP) o manda una nota/CC MIDI a otros aparatos y programas.' },
  run: { label: 'Ejecutar programa', icon: '🖥', desc: 'Abre un programa, un acceso directo o un archivo (por ejemplo, un vídeo en VLC).' },
  mic: { label: 'Micrófono / cambio de voz', icon: '🎤', desc: 'Para el micrófono en directo (Más › Micrófono): cambia la voz de la actriz al pulsarlo (monstruo, fantasma, reverb…), o enciende y apaga el micrófono.' },
  link: { label: 'Enlace a otro botón', icon: '🔗', desc: 'Un botón que lanza otro botón (de cualquier categoría). Útil para tener a mano los favoritos.' },
};
export const isExtraType = (t) => t in EXTRA_TYPES;
const IMG_RE = /\.(png|jpe?g|webp|gif|bmp|svg)$/i;

export function newExtra(type, base) {
  const d = { video: { file: '', display: -1, fit: 'contain', fade: 1, loop: false, volume: 100, mute: false, end: 'black', overlay: false, duration: 0, color: '#16324f' },
    playlist: { tracks: [], order: 'seq', loop: true, xfade: 2, color: '#3a2410', right: 'next' },
    tts: { text: 'Bienvenidos… no deberíais haber venido.', voice: '', rate: 0, color: '#2a0a08', fx: { ...FX_DEFAULT, ...FX_PRESETS.ultratumba } },
    qlc: { qlcMode: 'function', qlcId: '', qlcName: '', qlcAction: 'toggle', qlcValue: 255, color: '#16324f' },
    net: { netMode: 'osc', host: '127.0.0.1', port: 8000, address: '/tsl/1', args: '1', url: 'http://', method: 'GET', body: '', midiOut: '', midiType: 'note', midiCh: 1, midiNum: 60, midiVal: 127, color: '#33363a' },
    run: { file: '', args: '', color: '#1e1e1e' },
    link: { target: '', color: '#4a4a4a' },
    mic: { micAction: 'voice', hold: false, duration: 0, color: '#4a1060', fx: { ...FX_DEFAULT, ...FX_PRESETS.demonio } } }[type];
  return { ...base, type, name: EXTRA_TYPES[type].label, icon: EXTRA_TYPES[type].icon, left: 'toggle', right: 'stop', ...d };
}

export function createExtras(api) {
  const { state, engine, findItem, allItems, status, dirty, esc, fmt, uid } = api;
  const $ = (s, r = document) => r.querySelector(s);
  const X = {};
  const videoOn = new Map(); // id -> true mientras se ve en pantalla
  const qlcOn = new Set();
  const playlists = new Map(); // id -> { idx, order, stopped }
  let qlcInfo = { connected: false, functions: [], widgets: [] };

  // ---------------- Historial ----------------
  const history = [];
  X.log = (it, how = 'PC') => { history.unshift({ t: new Date(), name: it?.name || String(it), how }); if (history.length > 300) history.pop(); if (X.panelOpen('hist')) X.renderHistory(); };

  // ---------------- Lanzar / parar ----------------
  X.isActive = (it) => {
    if (!it) return false;
    if (it.type === 'video') return videoOn.has(it.id);
    if (it.type === 'qlc') return qlcOn.has(it.id);
    if (it.type === 'link') { const t = findItem(it.target); return t && t.type !== 'link' ? api.isActive(t) : false; }
    if (it.type === 'playlist') return playlists.has(it.id) && !playlists.get(it.id).stopped;
    if (it.type === 'mic') return it.micAction === 'onoff' ? api.mic.on : it.micAction === 'mute' ? !!api.mic.muted : api.mic.override?.id === it.id;
    return false;
  };
  const outDevice = (outId) => { const o = engine.output(outId); return o?.cfg?.deviceId || 'default'; };
  // ---------------- Micrófono en directo ----------------
  const micCfg = () => { const s = state.project.settings; s.mic ||= { deviceId: 'default', output: state.project.outputs[0]?.id, route: [], volume: 100, fxKey: '__soft', fx: { ...FX_DEFAULT, reverb: 15, reverbSize: 1.6 } }; return s.mic; };
  X.micStart = async () => { const ok = await api.mic.start(micCfg()); status(ok ? `🎤 Micrófono abierto · retardo aprox. ${api.mic.latencyMs ?? '?'} ms` : '🎤 ' + api.mic.error); return ok; };
  X.micStop = () => { api.mic.stop(); status('🎤 Micrófono cerrado'); };
  let micT = 0;
  X.micVoice = (it, on) => {
    clearTimeout(micT);
    if (!on) { if (api.mic.override?.id === it.id) api.mic.setOverride(null); api.renderGrid(); return; }
    if (!api.mic.on) status('🎤 El micrófono está cerrado: ábrelo en Más › Micrófono (el cambio de voz queda preparado)');
    api.mic.setOverride(it.id, it.fx || null, it.name); api.renderGrid();
    if (Number(it.duration) > 0 && !it.hold) micT = setTimeout(() => X.micVoice(it, false), Number(it.duration) * 1000);
  };
  X.micMute = (on) => { api.mic.muted = on; api.mic.setVolume(on ? 0 : micCfg().volume); api.renderGrid(); };
  X.play = async (it, opts = {}) => {
    switch (it.type) {
      case 'mic': {
        if (it.micAction === 'onoff') { if (api.mic.on) X.micStop(); else await X.micStart(); }
        else if (it.micAction === 'mute') X.micMute(!api.mic.muted);
        else X.micVoice(it, api.mic.override?.id !== it.id);
        if (X.panelOpen('mic')) X.renderMic(); return [];
      }
      case 'video': {
        if (!it.file) { status('El botón de vídeo no tiene archivo'); return []; }
        const kind = IMG_RE.test(it.file) ? 'image' : 'video';
        const r = await window.tsl.screenCmd({ op: 'show', id: it.id, file: it.file, kind, display: state.project.settings.screenDisplay ?? it.display ?? -1, fit: it.fit, fade: Number(opts.fadeIn) || Number(it.fade) || 0, loop: !!it.loop,
          volume: Math.min(1, (Number(it.volume) || 0) / 100) * Math.min(1, engine.masterGain), mute: !!it.mute || state.monitor, sinkId: outDevice(it.output), end: it.end, overlay: !!it.overlay, duration: Number(it.duration) || 0 });
        if (r?.error) status('Pantalla: ' + r.error); else { videoOn.set(it.id, true); status(`🎞 ${it.name}`); }
        return [];
      }
      case 'playlist': return playTrack(it, 0, opts);
      case 'tts': {
        const r = await window.tsl.ttsFile({ text: it.text, voice: it.voice, rate: it.rate });
        if (r?.error) {
          // Sin voces de Windows: voz del sistema (sale por la salida predeterminada).
          if ('speechSynthesis' in window) { const u = new SpeechSynthesisUtterance(it.text); u.lang = 'es-ES'; u.rate = 1 + (Number(it.rate) || 0) / 10; speechSynthesis.speak(u); status('🗣 ' + it.name + ' (voz del sistema)'); return []; }
          status('Voz: ' + r.error); return [];
        }
        engine.forget(r.path);
        return api.playSound({ ...it, type: 'sound', file: r.path, loop: false }, opts);
      }
      case 'qlc': {
        const action = it.qlcAction === 'toggle' ? (qlcOn.has(it.id) ? 'stop' : 'start') : it.qlcAction;
        const r = await window.tsl.qlcRun({ mode: it.qlcMode, id: it.qlcId, action, value: it.qlcValue });
        if (r?.error) { status('QLC+: ' + r.error); return []; }
        if (it.qlcMode === 'function') { if (action === 'start') qlcOn.add(it.id); else qlcOn.delete(it.id); }
        status(`🎛 QLC+: ${it.name}`); api.renderGrid(); return [];
      }
      case 'net': await sendNet(it); return [];
      case 'run': { const r = await window.tsl.runProgram({ file: it.file, args: it.args }); status(r?.error ? 'Programa: ' + r.error : `🖥 ${it.name}`); return []; }
      case 'link': { const t = findItem(it.target); if (!t || t.type === 'link') { status('El enlace no apunta a ningún botón'); return []; } return api.playItem(t, opts); }
    }
    return [];
  };
  X.stop = (id, fade = 0) => {
    const it = findItem(id); if (!it) return;
    if (it.type === 'mic') { if (it.micAction === 'voice' && api.mic.override?.id === id) X.micVoice(it, false); else if (it.micAction === 'mute' && api.mic.muted) X.micMute(false); else if (it.micAction === 'onoff' && api.mic.on) X.micStop(); if (X.panelOpen('mic')) X.renderMic(); return; }
    if (it.type === 'video') { videoOn.delete(id); window.tsl.screenCmd({ op: 'stop', id, fade: fade || Number(it.fade) || 0 }); }
    else if (it.type === 'qlc' && it.qlcMode === 'function' && qlcOn.has(id)) { qlcOn.delete(id); window.tsl.qlcRun({ mode: 'function', id: it.qlcId, action: 'stop' }); }
    else if (it.type === 'playlist') { const st = playlists.get(id); if (st) st.stopped = true; playlists.delete(id); engine.stopItem(id, fade); }
    else if (it.type === 'tts') engine.stopItem(id, fade);
    else if (it.type === 'link') { const t = findItem(it.target); if (t && t.type !== 'link') api.stopItem(t.id, fade); }
    api.renderGrid();
  };
  X.stopAll = (fade = 0) => {
    for (const id of [...videoOn.keys()]) if (!findItem(id)?.locked) X.stop(id, fade);
    for (const id of [...playlists.keys()]) if (!findItem(id)?.locked) X.stop(id, fade);
  };
  X.pause = (it) => {
    if (it.type === 'video') { window.tsl.screenCmd({ op: 'pause', id: it.id, on: !it._paused }); it._paused = !it._paused; return; }
    if (it.type === 'link') { const t = findItem(it.target); if (t) X.pause(t); return; }
    engine.pauseItem(it.id);
  };
  window.tsl.onScreenEnded((id) => { const it = findItem(id); if (!it || it.end !== 'hold' || it.loop) videoOn.delete(id); api.renderGrid(); });
  window.tsl.onScreenState((ids) => { for (const id of [...videoOn.keys()]) if (!ids.includes(id)) videoOn.delete(id); api.renderGrid(); });

  // Lista de reproducción: una pista detrás de otra (con fundido), en orden o al azar.
  function order(it) { const n = it.tracks.length; const a = [...Array(n).keys()]; if (it.order === 'random') for (let i = n - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  async function playTrack(it, step, opts = {}) {
    if (!it.tracks?.length) { status('La lista no tiene pistas'); return []; }
    let st = playlists.get(it.id);
    if (!st || st.stopped) { st = { idx: -1, order: order(it), stopped: false }; playlists.set(it.id, st); }
    st.idx += step === 0 ? 1 : step;
    if (st.idx < 0) st.idx = 0;
    if (st.idx >= st.order.length) { if (!it.loop) { X.stop(it.id); return []; } st.order = order(it); st.idx = 0; }
    const file = it.tracks[st.order[st.idx]];
    const xf = Math.max(0, Number(it.xfade) || 0);
    const track = { ...it, id: it.id + '#' + st.idx, type: 'sound', file, name: `${it.name} · ${api.basename(file)}`, loop: false, autoFadeOut: xf > 0, fadeOut: xf };
    const mine = st;
    let next = null;
    const onEnd = () => { clearTimeout(next); if (!mine.stopped && playlists.get(it.id) === mine && !engine.isPlaying(it.id)) playTrack(it, 1); };
    const ps = await api.playSound(track, { ...opts, parent: it.id, fadeIn: st.idx > 0 ? xf : opts.fadeIn, onEnd });
    // Fundido: la siguiente entra un poco antes de que acabe esta.
    const p = ps[0];
    if (p && xf > 0 && p.duration > xf * 2) next = setTimeout(() => { if (!mine.stopped && playlists.get(it.id) === mine) { const cur = engine.players.get(p.id); if (cur && !cur.stopping) playTrack(it, 1); } }, (p.duration / p.rate - xf) * 1000);
    return ps;
  }
  X.next = (it, dir = 1) => {
    if (it.type !== 'playlist') return;
    const st = playlists.get(it.id);
    if (!st) return playTrack(it, 0);
    const xf = Number(it.xfade) || 0;
    for (const p of engine.playersOf(it.id)) engine.stopPlayer(p.id, xf || 0.05);
    st.stopped = true; playlists.set(it.id, { ...st, stopped: false });
    return playTrack(it, dir === 1 ? 1 : -1);
  };

  // ---------------- OSC / HTTP / MIDI de salida ----------------
  async function sendNet(it) {
    let r;
    if (it.netMode === 'http') r = await window.tsl.http({ url: it.url, method: it.method || 'GET', body: it.body });
    else if (it.netMode === 'midi') r = midiSend(it);
    else r = await window.tsl.oscSend({ host: it.host, port: it.port, address: it.address, args: it.args });
    status(r?.error ? `📡 ${it.name}: ${r.error}` : `📡 ${it.name}${r?.status ? ` (respuesta ${r.status})` : ''}`);
    api.flash(it.id);
  }

  // ---------------- MIDI ----------------
  let midi = null; let learnCb = null;
  X.midiInit = async () => {
    if (midi || !navigator.requestMIDIAccess) return midi;
    try { midi = await navigator.requestMIDIAccess({ sysex: false }); } catch { midi = null; return null; }
    const bind = () => { for (const inp of midi.inputs.values()) inp.onmidimessage = onMidi; if (X.panelOpen('io')) X.renderIo(); };
    midi.onstatechange = bind; bind();
    return midi;
  };
  const midiKey = (d) => { const type = d[0] & 0xf0; const ch = (d[0] & 0x0f) + 1; if (type === 0x90 && d[2] > 0) return { kind: 'note', ch, num: d[1] }; if (type === 0xb0 && d[2] > 0) return { kind: 'cc', ch, num: d[1] }; if (type === 0xc0) return { kind: 'pc', ch, num: d[1] }; return null; };
  const midiName = (m) => m ? `${m.kind === 'note' ? 'Nota' : m.kind === 'cc' ? 'CC' : 'PC'} ${m.num} · canal ${m.ch}` : '—';
  X.midiName = midiName;
  function onMidi(e) {
    const sel = state.project?.settings.midiIn || ''; if (sel && e.target.id !== sel) return;
    const m = midiKey(e.data); if (!m) return;
    if (learnCb) { const cb = learnCb; learnCb = null; cb(m); return; }
    const same = (x) => x && x.kind === m.kind && x.num === m.num && x.ch === m.ch;
    const g = state.project.settings.midiGlobal || {};
    if (same(g.go)) return api.go(); if (same(g.stop)) return api.stopEverything(0); if (same(g.fade)) return api.stopEverything(state.project.settings.defaultFade);
    const it = allItems().find(x => same(x.midi));
    if (it) { X.log(it, 'MIDI'); api.trigger(it, it.left); }
  }
  X.midiLearn = (cb) => { X.midiInit().then(m => { if (!m) { status('Este PC no tiene MIDI o no se ha permitido.'); return; } learnCb = cb; status('🎹 Pulsa una tecla, pad o control del aparato MIDI…'); }); };
  X.midiCancel = () => { learnCb = null; };
  function midiSend(it) {
    if (!midi) return { error: 'MIDI no iniciado (Más › OSC y MIDI)' };
    const outs = [...midi.outputs.values()]; const o = outs.find(x => x.id === it.midiOut) || outs[0];
    if (!o) return { error: 'No hay salidas MIDI' };
    const ch = Math.max(1, Math.min(16, Number(it.midiCh) || 1)) - 1; const n = Math.max(0, Math.min(127, Number(it.midiNum) || 0)); const v = Math.max(0, Math.min(127, Number(it.midiVal) ?? 127));
    if (it.midiType === 'cc') o.send([0xb0 | ch, n, v]);
    else if (it.midiType === 'pc') o.send([0xc0 | ch, n]);
    else { o.send([0x90 | ch, n, v]); setTimeout(() => o.send([0x80 | ch, n, 0]), 150); }
    return { ok: true };
  }

  // ---------------- OSC de entrada ----------------
  // /tsl/go · /tsl/stop · /tsl/fade · /tsl/trigger "Nombre" · /tsl/trigger/Nombre · /tsl/master 80 · /tsl/black
  window.tsl.onOsc((m) => {
    const a = m.address.toLowerCase(); const arg = m.args[0];
    const byName = (n) => allItems().find(x => x.id === n || x.name.toLowerCase() === String(n).toLowerCase());
    if (a === '/tsl/go') api.go();
    else if (a === '/tsl/stop') api.stopEverything(0);
    else if (a === '/tsl/fade') api.stopEverything(state.project.settings.defaultFade);
    else if (a === '/tsl/black') window.tsl.screenCmd({ op: 'black', fade: Number(arg) || 1 });
    else if (a === '/tsl/master') api.setMaster(Number(arg));
    else if (a.startsWith('/tsl/trigger')) { const n = a === '/tsl/trigger' ? arg : decodeURIComponent(m.address.slice(13)); const it = byName(n); if (it) { X.log(it, 'OSC'); api.trigger(it, it.left); } }
    else if (a.startsWith('/tsl/stop/')) { const it = byName(decodeURIComponent(m.address.slice(10))); if (it) api.stopItem(it.id, 0); }
    if (X.panelOpen('io')) { const l = $('#oscLast'); if (l) l.textContent = `${m.address} ${m.args.join(' ')} (de ${m.from})`; }
  });
  X.applySettings = async () => {
    const s = state.project.settings;
    const r = await window.tsl.oscListen(Number(s.oscIn) || 0);
    if (r?.error) status('OSC: no se puede escuchar en el puerto ' + s.oscIn + ' (' + r.error + ')');
    if (s.midiOn || allItems().some(x => x.midi || (x.type === 'net' && x.netMode === 'midi'))) X.midiInit();
    if (s.qlcHost && s.qlcAuto && !qlcInfo.connected) window.tsl.qlcConnect(s.qlcHost);
  };
  window.tsl.onQlc((i) => { qlcInfo = i; if (X.panelOpen('qlc')) X.renderQlc(); });

  // ---------------- Temporizadores, reloj y programaciones ----------------
  const timers = []; // { id, name, total, left, running, itemId }
  const show = { start: 0, acc: 0, running: false };
  const showTime = () => show.acc + (show.running ? (Date.now() - show.start) / 1000 : 0);
  let lastTick = Date.now();
  setInterval(() => {
    const now = Date.now(); const dt = (now - lastTick) / 1000; lastTick = now;
    for (const t of timers) if (t.running) {
      t.left = Math.max(0, t.left - dt);
      if (t.left === 0) { t.running = false; status(`⏱ ¡Tiempo! ${t.name}`); const it = findItem(t.itemId); if (it) { X.log(it, 'Temporizador'); api.trigger(it, it.left); } }
    }
    checkSchedules(new Date(now));
    if (X.panelOpen('time')) X.renderTimes(true);
    X.renderClock();
  }, 250);
  // Reloj y cuentas atrás en pantalla: en la barra superior (si cabe) o sobre los botones (se puede mover).
  X.renderClock = () => {
    const s = state.project?.settings; const top = $('#clockTop'), board = $('#clockBoard'); if (!top || !board) return;
    let pos = s?.clockPos || 'off';
    if (pos === 'top' && window.innerWidth < 1250) pos = 'board'; // sin hueco arriba: sobre los botones
    top.hidden = pos !== 'top'; board.hidden = pos !== 'board';
    if (pos === 'off') return;
    const st = X.timersStatus(); const now = new Date().toLocaleTimeString('es-ES');
    const parts = [`<span class="ck-time">${now}</span>`];
    if (st.show) parts.push(`<span class="ck-show" title="Cronómetro del show">⏱ ${st.show}</span>`);
    for (const t of st.timers) parts.push(`<span class="ck-timer ${t.done ? 'done' : ''}" title="Cuenta atrás">⏳ ${esc(t.name)} <b>${t.left}</b></span>`);
    const html = parts.join('');
    const el = pos === 'top' ? top : board;
    if (el.dataset.h !== html) { el.dataset.h = html; el.innerHTML = html; }
    if (pos === 'board' && s.clockXY && !board.dataset.placed) { board.style.left = s.clockXY[0] + '%'; board.style.top = s.clockXY[1] + '%'; board.style.right = 'auto'; board.style.bottom = 'auto'; board.dataset.placed = '1'; }
  };
  setTimeout(() => {
    const board = $('#clockBoard'); if (!board) return;
    board.onpointerdown = (e) => {
      const host = board.parentElement.getBoundingClientRect(); const r = board.getBoundingClientRect(); const dx = e.clientX - r.left, dy = e.clientY - r.top;
      board.setPointerCapture(e.pointerId); board.classList.add('drag');
      board.onpointermove = (ev) => { const x = Math.max(0, Math.min(host.width - r.width, ev.clientX - host.left - dx)), y = Math.max(0, Math.min(host.height - r.height, ev.clientY - host.top - dy)); board.style.left = (x / host.width * 100) + '%'; board.style.top = (y / host.height * 100) + '%'; board.style.right = 'auto'; board.style.bottom = 'auto'; };
      board.onpointerup = () => { board.onpointermove = null; board.classList.remove('drag'); if (state.project) { state.project.settings.clockXY = [parseFloat(board.style.left), parseFloat(board.style.top)]; api.dirty?.(); } };
    };
  }, 0);
  X.timersStatus = () => ({ clock: new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }), show: show.running || show.acc ? fmt(showTime()) : '', timers: timers.filter(t => t.running || t.left < t.total).map(t => ({ name: t.name, left: fmt(Math.ceil(t.left)), done: t.left === 0 })) });
  function checkSchedules(d) {
    const list = state.project?.schedules || [];
    const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; const day = d.toDateString();
    for (const s of list) {
      if (!s.enabled) continue;
      const it = findItem(s.itemId); if (!it) continue;
      if (s.mode === 'at' && s.time === hm && s._last !== day + hm) { s._last = day + hm; X.log(it, 'Programado ' + s.time); api.trigger(it, it.left); }
      if (s.mode === 'every' && Number(s.minutes) > 0) { s._next ||= Date.now() + s.minutes * 60000; if (Date.now() >= s._next) { s._next = Date.now() + s.minutes * 60000; X.log(it, `Cada ${s.minutes} min`); api.trigger(it, it.left); } }
    }
  }

  // ---------------- Deshacer / rehacer ----------------
  const undo = []; const redo = []; let lastSnap = ''; let restoring = false; let snapT = 0;
  X.snapshot = () => {
    if (restoring || !state.project) return;
    clearTimeout(snapT);
    snapT = setTimeout(() => { const j = JSON.stringify(state.project); if (j === lastSnap) return; if (lastSnap) { undo.push(lastSnap); if (undo.length > 60) undo.shift(); redo.length = 0; } lastSnap = j; }, 350);
  };
  X.baseline = () => { clearTimeout(snapT); if (state.project) lastSnap = JSON.stringify(state.project); };
  X.resetHistory = () => { undo.length = 0; redo.length = 0; lastSnap = state.project ? JSON.stringify(state.project) : ''; };
  const restore = (j) => { restoring = true; const keep = state.activeCat; api.setProject(JSON.parse(j)); state.activeCat = Math.min(keep, state.project.categories.length - 1); lastSnap = j; api.render(); setTimeout(() => { restoring = false; }, 400); };
  const flush = () => { clearTimeout(snapT); if (!state.project || restoring) return; const j = JSON.stringify(state.project); if (lastSnap && j !== lastSnap) { undo.push(lastSnap); if (undo.length > 60) undo.shift(); redo.length = 0; } lastSnap = j; };
  X.canUndo = () => undo.length > 0; X.canRedo = () => redo.length > 0;
  X.undo = () => { flush(); if (!undo.length) { status('Nada que deshacer'); return; } redo.push(JSON.stringify(state.project)); restore(undo.pop()); status('↶ Deshecho'); };
  X.redo = () => { flush(); if (!redo.length) { status('Nada que rehacer'); return; } undo.push(JSON.stringify(state.project)); restore(redo.pop()); status('↷ Rehecho'); };

  // ---------------- Recientes ----------------
  X.recent = () => JSON.parse(localStorage.getItem('tsl.recent') || '[]');
  X.addRecent = (p) => { if (!p) return; const r = [p, ...X.recent().filter(x => x !== p)].slice(0, 12); localStorage.setItem('tsl.recent', JSON.stringify(r)); };

  // ---------------- Grabar ----------------
  let rec = null;
  X.record = async (source) => {
    if (rec) { rec.mr.stop(); return; }
    try {
      let stream, done = () => {};
      const gainDb = Number(state.project.settings.recGain) || 0;
      if (source === 'mic') stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
      else if (source === 'pc') {
        // Todo lo que suena en el PC (Windows). La imagen de pantalla que viene con ella se descarta.
        const ds = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
        ds.getVideoTracks().forEach(t => t.stop());
        if (!ds.getAudioTracks().length) throw new Error('este equipo no deja capturar el sonido del PC');
        stream = ds; done = () => ds.getTracks().forEach(t => t.stop());
      } else if (source === 'all') {
        // Todas las salidas del programa juntas, a nivel fijo (no les afecta el volumen de Windows).
        const parts = [...engine.outputs.values()].filter(o => o.ctx).map(o => o.recordStream());
        if (!parts.length) throw new Error('no hay salidas abiertas');
        const mix = new AudioContext(); const dst = mix.createMediaStreamDestination();
        parts.forEach(pt => mix.createMediaStreamSource(pt.stream).connect(dst));
        stream = dst.stream; done = () => { parts.forEach(pt => pt.done()); mix.close(); };
      } else { const o = engine.output(source); if (!o?.ctx) throw new Error('salida no disponible'); ({ stream, done } = o.recordStream()); }
      // Nivel de grabación fijo: ganancia elegida + limitador a −1 dB para que nunca sature.
      {
        const ctx = new AudioContext(); const src = ctx.createMediaStreamSource(stream); const g = ctx.createGain(); g.gain.value = Math.pow(10, gainDb / 20);
        const lim = ctx.createDynamicsCompressor(); lim.threshold.value = -1; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.002; lim.release.value = 0.1;
        const out = ctx.createMediaStreamDestination(); src.connect(g).connect(lim).connect(out);
        const prevDone = done; done = () => { prevDone(); ctx.close(); };
        if (source === 'mic') { const mic = stream; done = () => { mic.getTracks().forEach(t => t.stop()); ctx.close(); }; }
        stream = out.stream;
      }
      const chunks = []; const mr = new MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 256000 });
      mr.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
      mr.onstop = async () => {
        done();
        const t0 = rec.t0; rec = null; X.renderRec();
        const name = 'Grabación ' + new Date(t0).toLocaleTimeString('es-ES').replace(/:/g, '.');
        const data = await new Blob(chunks, { type: 'audio/webm' }).arrayBuffer();
        const r = await window.tsl.saveRecording({ projectFile: state.filePath, name, data: new Uint8Array(data) });
        if (r?.error) { status('Grabar: ' + r.error); return; }
        api.addSound(r.path, name); status(`🎙 Grabación guardada como botón: ${name}`);
      };
      rec = { mr, t0: Date.now() }; mr.start(250); X.renderRec();
    } catch (e) { rec = null; status('No se puede grabar: ' + e.message); X.renderRec(); }
  };

  // ---------------- Pestaña «Más» ----------------
  const SECTIONS = [
    ['mix', '🎚 Mezcla: volumen del próximo y crossfader'],
    ['screen', '🎞 Pantalla de vídeo e imágenes'],
    ['qlc', '🎛 QLC+ (luces DMX)'],
    ['io', '📡 OSC y MIDI'],
    ['mic', '🎤 Micrófono en directo'],
    ['sd', '🎛 Stream Deck'],
    ['deps', '🧰 Programas complementarios'],
    ['time', '⏱ Reloj y temporizadores'],
    ['sched', '📅 Programaciones'],
    ['notes', '📝 Notas y lista de comprobación'],
    ['rec', '🎙 Grabar'],
    ['voice', '🗣 Voz rápida'],
    ['hist', '🕘 Historial'],
    ['recent', '📂 Proyectos recientes'],
  ];
  const openSet = new Set(JSON.parse(localStorage.getItem('tsl.moreOpen') || '["mix","time"]'));
  X.panelOpen = (k) => !$('#moreDrop')?.hidden && openSet.has(k);
  X.renderPanel = () => {
    if (!state.project) return;
    const el = $('#morePanel'); if (!el) return;
    el.innerHTML = SECTIONS.map(([k, t]) => `<details data-k="${k}" ${openSet.has(k) ? 'open' : ''}><summary>${t}</summary><div class="mbody" id="m-${k}"></div></details>`).join('');
    el.querySelectorAll('details').forEach(d => d.ontoggle = () => { if (d.open) openSet.add(d.dataset.k); else openSet.delete(d.dataset.k); localStorage.setItem('tsl.moreOpen', JSON.stringify([...openSet])); if (d.open) renderSection(d.dataset.k); });
    for (const k of openSet) renderSection(k);
  };
  const renderSection = (k) => ({ mix: X.renderMix, screen: X.renderScreen, qlc: X.renderQlc, io: X.renderIo, mic: X.renderMic, sd: X.renderSd, deps: X.renderDeps, time: X.renderTimes, sched: X.renderSched, notes: X.renderNotes, rec: X.renderRec, voice: X.renderVoice, hist: X.renderHistory, recent: X.renderRecent })[k]?.();
  const box = (k) => $('#m-' + k);

  // Plugin de Stream Deck: instalarlo desde la app y ver si está conectado.
  X.renderSd = async () => {
    const b = box('sd'); if (!b) return;
    const st = await window.tsl.sdStatus();
    b.innerHTML = `<div class="hint" style="margin-bottom:6px">${st.clients ? `<b style="color:#2ecc40">✔ Stream Deck conectado</b> (${st.clients})` : st.running ? '○ Stream Deck sin conectar: instala el plugin y abre la aplicación Stream Deck.' : `<span style="color:var(--red)">El puerto ${st.port} está ocupado: el plugin no puede conectar (${esc(st.error || '')}).</span>`}</div>
      <div class="inline"><button type="button" id="sdInst" ${st.plugin ? '' : 'disabled title="Esta copia no lleva el plugin (solo va en el instalador)"'}>⬇ Instalar plugin de Stream Deck</button></div>
      <div class="hint">Al instalarlo, en la aplicación Stream Deck aparece la categoría <b>Terror Sound Launcher</b>: arrastra <b>Botón</b> a una tecla y elige el botón de la lista (se ilumina mientras suena). También hay Parar todo, Fundir todo, GO y los deslizadores <b>Volumen general</b> e <b>Intensidad de luces</b> (en un Stream Deck + van en los diales). Clic derecho en un botón › Llevar a Stream Deck… para la forma sin plugin.</div>`;
    const i = $('#sdInst', b); if (i) i.onclick = async () => { const r = await window.tsl.sdInstall(); status(r.ok ? '🎛 Abriendo el plugin: Stream Deck te preguntará si quieres instalarlo' : 'No se pudo abrir el plugin: ' + (r.error || 'no encontrado')); };
  };
  X.renderMic = async () => {
    const b = box('mic'); if (!b) return; const m = api.mic; const c = micCfg();
    let devs = []; try { devs = (await navigator.mediaDevices.enumerateDevices()).filter(d => d.kind === 'audioinput'); } catch {}
    const out = engine.output(c.output); const n = out?.channels || 2; const names = api.channelNames(n);
    const presetOpts = (sel) => `<option value="">— Ninguno —</option><option value="__soft" ${sel === '__soft' ? 'selected' : ''}>🎙 Un poco de reverb (natural)</option>` + Object.entries(FX_PRESETS).map(([k, v]) => `<option value="${k}" ${sel === k ? 'selected' : ''}>${esc(v.label)}</option>`).join('') + `<option value="__custom" ${sel === '__custom' ? 'selected' : ''}>🎛 Personalizado…</option>`;
    b.innerHTML = `<div class="inline"><button type="button" id="micOn" class="${m.on ? 'danger' : ''}" style="flex:1;font-size:15px">${m.on ? '■ Cerrar micrófono' : '🎤 Abrir micrófono'}</button><button type="button" id="micMute" ${m.on ? '' : 'disabled'}>${m.muted ? '🔈 Activar' : '🔇 Silenciar'}</button></div>
      <div class="micmeter"><i id="micLvl"></i></div>
      <div class="hint" id="micInfo">${m.on ? `Abierto · retardo aprox. <b>${m.latencyMs ?? '?'} ms</b>${m.override ? ` · voz: <b>${esc(m.override.label)}</b>` : ''}` : m.error ? `<span style="color:var(--red)">${esc(m.error)}</span>` : 'Cerrado'}</div>
      <label>Micrófono</label><select id="micDev"><option value="default">Predeterminado de Windows</option>${devs.filter(d => d.deviceId !== 'default').map(d => `<option value="${esc(d.deviceId)}" ${d.deviceId === c.deviceId ? 'selected' : ''}>${esc(d.label || 'Micrófono')}</option>`).join('')}</select>
      <label>Sale por</label><select id="micOut">${state.project.outputs.map(o => `<option value="${o.id}" ${o.id === c.output ? 'selected' : ''}>${esc(o.name)}</option>`).join('')}</select>
      <label>Altavoces</label><div class="chgrid" id="micRoute"><label style="font-weight:700;color:var(--orange)"><input type="checkbox" data-all ${c.route?.length === n ? 'checked' : ''}> Todos</label>${names.map((nm, i) => `<label><input type="checkbox" data-ch="${i}" ${c.route?.includes(i) ? 'checked' : ''}> ${nm}</label>`).join('')}</div>
      <div class="hint">Sin marcar: ${n > 2 ? 'delanteros izquierdo y derecho' : 'los dos altavoces'}.</div>
      <label>Volumen <b id="micVolV">${c.volume}%</b></label><input type="range" id="micVol" min="0" max="200" value="${c.volume}">
      <label class="inline" style="margin-top:6px"><input type="checkbox" id="micDirect" ${c.direct ? 'checked' : ''}> <b>Voz directa por la tarjeta (sin retardo)</b></label>
      <div class="hint">Actívalo si la voz ya sale por la «escucha del micrófono» de tu tarjeta (en la X4: Creative App › Mezclador). La app solo le añade la reverb del efecto base, que con un poco de retardo suena natural. Los cambios de voz siguen sonando por la app (encima de la voz directa).</div>
      <label>Efecto base (siempre)</label><select id="micFx">${presetOpts(c.fxKey || (fxActive(c.fx) ? '__custom' : ''))}</select>
      <div class="hint">Para cambiar la voz en un momento concreto, crea un botón <b>🎤 Micrófono / cambio de voz</b> (Añadir botón › Más tipos). Usa auriculares de diadema o corbata y aleja el micrófono de los altavoces para evitar acoples.</div>`;
    const lvl = $('#micLvl', b); const tick = () => { if (!lvl.isConnected) return; lvl.style.width = Math.min(100, m.level() * 140) + '%'; lvl.classList.toggle('hot', m.level() > 0.9); requestAnimationFrame(tick); }; tick();
    $('#micOn', b).onclick = async () => { if (m.on) X.micStop(); else await X.micStart(); X.renderMic(); api.renderGrid(); };
    $('#micMute', b).onclick = () => { X.micMute(!m.muted); X.renderMic(); };
    $('#micDev', b).onchange = async (e) => { c.deviceId = e.target.value; dirty(); if (m.on) { await X.micStart(); X.renderMic(); } };
    $('#micOut', b).onchange = async (e) => { c.output = e.target.value; c.route = []; dirty(); if (m.on) await X.micStart(); X.renderMic(); };
    const rb = $('#micRoute', b); const all = rb.querySelector('[data-all]');
    const readR = () => { c.route = [...rb.querySelectorAll('input[data-ch]:checked')].map(x => Number(x.dataset.ch)); all.checked = c.route.length === n; dirty(); m.setRoute(c.route); };
    rb.querySelectorAll('input[data-ch]').forEach(x => x.onchange = readR);
    all.onchange = () => { rb.querySelectorAll('input[data-ch]').forEach(x => { x.checked = all.checked; }); readR(); };
    $('#micDirect', b).onchange = (e) => { c.direct = e.target.checked; dirty(); m.setDirect(c.direct); };
    $('#micVol', b).oninput = (e) => { c.volume = Number(e.target.value); $('#micVolV', b).textContent = c.volume + '%'; if (!m.muted) m.setVolume(c.volume); dirty(); };
    $('#micFx', b).onchange = (e) => {
      const v = e.target.value; c.fxKey = v;
      if (v === '__custom') return X.fxDialog(c.fx || { ...FX_DEFAULT }, (fx) => { c.fx = fx; dirty(); m.setBaseFx(fx); });
      c.fx = v === '' ? null : v === '__soft' ? { ...FX_DEFAULT, reverb: 15, reverbSize: 1.6 } : { ...FX_DEFAULT, ...FX_PRESETS[v] };
      dirty(); m.setBaseFx(c.fx);
    };
  };
  X.renderDeps = async () => {
    const b = box('deps'); if (!b) return; const st = await window.tsl.depsStatus();
    b.innerHTML = `<div class="hint">${st.items.map(x => `${x.installed && !x.update ? '✔' : '○'} ${esc(x.name)}`).join(' · ')}</div><div class="inline"><button type="button" id="depOpen">🧰 Comprobar e instalar…</button></div>`;
    $('#depOpen', b).onclick = () => api.depsAssistant?.();
  };
  X.renderMix = () => {
    const b = box('mix'); if (!b) return;
    const nv = state.nextVolume;
    b.innerHTML = `<label class="inline"><input type="checkbox" id="nvOn" ${nv != null ? 'checked' : ''}> Volumen del próximo botón que pulses: <b id="nvVal">${nv ?? 100}%</b></label>
      <input type="range" id="nvVol" min="0" max="150" value="${nv ?? 100}">
      <div class="hint">Solo afecta al siguiente sonido que lances; después vuelve a su volumen normal.</div>
      <label>Crossfader <span class="hint">A ◀ <b id="xfVal">${engine.crossfader}</b> ▶ B</span></label>
      <div class="inline"><button type="button" data-xf="0">A</button><input type="range" id="xf" min="0" max="100" value="${engine.crossfader}" style="flex:1"><button type="button" data-xf="100">B</button></div>
      <div class="hint">Marca cada sonido como «A» o «B» en sus opciones (Mezcla). Al mover el crossfader, unos bajan mientras los otros suben.</div>`;
    const set = () => { const on = $('#nvOn', b).checked; state.nextVolume = on ? Number($('#nvVol', b).value) : null; $('#nvVal', b).textContent = $('#nvVol', b).value + '%'; api.renderSideHint?.(); };
    $('#nvOn', b).onchange = set; $('#nvVol', b).oninput = () => { $('#nvOn', b).checked = true; set(); };
    const xf = $('#xf', b); const setXf = (v) => { xf.value = v; engine.setCrossfader(v); $('#xfVal', b).textContent = Math.round(v); };
    xf.oninput = () => setXf(Number(xf.value));
    b.querySelectorAll('[data-xf]').forEach(btn => btn.onclick = () => { const to = Number(btn.dataset.xf), from = engine.crossfader, t0 = performance.now(); const st = () => { const k = Math.min(1, (performance.now() - t0) / 2000); setXf(from + (to - from) * k); if (k < 1) requestAnimationFrame(st); }; st(); });
  };
  X.renderScreen = async () => {
    const b = box('screen'); if (!b) return;
    const ds = await window.tsl.screenDisplays(); const cur = state.project.settings.screenDisplay ?? -1;
    b.innerHTML = `<label>Pantalla para vídeos e imágenes</label>
      <select id="scrSel"><option value="-1" ${cur === -1 ? 'selected' : ''}>Automática (la segunda pantalla o proyector si hay)</option>${ds.map(d => `<option value="${d.index}" ${cur === d.index ? 'selected' : ''}>${esc(d.label)}</option>`).join('')}</select>
      <div class="inline"><button type="button" id="scrId">🔢 Identificar</button><button type="button" id="scrBlack" class="warn">⬛ Negro (fundido 1 s)</button><button type="button" id="scrClose">Cerrar pantalla</button></div>
      <div class="hint">Viendo ahora: ${[...videoOn.keys()].map(id => esc(findItem(id)?.name || id)).join(', ') || 'nada'}. Si solo tienes un monitor, la pantalla se abre en una ventana al lado de los botones.</div>`;
    $('#scrSel', b).onchange = (e) => { state.project.settings.screenDisplay = Number(e.target.value); dirty(); };
    $('#scrId', b).onclick = async () => { for (const d of ds) await window.tsl.screenCmd({ op: 'ident', display: d.index, text: `Pantalla ${d.index + 1}` }); };
    $('#scrBlack', b).onclick = () => { for (const id of [...videoOn.keys()]) videoOn.delete(id); window.tsl.screenCmd({ op: 'black', fade: 1 }); api.renderGrid(); };
    $('#scrClose', b).onclick = () => { videoOn.clear(); window.tsl.screenCmd({ op: 'close' }); api.renderGrid(); };
  };
  X.renderQlc = () => {
    const b = box('qlc'); if (!b) return;
    const s = state.project.settings;
    b.innerHTML = `<div class="inline"><input type="text" id="qlcHost" value="${esc(s.qlcHost || '127.0.0.1:9999')}" style="flex:1" placeholder="IP:puerto (127.0.0.1:9999)"><button type="button" id="qlcGo">${qlcInfo.connected ? 'Reconectar' : 'Conectar'}</button></div>
      <label class="inline"><input type="checkbox" id="qlcAuto" ${s.qlcAuto ? 'checked' : ''}> Conectar al abrir el proyecto</label>
      <div class="hint">${qlcInfo.connected ? `<b style="color:#2ecc40">Conectado</b> · ${qlcInfo.functions.length} funciones` : 'Abre QLC+ con el acceso web activado (opción <code>-w</code> o «Web access» en sus ajustes).'}</div>
      <div class="qlist">${qlcInfo.functions.map(f => `<div class="li"><span>${esc(f.name)}</span><button type="button" data-on="${esc(f.id)}">▶</button><button type="button" data-off="${esc(f.id)}">■</button></div>`).join('')}
      ${qlcInfo.widgets.length ? `<h4>Consola virtual</h4>${qlcInfo.widgets.map(w => `<div class="li"><span>${esc(w.name)}</span><button type="button" data-w="${esc(w.id)}">Pulsar</button></div>`).join('')}` : ''}</div>`;
    $('#qlcGo', b).onclick = async () => { s.qlcHost = $('#qlcHost', b).value.trim(); dirty(); const r = await window.tsl.qlcConnect(s.qlcHost); if (r?.error) status(r.error); qlcInfo = await window.tsl.qlcInfo(); X.renderQlc(); };
    $('#qlcAuto', b).onchange = (e) => { s.qlcAuto = e.target.checked; dirty(); };
    b.querySelectorAll('[data-on]').forEach(x => x.onclick = () => window.tsl.qlcRun({ mode: 'function', id: x.dataset.on, action: 'start' }));
    b.querySelectorAll('[data-off]').forEach(x => x.onclick = () => window.tsl.qlcRun({ mode: 'function', id: x.dataset.off, action: 'stop' }));
    b.querySelectorAll('[data-w]').forEach(x => x.onclick = () => { window.tsl.qlcRun({ mode: 'widget', id: x.dataset.w, value: 255 }); setTimeout(() => window.tsl.qlcRun({ mode: 'widget', id: x.dataset.w, value: 0 }), 200); });
  };
  X.renderIo = () => {
    const b = box('io'); if (!b) return;
    const s = state.project.settings; const g = s.midiGlobal || {};
    const ins = midi ? [...midi.inputs.values()] : []; const outs = midi ? [...midi.outputs.values()] : [];
    b.innerHTML = `<label>Recibir OSC en el puerto</label><div class="inline"><input type="number" id="oscIn" min="0" max="65535" value="${s.oscIn || 0}" style="width:100px"><button type="button" id="oscApply">Aplicar</button><span class="hint">0 = apagado</span></div>
      <div class="hint">Órdenes: <code>/tsl/go</code> · <code>/tsl/stop</code> · <code>/tsl/fade</code> · <code>/tsl/trigger "Nombre del botón"</code> · <code>/tsl/master 80</code> · <code>/tsl/black</code>. Último recibido: <span id="oscLast">—</span></div>
      <hr><label class="inline"><input type="checkbox" id="midiOn" ${s.midiOn ? 'checked' : ''}> Usar MIDI (teclados, pads, controladores)</label>
      ${midi ? `<label>Entrada MIDI</label><select id="midiIn"><option value="">Todas</option>${ins.map(i => `<option value="${esc(i.id)}" ${s.midiIn === i.id ? 'selected' : ''}>${esc(i.name)}</option>`).join('')}</select>
      <div class="hint">Salidas: ${outs.map(o => esc(o.name)).join(', ') || 'ninguna'}. Para lanzar un botón con MIDI: ábrelo en modo edición › «MIDI» › Aprender.</div>
      <div class="midig">${[['go', 'GO'], ['stop', 'Parar todo'], ['fade', 'Fundir todo']].map(([k, l]) => `<div class="li"><span>${l}: <b>${midiName(g[k])}</b></span><button type="button" data-learn="${k}">Aprender</button><button type="button" data-unl="${k}">✕</button></div>`).join('')}</div>` : '<div class="hint">Marca la casilla para buscar aparatos MIDI.</div>'}`;
    $('#oscApply', b).onclick = () => { s.oscIn = Number($('#oscIn', b).value) || 0; dirty(); X.applySettings().then(() => status(s.oscIn ? `📡 Escuchando OSC en el puerto ${s.oscIn}` : 'OSC apagado')); };
    $('#midiOn', b).onchange = async (e) => { s.midiOn = e.target.checked; dirty(); if (s.midiOn) await X.midiInit(); X.renderIo(); };
    if ($('#midiIn', b)) $('#midiIn', b).onchange = (e) => { s.midiIn = e.target.value; dirty(); };
    b.querySelectorAll('[data-learn]').forEach(x => x.onclick = () => X.midiLearn((m) => { s.midiGlobal = { ...(s.midiGlobal || {}), [x.dataset.learn]: m }; dirty(); X.renderIo(); status('🎹 Asignado: ' + midiName(m)); }));
    b.querySelectorAll('[data-unl]').forEach(x => x.onclick = () => { if (s.midiGlobal) delete s.midiGlobal[x.dataset.unl]; dirty(); X.renderIo(); });
  };
  X.renderTimes = (update) => {
    const b = box('time'); if (!b) return;
    const st = X.timersStatus();
    if (update && b.dataset.n === String(timers.length) && $('#clk', b)) {
      $('#clk', b).textContent = new Date().toLocaleTimeString('es-ES'); $('#shw', b).textContent = fmt(showTime());
      timers.forEach((t, i) => { const r = b.querySelector(`[data-t="${i}"]`); if (r) { r.querySelector('.tl').textContent = fmt(Math.ceil(t.left)); r.classList.toggle('done', t.left === 0); r.querySelector('[data-tp]').textContent = t.running ? '⏸' : '▶'; } });
      return;
    }
    b.dataset.n = String(timers.length);
    const cp = state.project.settings.clockPos || 'off';
    b.innerHTML = `<div class="clock"><span id="clk">${new Date().toLocaleTimeString('es-ES')}</span></div>
      <div class="inline"><span>Ver en pantalla</span><select id="clkPos" style="flex:1"><option value="off" ${cp === 'off' ? 'selected' : ''}>No</option><option value="top" ${cp === 'top' ? 'selected' : ''}>En la barra superior (si cabe)</option><option value="board" ${cp === 'board' ? 'selected' : ''}>Sobre los botones (arrástralo donde quieras)</option></select></div>
      <div class="li"><span>Cronómetro del show: <b id="shw">${st.show || '0:00'}</b></span><button type="button" id="shGo">${show.running ? '⏸' : '▶'}</button><button type="button" id="shRst">↺</button></div>
      <h4>Cuentas atrás</h4>
      ${timers.map((t, i) => `<div class="li timer" data-t="${i}"><span>${esc(t.name)} <b class="tl">${fmt(Math.ceil(t.left))}</b>${t.itemId ? ` → ${esc(findItem(t.itemId)?.name || '')}` : ''}</span><button type="button" data-tp="${i}">${t.running ? '⏸' : '▶'}</button><button type="button" data-tr="${i}">↺</button><button type="button" data-tx="${i}">✕</button></div>`).join('') || '<div class="hint">Sin cuentas atrás.</div>'}
      <div class="inline"><input type="text" id="tName" placeholder="Nombre (p. ej. Grupo 3)" style="flex:1"><input type="number" id="tMin" min="0.1" step="0.5" value="5" style="width:60px"> min</div>
      <div class="inline"><select id="tItem" style="flex:1">${api.itemOptions('', { empty: '— al llegar a cero, no lanzar nada —' })}</select><button type="button" id="tAdd">+ Añadir</button></div>
      <div class="hint">El reloj y las cuentas atrás también se ven en el móvil.</div>`;
    $('#clkPos', b).onchange = (e) => { state.project.settings.clockPos = e.target.value; api.dirty?.(); X.renderClock(); };
    $('#shGo', b).onclick = () => { if (show.running) { show.acc = showTime(); show.running = false; } else { show.start = Date.now(); show.running = true; } X.renderTimes(); };
    $('#shRst', b).onclick = () => { show.acc = 0; show.running = false; X.renderTimes(); };
    $('#tAdd', b).onclick = () => { const m = Number($('#tMin', b).value) || 5; timers.push({ id: uid(), name: $('#tName', b).value.trim() || `Cuenta ${timers.length + 1}`, total: m * 60, left: m * 60, running: true, itemId: $('#tItem', b).value }); X.renderTimes(); };
    b.querySelectorAll('[data-tp]').forEach(x => x.onclick = () => { const t = timers[Number(x.dataset.tp)]; if (t.left === 0) t.left = t.total; t.running = !t.running; X.renderTimes(true); });
    b.querySelectorAll('[data-tr]').forEach(x => x.onclick = () => { const t = timers[Number(x.dataset.tr)]; t.left = t.total; t.running = false; X.renderTimes(true); });
    b.querySelectorAll('[data-tx]').forEach(x => x.onclick = () => { timers.splice(Number(x.dataset.tx), 1); X.renderTimes(); });
  };
  X.renderSched = () => {
    const b = box('sched'); if (!b) return;
    const list = state.project.schedules ||= [];
    b.innerHTML = list.map((s, i) => `<div class="li"><label class="inline"><input type="checkbox" data-se="${i}" ${s.enabled ? 'checked' : ''}> ${esc(findItem(s.itemId)?.name || '(sin botón)')}</label><span class="hint">${s.mode === 'at' ? 'a las ' + esc(s.time) : 'cada ' + s.minutes + ' min'}</span><button type="button" data-sx="${i}">✕</button></div>`).join('') || '<div class="hint">Lanza un botón a una hora (apertura, cierre) o cada X minutos (un susto que se repite).</div>';
    b.insertAdjacentHTML('beforeend', `<div class="inline"><select id="sItem" style="flex:1">${api.itemOptions('', { empty: '— elige un botón —' })}</select></div>
      <div class="inline"><select id="sMode"><option value="at">A la hora</option><option value="every">Cada</option></select><input type="time" id="sTime" value="20:00"><input type="number" id="sMin" min="1" value="10" style="width:60px" hidden><span id="sMinL" hidden>min</span><button type="button" id="sAdd">+ Añadir</button></div>`);
    $('#sMode', b).onchange = (e) => { const at = e.target.value === 'at'; $('#sTime', b).hidden = !at; $('#sMin', b).hidden = at; $('#sMinL', b).hidden = at; };
    $('#sAdd', b).onclick = () => { const itemId = $('#sItem', b).value; if (!itemId) return status('Elige un botón'); list.push({ id: uid(), itemId, mode: $('#sMode', b).value, time: $('#sTime', b).value, minutes: Number($('#sMin', b).value) || 10, enabled: true }); dirty(); X.renderSched(); };
    b.querySelectorAll('[data-se]').forEach(x => x.onchange = () => { const s = list[Number(x.dataset.se)]; s.enabled = x.checked; s._next = 0; dirty(); });
    b.querySelectorAll('[data-sx]').forEach(x => x.onclick = () => { list.splice(Number(x.dataset.sx), 1); dirty(); X.renderSched(); });
  };
  X.renderNotes = () => {
    const b = box('notes'); if (!b) return;
    const p = state.project; p.checklist ||= [];
    b.innerHTML = `<textarea id="notes" rows="4" placeholder="Notas del show: guion, avisos para los actores…">${esc(p.notes || '')}</textarea>
      <h4>Antes de abrir</h4>${p.checklist.map((c, i) => `<div class="li"><label class="inline ${c.done ? 'done' : ''}"><input type="checkbox" data-cd="${i}" ${c.done ? 'checked' : ''}> ${esc(c.text)}</label><button type="button" data-cx="${i}">✕</button></div>`).join('')}
      <div class="inline"><input type="text" id="ckNew" placeholder="Comprobar luces, altavoces, máquina de humo…" style="flex:1"><button type="button" id="ckAdd">+</button></div>
      <button type="button" id="ckReset">Desmarcar todo (nuevo pase)</button>`;
    $('#notes', b).oninput = (e) => { p.notes = e.target.value; dirty(); };
    const add = () => { const t = $('#ckNew', b).value.trim(); if (t) { p.checklist.push({ text: t, done: false }); dirty(); X.renderNotes(); } };
    $('#ckAdd', b).onclick = add; $('#ckNew', b).onkeydown = (e) => { if (e.key === 'Enter') add(); };
    b.querySelectorAll('[data-cd]').forEach(x => x.onchange = () => { p.checklist[Number(x.dataset.cd)].done = x.checked; dirty(); X.renderNotes(); });
    b.querySelectorAll('[data-cx]').forEach(x => x.onclick = () => { p.checklist.splice(Number(x.dataset.cx), 1); dirty(); X.renderNotes(); });
    $('#ckReset', b).onclick = () => { p.checklist.forEach(c => { c.done = false; }); dirty(); X.renderNotes(); };
  };
  X.renderRec = () => {
    const b = box('rec'); if (!b) return;
    const rs = localStorage.getItem('tsl.recSrc') || 'all'; const rg = Number(state.project.settings.recGain) || 0;
    b.innerHTML = `<label>Grabar desde</label><select id="recSrc" ${rec ? 'disabled' : ''}><option value="all">🎛 Todo lo que suena en el programa (nivel fijo)</option><option value="pc">🖥 Todo lo que suena en el PC (Windows)</option><option value="mic">🎤 Micrófono</option>${state.project.outputs.map(o => `<option value="${o.id}">🔊 Solo lo que suena por «${esc(o.name)}»</option>`).join('')}</select>
      <div class="inline"><span>Nivel</span><input type="range" id="recGain" min="-12" max="12" step="1" value="${rg}" style="flex:1" ${rec ? 'disabled' : ''}><b id="recGainV">${rg > 0 ? '+' : ''}${rg} dB</b></div>
      <div class="hint">Se graba siempre al mismo nivel aunque bajes el volumen de Windows, con un limitador a −1 dB para que no sature.</div>
      <button type="button" id="recGo" class="${rec ? 'danger' : ''}">${rec ? '■ Parar y crear botón' : '● Grabar'}</button>
      <div class="hint">${rec ? 'Grabando…' : 'La grabación se guarda en la carpeta del proyecto (subcarpeta «grabaciones») y aparece como un botón nuevo.'}</div>`;
    $('#recSrc', b).value = [...$('#recSrc', b).options].some(o => o.value === rs) ? rs : 'all';
    $('#recSrc', b).onchange = (e) => localStorage.setItem('tsl.recSrc', e.target.value);
    $('#recGain', b).oninput = (e) => { state.project.settings.recGain = Number(e.target.value); $('#recGainV', b).textContent = (e.target.value > 0 ? '+' : '') + e.target.value + ' dB'; dirty(); };
    $('#recGo', b).onclick = () => X.record($('#recSrc', b).value);
  };
  X.renderVoice = async () => {
    const b = box('voice'); if (!b) return;
    b.innerHTML = `<textarea id="vText" rows="2" placeholder="Escribe lo que debe decir…"></textarea>
      <div class="inline"><select id="vVoice" style="flex:1"><option value="">Voz predeterminada</option></select><select id="vFx"><option value="">Sin efecto</option>${Object.entries(FX_PRESETS).map(([k, v]) => `<option value="${k}">${esc(v.label)}</option>`).join('')}</select></div>
      <div class="inline"><button type="button" id="vSay">🗣 Decir ahora</button><button type="button" id="vBtn">+ Crear botón</button></div>`;
    window.tsl.ttsVoices().then(vs => { const s = $('#vVoice', b); if (s) s.innerHTML += vs.map(v => `<option value="${esc(v.name)}">${esc(v.name)} (${esc(v.lang)})</option>`).join(''); });
    const mk = () => ({ ...api.baseItem(), ...newExtra('tts', api.baseItem()), text: $('#vText', b).value.trim(), voice: $('#vVoice', b).value, fx: $('#vFx', b).value ? { ...FX_DEFAULT, ...FX_PRESETS[$('#vFx', b).value] } : null });
    $('#vSay', b).onclick = () => { const it = mk(); if (it.text) { it.id = 'voz-rapida'; X.play(it); } };
    $('#vBtn', b).onclick = () => { const it = mk(); if (!it.text) return; it.name = it.text.slice(0, 28); api.addItem(it); status('🗣 Botón de voz creado'); };
  };
  X.renderHistory = () => {
    const b = box('hist'); if (!b) return;
    b.innerHTML = `<div class="hist">${history.slice(0, 120).map(h => `<div><span class="hint">${h.t.toLocaleTimeString('es-ES')}</span> ${esc(h.name)} <span class="hint">· ${esc(h.how)}</span></div>`).join('') || '<div class="hint">Aún no se ha lanzado nada.</div>'}</div>
      <div class="inline"><button type="button" id="hCopy">Copiar</button><button type="button" id="hClr">Vaciar</button></div>`;
    $('#hCopy', b).onclick = () => { navigator.clipboard?.writeText(history.map(h => `${h.t.toLocaleString('es-ES')}\t${h.name}\t${h.how}`).join('\n')); status('Historial copiado'); };
    $('#hClr', b).onclick = () => { history.length = 0; X.renderHistory(); };
  };
  X.renderRecent = () => {
    const b = box('recent'); if (!b) return;
    const r = X.recent();
    b.innerHTML = r.map((p, i) => `<div class="li"><span title="${esc(p)}">${esc(p.split(/[\\/]/).pop())}</span><button type="button" data-ro="${i}">Abrir</button></div>`).join('') || '<div class="hint">Todavía no hay proyectos recientes.</div>';
    b.querySelectorAll('[data-ro]').forEach(x => x.onclick = () => api.openRecent(r[Number(x.dataset.ro)]));
  };

  // ---------------- Buscador (Ctrl+F) ----------------
  X.search = () => {
    let el = $('#searchBox');
    if (!el) { el = document.createElement('div'); el.id = 'searchBox'; el.className = 'search-box'; document.body.appendChild(el); }
    el.hidden = false;
    el.innerHTML = `<input type="text" placeholder="Buscar botón por nombre o etiqueta… (Intro = lanzar, Esc = cerrar)"><div class="res"></div>`;
    const inp = el.querySelector('input'); let sel = 0, res = [];
    const draw = () => {
      const q = inp.value.trim().toLowerCase();
      res = q ? allItems().filter(x => (x.name + ' ' + (x.tags || '')).toLowerCase().includes(q)).slice(0, 30) : allItems().filter(x => x.fav).slice(0, 30);
      sel = Math.min(sel, Math.max(0, res.length - 1));
      el.querySelector('.res').innerHTML = res.map((x, i) => `<div class="r ${i === sel ? 'on' : ''}" data-i="${i}"><span style="background:${esc(x.color)}"></span>${esc(x.name)} <small>${esc(state.project.categories.find(c => c.items.includes(x))?.name || '')}${x.tags ? ' · ' + esc(x.tags) : ''}</small></div>`).join('') || `<div class="hint">${q ? 'Sin resultados' : 'Escribe para buscar (aquí salen tus ⭐ favoritos)'}</div>`;
      el.querySelectorAll('.r').forEach(r => r.onclick = () => go(res[Number(r.dataset.i)]));
    };
    const close = () => { el.hidden = true; };
    const go = (x) => { if (!x) return; close(); X.log(x, 'Buscador'); api.trigger(x, x.left); };
    inp.oninput = () => { sel = 0; draw(); };
    inp.onkeydown = (e) => { if (e.key === 'Escape') { e.preventDefault(); close(); } else if (e.key === 'ArrowDown') { sel = Math.min(res.length - 1, sel + 1); draw(); } else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); } else if (e.key === 'Enter') { e.preventDefault(); go(res[sel]); } };
    inp.onblur = () => setTimeout(close, 200);
    draw(); inp.focus();
  };

  // ---------------- Barra de favoritos ----------------
  X.renderFavs = () => {
    const bar = $('#favBar'); if (!bar) return;
    const favs = allItems().filter(x => x.fav);
    bar.hidden = !favs.length;
    bar.innerHTML = favs.map(x => `<button type="button" class="fav ${api.isActive(x) ? 'playing' : ''}" data-id="${x.id}" style="--pc:${esc(x.color)}" title="Clic = ${esc(x.left)} · clic derecho = ${esc(x.right)}">⭐ ${esc(x.name)}</button>`).join('');
    bar.querySelectorAll('.fav').forEach(b => { const it = findItem(b.dataset.id); b.onclick = () => { X.log(it, 'Favoritos'); api.trigger(it, it.left); }; b.oncontextmenu = (e) => { e.preventDefault(); api.trigger(it, it.right); }; });
  };

  // ---------------- Editores ----------------
  const H = api.helpers;
  X.editExtra = (it, isNew = false) => {
    const dlg = $('#dlgItem');
    const outOpts = (sel) => state.project.outputs.map(o => `<option value="${o.id}" ${o.id === sel ? 'selected' : ''}>${esc(o.name)}</option>`).join('');
    let body = '';
    let tracks = [...(it.tracks || [])]; let fx = it.fx ? { ...it.fx } : null;
    switch (it.type) {
      case 'video': body = `<label>Archivo</label><div class="inline"><span class="fileinfo fpath" style="flex:1;word-break:break-all">${esc(it.file || '—')}</span><button type="button" data-a="pickv">Elegir…</button></div>
        <label>Ajuste</label><select name="fit"><option value="contain" ${it.fit === 'contain' ? 'selected' : ''}>Entero (con bandas negras si hace falta)</option><option value="cover" ${it.fit === 'cover' ? 'selected' : ''}>Llenar la pantalla (recorta)</option><option value="fill" ${it.fit === 'fill' ? 'selected' : ''}>Estirar</option></select>
        <label>Fundido (s)</label><input type="number" name="fade" min="0" step="0.1" value="${it.fade ?? 1}">
        <label>Vídeo</label><div class="inline"><label class="inline"><input type="checkbox" name="loop" ${it.loop ? 'checked' : ''}> Bucle</label><label class="inline"><input type="checkbox" name="mute" ${it.mute ? 'checked' : ''}> Sin sonido</label></div>
        <label>Al terminar</label><select name="end"><option value="black" ${it.end !== 'hold' ? 'selected' : ''}>Fundir a negro</option><option value="hold" ${it.end === 'hold' ? 'selected' : ''}>Quedarse en el último fotograma</option></select>
        <label>Volumen del vídeo</label><input type="range" name="volume" min="0" max="100" value="${it.volume ?? 100}">
        <label>Sonido por</label><select name="output">${outOpts(it.output)}</select>
        <label>Imagen: segundos</label><div class="inline"><input type="number" name="duration" min="0" step="0.5" value="${it.duration || 0}" style="width:80px"><span class="hint">0 = hasta que la pares o lances otra</span></div>
        <label>Capas</label><label class="inline"><input type="checkbox" name="overlay" ${it.overlay ? 'checked' : ''}> Encima de lo que haya (no lo quita)</label>
        <label></label><div class="hint">La pantalla se elige en Más › Pantalla (por defecto, la segunda pantalla o el proyector).</div>`; break;
      case 'playlist': body = `<label>Pistas</label><div class="full list" id="tracks"></div><div class="full inline"><button type="button" data-a="addt">+ Añadir pistas…</button></div>
        <label>Orden</label><select name="order"><option value="seq" ${it.order !== 'random' ? 'selected' : ''}>En orden</option><option value="random" ${it.order === 'random' ? 'selected' : ''}>Al azar</option></select>
        <label>Bucle</label><label class="inline"><input type="checkbox" name="loop" ${it.loop ? 'checked' : ''}> Volver a empezar al acabar</label>
        <label>Fundido entre pistas (s)</label><input type="number" name="xfade" min="0" step="0.5" value="${it.xfade ?? 2}">
        <label>Volumen (%)</label><input type="range" name="volume" min="0" max="150" value="${it.volume ?? 100}">
        <label>Salida</label><select name="output">${outOpts(it.output)}</select>`; break;
      case 'tts': body = `<label>Texto</label><textarea name="text" rows="3">${esc(it.text || '')}</textarea>
        <label>Voz</label><select name="voice"><option value="">Predeterminada de Windows</option>${it.voice ? `<option value="${esc(it.voice)}" selected>${esc(it.voice)}</option>` : ''}</select>
        <label>Velocidad</label><input type="range" name="rate" min="-10" max="10" value="${it.rate || 0}">
        <label>Volumen (%)</label><input type="range" name="volume" min="0" max="150" value="${it.volume ?? 100}">
        <label>Salida</label><select name="output">${outOpts(it.output)}</select>
        <label>Efectos</label><div class="inline"><span class="fxsum hint">${fxActive(fx) ? 'con efectos' : 'sin efectos'}</span><button type="button" data-a="fx">🎛 Efectos…</button></div>`; break;
      case 'qlc': body = `<label>Tipo</label><select name="qlcMode"><option value="function" ${it.qlcMode !== 'widget' ? 'selected' : ''}>Función (escena, chaser, show…)</option><option value="widget" ${it.qlcMode === 'widget' ? 'selected' : ''}>Consola virtual (botón o deslizador)</option></select>
        <label>Función / widget</label><div class="inline"><select name="qlcPick" style="flex:1"><option value="">${qlcInfo.connected ? '— elige —' : 'Conecta QLC+ en Más › QLC+ para ver la lista'}</option>${(it.qlcMode === 'widget' ? qlcInfo.widgets : qlcInfo.functions).map(f => `<option value="${esc(f.id)}" ${f.id === it.qlcId ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</select> o nº <input type="text" name="qlcId" value="${esc(it.qlcId || '')}" style="width:70px"></div>
        <label>Acción</label><select name="qlcAction"><option value="toggle" ${it.qlcAction === 'toggle' ? 'selected' : ''}>Encender / apagar</option><option value="start" ${it.qlcAction === 'start' ? 'selected' : ''}>Encender</option><option value="stop" ${it.qlcAction === 'stop' ? 'selected' : ''}>Apagar</option></select>
        <label>Valor (consola)</label><input type="number" name="qlcValue" min="0" max="255" value="${it.qlcValue ?? 255}">`; break;
      case 'net': body = `<label>Enviar</label><select name="netMode"><option value="osc" ${it.netMode === 'osc' ? 'selected' : ''}>OSC</option><option value="http" ${it.netMode === 'http' ? 'selected' : ''}>HTTP (dirección web)</option><option value="midi" ${it.netMode === 'midi' ? 'selected' : ''}>MIDI</option></select>
        <div class="full form sub" data-m="osc"><label>Equipo (IP)</label><input type="text" name="host" value="${esc(it.host || '127.0.0.1')}"><label>Puerto</label><input type="number" name="port" value="${it.port || 8000}"><label>Dirección</label><input type="text" name="address" value="${esc(it.address || '/')}"><label>Valores</label><input type="text" name="args" value="${esc(it.args || '')}" placeholder='1 0.5 "texto"'></div>
        <div class="full form sub" data-m="http"><label>Dirección</label><input type="text" name="url" value="${esc(it.url || 'http://')}"><label>Método</label><select name="method">${['GET', 'POST', 'PUT'].map(m => `<option ${it.method === m ? 'selected' : ''}>${m}</option>`).join('')}</select><label>Cuerpo</label><input type="text" name="body" value="${esc(it.body || '')}"></div>
        <div class="full form sub" data-m="midi"><label>Mensaje</label><select name="midiType"><option value="note" ${it.midiType === 'note' ? 'selected' : ''}>Nota</option><option value="cc" ${it.midiType === 'cc' ? 'selected' : ''}>Control (CC)</option><option value="pc" ${it.midiType === 'pc' ? 'selected' : ''}>Cambio de programa</option></select>
          <label>Canal · número · valor</label><div class="inline"><input type="number" name="midiCh" min="1" max="16" value="${it.midiCh || 1}" style="width:60px"><input type="number" name="midiNum" min="0" max="127" value="${it.midiNum ?? 60}" style="width:70px"><input type="number" name="midiVal" min="0" max="127" value="${it.midiVal ?? 127}" style="width:70px"></div>
          <label>Salida MIDI</label><select name="midiOut"><option value="">La primera</option>${midi ? [...midi.outputs.values()].map(o => `<option value="${esc(o.id)}" ${o.id === it.midiOut ? 'selected' : ''}>${esc(o.name)}</option>`).join('') : ''}</select></div>`; break;
      case 'run': body = `<label>Programa o archivo</label><div class="inline"><span class="fileinfo fpath" style="flex:1;word-break:break-all">${esc(it.file || '—')}</span><button type="button" data-a="pickr">Elegir…</button></div>
        <label>Argumentos</label><input type="text" name="args" value="${esc(it.args || '')}" placeholder='--fullscreen "C:\\vídeos\\susto.mp4"'>`; break;
      case 'mic': body = `<label>Al pulsar</label><select name="micAction"><option value="voice" ${it.micAction !== 'onoff' && it.micAction !== 'mute' ? 'selected' : ''}>Cambiar la voz del micrófono</option><option value="onoff" ${it.micAction === 'onoff' ? 'selected' : ''}>Abrir / cerrar el micrófono</option><option value="mute" ${it.micAction === 'mute' ? 'selected' : ''}>Silenciar / activar el micrófono</option></select>
        <div class="full form sub" data-ma="voice">
          <label>Voz</label><div class="inline"><select name="micPreset" style="flex:1"><option value="">— elige —</option>${Object.entries(FX_PRESETS).map(([k, v]) => `<option value="${k}" ${it.fx?.preset === k ? 'selected' : ''}>${esc(v.label)}</option>`).join('')}</select><span class="fxsum hint">${fxActive(fx) ? 'con efectos' : 'sin efectos'}</span><button type="button" data-a="fx">🎛 Ajustar…</button></div>
          <label>Duración</label><div class="inline"><label class="inline"><input type="checkbox" name="hold" ${it.hold ? 'checked' : ''}> Solo mientras se mantiene pulsado</label><input type="number" name="duration" min="0" step="0.5" value="${it.duration || 0}" style="width:70px"> s<span class="hint">0 = hasta volver a pulsar</span></div>
          <label></label><div class="hint">Se pone encima del efecto base del micrófono (Más › Micrófono) con un fundido muy corto. Los cambios de tono (monstruo, fantasma…) añaden unos 20 ms de retardo.</div>
        </div>`; break;
      case 'link': body = `<label>Botón enlazado</label><select name="target">${api.itemOptions(it.target, { exclude: it.id, empty: '— elige un botón —' })}</select>`; break;
    }
    dlg.innerHTML = `<form method="dialog" class="dlg"><header>${EXTRA_TYPES[it.type].icon} Editar <em>${esc(EXTRA_TYPES[it.type].label.toLowerCase())}</em></header>
      <div class="body"><div class="form">${H.commonFields(it)}<h4 class="full">${esc(EXTRA_TYPES[it.type].label)}</h4><div class="full hint">${esc(EXTRA_TYPES[it.type].desc)}</div>${body}</div></div>${H.commonFooter()}</form>`;
    const f = dlg.querySelector('form');
    let color = it.color, key = it.key, file = it.file;
    H.bindSwatches(dlg, (c) => { color = c; }); H.keyCapture(dlg, key, (k) => { key = k; });
    const getIcon = H.bindIcon(dlg, it);
    const drawTracks = () => { const el = $('#tracks', dlg); if (!el) return; el.innerHTML = tracks.map((t, i) => `<div class="li"><span>${i + 1}. ${esc(api.basename(t))}</span><button type="button" data-up="${i}">↑</button><button type="button" data-rm="${i}">✕</button></div>`).join('') || '<div class="hint">Sin pistas.</div>';
      el.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { tracks.splice(Number(b.dataset.rm), 1); drawTracks(); });
      el.querySelectorAll('[data-up]').forEach(b => b.onclick = () => { const i = Number(b.dataset.up); if (i > 0) { [tracks[i - 1], tracks[i]] = [tracks[i], tracks[i - 1]]; drawTracks(); } }); };
    drawTracks();
    $('[data-a=addt]', dlg)?.addEventListener('click', async () => { tracks.push(...await window.tsl.pickAudio()); drawTracks(); });
    $('[data-a=pickv]', dlg)?.addEventListener('click', async () => { const r = await window.tsl.pickMedia(); if (r[0]) { file = r[0]; $('.fpath', dlg).textContent = file; if (!f.name.value || f.name.value === EXTRA_TYPES.video.label) f.name.value = api.basename(file); } });
    $('[data-a=pickr]', dlg)?.addEventListener('click', async () => { const r = await window.tsl.pickFile({ title: 'Programa, acceso directo o archivo' }); if (r) { file = r; $('.fpath', dlg).textContent = r; if (!f.name.value || f.name.value === EXTRA_TYPES.run.label) f.name.value = api.basename(r); } });
    $('[data-a=fx]', dlg)?.addEventListener('click', () => X.fxDialog(fx, (v) => { fx = v; $('.fxsum', dlg).textContent = fxActive(fx) ? 'con efectos' : 'sin efectos'; }));
    if (it.type === 'tts') window.tsl.ttsVoices().then(vs => { if (f.voice) f.voice.innerHTML = `<option value="">Predeterminada de Windows</option>` + vs.map(v => `<option value="${esc(v.name)}" ${v.name === it.voice ? 'selected' : ''}>${esc(v.name)} (${esc(v.lang)})</option>`).join(''); });
    if (it.type === 'mic') {
      const sh = () => { const v = dlg.querySelector('[data-ma=voice]'); v.hidden = f.micAction.value !== 'voice'; }; f.micAction.onchange = sh; sh();
      f.micPreset.onchange = () => { if (!f.micPreset.value) return; fx = { ...FX_DEFAULT, ...FX_PRESETS[f.micPreset.value], preset: f.micPreset.value }; $('.fxsum', dlg).textContent = 'con efectos'; if (!f.name.value || f.name.value === EXTRA_TYPES.mic.label || Object.values(FX_PRESETS).some(p => p.label === f.name.value)) f.name.value = FX_PRESETS[f.micPreset.value].label; };
    }
    if (it.type === 'net') { const sh = () => dlg.querySelectorAll('.sub').forEach(d => { d.hidden = d.dataset.m !== f.netMode.value; }); f.netMode.onchange = () => { sh(); if (f.netMode.value === 'midi') X.midiInit(); }; sh(); }
    if (it.type === 'qlc') { f.qlcPick.onchange = () => { if (f.qlcPick.value) f.qlcId.value = f.qlcPick.value; }; f.qlcMode.onchange = () => { const l = f.qlcMode.value === 'widget' ? qlcInfo.widgets : qlcInfo.functions; f.qlcPick.innerHTML = '<option value="">— elige —</option>' + l.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join(''); }; }
    const val = (n, d) => f[n] ? (f[n].type === 'checkbox' ? f[n].checked : f[n].type === 'number' || f[n].type === 'range' ? Number(f[n].value) : f[n].value) : d;
    const collect = () => {
      const o = { ...it, name: f.name.value.trim() || it.name, color, key, icon: getIcon(), left: f.left.value, right: f.right.value, locked: f.locked.checked };
      for (const k of ['fit', 'fade', 'loop', 'mute', 'end', 'volume', 'output', 'duration', 'overlay', 'order', 'xfade', 'text', 'voice', 'rate', 'qlcMode', 'qlcId', 'qlcAction', 'qlcValue', 'netMode', 'host', 'port', 'address', 'args', 'url', 'method', 'body', 'midiType', 'midiCh', 'midiNum', 'midiVal', 'midiOut', 'target']) if (f[k]) o[k] = val(k, it[k]);
      if (it.type === 'qlc') { const opt = [...(f.qlcPick?.options || [])].find(x => x.value === o.qlcId); if (opt) o.qlcName = opt.textContent; }
      if (it.type === 'video' || it.type === 'run') o.file = file;
      if (it.type === 'playlist') o.tracks = tracks;
      if (it.type === 'tts') o.fx = fx;
      if (it.type === 'mic') { o.micAction = f.micAction.value; o.hold = f.hold.checked; o.fx = fx; }
      return o;
    };
    dlg.querySelector('[data-a=test]').onclick = () => { const tmp = collect(); tmp.id = it.id; X.play(tmp); };
    H.bindCommon(dlg, it, collect, isNew);
    dlg.onclose = () => { if (dlg.returnValue === 'test') return; if (dlg.returnValue !== 'ok') return; Object.assign(it, collect()); dirty(); api.render(); };
    dlg.returnValue = ''; dlg.showModal();
  };

  // Efectos de audio (por botón): preajustes de terror + ajustes finos. onDone(fx | null).
  X.fxDialog = (cur, onDone, previewItem = null) => {
    const dlg = document.createElement('dialog'); dlg.className = 'modal wide';
    let fx = { ...FX_DEFAULT, ...(cur || {}) }; fx.eq = [...(fx.eq || [0, 0, 0, 0, 0])];
    const sl = (k, label, min, max, step, unit) => `<label>${label}</label><div class="inline"><input type="range" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${fx[k]}" style="flex:1"><b data-v="${k}">${fx[k]}${unit}</b></div>`;
    const draw = () => {
      dlg.innerHTML = `<div class="dlg"><header>🎛 Efectos de <em>audio</em></header><div class="body">
        <div class="presets">${Object.entries(FX_PRESETS).map(([k, v]) => `<button type="button" data-p="${k}" class="${fx.preset === k ? 'on' : ''}">${esc(v.label)}</button>`).join('')}<button type="button" data-p="">Sin efectos</button></div>
        <div class="form">
          <h4 class="full">Ecualizador (dB)</h4>
          <div class="full eq5">${EQ_BANDS.map((b, i) => `<label><input type="range" orient="vertical" data-eq="${i}" min="-15" max="15" step="1" value="${fx.eq[i]}"><b data-eqv="${i}">${fx.eq[i]}</b><span>${b.label}</span></label>`).join('')}</div>
          ${sl('hp', 'Quitar graves (Hz)', 0, 2000, 10, '')}${sl('lp', 'Quitar agudos (Hz, 0 = no)', 0, 16000, 100, '')}
          ${sl('pitch', 'Tono (semitonos)', -12, 12, 1, '')}
          ${sl('reverb', 'Reverb (%)', 0, 100, 1, '')}${sl('reverbSize', 'Tamaño de la sala (s)', 0.3, 8, 0.1, '')}
          ${sl('echo', 'Eco (%)', 0, 100, 1, '')}${sl('echoTime', 'Tiempo del eco (s)', 0.05, 2, 0.01, '')}${sl('echoFb', 'Repeticiones del eco (%)', 0, 90, 1, '')}
          ${sl('dist', 'Distorsión', 0, 100, 1, '')}${sl('chorus', 'Chorus (%)', 0, 100, 1, '')}
          ${sl('trem', 'Trémolo (%)', 0, 100, 1, '')}${sl('tremRate', 'Velocidad del trémolo (Hz)', 0.2, 15, 0.1, '')}
          <label>Compresor</label><label class="inline"><input type="checkbox" data-c="comp" ${fx.comp ? 'checked' : ''}> Igualar volumen (voces)</label>
        </div></div><footer>${previewItem ? '<button type="button" data-a="try" class="left">▶ Probar</button>' : ''}<button type="button" data-a="cancel">Cancelar</button><button type="button" data-a="ok" class="danger">Aceptar</button></footer></div>`;
      dlg.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { fx = b.dataset.p ? { ...FX_DEFAULT, ...FX_PRESETS[b.dataset.p], preset: b.dataset.p } : { ...FX_DEFAULT }; fx.eq = [...(fx.eq || [0, 0, 0, 0, 0])]; draw(); });
      dlg.querySelectorAll('[data-k]').forEach(r => r.oninput = () => { fx[r.dataset.k] = Number(r.value); fx.preset = ''; dlg.querySelector(`[data-v="${r.dataset.k}"]`).textContent = r.value; dlg.querySelectorAll('[data-p]').forEach(x => x.classList.remove('on')); });
      dlg.querySelectorAll('[data-eq]').forEach(r => r.oninput = () => { fx.eq[Number(r.dataset.eq)] = Number(r.value); fx.preset = ''; dlg.querySelector(`[data-eqv="${r.dataset.eq}"]`).textContent = r.value; });
      dlg.querySelector('[data-c=comp]').onchange = (e) => { fx.comp = e.target.checked; };
      dlg.querySelector('[data-a=cancel]').onclick = () => { engine.stopItem('fxpreview'); dlg.close(); dlg.remove(); };
      dlg.querySelector('[data-a=ok]').onclick = () => { engine.stopItem('fxpreview'); dlg.close(); dlg.remove(); onDone(fxActive(fx) ? fx : null); };
      const tr = dlg.querySelector('[data-a=try]'); if (tr) tr.onclick = () => { engine.stopItem('fxpreview'); const it = { ...previewItem(), id: 'fxpreview', fx }; engine.play(it).catch(e => status(e.message)); };
    };
    document.body.appendChild(dlg); draw(); dlg.showModal();
  };

  // Editor de forma de onda: inicio, fin y marcadores con el ratón, con zoom.
  X.waveEditor = async (item, onDone) => {
    const dlg = document.createElement('dialog'); dlg.className = 'modal wide';
    const total = (await engine.probe(item.file, item.output).catch(() => null))?.duration || engine.info.get(item.file)?.duration || 0;
    if (!total) { status('No se puede leer el archivo'); return; }
    let start = Number(item.start) || 0, end = Number(item.end) > 0 ? Number(item.end) : total; const marks = [...(item.markers || [])].map(m => ({ ...m }));
    let zoom = 1, view0 = 0; let prev = null;
    dlg.innerHTML = `<div class="dlg"><header>✂ Editor de <em>forma de onda</em></header><div class="body">
      <div class="wedit"><canvas></canvas><i class="ws"></i><i class="we"></i><i class="wh"></i><div class="wm"></div></div>
      <div class="inline"><span class="hint">Arrastra las barras <b style="color:#2ecc40">verde</b> (inicio) y <b style="color:var(--red)">roja</b> (fin). Clic o arrastrar = mover la <b>línea blanca</b> (también mientras suena). Espacio = reproducir / pausar. Doble clic = marcador. Rueda = zoom.</span></div>
      <div class="inline"><label>Zoom</label><input type="range" id="wz" min="1" max="40" value="1" style="flex:1"><button type="button" id="wPlay" title="Reproducir / pausar (Espacio)">▶ Reproducir</button><button type="button" id="wStop" title="Parar y volver al inicio">■ Parar</button><button type="button" id="wSt">Inicio aquí</button><button type="button" id="wEn">Fin aquí</button><button type="button" id="wMk">+ Marcador aquí</button></div>
      <div class="inline"><span>Inicio <b id="wsv"></b> · Fin <b id="wev"></b> · Duración <b id="wdv"></b></span></div>
      <div id="wmarks" class="list"></div>
    </div><footer><button type="button" data-a="reset" class="left">Todo el archivo</button><button type="button" data-a="cancel">Cancelar</button><button type="button" data-a="ok" class="danger">Aceptar</button></footer></div>`;
    document.body.appendChild(dlg); dlg.showModal();
    const wrap = $('.wedit', dlg), cv = $('canvas', wrap);
    const peaks = await engine.peaks(item.file, 2000) || [];
    let cursor = start;
    const tx = (t) => ((t - view0) / (total / zoom)) * 100;
    const t0 = (clientX) => { const r = wrap.getBoundingClientRect(); return Math.max(0, Math.min(total, view0 + ((clientX - r.left) / r.width) * (total / zoom))); };
    const draw = () => {
      const w = cv.width = cv.clientWidth * devicePixelRatio, h = cv.height = cv.clientHeight * devicePixelRatio; const g = cv.getContext('2d');
      g.clearRect(0, 0, w, h); const span = total / zoom; const n = peaks.length;
      for (let x = 0; x < w; x++) { const t = view0 + (x / w) * span; const i = Math.floor((t / total) * n); const v = peaks[i] || 0; const inside = t >= start && t <= end; g.fillStyle = inside ? 'rgba(255,153,0,.85)' : 'rgba(255,153,0,.25)'; const bh = Math.max(1, v * h * 0.95); g.fillRect(x, (h - bh) / 2, 1, bh); }
      $('.ws', wrap).style.left = tx(start) + '%'; $('.we', wrap).style.left = tx(end) + '%'; $('.wh', wrap).style.left = tx(cursor) + '%';
      $('.wm', wrap).innerHTML = marks.map((m, i) => `<i style="left:${tx(m.t)}%" title="${esc(m.name)}" data-i="${i}"></i>`).join('');
      $('#wsv', dlg).textContent = fmt(start) + '.' + String(Math.floor((start % 1) * 100)).padStart(2, '0'); $('#wev', dlg).textContent = fmt(end) + '.' + String(Math.floor((end % 1) * 100)).padStart(2, '0'); $('#wdv', dlg).textContent = fmt(end - start);
      $('#wmarks', dlg).innerHTML = marks.map((m, i) => `<div class="li"><span>📍 ${fmt(m.t)}</span><input type="text" data-mn="${i}" value="${esc(m.name)}" style="flex:1"><button type="button" data-mg="${i}">Ir</button><button type="button" data-mx="${i}">✕</button></div>`).join('');
      $('#wmarks', dlg).querySelectorAll('[data-mn]').forEach(x => x.oninput = () => { marks[Number(x.dataset.mn)].name = x.value; });
      $('#wmarks', dlg).querySelectorAll('[data-mg]').forEach(x => x.onclick = () => { cursor = marks[Number(x.dataset.mg)].t; draw(); });
      $('#wmarks', dlg).querySelectorAll('[data-mx]').forEach(x => x.onclick = () => { marks.splice(Number(x.dataset.mx), 1); draw(); });
    };
    let drag = null; let resumeAfter = false;
    wrap.onpointerdown = (e) => {
      const t = t0(e.clientX); const span = total / zoom; const near = (a) => Math.abs(a - t) < span * 0.015;
      drag = near(start) ? 's' : near(end) ? 'e' : 'c'; wrap.setPointerCapture(e.pointerId);
      // Mover la línea mientras suena: se corta, sigue al ratón y vuelve a sonar desde donde la sueltes.
      if (drag === 'c') { resumeAfter = !!prev && prev.pausedAt == null; if (prev) stopPrev(); cursor = t; draw(); }
    };
    wrap.onpointermove = (e) => { if (!drag || !e.buttons) return; const t = t0(e.clientX); if (drag === 's') start = Math.min(t, end - 0.05); else if (drag === 'e') end = Math.max(t, start + 0.05); else cursor = t; draw(); };
    wrap.onpointerup = () => { if (drag === 'c' && resumeAfter) playFrom(cursor); drag = null; resumeAfter = false; };
    wrap.ondblclick = (e) => { marks.push({ t: t0(e.clientX), name: `Marcador ${marks.length + 1}` }); marks.sort((a, b) => a.t - b.t); draw(); };
    wrap.onwheel = (e) => { e.preventDefault(); const t = t0(e.clientX); zoom = Math.max(1, Math.min(40, zoom * (e.deltaY < 0 ? 1.25 : 0.8))); $('#wz', dlg).value = zoom; view0 = Math.max(0, Math.min(total - total / zoom, t - (total / zoom) / 2)); draw(); };
    $('#wz', dlg).oninput = (e) => { zoom = Number(e.target.value); view0 = Math.max(0, Math.min(total - total / zoom, cursor - (total / zoom) / 2)); draw(); };
    $('#wSt', dlg).onclick = () => { start = Math.min(cursor, end - 0.05); draw(); };
    $('#wEn', dlg).onclick = () => { end = Math.max(cursor, start + 0.05); draw(); };
    $('#wMk', dlg).onclick = () => { marks.push({ t: cursor, name: `Marcador ${marks.length + 1}` }); marks.sort((a, b) => a.t - b.t); draw(); };
    const playBtn = $('#wPlay', dlg);
    const setBtn = () => { playBtn.textContent = prev && prev.pausedAt == null ? '⏸ Pausa' : '▶ Reproducir'; };
    const stopPrev = () => { cancelAnimationFrame(anim); if (prev) { engine.stopPlayer(prev.id, 0); prev = null; } setBtn(); };
    let anim = 0;
    const playFrom = async (from) => {
      stopPrev();
      const to = from < end - 0.02 ? end : total; // si la línea está pasado el fin, escucha hasta el final del archivo
      const p = await engine.play({ ...item, id: 'waveprev', start: from, end: to, loop: false, fx: null, motion: 'none', autoFadeOut: false }).catch(() => null);
      if (!p) return; prev = p; setBtn();
      const p0 = from; const step = () => { if (!prev || prev !== p || !engine.players.has(p.id)) { if (prev === p) { prev = null; setBtn(); } return; } cursor = p0 + p.position(); $('.wh', wrap).style.left = tx(cursor) + '%'; anim = requestAnimationFrame(step); }; step();
    };
    const togglePlay = () => {
      if (!prev) return playFrom(cursor);
      engine.pause(prev.id); setBtn(); // pausa / continúa desde el mismo punto
    };
    playBtn.onclick = togglePlay;
    $('#wStop', dlg).onclick = () => { stopPrev(); cursor = start; draw(); };
    dlg.addEventListener('keydown', (e) => { if (e.code === 'Space' && !e.target.matches('input[type=text]')) { e.preventDefault(); togglePlay(); } });
    dlg.__wave = { togglePlay, playFrom, get cursor() { return cursor; }, set cursor(v) { cursor = v; draw(); }, get prev() { return prev; } }; // para pruebas automáticas
    const close = (ok) => { cancelAnimationFrame(anim); stopPrev(); dlg.close(); dlg.remove(); if (ok) onDone({ start: start < 0.01 ? 0 : Math.round(start * 100) / 100, end: end >= total - 0.01 ? 0 : Math.round(end * 100) / 100, markers: marks }); };
    dlg.querySelector('[data-a=ok]').onclick = () => close(true);
    dlg.querySelector('[data-a=cancel]').onclick = () => close(false);
    dlg.querySelector('[data-a=reset]').onclick = () => { start = 0; end = total; draw(); };
    dlg.oncancel = (e) => { e.preventDefault(); close(false); };
    requestAnimationFrame(draw);
  };

  // Matriz y ecualizador de una salida.
  X.matrixFields = (o) => `<label>Mezcla (mono/estéreo)</label><select data-f="matrix">${Object.entries(MATRIX_PRESETS).map(([k, v]) => `<option value="${k}" ${(o.matrix || '') === k ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select>
    <label>Ecualizador (dB)</label><div class="inline">${['Graves', 'Medios', 'Agudos'].map((l, i) => `${l} <input type="number" data-eqo="${i}" min="-15" max="15" step="1" value="${(o.eq || [0, 0, 0])[i]}" style="width:56px">`).join(' ')}</div>`;

  return X;
}
