// DMX: modelos de aparatos, efectos y cálculo de canales (sin hardware, se puede probar).
// © Sergio Moral. Todos los derechos reservados.
'use strict';

// Papeles de un canal. El programa sabe qué valor poner en cada uno según el estado del aparato.
const ROLES = {
  dimmer: 'Intensidad general', red: 'Rojo', green: 'Verde', blue: 'Azul', white: 'Blanco', amber: 'Ámbar', uv: 'Ultravioleta',
  shutter: 'Obturador / estrobo', pan: 'Pan (giro)', panFine: 'Pan fino', tilt: 'Tilt (inclinación)', tiltFine: 'Tilt fino',
  ptSpeed: 'Velocidad de movimiento', colorWheel: 'Rueda de color', gobo: 'Gobo', smoke: 'Humo (cantidad)', fan: 'Ventilador (humo)',
  fxmode: 'Modo interno (0 = manual)', fxspeed: 'Velocidad del modo interno', zoom: 'Zoom', focus: 'Foco (nitidez)',
  prism: 'Prisma', reset: 'Reinicio / funciones (no tocar)', other: 'Otro (fijo)',
};

// UKing 50 W (Mini Gobo Moving Head, 7 colores + blanco y 7 gobos). Valores de su manual: color en tramos de 10
// (0–9 blanco, 10–19 rojo…), gobos en tramos de 8 (0–7 sin gobo, 8–15 gobo 1…).
const UKING_WHEEL = [['Blanco', null], ['Rojo', '#ff0000'], ['Verde', '#00ff00'], ['Azul', '#0000ff'], ['Amarillo', '#ffff00'], ['Naranja', '#ff8000'], ['Azul claro', '#80c0ff'], ['Rosa', '#ff40c0']]
  .map(([name, color], i) => ({ v: i * 10 + 5, name, color }));
const UKING_GOBO = ['Sin gobo', 'Gobo 1', 'Gobo 2', 'Gobo 3', 'Gobo 4', 'Gobo 5', 'Gobo 6', 'Gobo 7'].map((name, i) => ({ v: i * 8 + 4, name }));
// Otra versión de la UKing (tabla con la velocidad y la intensidad delante del color): rueda en tramos de 16.
const UKING_WHEEL_B = [['Blanco', null], ['Rojo', '#ff0000'], ['Verde', '#00ff00'], ['Azul', '#0000ff'], ['Amarillo', '#ffff00'], ['Naranja', '#ff8000'], ['Azul claro', '#80c0ff'], ['Rosa', '#ff40c0'], ['Morado', '#8000ff']]
  .map(([name, color], i) => ({ v: i * 16 + 8, name, color }));
const UKING_GOBO_B = ['Sin gobo', 'Gobo 1', 'Gobo 2', 'Gobo 3', 'Gobo 4', 'Gobo 5', 'Gobo 6', 'Gobo 7', 'Gobo 8'].map((name, i) => ({ v: i * 8 + 4, name }));
// Ajustes en el menú del aparato (los muestra el asistente «Poner en marcha»). {addr} = dirección, {n} = canales.
const UKING_SETUP = ['Pulsa <b>MENU</b> hasta que salga <b>A001</b> y pon con UP/DOWN la dirección <b>A{addr}</b>; confirma con <b>ENTER</b>.',
  'Pulsa MENU hasta <b>CHnd</b> y elige <b>CH{n}</b> con UP/DOWN y ENTER.',
  'Si en <b>SoUd</b> pone ON, cámbialo a <b>OFF</b> (si no, se mueve con la música y no te hace caso).'];
// Modelos incluidos. «def» = valor fijo del canal cuando el programa no lo usa.
const PROFILES = {
  'led36par-7': { name: 'LED36PAR · 7 canales (modo d001)', channels: ['dimmer', 'red', 'green', 'blue', 'white', 'fxmode', 'fxspeed'] },
  'led36par-3': { name: 'LED36PAR · 3 canales (modo C001)', channels: ['red', 'green', 'blue'] },
  'rgb3': { name: 'Foco RGB (3 canales)', channels: ['red', 'green', 'blue'] },
  'drgb4': { name: 'Foco intensidad + RGB (4 canales)', channels: ['dimmer', 'red', 'green', 'blue'] },
  'rgbw4': { name: 'Foco RGBW (4 canales)', channels: ['red', 'green', 'blue', 'white'] },
  'drgbw5': { name: 'Foco intensidad + RGBW (5 canales)', channels: ['dimmer', 'red', 'green', 'blue', 'white'] },
  'dimmer1': { name: 'Regulador / foco blanco (1 canal)', channels: ['dimmer'] },
  'smoke1': { name: 'Máquina de humo (1 canal)', channels: ['smoke'] },
  'smoke2': { name: 'Máquina de humo (2 canales: humo + ventilador)', channels: ['smoke', 'fan'] },
  'moving-basic': { name: 'Cabeza móvil sencilla (pan, tilt, intensidad, RGB)', channels: ['pan', 'tilt', 'dimmer', 'red', 'green', 'blue'] },
  // UKing 50 W (cabeza móvil spot). Tabla de su manual (ZQ02006 / Mini Gobo Moving Head): modo 11 o 9 canales.
  'uking50-11': { name: 'UKing 50 W cabeza móvil · 11 canales', maker: 'UKing', family: 'UKing 50 W cabeza móvil', mode: '11CH', approx: true, alt: 'uking50-11b', setup: UKING_SETUP, channels: [
    { role: 'pan' }, { role: 'panFine' }, { role: 'tilt' }, { role: 'tiltFine' }, { role: 'colorWheel', slots: UKING_WHEEL }, { role: 'gobo', slots: UKING_GOBO, shake: 64 },
    { role: 'shutter', open: 0, closed: 0, name: 'Estrobo (0 = sin estrobo)', strobe: [10, 249], strobeHz: [1, 20] }, { role: 'dimmer' }, { role: 'ptSpeed', def: 0 },
    { role: 'other', def: 0, name: 'Auto y sonido (0 = DMX)' }, { role: 'reset', def: 0, name: 'Reinicio' }] },
  'uking50-9': { name: 'UKing 50 W cabeza móvil · 9 canales', maker: 'UKing', family: 'UKing 50 W cabeza móvil', mode: '9CH', approx: true, alt: 'uking50-9b', setup: UKING_SETUP, channels: [
    { role: 'pan' }, { role: 'tilt' }, { role: 'colorWheel', slots: UKING_WHEEL }, { role: 'gobo', slots: UKING_GOBO, shake: 64 },
    { role: 'shutter', open: 0, closed: 0, name: 'Estrobo (0 = sin estrobo)', strobe: [10, 249], strobeHz: [1, 20] }, { role: 'dimmer' }, { role: 'ptSpeed', def: 0 },
    { role: 'other', def: 0, name: 'Auto y sonido (0 = DMX)' }, { role: 'reset', def: 0, name: 'Reinicio' }] },
  'uking50-11b': { name: 'UKing 50 W cabeza móvil · 11 canales (otra versión)', maker: 'UKing', hideLib: true, approx: true, alt: 'uking50-11', setup: UKING_SETUP, channels: [
    { role: 'pan' }, { role: 'panFine' }, { role: 'tilt' }, { role: 'tiltFine' }, { role: 'ptSpeed', def: 0 }, { role: 'dimmer' },
    { role: 'shutter', open: 0, closed: 0, name: 'Estrobo (0 = sin estrobo)', strobe: [10, 255] },
    { role: 'colorWheel', slots: UKING_WHEEL_B }, { role: 'gobo', slots: UKING_GOBO_B }, { role: 'other', def: 0, name: 'Modo (0 = DMX)' }, { role: 'reset', def: 0, name: 'Reinicio' }] },
  'uking50-9b': { name: 'UKing 50 W cabeza móvil · 9 canales (otra versión)', maker: 'UKing', hideLib: true, approx: true, alt: 'uking50-9', setup: UKING_SETUP, channels: [
    { role: 'pan' }, { role: 'tilt' }, { role: 'ptSpeed', def: 0 }, { role: 'dimmer' },
    { role: 'shutter', open: 0, closed: 0, name: 'Estrobo (0 = sin estrobo)', strobe: [10, 255] },
    { role: 'colorWheel', slots: UKING_WHEEL_B }, { role: 'gobo', slots: UKING_GOBO_B }, { role: 'other', def: 0, name: 'Modo (0 = DMX)' }, { role: 'reset', def: 0, name: 'Reinicio' }] },
  'moving-16': { name: 'Cabeza móvil 16 bits (pan, pan fino, tilt, tilt fino, velocidad, intensidad, RGBW)', channels: ['pan', 'panFine', 'tilt', 'tiltFine', 'ptSpeed', 'dimmer', 'red', 'green', 'blue', 'white'] },
};

