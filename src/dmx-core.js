// DMX: modelos de aparatos, efectos y cálculo de canales (sin hardware, se puede probar).
// © Sergio Moral. Todos los derechos reservados.
'use strict';

// Papeles de un canal. El programa sabe qué valor poner en cada uno según el estado del aparato.
const ROLES = {
  dimmer: 'Intensidad general', red: 'Rojo', green: 'Verde', blue: 'Azul', white: 'Blanco', amber: 'Ámbar', uv: 'Ultravioleta',
  shutter: 'Obturador / estrobo', pan: 'Pan (giro)', panFine: 'Pan fino', tilt: 'Tilt (inclinación)', tiltFine: 'Tilt fino',
  ptSpeed: 'Velocidad de movimiento', colorWheel: 'Rueda de color', gobo: 'Gobo', smoke: 'Humo (cantidad)', fan: 'Ventilador (humo)',
  fxmode: 'Modo interno (0 = manual)', fxspeed: 'Velocidad del modo interno', other: 'Otro (fijo)',
};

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
      case 'shutter': return dim > 0 ? (c.open ?? 255) : (c.closed ?? 0);
      case 'pan': return p16(st.pan) >> 8;
      case 'panFine': return p16(st.pan) & 255;
      case 'tilt': return p16(st.tilt) >> 8;
      case 'tiltFine': return p16(st.tilt) & 255;
      case 'ptSpeed': return Math.round(clamp(st.ptSpeed ?? 0) * 255);
      case 'smoke': return Math.round(clamp(st.smoke ?? 0) * 255);
      case 'fan': return Math.round(clamp(st.fan ?? st.smoke ?? 0) * 255);
      default: return c.def ?? 0;
    }
  });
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
  strobe: { label: '✴ Estrobo', kind: 'loop', group: 'strobe', at: (t, i, n, p) => {
    const rate = Math.max(0.5, Math.min(25, p.rate || 10)); const ph = (t * rate) % 1;
    if (p.count > 0 && t * rate >= p.count) return null;
    return { dim: ph < 0.35 ? p.intensity : 0, rgb: p.rgb, w: p.w };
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
  position: { label: '🎯 Posición (cabezas móviles)', kind: 'state', group: 'move', at: (t, i, n, p) => ({ pan: PAN(p, i), tilt: TILT(p, i), ...(p.light ? { dim: p.intensity, rgb: p.rgb, w: p.w } : {}) }) },
  circle: { label: '⭕ Círculo (cabezas móviles)', kind: 'loop', group: 'move', at: (t, i, n, p) => {
    const a = t * 2 * Math.PI * 0.25 * (p.speed || 1) + i * Math.PI; const s = (p.size ?? 0.3) / 2;
    return { pan: clamp(PAN(p, i) + s * Math.cos(a)), tilt: clamp(TILT(p, i) + s * Math.sin(a)), ...(p.light ? { dim: p.intensity, rgb: p.rgb, w: p.w } : {}) };
  } },
  eight: { label: '∞ Ocho (cabezas móviles)', kind: 'loop', group: 'move', at: (t, i, n, p) => {
    const a = t * 2 * Math.PI * 0.2 * (p.speed || 1) + i * Math.PI; const s = (p.size ?? 0.3) / 2;
    return { pan: clamp(PAN(p, i) + s * Math.sin(a)), tilt: clamp(TILT(p, i) + s * Math.sin(2 * a) / 2), ...(p.light ? { dim: p.intensity, rgb: p.rgb, w: p.w } : {}) };
  } },
  sweep: { label: '↔ Barrido (cabezas móviles)', kind: 'loop', group: 'move', at: (t, i, n, p) => {
    const a = t * 2 * Math.PI * 0.15 * (p.speed || 1) + i * Math.PI / 2; const s = (p.size ?? 0.4) / 2;
    return { pan: clamp(PAN(p, i) + s * Math.sin(a)), tilt: TILT(p, i), ...(p.light ? { dim: p.intensity, rgb: p.rgb, w: p.w } : {}) };
  } },
  searchlight: { label: '🔦 Buscando (movimiento al azar)', kind: 'loop', group: 'move', at: (t, i, n, p) => {
    const s = (p.size ?? 0.5) / 2; const k = 0.13 * (p.speed || 1);
    return { pan: clamp(PAN(p, i) + s * Math.sin(t * k * 2 * Math.PI + i) * Math.cos(t * k * 1.3 + i * 2)), tilt: clamp(TILT(p, i) + s * 0.6 * Math.sin(t * k * 1.7 * 2 * Math.PI + i * 3)), ...(p.light ? { dim: p.intensity, rgb: p.rgb, w: p.w } : {}) };
  } },
  live: { hidden: true, label: 'Sigue al volumen', kind: 'loop', at: (t, i, n, p) => ({ dim: clamp(p.live ? p.live() : 0) * p.intensity, rgb: p.rgb, w: p.w }) },
};
const effectList = () => Object.entries(EFFECTS).filter(([, e]) => !e.hidden).map(([id, e]) => ({ id, label: e.label, kind: e.kind, group: e.group }));

// Parámetros normalizados de un efecto.
function params(o = {}) {
  const rgb = hex(o.color || '#ffffff');
  const white = /^#?ffffff$/i.test(o.color || '#ffffff');
  return { ...o, rgb, w: white ? 255 : 0, intensity: clamp((Number(o.intensity) || 100) / 100), speed: Number(o.speed) || 1, rate: Number(o.rate) || 10, count: Number(o.count) || 0,
    duration: Number(o.duration) || 0, pan: o.pan != null ? clamp(Number(o.pan)) : undefined, tilt: o.tilt != null ? clamp(Number(o.tilt)) : undefined,
    size: o.size != null ? clamp(Number(o.size)) : undefined, smoke: o.smoke != null ? clamp(Number(o.smoke)) : 1, seed: o.seed || Math.floor(Math.random() * 1e9) };
}

// Universo DMX (512 canales) a partir de los aparatos, su estado base y los efectos activos (el último manda).
// runs: [{ effect, fixtures: [id], p, t0, data }] ; now en segundos.
function frame(fixtures, custom, base, runs, now, cap = 1) {
  const uni = new Uint8Array(512); const ended = [];
  for (const fx of fixtures) {
    const prof = profileOf(fx, custom); if (!prof) continue;
    let st = { dim: 0, rgb: [0, 0, 0], w: 0, pan: 0.5, tilt: 0.5, smoke: 0, ...(base.get(fx.id) || {}) };
    for (const r of runs) {
      const k = r.fixtures.indexOf(fx.id); if (k < 0) continue;
      const def = EFFECTS[r.effect]; if (!def) continue;
      const part = def.at(now - r.t0, k, r.fixtures.length, r.p, r.data);
      if (part === null) { if (!ended.includes(r)) ended.push(r); continue; }
      st = { ...st, ...part };
    }
    if (cap < 1 && st.dim != null) st = { ...st, dim: st.dim * cap };
    const vals = channelValues(prof, st);
    const a = Math.max(1, Number(fx.addr) || 1) - 1;
    vals.forEach((v, i) => { if (a + i < 512) uni[a + i] = v; });
  }
  return { uni, ended };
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

module.exports = { ROLES, PROFILES, EFFECTS, effectList, channelsOf, profileOf, channelValues, frame, params, overlaps, isMover, isSmoke, hasRole, hex };
