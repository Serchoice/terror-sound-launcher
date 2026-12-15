// Plugin de Stream Deck para Terror Sound Launcher (SDK 2, plugin HTML: no necesita nada instalado).
// Habla con Stream Deck por su WebSocket y con la app por ws://127.0.0.1:8091.
let sd = null, pluginUUID = '', app = null, appOk = false;
let buttons = [], active = new Set();
const keys = new Map(); // context -> { action, settings }
const send = (o) => { if (sd && sd.readyState === 1) sd.send(JSON.stringify(o)); };
const toApp = (o) => { if (app && app.readyState === 1) { app.send(JSON.stringify(o)); return true; } return false; };
const findB = (id) => buttons.find(b => b.id === id);
const ACT = { boton: 'com.sergiomoral.tsl.boton', parar: 'com.sergiomoral.tsl.parar', fundir: 'com.sergiomoral.tsl.fundir', go: 'com.sergiomoral.tsl.go', vol: 'com.sergiomoral.tsl.volumen', luz: 'com.sergiomoral.tsl.luces' };
// Deslizadores (como en el Modo Show): volumen general e intensidad de luces.
let levels = { master: 100, light: 100, hue: false }; const before = { master: 80, light: 100 };
const LEVEL = { [ACT.vol]: { key: 'master', cmd: 'master', name: 'Volumen', icon: '🔊', min: 0, color: '#bf190d' }, [ACT.luz]: { key: 'light', cmd: 'lightCap', name: 'Luces', icon: '💡', min: 1, color: '#b07a00' } };
const FIXED = { [ACT.parar]: { name: 'PARAR TODO', color: '#bf190d', icon: '⏹' }, [ACT.fundir]: { name: 'FUNDIR TODO', color: '#6b4a00', icon: '🔉' }, [ACT.go]: { name: 'GO', color: '#1d6b33', icon: '▶' } };

function paint(ctx) {
  const k = keys.get(ctx); if (!k) return;
  let img;
  const L = LEVEL[k.action];
  if (L) {
    const v = levels[L.key]; const off = !appOk || (L.key === 'light' && !levels.hue);
    if (k.controller === 'Encoder') send({ event: 'setFeedback', context: ctx, payload: { title: L.name, value: off ? (appOk ? 'Sin Hue' : 'App cerrada') : v + '%', indicator: { value: off ? 0 : v } } });
    img = TSL.drawLevel(L, v, { offline: off, step: !k.settings.mode || k.settings.mode === 'step' ? stepOf(k) : null });
  } else if (k.action === ACT.boton) {
    const b = findB(k.settings.id);
    img = TSL.drawKey(b, { on: b && active.has(b.id), offline: !appOk, label: k.settings.id ? 'No está en el proyecto' : 'Elige un botón' });
  } else img = TSL.drawKey(FIXED[k.action], { offline: !appOk });
  send({ event: 'setImage', context: ctx, payload: { image: img, target: 0 } });
}
const paintAll = () => { for (const c of keys.keys()) paint(c); };
function piUpdate(ctx) {
  const k = keys.get(ctx); if (!k) return;
  send({ event: 'sendToPropertyInspector', action: k.action, context: ctx, payload: { type: 'state', appOk, buttons, settings: k.settings } });
}
const piAll = () => { for (const c of keys.keys()) piUpdate(c); };

// Conexión con la app (se reintenta sola cada 2 s si está cerrada).
function connectApp() {
  try { app = new WebSocket(TSL.APP); } catch { return setTimeout(connectApp, 2000); }
  app.onopen = () => { appOk = true; toApp({ type: 'list' }); paintAll(); piAll(); };
  app.onmessage = (e) => {
    let m; try { m = JSON.parse(e.data); } catch { return; }
    if (m.type === 'buttons') { buttons = m.buttons || []; paintAll(); piAll(); }
    if (m.type === 'levels') {
      const changed = levels.master !== m.master || levels.light !== m.light || levels.hue !== m.hue;
      levels = { master: m.master, light: m.light, hue: !!m.hue };
      if (changed) for (const [c, k] of keys) if (LEVEL[k.action]) paint(c);
    }
    if (m.type === 'active') {
      const next = new Set(m.ids || []); const changed = new Set([...active, ...next].filter(id => active.has(id) !== next.has(id)));
      active = next;
      for (const [c, k] of keys) if (k.action === ACT.boton && changed.has(k.settings.id)) paint(c);
    }
  };
  app.onclose = () => { const was = appOk; appOk = false; active = new Set(); if (was) { paintAll(); piAll(); } setTimeout(connectApp, 2000); };
  app.onerror = () => { try { app.close(); } catch {} };
}