// Canales de un modelo como [{ role, def, open }] (admite modelos importados con más datos).
function channelsOf(profile) {
  return (profile?.channels || []).map(c => typeof c === 'string' ? { role: c } : c);
}
function profileOf(fx, custom = {}) { return custom[fx.profile] || PROFILES[fx.profile] || null; }
const hasRole = (profile, r) => channelsOf(profile).some(c => c.role === r);
const isMover = (profile) => hasRole(profile, 'pan') || hasRole(profile, 'tilt');
const isSmoke = (profile) => hasRole(profile, 'smoke');

const hex = (h) => { const m = /^#?([0-9a-f]{6})$/i.exec(h || ''); const n = m ? parseInt(m[1], 16) : 0xffffff; return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const clamp = (v, a = 0, b = 1) => Math.max(a, Math.min(b, v));

// Estado de un aparato -> valores de sus canales (0–255).
// st: { dim 0–1, rgb [r,g,b], w 0–255, pan 0–1, tilt 0–1, smoke 0–1, fan 0–1, ptSpeed 0–1, raw { índice: valor } }
function channelValues(profile, st = {}) {
  const ch = channelsOf(profile); const hasDim = ch.some(c => c.role === 'dimmer');
  const dim = clamp(st.dim ?? 0); const [r, g, b] = st.rgb || [0, 0, 0]; const w = st.w ?? 0;
  const k = hasDim ? 1 : dim; // sin canal de intensidad, el color se escala
  const p16 = (v) => Math.round(clamp(v ?? 0.5) * 65535);
  return ch.map((c, i) => {
    if (st.raw && st.raw[i] != null) return clamp(Math.round(st.raw[i]), 0, 255);
    switch (c.role) {
      case 'dimmer': return Math.round(dim * 255);
      case 'red': return Math.round(r * k);
      case 'green': return Math.round(g * k);
      case 'blue': return Math.round(b * k);
      case 'white': return Math.round(w * k);
      case 'shutter': {
        // Estrobo propio del aparato (seco): «strobeHz» destellos por segundo dentro de su tramo de estrobo.
        if (st.strobeHz > 0 && c.strobe && dim > 0) { const [lo, hi] = c.strobeHz || [1, 20]; const k = clamp((st.strobeHz - lo) / Math.max(0.1, hi - lo)); return Math.round(c.strobe[0] + (c.strobe[1] - c.strobe[0]) * k); }
        return dim > 0 ? (c.open ?? 255) : (c.closed ?? 0);
      }
      case 'pan': return p16(st.pan) >> 8;
      case 'panFine': return p16(st.pan) & 255;
      case 'tilt': return p16(st.tilt) >> 8;
      case 'tiltFine': return p16(st.tilt) & 255;
      case 'ptSpeed': return Math.round(clamp(st.ptSpeed ?? 0) * 255);
      case 'colorWheel': return st.wheelV != null ? st.wheelV : c.slots?.length ? wheelSlot(c.slots, st.wheelRgb || st.rgb, st.w).v : (c.def ?? 0);
      case 'gobo': { const v = c.slots?.length && st.gobo != null ? (c.slots[clamp(Math.round(st.gobo), 0, c.slots.length - 1)]?.v ?? c.def ?? 0) : (c.def ?? c.slots?.[0]?.v ?? 0); return st.goboShake && c.shake ? Math.min(255, v + c.shake) : v; }
      case 'reset': return st.doReset ? 255 : (c.def ?? 0);
      case 'zoom': return st.zoom != null ? Math.round(clamp(st.zoom) * 255) : (c.def ?? 0);
      case 'focus': return st.focus != null ? Math.round(clamp(st.focus) * 255) : (c.def ?? 128);
      case 'smoke': return Math.round(clamp(st.smoke ?? 0) * 255);
      case 'fan': return Math.round(clamp(st.fan ?? st.smoke ?? 0) * 255);
      default: return c.def ?? 0;
    }
  });
}

// Rueda de colores: el hueco más parecido al color pedido (blanco puro = hueco abierto).
function wheelSlot(slots, rgb = [255, 255, 255], w = 0) {
  const [r, g, b] = rgb; const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
  // Blanco o casi blanco (el blanco frío de los relámpagos): hueco abierto, nunca «azul claro».
  const white = (w > 0 && mn > 150) || (mx > 150 && (mx - mn) / mx < 0.3);
  let best = slots[0], bd = Infinity;
  for (const s of slots) {
    const c = s.color ? hex(s.color) : [255, 255, 255];
    if (!s.color && white) return s;
    // Distancia por tono: se normaliza el brillo para que «rojo oscuro» siga siendo rojo.
    const m1 = Math.max(1, r, g, b), m2 = Math.max(1, ...c);
    const d = (r / m1 - c[0] / m2) ** 2 + (g / m1 - c[1] / m2) ** 2 + (b / m1 - c[2] / m2) ** 2 + (!s.color && !white ? 0.2 : 0);
    if (d < bd) { bd = d; best = s; }
  }
  return best;
}

// ---------- Calibración del escenario ----------
// cal.pts: pan/tilt (0–1) apuntando a las 4 esquinas del escenario visto desde arriba:
// [fondo izquierda, fondo derecha, delante derecha, delante izquierda]. x: 0 izquierda → 1 derecha; y: 0 fondo → 1 público.
function stageToPT(cal, x, y) {
  const P = cal?.pts; if (!P || P.length < 4) return { pan: clamp(x), tilt: clamp(1 - y) };
  x = clamp(x); y = clamp(y);
  const mix = (k) => (1 - x) * (1 - y) * P[0][k] + x * (1 - y) * P[1][k] + x * y * P[2][k] + (1 - x) * y * P[3][k];
  return { pan: clamp(mix(0)), tilt: clamp(mix(1)) };
}
// Lo contrario (aproximado, por búsqueda): qué punto del escenario corresponde a un pan/tilt.
function ptToStage(cal, pan, tilt) {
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

// ---------- Efectos propios (los mismos de «Mis efectos de luz» de las Hue) ----------
// c: { steps: [{ on, color, bri, fade, wait, waitMax, times, target, pt: [{pan,tilt}] por aparato, gobo }], loop, repeat }
// Se convierten en «fotogramas clave» por aparato: { t, fade, to: estado }.
function stepsPlan(c, n, seed, speed = 1) {
  const r = rng(seed); const steps = Array.isArray(c?.steps) ? c.steps : [];
  const per = Array.from({ length: n }, () => []); const cur = Array.from({ length: n }, () => ({ dim: 0, rgb: [255, 255, 255], w: 0 }));
  const loops = c?.loop ? Infinity : Math.max(1, Number(c?.repeat) || 1);
  const LIMIT = 1800; let t = 0; let maxFade = 0; let count = 0;
  for (let it = 0; it < loops && t < LIMIT && count < 30000; it++) {
    for (const st of steps) {
      const times = Math.max(1, Number(st.times) || 1);
      for (let k = 0; k < times; k++) {
        const changes = st.on !== undefined || st.color || st.bri != null || st.pt || st.gobo != null || st.pan != null || st.tilt != null || st.strobe != null || st.shake != null;
        if (changes && n) {
          const who = st.target === 'random' ? [Math.floor(r() * n)] : st.target === 'one' ? [(it + k) % n] : [...Array(n).keys()];
          for (const i of who) {
            const s = { ...cur[i] };
            if (st.on === false) s.dim = 0;
            else if (st.on || st.color || st.bri != null) {
              if (st.bri != null) s.dim = clamp(Number(st.bri) / 100); else if (!(s.dim > 0)) s.dim = 1;
              if (st.color) { s.rgb = hex(st.color); s.w = /^#?ffffff$/i.test(st.color) ? 255 : 0; }
            }
            if (st.pt?.[i]) { s.pan = st.pt[i].pan; s.tilt = st.pt[i].tilt; }
            if (st.gobo != null) s.gobo = Number(st.gobo);
            if (st.pan != null) s.pan = Number(st.pan); if (st.tilt != null) s.tilt = Number(st.tilt);
            if (st.shake != null) s.goboShake = !!st.shake; else if (st.gobo != null) s.goboShake = false;
            if (st.strobe != null) s.strobeHz = Number(st.strobe) || 0;
            cur[i] = s; const fade = (Number(st.fade) || 0) / speed; maxFade = Math.max(maxFade, fade);
            per[i].push({ t, fade, to: s }); count++;
          }
        }
        const w = Number(st.wait) || 0, wm = Number(st.waitMax) || 0;
        t += (wm > w ? w + r() * (wm - w) : w) / speed;
      }
    }
    if (!steps.some(s => Number(s.wait) > 0 || Number(s.waitMax) > 0)) t += 0.2;
  }
  return { per, total: Math.max(0.05, t), end: c?.loop ? null : t + maxFade, loop: !!c?.loop };
}
const lerp = (a, b, k) => a + (b - a) * k;
function blendState(from, to, k) {
  if (!from || k >= 1) return to;
  const o = { ...to };
  for (const key of ['dim', 'pan', 'tilt', 'zoom', 'w']) if (to[key] != null && from[key] != null) o[key] = lerp(from[key], to[key], k);
  if (to.rgb && from.rgb) { o.rgb = to.rgb.map((v, j) => Math.round(lerp(from.rgb[j], v, k))); o.wheelRgb = to.rgb; }
  if (to.gobo != null && from.gobo != null && k < 0.5) o.gobo = from.gobo;
  return o;
}
function stepsAt(plan, i, t) {
  const kf = plan.per[i]; if (!kf?.length) return {};
  if (plan.loop && t >= plan.total) t %= plan.total;
  let lo = 0, hi = kf.length - 1, j = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (kf[m].t <= t) { j = m; lo = m + 1; } else hi = m - 1; }
  if (j < 0) return plan.loop && kf.length ? kf[kf.length - 1].to : {};
  const f = kf[j]; const prev = j > 0 ? kf[j - 1].to : (plan.loop ? kf[kf.length - 1].to : null);
  return f.fade > 0 ? blendState(prev, f.to, clamp((t - f.t) / f.fade)) : f.to;
}
// Movimiento grabado: muestras por aparato (enteros 0–1000) a «rate» por segundo.
function trackAt(tr, t, rate) {
  if (!tr) return null;
  const k = Math.max(0, t * (Number(rate) || tr.rate || 20)); const a = Math.floor(k), f = k - a;
  const v = (arr) => { if (!arr?.length) return undefined; if (a >= arr.length - 1) return arr[arr.length - 1] / 1000; return lerp(arr[a], arr[a + 1], f) / 1000; };
  const ev = (arr) => { let x; for (const [tt, val] of arr || []) { if (tt > t) break; x = val; } return x; };
  const o = {}; const p = v(tr.p), ti = v(tr.t), d = v(tr.d);
  if (p != null) o.pan = p; if (ti != null) o.tilt = ti; if (d != null) o.dim = d;
  const col = ev(tr.c); if (col) { o.rgb = hex(col); o.w = /^#?ffffff$/i.test(col) ? 255 : 0; }
  const g = ev(tr.g); if (g != null) o.gobo = g;
  return o;
}

// ---------- Efectos ----------
// Cada efecto calcula, para un instante t (s desde que empezó), el estado parcial de cada aparato.
// kind: 'state' (se queda puesto), 'loop' (hasta pararlo), 'once' (acaba solo: devuelve null al terminar).
// p: { color, intensity 0–1, speed, rate (Hz), count, duration, pan, tilt, size, smoke, live() }
const COLD = [200, 220, 255];
// Posición de cada aparato: la guardada para él (p.pos[i]) o la común del botón.
const PAN = (p, i) => p.pos?.[i]?.pan ?? p.pan ?? 0.5;
const TILT = (p, i) => p.pos?.[i]?.tilt ?? p.tilt ?? 0.5;
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }
// Relámpago: lista de [inicio, fin, brillo] en segundos.
function boltPlan(r, long) {
  const out = []; let t = 0;
  const n = long ? 4 + Math.floor(r() * 4) : 2;
  for (let i = 0; i < n; i++) { const on = long ? 0.05 + r() * 0.12 : (i ? 0.12 : 0.08); out.push([t, t + on, long ? 0.7 + r() * 0.3 : 1]); t += on + (long ? 0.04 + r() * 0.18 : 0.06 + r() * 0.08); }
  return { parts: out, end: t + (long ? 0.6 : 0.1) };
}
function boltAt(plan, t) { for (const [a, b, v] of plan.parts) if (t >= a && t < b) return v; return 0; }

// Luz de una cabeza móvil: color, intensidad y gobo (con vibración si se pide).
const LIT = (p, dim = 1) => ({ dim: p.intensity * dim, rgb: p.rgb, w: p.w, ...(p.gobo != null ? { gobo: p.gobo } : {}), ...(p.shake ? { goboShake: true } : {}) });
// Destino de cada cabeza: la escena guardada (p.scene) o la posición del botón.
const DEST = (p, i) => ({ pan: p.scene?.[i]?.pan ?? PAN(p, i), tilt: p.scene?.[i]?.tilt ?? TILT(p, i) });
// Ruido suave (0–1 aprox. alrededor de 0): suma de senos con fases distintas por aparato.
const wob = (t, k, i) => 0.6 * Math.sin(t * k * 2 * Math.PI + i * 1.7) + 0.4 * Math.sin(t * k * 1.37 * 2 * Math.PI + i * 4.1 + 1);
const hash = (x) => ((Math.sin(x * 12.9898) * 43758.5453) % 1 + 1) % 1;
const MV_COLORS = ['#ff0000', '#00ff00', '#0000ff', '#ffff00', '#ff8000', '#80c0ff', '#ff40c0', '#ffffff'];
const DARK_MOVE = 1.1; // lo que tarda una cabeza en llegar a su sitio a oscuras (s)

const EFFECTS = {
  color: { label: '🎨 Color fijo', kind: 'state', group: 'base', at: (t, i, n, p) => ({ dim: p.intensity, rgb: p.rgb, w: p.w }) },
  off: { label: '⚫ Apagar (negro)', kind: 'state', group: 'base', at: () => ({ dim: 0 }) },
  fadeIn: { label: '🌅 Fundido a un color', kind: 'state', group: 'base', at: (t, i, n, p) => ({ dim: p.intensity * clamp(t / Math.max(0.1, p.duration || 3)), rgb: p.rgb, w: p.w }) },
  flashShort: { label: '⚡ Relámpago corto', kind: 'once', group: 'terror', setup: (p) => ({ plan: boltPlan(rng(p.seed), false) }),
    at: (t, i, n, p, d) => t > d.plan.end ? null : { dim: boltAt(d.plan, t) * p.intensity, rgb: COLD, w: 255 } },
  flashLong: { label: '⚡⚡ Relámpago largo', kind: 'once', group: 'terror', setup: (p) => ({ plan: boltPlan(rng(p.seed), true) }),
    at: (t, i, n, p, d) => { if (t > d.plan.end) return null; const v = boltAt(d.plan, t); const tail = t > d.plan.end - 0.6 ? 0.25 * (d.plan.end - t) / 0.6 : 0; return { dim: Math.max(v, tail) * p.intensity, rgb: COLD, w: 255 }; } },
  storm: { label: '🌩 Tormenta (relámpagos al azar)', kind: 'loop', group: 'terror', setup: (p) => {
    const r = rng(p.seed); const bolts = []; let t = 0.3;
    for (let k = 0; k < 400; k++) { const long = r() < 0.4; bolts.push({ t, plan: boltPlan(r, long), who: r() }); t += (1.5 + r() * 6) / (p.speed || 1); }
    return { bolts };
  }, at: (t, i, n, p, d) => { let v = 0; for (const b of d.bolts) { if (b.t > t) break; if (t - b.t < b.plan.end && (n < 2 || b.who > 0.3 || (Math.floor(b.who * 10) % n) === i)) v = Math.max(v, boltAt(b.plan, t - b.t)); } return { dim: v * p.intensity, rgb: COLD, w: 255 }; } },
  // Estrobo «cuadro a cuadro»: cada destello sale como mínimo en un cuadro DMX encendido y otro apagado,
  // así nunca se pierde ninguno aunque la interfaz envíe pocos cuadros por segundo. Si el ritmo pedido
  // es más rápido de lo que da la interfaz, los destellos salen tan seguidos como se puede, pero salen todos.
  strobe: { label: '✴ Estrobo', kind: 'loop', group: 'strobe', setup: () => ({ k: 0, on: false, n: 0, since: 0, next: 0, lastT: null }), at: (t, i, n, p, d) => {
    const rate = Math.max(0.5, Math.min(25, p.rate || 10)); const per = 1 / rate; const onDur = per * 0.4;
    if (t !== d.lastT) {
      d.lastT = t;
      if (d.on) { if (d.n >= 1 && t - d.since >= onDur) { d.on = false; d.since = t; d.n = 0; } }
      else if (!(p.count > 0 && d.k >= p.count) && t >= d.next && (d.k === 0 || d.n >= 1)) {
        d.on = true; d.since = t; d.n = 0; d.k++; d.next = Math.max(d.next + per, t + per * 0.5);
      }
      d.n++;
    }
    if (!d.on && p.count > 0 && d.k >= p.count) return null;
    return { dim: d.on ? p.intensity : 0, rgb: p.rgb, w: p.w };
  } },
  flicker: { label: '💡 Fallo eléctrico (parpadeo)', kind: 'loop', group: 'terror', setup: (p) => ({ r: rng(p.seed), seq: [] }),
    at: (t, i, n, p, d) => { const slot = Math.floor(t * 12 * (p.speed || 1)); const v = ((Math.sin(slot * 12.9898 + i * 78.233) * 43758.5453) % 1 + 1) % 1; return { dim: (v < 0.35 ? 0.05 : v < 0.5 ? 0.4 : 1) * p.intensity, rgb: p.rgb, w: p.w }; } },
  pulse: { label: '❤ Latido', kind: 'loop', group: 'terror', at: (t, i, n, p) => {
    const per = 1 / (1.1 * (p.speed || 1)); const x = (t % per) / per;
    const v = x < 0.12 ? x / 0.12 : x < 0.24 ? 1 - (x - 0.12) / 0.12 * 0.6 : x < 0.34 ? 0.4 + (x - 0.24) / 0.1 * 0.5 : Math.max(0, 0.9 - (x - 0.34) / 0.4);
    return { dim: Math.max(0.03, v) * p.intensity, rgb: p.rgb, w: p.w };
  } },
  breathe: { label: '🌫 Respiración lenta', kind: 'loop', group: 'ambient', at: (t, i, n, p) => ({ dim: (0.15 + 0.85 * (0.5 - 0.5 * Math.cos(t * 2 * Math.PI / (5 / (p.speed || 1))))) * p.intensity, rgb: p.rgb, w: p.w }) },
  fire: { label: '🔥 Fuego / vela', kind: 'loop', group: 'ambient', at: (t, i, n, p) => {
    const s = p.speed || 1; const v = 0.55 + 0.25 * Math.sin(t * 7.3 * s + i) + 0.15 * Math.sin(t * 13.1 * s + i * 2) + 0.05 * Math.sin(t * 29 * s);
    return { dim: clamp(v) * p.intensity, rgb: [255, Math.round(70 + 60 * clamp(v)), 0], w: 0 };
  } },
  police: { label: '🚨 Policía (rojo y azul)', kind: 'loop', group: 'party', at: (t, i, n, p) => {
    const ph = Math.floor(t * 4 * (p.speed || 1)); const red = (ph + i) % 2 === 0; const blink = (t * 16 * (p.speed || 1)) % 1 < 0.6;
    return { dim: blink ? p.intensity : 0, rgb: red ? [255, 0, 0] : [0, 40, 255], w: 0 };
  } },
  chase: { label: '🏃 Persecución entre focos', kind: 'loop', group: 'party', at: (t, i, n, p) => ({ dim: Math.floor(t * 3 * (p.speed || 1)) % Math.max(1, n) === i ? p.intensity : 0, rgb: p.rgb, w: p.w }) },
  rainbow: { label: '🌈 Arcoíris', kind: 'loop', group: 'party', at: (t, i, n, p) => {
    const h = ((t * 0.15 * (p.speed || 1)) + i / Math.max(1, n)) % 1; const f = (o) => Math.round(255 * clamp(Math.abs(((h * 6 + o) % 6) - 3) - 1));
    return { dim: p.intensity, rgb: [f(0), f(4), f(2)], w: 0 };
  } },
  smoke: { label: '🌫 Humo', kind: 'once', group: 'smoke', at: (t, i, n, p) => t > Math.max(0.2, p.duration || 3) ? null : { smoke: p.smoke ?? 1, fan: p.smoke ?? 1 } },
  position: { label: '🎯 Posición (cabezas móviles)', kind: 'state', group: 'move', at: (t, i, n, p) => ({ pan: PAN(p, i), tilt: TILT(p, i), ...(p.light ? LIT(p) : {}) }) },
  circle: { label: '⭕ Círculo (cabezas móviles)', kind: 'loop', group: 'move', at: (t, i, n, p) => {
    const a = t * 2 * Math.PI * 0.25 * (p.speed || 1) + i * Math.PI; const s = (p.size ?? 0.3) / 2;
    return { pan: clamp(PAN(p, i) + s * Math.cos(a)), tilt: clamp(TILT(p, i) + s * Math.sin(a)), ...(p.light ? LIT(p) : {}) };
  } },
  eight: { label: '∞ Ocho (cabezas móviles)', kind: 'loop', group: 'move', at: (t, i, n, p) => {
    const a = t * 2 * Math.PI * 0.2 * (p.speed || 1) + i * Math.PI; const s = (p.size ?? 0.3) / 2;
    return { pan: clamp(PAN(p, i) + s * Math.sin(a)), tilt: clamp(TILT(p, i) + s * Math.sin(2 * a) / 2), ...(p.light ? LIT(p) : {}) };
  } },
  sweep: { label: '↔ Barrido (cabezas móviles)', kind: 'loop', group: 'move', at: (t, i, n, p) => {
    const a = t * 2 * Math.PI * 0.15 * (p.speed || 1) + i * Math.PI / 2; const s = (p.size ?? 0.4) / 2;
    return { pan: clamp(PAN(p, i) + s * Math.sin(a)), tilt: TILT(p, i), ...(p.light ? LIT(p) : {}) };
  } },
  searchlight: { label: '🔦 Buscando (movimiento al azar)', kind: 'loop', group: 'move', at: (t, i, n, p) => {
    const s = (p.size ?? 0.5) / 2; const k = 0.13 * (p.speed || 1);
    return { pan: clamp(PAN(p, i) + s * Math.sin(t * k * 2 * Math.PI + i) * Math.cos(t * k * 1.3 + i * 2)), tilt: clamp(TILT(p, i) + s * 0.6 * Math.sin(t * k * 1.7 * 2 * Math.PI + i * 3)), ...(p.light ? LIT(p) : {}) };
  } },
  scene: { label: '🎬 Escena guardada (posición, color e intensidad)', kind: 'state', group: 'move', at: (t, i, n, p) => {
    const sc = p.scene?.[i]; if (!sc) return {};
    const o = {}; for (const k of ['pan', 'tilt', 'dim', 'gobo', 'zoom']) if (sc[k] != null) o[k] = k === 'dim' ? sc[k] * p.intensity : sc[k];
    if (sc.color) { o.rgb = hex(sc.color); o.w = /^#?ffffff$/i.test(sc.color) ? 255 : 0; }
    return o;
  } },
  track: { label: '⏺ Movimiento grabado', kind: 'once', group: 'move', at: (t, i, n, p) => {
    const dur = Number(p.trackDur) || 0; const tt = p.loop && dur > 0 ? t % dur : t;
    if (!p.loop && t > dur + 0.05) return null;
    const o = trackAt(p.trk?.[i], tt, p.trackRate) || {}; if (o.dim != null) o.dim *= p.intensity; return o;
  } },

  // ---------- Efectos propios de cabezas móviles (v0.22) ----------
  // uses: qué opciones del botón usa cada uno (pos, size, speed, color, int, gobo, dur, strobe). «dur» es el tiempo del fundido.
  mvFadeIn: { label: '🌅 Aparición en fundido', kind: 'state', group: 'mvBase', durFade: true, uses: ['pos', 'color', 'int', 'gobo', 'dur'], desc: 'Se coloca a oscuras en la posición elegida y aparece poco a poco. «Duración» = lo que tarda en aparecer.',
    at: (t, i, n, p) => { const d = DEST(p, i); const k = t < DARK_MOVE ? 0 : clamp((t - DARK_MOVE) / Math.max(0.1, p.duration || 2)); return { ...d, ...LIT(p, k), wheelNow: true }; } },
  mvFadeOut: { label: '🌙 Desaparición en fundido', kind: 'state', group: 'mvBase', durFade: true, needFrom: true, uses: ['dur'], desc: 'Baja la luz poco a poco hasta negro y se queda quieta donde está.',
    at: (t, i, n, p, d) => ({ dim: (d.from?.[i]?.dim ?? p.intensity) * (1 - clamp(t / Math.max(0.1, p.duration || 2))) }) },
  mvFixed: { label: '🎯 Luz fija a medida', kind: 'state', group: 'mvBase', uses: ['pos', 'color', 'int', 'gobo', 'strobe'], desc: 'Apunta a la posición elegida con el color, el gobo y la intensidad que pongas. Con «estrobo» parpadea con el estrobo propio de la cabeza.',
    at: (t, i, n, p) => ({ ...DEST(p, i), ...LIT(p), ...(p.strobeOn ? { strobeHz: p.rate || 6 } : {}) }) },
  mvDarkMove: { label: '🕶 Moverse a oscuras', kind: 'state', group: 'mvBase', durFade: true, needFrom: true, uses: ['pos', 'color', 'int', 'gobo', 'dur'], desc: 'Se apaga, va a la nueva posición sin que se vea y aparece allí. «Duración» = lo que tarda en aparecer.',
    at: (t, i, n, p, d) => {
      if (t < 0.25) return { dim: (d.from?.[i]?.dim ?? 0) * (1 - t / 0.25) };
      const k = t < 0.25 + DARK_MOVE ? 0 : clamp((t - 0.25 - DARK_MOVE) / Math.max(0.05, p.duration || 0.4));
      return { ...DEST(p, i), ...LIT(p, k), wheelNow: true };
    } },
  mvDance: { label: '💃 Baile en todas direcciones', kind: 'loop', group: 'mvMove', uses: ['pos', 'size', 'speed', 'color', 'int', 'gobo'], desc: 'Se mueve sin parar, suave y al azar, alrededor de la posición elegida. «Tamaño» = cuánto se aleja.',
    at: (t, i, n, p) => { const c = DEST(p, i); const s = (p.size ?? 0.5) / 2; const k = 0.18 * (p.speed || 1); return { pan: clamp(c.pan + s * wob(t, k, i)), tilt: clamp(c.tilt + s * 0.7 * wob(t, k * 0.8, i + 3)), ...LIT(p) }; } },
  mvDanceGobo: { label: '✳ Baile con gobos', kind: 'loop', group: 'mvMove', uses: ['pos', 'size', 'speed', 'color', 'int', 'shake'], desc: 'Baila en todas direcciones y cambia de gobo cada poco.',
    at: (t, i, n, p) => { const c = DEST(p, i); const s = (p.size ?? 0.5) / 2; const k = 0.18 * (p.speed || 1); const slot = Math.floor(t * 0.5 * (p.speed || 1));
      return { pan: clamp(c.pan + s * wob(t, k, i)), tilt: clamp(c.tilt + s * 0.7 * wob(t, k * 0.8, i + 3)), ...LIT(p), gobo: 1 + Math.floor(hash(slot * 7 + i) * Math.max(1, p.goboCount || 7)) }; } },
  mvDanceColor: { label: '🌈 Baile con colores', kind: 'loop', group: 'mvMove', uses: ['pos', 'size', 'speed', 'int', 'gobo'], desc: 'Baila en todas direcciones y salta de un color de la rueda a otro.',
    at: (t, i, n, p) => { const c = DEST(p, i); const s = (p.size ?? 0.5) / 2; const k = 0.18 * (p.speed || 1); const col = MV_COLORS[Math.floor(t * 0.6 * (p.speed || 1) + i) % MV_COLORS.length];
      return { pan: clamp(c.pan + s * wob(t, k, i)), tilt: clamp(c.tilt + s * 0.7 * wob(t, k * 0.8, i + 3)), ...LIT(p), rgb: hex(col), w: col === '#ffffff' ? 255 : 0 }; } },
  mvFound: { label: '🔦 Te he encontrado', kind: 'state', group: 'mvTerror', durFade: true, uses: ['pos', 'size', 'speed', 'color', 'int', 'gobo', 'dur'], desc: 'Barre despacio como si buscara a alguien y, al acabar la «Duración», se para de golpe en la posición elegida y da tres destellos.',
    at: (t, i, n, p) => {
      const c = DEST(p, i); const look = p.duration || 6; const s = (p.size ?? 0.6) / 2;
      if (t < look) { const k = 0.09 * (p.speed || 1); return { pan: clamp(c.pan + s * Math.sin(t * k * 2 * Math.PI + i)), tilt: clamp(c.tilt + s * 0.35 * Math.sin(t * k * 1.6 * 2 * Math.PI + i * 2)), ...LIT(p, 0.7) }; }
      const x = t - look; const flash = x < 0.9 ? (Math.floor(x / 0.15) % 2 === 0 ? 1 : 0) : 1;
      return { ...c, ...LIT(p, flash), ...(x < 0.9 ? { rgb: [255, 255, 255], w: 255 } : {}) };
    } },
  mvNervous: { label: '😨 Mirada nerviosa', kind: 'loop', group: 'mvTerror', uses: ['pos', 'size', 'speed', 'color', 'int', 'gobo'], desc: 'Apunta a la posición elegida y tiembla un poco, con la luz algo inestable.',
    at: (t, i, n, p) => { const c = DEST(p, i); const s = (p.size ?? 0.3) * 0.05; const k = 1.3 * (p.speed || 1); const fl = 0.85 + 0.15 * hash(Math.floor(t * 9) + i);
      return { pan: clamp(c.pan + s * wob(t, k, i)), tilt: clamp(c.tilt + s * wob(t, k * 1.2, i + 5)), ...LIT(p, fl) }; } },
  mvPunch: { label: '💥 Golpe al público', kind: 'state', group: 'mvTerror', uses: ['pos', 'int'], desc: 'Se apaga, gira rápido hacia la posición elegida (el público), da un fogonazo blanco y se queda a oscuras.',
    at: (t, i, n, p) => { const c = DEST(p, i); if (t < 0.6) return { ...c, dim: 0, rgb: [255, 255, 255], w: 255, gobo: 0, wheelNow: true }; return { ...c, dim: t < 0.85 ? p.intensity : 0, rgb: [255, 255, 255], w: 255, gobo: 0 }; } },
  mvHypno: { label: '🌀 Hipnosis', kind: 'loop', group: 'mvTerror', uses: ['pos', 'size', 'speed', 'color', 'int', 'gobo'], desc: 'Gobo vibrando con un círculo lento: da sensación de mareo. Queda muy bien en rojo.',
    at: (t, i, n, p) => { const c = DEST(p, i); const s = (p.size ?? 0.2) / 2; const a = t * 2 * Math.PI * 0.08 * (p.speed || 1) + i * Math.PI;
      return { pan: clamp(c.pan + s * Math.cos(a)), tilt: clamp(c.tilt + s * Math.sin(a)), ...LIT(p), gobo: p.gobo || 1, goboShake: true }; } },
  mvBolt: { label: '⚡ Relámpago que se mueve', kind: 'loop', group: 'mvTerror', uses: ['pos', 'size', 'speed', 'int'], desc: 'Relámpagos al azar y cada uno sale en un sitio distinto (se mueve a oscuras entre uno y otro).',
    setup: (p) => { const r = rng(p.seed); const bolts = []; let t = 0.8; for (let k = 0; k < 400; k++) { bolts.push({ t, plan: boltPlan(r, r() < 0.4), x: r(), y: r() }); t += (1.8 + r() * 5) / (p.speed || 1); } return { bolts }; },
    at: (t, i, n, p, d) => {
      const c = DEST(p, i); const s = (p.size ?? 0.6); let v = 0; let nb = d.bolts[0];
      for (const b of d.bolts) { if (b.t > t) { nb = nb && t - nb.t < nb.plan.end ? nb : b; break; } nb = b; if (t - b.t < b.plan.end) v = Math.max(v, boltAt(b.plan, t - b.t)); }
      return { pan: clamp(c.pan + (nb.x - 0.5) * s), tilt: clamp(c.tilt + (nb.y - 0.5) * s * 0.6), dim: v * p.intensity, rgb: COLD, w: 255, gobo: 0 };
    } },
  mvHeart: { label: '❤ Latido', kind: 'loop', group: 'mvTerror', uses: ['pos', 'speed', 'color', 'int', 'gobo'], desc: 'La luz late como un corazón y la cabeza «respira» un poco con cada latido.',
    at: (t, i, n, p) => { const c = DEST(p, i); const per = 1 / (1.1 * (p.speed || 1)); const x = (t % per) / per;
      const v = x < 0.12 ? x / 0.12 : x < 0.24 ? 1 - (x - 0.12) / 0.12 * 0.6 : x < 0.34 ? 0.4 + (x - 0.24) / 0.1 * 0.5 : Math.max(0, 0.9 - (x - 0.34) / 0.4);
      return { pan: c.pan, tilt: clamp(c.tilt + 0.012 * v), ...LIT(p, Math.max(0.03, v)) }; } },
  mvSiren: { label: '🚨 Sirena', kind: 'loop', group: 'mvTerror', uses: ['pos', 'size', 'speed', 'color', 'int', 'gobo'], desc: 'Barrido de lado a lado rápido y continuo, como una sirena. Queda muy bien en rojo.',
    at: (t, i, n, p) => { const c = DEST(p, i); const s = (p.size ?? 0.8) / 2; return { pan: clamp(c.pan + s * Math.sin(t * 2 * Math.PI * 0.45 * (p.speed || 1) + i * Math.PI)), tilt: c.tilt, ...LIT(p) }; } },
  mvPark: { label: '🅿 Aparcar (apagada, mirando al suelo)', kind: 'state', group: 'mvUtil', uses: [], desc: 'Se apaga y se coloca mirando hacia abajo, lista para el siguiente pase.',
    at: () => ({ dim: 0, pan: 0.5, tilt: 0, gobo: 0, rgb: [255, 255, 255], w: 255, wheelNow: true }) },
  mvReset: { label: '🔄 Reiniciar la cabeza', kind: 'once', group: 'mvUtil', uses: [], desc: 'Manda la orden de reinicio: la cabeza recoloca sus motores (tarda unos segundos). Úsalo si pierde la posición.',
    at: (t) => t > 5 ? null : { dim: 0, doReset: true } },
  // Para «Luces que siguen al sonido»: en cada golpe la cabeza salta a otro sitio a oscuras y da un fogonazo.
  mvHit: { hidden: true, label: 'Golpe (cabezas)', kind: 'state', group: 'mvTerror', at: (t, i, n, p) => {
    const c = { pan: 0.5 + (hash(p.seed % 1000 + i) - 0.5) * 0.6, tilt: 0.5 + (hash(p.seed % 997 + i * 3) - 0.5) * 0.4 };
    return { ...c, dim: t > 0.12 && t < 0.3 ? p.intensity : 0, rgb: COLD, w: 255, gobo: 0 };
  } },
  steps: { hidden: true, label: '🎛 Efecto propio', kind: 'loop', group: 'custom', at: (t, i, n, p, d) => {
    d.plans ||= {}; const plan = d.plans[n] ||= stepsPlan(p.custom, n, p.seed, p.speed || 1);
    if (plan.end != null && t > plan.end) return null;
    const o = { ...stepsAt(plan, i, t) }; if (o.dim != null) o.dim *= p.intensity; return o;
  } },
  live: { hidden: true, label: 'Sigue al volumen', kind: 'loop', at: (t, i, n, p) => ({ dim: clamp(p.live ? p.live() : 0) * p.intensity, rgb: p.rgb, w: p.w }) },
};
const effectList = () => Object.entries(EFFECTS).filter(([, e]) => !e.hidden).map(([id, e]) => ({ id, label: e.label, kind: e.kind, group: e.group, uses: e.uses, desc: e.desc }));
const isMoverFx = (id) => /^mv/.test(EFFECTS[id]?.group || '');

// Parámetros normalizados de un efecto.
function params(o = {}) {
  const rgb = hex(o.color || '#ffffff');
  const white = /^#?ffffff$/i.test(o.color || '#ffffff');
  return { ...o, rgb, w: white ? 255 : 0, intensity: clamp((Number(o.intensity) || 100) / 100), speed: Number(o.speed) || 1, rate: Number(o.rate) || 10, count: Number(o.count) || 0,
    duration: Number(o.duration) || 0, pan: o.pan != null ? clamp(Number(o.pan)) : undefined, tilt: o.tilt != null ? clamp(Number(o.tilt)) : undefined,
    size: o.size != null ? clamp(Number(o.size)) : undefined, fade: Number(o.fade) || 0, gobo: o.gobo != null && o.gobo !== '' ? Number(o.gobo) : undefined, shake: !!o.shake, strobeOn: !!o.strobeOn, goboCount: Number(o.goboCount) || 7, smoke: o.smoke != null ? clamp(Number(o.smoke)) : 1, seed: o.seed || Math.floor(Math.random() * 1e9) };
}

// Universo DMX (512 canales) a partir de los aparatos, su estado base y los efectos activos (el último manda).
// runs: [{ effect, fixtures: [id], p, t0, data }] ; now en segundos.
const WHEEL_MEM = new Map();
function frame(fixtures, custom, base, runs, now, cap = 1) {
  const uni = new Uint8Array(512); const ended = []; const states = new Map();
  for (const fx of fixtures) {
    const prof = profileOf(fx, custom); if (!prof) continue;
    let st = { dim: 0, rgb: [0, 0, 0], w: 0, pan: 0.5, tilt: 0.5, smoke: 0, ...(base.get(fx.id) || {}) };
    for (const r of runs) {
      const k = r.fixtures.indexOf(fx.id); if (k < 0) continue;
      const def = EFFECTS[r.effect]; if (!def) continue;
      let part = def.at(now - r.t0, k, r.fixtures.length, r.p, r.data);
      // Estrobo sin fin en un aparato con estrobo propio (cabezas): se usa el suyo, que es seco.
      if (part && r.effect === 'strobe' && !(r.p.count > 0) && channelsOf(prof).some(c => c.role === 'shutter' && c.strobe)) part = { dim: r.p.intensity, rgb: r.p.rgb, w: r.p.w, strobeHz: Math.max(0.5, r.p.rate || 10) };
      if (part === null) { if (!ended.includes(r)) ended.push(r); continue; }
      // Fundido desde como estaba el aparato al lanzar el efecto (escenas, posiciones, colores).
      const fade = r.p.fade > 0 && r.from?.[k] ? clamp((now - r.t0) / r.p.fade) : 1;
      const before = st;
      st = fade < 1 ? { ...st, ...blendState(r.from[k], { ...r.from[k], ...part }, fade) } : { ...st, ...part };
      // Fundido de salida (botón con «toggle con fundido», PARAR con fundido…): de la luz del efecto a lo de debajo.
      if (r.out) { const f = 1 - clamp((now - r.out.t) / r.out.dur); if (f <= 0) { st = before; if (!ended.includes(r)) ended.push(r); } else st = { ...before, ...blendState(before, st, f) }; }
    }
    states.set(fx.id, st);
    if (cap < 1 && st.dim != null) st = { ...st, dim: st.dim * cap };
    // Rueda de colores: no se mueve a oscuras (así no «gira» entre destellos); un efecto puede pedir
    // cambiarla a oscuras (wheelNow) para aparecer ya con el color nuevo.
    const wheel = channelsOf(prof).find(c => c.role === 'colorWheel' && c.slots?.length);
    if (wheel) {
      const lit = (st.dim ?? 0) > 0.02;
      if (lit || st.wheelNow || !WHEEL_MEM.has(fx.id)) WHEEL_MEM.set(fx.id, wheelSlot(wheel.slots, st.wheelRgb || st.rgb, st.w).v);
      st = { ...st, wheelV: WHEEL_MEM.get(fx.id) };
    }
    const vals = channelValues(prof, st);
    const a = Math.max(1, Number(fx.addr) || 1) - 1;
    vals.forEach((v, i) => { if (a + i < 512) uni[a + i] = v; });
  }
  return { uni, ended, states };
}

// Canales que ocupa cada aparato y los que se pisan.
function overlaps(fixtures, custom = {}) {
  const used = new Map(); const out = [];
  for (const fx of fixtures) {
    const n = channelsOf(profileOf(fx, custom)).length; const a = Number(fx.addr) || 1;
    for (let c = a; c < a + n; c++) { if (used.has(c)) out.push({ ch: c, a: used.get(c), b: fx.id }); else used.set(c, fx.id); }
    if (a + n - 1 > 512) out.push({ ch: 513, a: fx.id, b: fx.id });
  }
  return out;
}

module.exports = { ROLES, PROFILES, EFFECTS, effectList, isMoverFx, channelsOf, profileOf, channelValues, frame, params, overlaps, isMover, isSmoke, hasRole, hex, wheelSlot, stageToPT, ptToStage, stepsPlan, trackAt };