function onSd(e) {
  let m; try { m = JSON.parse(e.data); } catch { return; }
  const ctx = m.context, s = m.payload && m.payload.settings;
  switch (m.event) {
    case 'willAppear': keys.set(ctx, { action: m.action, settings: s || {}, controller: m.payload && m.payload.controller }); paint(ctx); break;
    case 'dialRotate': { const k = keys.get(ctx); if (k) setLevel(k, levels[LEVEL[k.action].key] + (m.payload.ticks || 0) * Math.abs(stepOf(k))); break; }
    case 'dialDown': case 'touchTap': { const k = keys.get(ctx); if (k && LEVEL[k.action]) toggleLevel(k); break; }
    case 'willDisappear': keys.delete(ctx); break;
    case 'didReceiveSettings': if (keys.has(ctx)) { keys.get(ctx).settings = s || {}; paint(ctx); } break;
    case 'propertyInspectorDidAppear': piUpdate(ctx); break;
    case 'sendToPlugin': {
      const p = m.payload || {};
      if (p.type === 'refresh') { toApp({ type: 'list' }); piUpdate(ctx); }
      if (p.type === 'test') keyDown(ctx);
      break;
    }
    case 'keyDown': keyDown(ctx); break;
    case 'keyUp': {
      const k = keys.get(ctx); const b = k && findB(k.settings.id);
      if (k && k.action === ACT.boton && b && b.hold && k.settings.mode !== 'right') toApp({ type: 'cmd', cmd: 'release', id: b.id });
      break;
    }
  }
}
const stepOf = (k) => { const n = Number(k.settings.step); return Number.isFinite(n) && n !== 0 ? Math.max(-50, Math.min(50, n)) : 5; };
function setLevel(k, v) {
  const L = LEVEL[k.action]; v = Math.round(Math.max(L.min, Math.min(100, v)));
  if (!toApp({ type: 'cmd', cmd: L.cmd, value: v })) return false;
  levels[L.key] = v; for (const [c, x] of keys) if (x.action === k.action) paint(c); return true;
}
// Pulsar el dial: silenciar (o apagar las luces) y volver a como estaba.
function toggleLevel(k) {
  const L = LEVEL[k.action]; const v = levels[L.key];
  if (v > L.min) { before[L.key] = v; setLevel(k, L.min); } else setLevel(k, before[L.key] || 80);
}
function keyDown(ctx) {
  const k = keys.get(ctx); if (!k) return;
  let ok = false;
  if (LEVEL[k.action]) {
    const L = LEVEL[k.action];
    ok = k.settings.mode === 'toggle' ? (toggleLevel(k), appOk) : k.settings.mode === 'set' ? setLevel(k, Number(k.settings.value) || 0) : setLevel(k, levels[L.key] + stepOf(k));
    if (!ok) send({ event: 'showAlert', context: ctx });
    return;
  }
  if (k.action === ACT.parar) ok = toApp({ type: 'cmd', cmd: 'stopAll' });
  else if (k.action === ACT.fundir) ok = toApp({ type: 'cmd', cmd: 'fadeAll' });
  else if (k.action === ACT.go) ok = toApp({ type: 'cmd', cmd: 'go' });
  else {
    const b = findB(k.settings.id);
    if (b) ok = b.hold && k.settings.mode !== 'right' ? toApp({ type: 'cmd', cmd: 'hold', id: b.id }) : toApp({ type: 'cmd', cmd: 'trigger', id: b.id, button: k.settings.mode === 'right' ? 'right' : 'left' });
  }
  if (!ok) send({ event: 'showAlert', context: ctx });
}

// Punto de entrada que llama Stream Deck.
window.connectElgatoStreamDeckSocket = function (port, uuid, registerEvent) {
  pluginUUID = uuid;
  sd = new WebSocket('ws://127.0.0.1:' + port);
  sd.onopen = () => { send({ event: registerEvent, uuid }); connectApp(); };
  sd.onmessage = onSd;
};
