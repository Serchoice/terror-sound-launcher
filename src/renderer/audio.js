// Motor de audio de Terror Sound Launcher
// © Sergio Moral. Todos los derechos reservados.
//
// Cada «salida lógica» es un AudioContext conectado a una tarjeta de sonido
// concreta (setSinkId). El destino se abre con TODOS los canales que ofrece
// el dispositivo, de modo que un WAV 5.1 suena canal a canal en sus altavoces:
//   WAV 5.1 (orden Microsoft)  FL FR C LFE BL BR  ->  altavoces 1..6
// Los sonidos mono/estéreo pueden además enviarse a uno o varios canales concretos.

export const CHANNEL_NAMES = {
  1: ['Mono'],
  2: ['Izq (L)', 'Der (R)'],
  4: ['Del. Izq', 'Del. Der', 'Tras. Izq', 'Tras. Der'],
  6: ['Del. Izq (FL)', 'Del. Der (FR)', 'Centro (C)', 'Subgrave (LFE)', 'Tras. Izq (SL)', 'Tras. Der (SR)'],
  8: ['Del. Izq (FL)', 'Del. Der (FR)', 'Centro (C)', 'Subgrave (LFE)', 'Tras. Izq (BL)', 'Tras. Der (BR)', 'Lat. Izq (SL)', 'Lat. Der (SR)'],
};
export const SHORT_CH = {
  1: ['M'], 2: ['L', 'R'], 4: ['FL', 'FR', 'BL', 'BR'],
  6: ['FL', 'FR', 'C', 'LFE', 'SL', 'SR'], 8: ['FL', 'FR', 'C', 'LFE', 'BL', 'BR', 'SL', 'SR'],
};
export function channelNames(n) { return CHANNEL_NAMES[n] || Array.from({ length: n }, (_, i) => `Canal ${i + 1}`); }
export function shortNames(n) { return SHORT_CH[n] || Array.from({ length: n }, (_, i) => `${i + 1}`); }
export function layoutName(n) {
  return { 1: 'Mono', 2: 'Estéreo', 4: 'Cuadrafónico', 6: '5.1', 8: '7.1' }[n] || `${n} canales`;
}

// Curva de volumen perceptual (0–100 % -> ganancia). 100 % = 0 dB, 50 % ≈ -12 dB.
export function percentToGain(p) {
  const v = Math.max(0, Math.min(150, Number(p) || 0)) / 100;
  return v === 0 ? 0 : Math.pow(v, 2);
}

// Ángulos de cada altavoz (grados; 0 = delante, + = derecha) para el panoramizador surround.
const SPEAKER_ANGLES = {
  2: [-30, 30],
  4: [-45, 45, -135, 135],
  6: [-30, 30, 0, null, -110, 110],
  8: [-30, 30, 0, null, -150, 150, -90, 90],
};
const norm = (a) => ((a % 360) + 540) % 360 - 180; // -180..180
// Ganancias de potencia constante entre los dos altavoces que rodean el ángulo.
export function gainsForAngle(angle, channels) {
  const ang = SPEAKER_ANGLES[channels] || SPEAKER_ANGLES[2];
  const g = new Array(channels).fill(0);
  const spk = ang.map((a, i) => ({ a, i })).filter(x => x.a !== null && x.i < channels).sort((x, y) => x.a - y.a);
  if (spk.length === 1) { g[spk[0].i] = 1; return g; }
  const a = norm(angle);
  for (let k = 0; k < spk.length; k++) {
    const A = spk[k], B = spk[(k + 1) % spk.length];
    const start = A.a, span = ((B.a - A.a) + 360) % 360 || 360;
    const off = ((a - start) + 360) % 360;
    if (off <= span) {
      const t = off / span;
      g[A.i] = Math.cos(t * Math.PI / 2); g[B.i] = Math.sin(t * Math.PI / 2);
      return g;
    }
  }
  return g;
}
// Trayectorias predefinidas del panoramizador: devuelven el ángulo en el instante t (s).
export const MOTIONS = {
  none: { label: 'Sin movimiento' },
  circleCW: { label: 'Rodear al público (horario)', at: (t, d) => (t / d) * 360 },
  circleCCW: { label: 'Rodear al público (antihorario)', at: (t, d) => -(t / d) * 360 },
  frontToBack: { label: 'De delante a detrás', at: (t, d) => Math.min(1, t / d) * 180 },
  backToFront: { label: 'De detrás a delante', at: (t, d) => 180 - Math.min(1, t / d) * 180 },
  leftToRightFront: { label: 'Izquierda → derecha (por delante)', at: (t, d) => -90 + Math.min(1, t / d) * 180 },
  leftToRightBack: { label: 'Izquierda → derecha (por detrás)', at: (t, d) => -90 - Math.min(1, t / d) * 180 },
  rightToLeftBack: { label: 'Derecha → izquierda (por detrás)', at: (t, d) => 90 + Math.min(1, t / d) * 180 },
  erratic: { label: 'Errático (algo se mueve alrededor)' },
};

class Output {
  constructor(cfg, engine) {
    this.cfg = cfg;
    this.engine = engine;
    this.ctx = null;
    this.master = null;
    this.channels = 2;
    this.error = null;
  }
  async open() {
    await this.close();
    this.error = null;
    const ctx = new AudioContext({ latencyHint: 'interactive' });
    this.ctx = ctx;
    if (this.cfg.deviceId && this.cfg.deviceId !== 'default' && ctx.setSinkId) {
      try { await ctx.setSinkId(this.cfg.deviceId); }
      catch (e) { this.error = 'No se encuentra el dispositivo; se usa el predeterminado.'; }
    }
    const dest = ctx.destination;
    const max = Math.max(1, dest.maxChannelCount || 2);
    this.channels = this.engine.forceStereo ? Math.min(max, 2) : Math.min(max, 8);
    try {
      dest.channelCount = this.channels;
    } catch { this.channels = 2; dest.channelCount = 2; }
    dest.channelCountMode = 'explicit';
    dest.channelInterpretation = 'discrete';
    this.master = ctx.createGain();
    this.master.channelCount = this.channels;
    this.master.channelCountMode = 'explicit';
    // «speakers»: 5.1 -> 5.1 queda idéntico; 5.1 -> estéreo se mezcla bien si
    // la tarjeta solo tiene 2 canales. Con 8 canales se usa mapeo directo.
    this.master.channelInterpretation = [1, 2, 4, 6].includes(this.channels) ? 'speakers' : 'discrete';
    this.master.gain.value = percentToGain(this.cfg.volume ?? 100) * this.engine.masterGain;
    // Ecualizador de la salida (graves, medios, agudos) — para corregir altavoces o la sala.
    this.eqNodes = [['lowshelf', 120], ['peaking', 1000], ['highshelf', 8000]].map(([t, f]) => { const n = ctx.createBiquadFilter(); n.type = t; n.frequency.value = f; n.channelCountMode = 'max'; n.channelInterpretation = 'discrete'; return n; });
    this.master.connect(this.eqNodes[0]); this.eqNodes[0].connect(this.eqNodes[1]); this.eqNodes[1].connect(this.eqNodes[2]); this.eqNodes[2].connect(dest);
    this.dest = dest; this.limitDb = null; this.setLimit(this.engine.limitDb);
    this.updateEq();
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.master.connect(this.analyser);
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }
  // Limitador (para que el show no pique ni distorsione): un compresor por canal con techo en limitDb.
  // El compresor de Chrome sube el volumen por su cuenta («makeup»); se compensa para respetar el techo.
  setLimit(db) {
    db = db == null || db === '' ? null : Math.min(0, Number(db));
    if (!this.ctx || db === this.limitDb) return;
    const last = this.eqNodes[2];
    try { last.disconnect(); } catch {}
    if (this.limitNodes) { for (const n of this.limitNodes) { try { n.disconnect(); } catch {} } this.limitNodes = null; }
    this.limitDb = db;
    if (db == null) { last.connect(this.dest); return; }
    const ctx = this.ctx, n = this.channels;
    const split = ctx.createChannelSplitter(n), merge = ctx.createChannelMerger(n);
    const ratio = 20, full = db + (0 - db) / ratio; const post = Math.pow(Math.pow(10, full / 20), 0.6);
    const nodes = [split, merge];
    last.connect(split);
    for (let c = 0; c < n; c++) {
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = db; comp.knee.value = 0; comp.ratio.value = ratio; comp.attack.value = 0.002; comp.release.value = 0.15;
      comp.channelCount = 1; comp.channelCountMode = 'explicit';
      const g = ctx.createGain(); g.gain.value = post;
      split.connect(comp, c); comp.connect(g); g.connect(merge, 0, c); nodes.push(comp, g);
    }
    merge.connect(this.dest); this.limitNodes = nodes;
  }
  updateEq() { if (!this.eqNodes) return; const eq = this.cfg.eq || [0, 0, 0]; this.eqNodes.forEach((n, i) => { n.gain.value = Math.max(-15, Math.min(15, Number(eq[i]) || 0)); }); }
  // Para grabar lo que sale por esta salida.
  recordStream() { const d = this.ctx.createMediaStreamDestination(); this.master.connect(d); return { stream: d.stream, done: () => { try { this.master.disconnect(d); } catch {} } }; }
  updateVolume() {
    if (this.master) this.master.gain.setTargetAtTime(percentToGain(this.cfg.volume ?? 100) * this.engine.masterGain, this.ctx.currentTime, 0.02);
  }
  level() {
    if (!this.analyser) return 0;
    const a = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(a);
    let peak = 0; for (const v of a) peak = Math.max(peak, Math.abs(v));
    return peak;
  }
  async close() {
    if (this.ctx) { try { await this.ctx.close(); } catch {} }
    this.ctx = null; this.master = null; this.analyser = null;
  }
  // Tono de prueba en un canal (para identificar cada altavoz).
  testChannel(idx, seconds = 1.2) {
    const ctx = this.ctx; if (!ctx) return;
    const merger = ctx.createChannelMerger(this.channels);
    merger.connect(this.master);
    // Ruido rosa suave: mejor que un pitido para localizar altavoces (y el subgrave).
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913;
      const env = Math.min(1, i / (ctx.sampleRate * 0.05), (len - i) / (ctx.sampleRate * 0.1));
      d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.12 * env;
    }
    const src = ctx.createBufferSource(); src.buffer = buf;
    const mono = ctx.createGain(); mono.channelCount = 1; mono.channelCountMode = 'explicit';
    src.connect(mono); mono.connect(merger, 0, idx);
    src.onended = () => { try { merger.disconnect(); } catch {} };
    src.start();
  }
}

// ---------- Archivos largos y formatos convertidos ----------
const STREAM_BYTES = 120 * 1024 * 1024; // > 120 MB: streaming desde el disco
const STREAM_SECONDS = 240;             // > 4 minutos: streaming
export const mediaUrl = (p) => 'tslmedia://f/?p=' + encodeURIComponent(p);
function mediaDuration(url) {
  return new Promise((res) => { const a = new Audio(); a.preload = 'metadata'; a.onloadedmetadata = () => res(a.duration || 0); a.onerror = () => res(0); a.src = url; });
}
// Lee canales y frecuencia de la cabecera WAV / FLAC sin cargar el archivo entero.
export function headerInfo(ab, size = 0) {
  const b = new DataView(ab); const tag = (o) => String.fromCharCode(b.getUint8(o), b.getUint8(o + 1), b.getUint8(o + 2), b.getUint8(o + 3));
  try {
    if (b.byteLength > 12 && tag(0) === 'RIFF' && tag(8) === 'WAVE') {
      let o = 12, ch = 0, sr = 0, bps = 0;
      while (o + 8 <= b.byteLength) {
        const id = tag(o), len = b.getUint32(o + 4, true);
        if (id === 'fmt ') { ch = b.getUint16(o + 10, true); sr = b.getUint32(o + 12, true); bps = b.getUint16(o + 22, true); }
        if (id === 'data') return { channels: ch, sampleRate: sr, duration: ch && sr && bps ? Math.min(len, size - o - 8) / (ch * sr * bps / 8) : 0 };
        o += 8 + len + (len & 1);
      }
      return { channels: ch, sampleRate: sr };
    }
    if (tag(0) === 'fLaC') {
      const sr = (b.getUint8(18) << 12) | (b.getUint8(19) << 4) | (b.getUint8(20) >> 4);
      const ch = ((b.getUint8(20) >> 1) & 7) + 1;
      const total = ((b.getUint8(21) & 0x0f) * 2 ** 32) + b.getUint32(22);
      return { channels: ch, sampleRate: sr, duration: sr ? total / sr : 0 };
    }
  } catch {}
  return {};
}
// Fuente en streaming con la misma forma que un AudioBufferSourceNode.
// Bucle con fundido (item.loopXfade): dos reproductores que se relevan; poco antes del final entra el
// principio mientras el final se apaga, así la vuelta no se nota.
function streamSource(ctx, url, item, start, end) {
  const xf = item.loop ? Math.max(0, Number(item.loopXfade) || 0) : 0;
  const mk = () => {
    const el = new Audio(); el.crossOrigin = 'anonymous'; el.preload = 'auto'; el.preservesPitch = false; el.src = url;
    const node = ctx.createMediaElementSource(el); node.channelCountMode = 'max';
    const g = ctx.createGain(); g.channelCountMode = 'max'; node.connect(g);
    return { el, node, g };
  };
  const out = ctx.createGain(); out.channelCountMode = 'max';
  const A = mk(); A.g.connect(out);
  const B = xf > 0 && end - start > 2 * xf + 0.5 ? mk() : null; if (B) { B.g.gain.value = 0; B.g.connect(out); }
  let cur = A, other = B, xfading = false;
  let stopT = null, ended = false;
  const finish = () => {
    if (ended) return; ended = true; clearInterval(watch);
    for (const x of [A, B]) if (x) { x.el.pause(); try { x.node.disconnect(); x.g.disconnect(); } catch {} x.el.removeAttribute('src'); x.el.load(); }
    src.onended?.();
  };
  const watch = setInterval(() => {
    const el = cur.el;
    if (B && !xfading && !el.paused && el.currentTime >= end - xf - 0.02) {
      xfading = true; const rate = el.playbackRate || 1; const secs = xf / rate; const t = ctx.currentTime;
      other.el.playbackRate = rate; other.el.currentTime = start; other.el.play().catch(() => {});
      cur.g.gain.cancelScheduledValues(t); cur.g.gain.setValueAtTime(1, t); cur.g.gain.linearRampToValueAtTime(0, t + secs);
      other.g.gain.cancelScheduledValues(t); other.g.gain.setValueAtTime(0, t); other.g.gain.linearRampToValueAtTime(1, t + secs);
      const old = cur; cur = other; other = old;
      setTimeout(() => { if (!ended) old.el.pause(); xfading = false; }, secs * 1000 + 60);
      return;
    }
    if (!B && el.currentTime >= end - 0.01) { if (item.loop) el.currentTime = start; else finish(); }
  }, 20);
  for (const x of [A, B]) if (x) x.el.onended = () => { if (x !== cur) return; if (item.loop) { x.el.currentTime = start; x.el.play().catch(() => {}); } else finish(); };
  const src = {
    get element() { return cur.el; }, onended: null, playbackRate: { value: 1 },
    connect: (n) => out.connect(n),
    start: (_when, offset) => {
      const el = cur.el; el.playbackRate = src.playbackRate.value;
      // Hasta que el archivo se abre, la posición es la pedida (no 0: así un show que prueba desde la mitad
      // no ve «0:00» un instante y salta al principio).
      src.pending = offset || 0;
      const go = () => { el.currentTime = offset || 0; src.pending = null; if (!src.held) el.play().catch(() => finish()); };
      if (el.readyState >= 1) go(); else el.addEventListener('loadedmetadata', go, { once: true });
    },
    stop: (when) => { clearTimeout(stopT); const ms = Math.max(0, (when - ctx.currentTime) * 1000); stopT = setTimeout(finish, ms); },
  };
  return src;
}
// Bucle con fundido en un sonido cargado en memoria: se prepara una copia en la que el final ya va
// fundido con el principio. Suena entera la primera vez y luego repite desde xf hasta el final (periodo
// = duración − xf), de modo que cada vuelta entra fundiéndose sin corte.
const xfCache = new WeakMap();
function loopXfadeBuffer(ctx, buf, start, end, xf) {
  const key = `${start}|${end}|${xf}`; let m = xfCache.get(buf); if (!m) { m = new Map(); xfCache.set(buf, m); }
  if (m.has(key)) return m.get(key);
  const sr = buf.sampleRate; const s0 = Math.floor(start * sr); const L = Math.max(1, Math.floor((end - start) * sr)); const X = Math.max(1, Math.floor(xf * sr)); const P = L - X;
  const out = ctx.createBuffer(buf.numberOfChannels, L, sr);
  for (let c = 0; c < buf.numberOfChannels; c++) {
    const a = buf.getChannelData(c), o = out.getChannelData(c);
    o.set(a.subarray(s0, s0 + L));
    // Últimos X: la cola se apaga y el principio entra (curvas de igual potencia).
    for (let i = 0; i < X; i++) { const k = i / X; const tail = a[s0 + P + i] || 0, head = a[s0 + i] || 0; o[P + i] = tail * Math.cos(k * Math.PI / 2) + head * Math.sin(k * Math.PI / 2); }
  }
  const r = { buffer: out, loopStart: X / sr, loopEnd: L / sr, period: P / sr };
  m.set(key, r); return r;
}

// ---------- Efectos de audio (v0.8) ----------
// it.fx: eq (5 bandas en dB), hp/lp (Hz), reverb, eco, distorsión, compresor, trémolo, chorus y tono.
export const FX_DEFAULT = { preset: '', eq: [0, 0, 0, 0, 0], hp: 0, lp: 0, reverb: 0, reverbSize: 2.5, echo: 0, echoTime: 0.35, echoFb: 40, dist: 0, comp: false, trem: 0, tremRate: 5, chorus: 0, pitch: 0 };
export const EQ_BANDS = [{ f: 80, type: 'lowshelf', label: 'Graves 80' }, { f: 250, type: 'peaking', label: '250' }, { f: 1000, type: 'peaking', label: '1k' }, { f: 4000, type: 'peaking', label: '4k' }, { f: 10000, type: 'highshelf', label: 'Agudos 10k' }];
export const FX_PRESETS = {
  ultratumba: { label: '💀 Voz de ultratumba', pitch: -5, reverb: 45, reverbSize: 3.5, lp: 5000, eq: [5, 2, 0, -2, -4] },
  demonio: { label: '👹 Demonio', pitch: -8, dist: 25, chorus: 40, eq: [6, 3, 0, 0, -3] },
  fantasma: { label: '👻 Fantasma', pitch: 3, chorus: 55, reverb: 50, reverbSize: 4, hp: 300 },
  radio: { label: '📻 Radio rota', hp: 500, lp: 3000, dist: 35, eq: [0, 0, 6, 2, 0] },
  telefono: { label: '☎️ Teléfono', hp: 400, lp: 3400, comp: true, eq: [0, 0, 4, 0, 0] },
  megafonia: { label: '📢 Megafonía de hospital', hp: 300, lp: 4500, dist: 12, echo: 22, echoTime: 0.12, echoFb: 25, reverb: 25 },
  pared: { label: '🧱 Detrás de la pared', lp: 800, eq: [3, 0, -3, -6, -8] },
  sotano: { label: '🕳 Sótano', reverb: 55, reverbSize: 2, lp: 6000, eq: [2, 0, 0, -1, -3] },
  catedral: { label: '⛪ Catedral', reverb: 70, reverbSize: 6 },
  cueva: { label: '🦇 Eco de cueva', echo: 45, echoTime: 0.45, echoFb: 50, reverb: 25 },
  latido: { label: '❤️ Trémolo de latido', trem: 60, tremRate: 1.2 },
  pesadilla: { label: '🌀 Pesadilla', pitch: -3, chorus: 60, trem: 30, tremRate: 3, reverb: 40 },
};
export const fxActive = (fx) => !!fx && (fx.eq?.some(v => Number(v)) || ['hp', 'lp', 'reverb', 'echo', 'dist', 'trem', 'chorus', 'pitch'].some(k => Number(fx[k])) || fx.comp);
const irCache = new Map();
function impulse(ctx, secs) {
  const k = ctx.sampleRate + '|' + secs; if (irCache.has(k) && irCache.get(k).ctx === ctx) return irCache.get(k).buf;
  const len = Math.floor(ctx.sampleRate * Math.max(0.3, secs)); const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = buf.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6); }
  irCache.set(k, { ctx, buf }); return buf;
}
function distCurve(amount) { const k = amount * 2; const n = 2048; const c = new Float32Array(n); for (let i = 0; i < n; i++) { const x = i * 2 / n - 1; c[i] = (1 + k) * x / (1 + k * Math.abs(x)); } return c; }
// Devuelve { input, output, stop } con la cadena de efectos (conserva los canales: un 5.1 sigue siendo 5.1).
export function buildFx(ctx, fx, channels = 2, wetOnly = false) {
  const nodes = []; const timers = [];
  const input = ctx.createGain(); input.channelCountMode = 'max';
  let cur = input;
  const chain = (n) => { cur.connect(n); cur = n; nodes.push(n); };
  if (Number(fx.hp) > 0) { const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = Number(fx.hp); chain(f); }
  if (Number(fx.lp) > 0) { const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Number(fx.lp); chain(f); }
  (fx.eq || []).forEach((g, i) => { if (!Number(g)) return; const b = EQ_BANDS[i]; const f = ctx.createBiquadFilter(); f.type = b.type; f.frequency.value = b.f; f.gain.value = Number(g); if (b.type === 'peaking') f.Q.value = 1; chain(f); });
  if (Number(fx.dist) > 0) { const w = ctx.createWaveShaper(); w.curve = distCurve(Number(fx.dist)); w.oversample = '4x'; chain(w); const g = ctx.createGain(); g.gain.value = 1 / (1 + Number(fx.dist) / 60); g.channelCountMode = 'max'; chain(g); }
  if (fx.comp && channels <= 2) { const c = ctx.createDynamicsCompressor(); c.threshold.value = -24; c.ratio.value = 6; c.attack.value = 0.005; c.release.value = 0.2; chain(c); const g = ctx.createGain(); g.gain.value = 1.6; chain(g); }
  if (Number(fx.trem) > 0) {
    const g = ctx.createGain(); g.channelCountMode = 'max'; const depth = Math.min(1, Number(fx.trem) / 100);
    g.gain.value = 1 - depth / 2; const osc = ctx.createOscillator(); osc.frequency.value = Number(fx.tremRate) || 5; const amt = ctx.createGain(); amt.gain.value = depth / 2;
    osc.connect(amt); amt.connect(g.gain); osc.start(); timers.push(() => { try { osc.stop(); } catch {} }); chain(g);
  }
  // wetOnly: solo la reverb/eco/chorus, sin la voz original (cuando la voz «seca» ya sale directa por la tarjeta).
  const output = ctx.createGain(); output.channelCountMode = 'max'; if (!wetOnly) cur.connect(output);
  const send = (wetPct, build) => { const wet = ctx.createGain(); wet.gain.value = Math.min(1, wetPct / 100); const n = build(); cur.connect(n.in); n.out.connect(wet); wet.connect(output); nodes.push(wet); };
  if (Number(fx.reverb) > 0) send(Number(fx.reverb), () => { const cv = ctx.createConvolver(); cv.buffer = impulse(ctx, Number(fx.reverbSize) || 2.5); return { in: cv, out: cv }; });
  if (Number(fx.echo) > 0) send(Number(fx.echo), () => { const d = ctx.createDelay(5); d.delayTime.value = Number(fx.echoTime) || 0.35; const fb = ctx.createGain(); fb.gain.value = Math.min(0.9, (Number(fx.echoFb) || 40) / 100); d.connect(fb); fb.connect(d); return { in: d, out: d }; });
  if (Number(fx.chorus) > 0) send(Number(fx.chorus), () => {
    const d = ctx.createDelay(0.1); d.delayTime.value = 0.025; const lfo = ctx.createOscillator(); lfo.frequency.value = 0.8; const a = ctx.createGain(); a.gain.value = 0.006;
    lfo.connect(a); a.connect(d.delayTime); lfo.start(); timers.push(() => { try { lfo.stop(); } catch {} }); return { in: d, out: d };
  });
  return { input, output, stop: () => { timers.forEach(f => f()); try { input.disconnect(); output.disconnect(); nodes.forEach(n => n.disconnect()); } catch {} } };
}
// Matriz de mezcla por salida: a qué altavoces va la izquierda y la derecha de un sonido mono o estéreo.
export const MATRIX_PRESETS = {
  '': 'Normal (izquierda y derecha delanteros)',
  monoAll: 'Surround mono: el sonido por todos los altavoces',
  rear: 'Solo traseros',
  frontRear: 'Delanteros y traseros a la vez',
  center: 'Solo central',
  custom: 'Personalizada…',
};
export function matrixFor(preset, n, custom) {
  const m = Array.from({ length: n }, () => [0, 0]);
  const lfe = n >= 6 ? 3 : -1; const rear = n >= 6 ? [4, 5] : n === 4 ? [2, 3] : [0, 1];
  if (preset === 'monoAll') for (let c = 0; c < n; c++) { if (c !== lfe) m[c] = [0.5, 0.5]; }
  else if (preset === 'rear') { m[rear[0]] = [1, 0]; m[rear[1]] = [0, 1]; }
  else if (preset === 'frontRear') { m[0] = [1, 0]; m[1] = [0, 1]; m[rear[0]] = [1, 0]; m[rear[1]] = [0, 1]; }
  else if (preset === 'center') { if (n >= 3) m[2] = [0.5, 0.5]; else { m[0] = [0.5, 0.5]; m[1] = [0.5, 0.5]; } }
  else if (preset === 'custom' && Array.isArray(custom)) for (let c = 0; c < n; c++) m[c] = [Number(custom[c]?.[0]) || 0, Number(custom[c]?.[1]) || 0];
  else { m[0] = [1, 0]; if (n > 1) m[1] = [0, 1]; }
  return m;
}

export class AudioEngine {
  constructor() {
    this.outputs = new Map(); // id -> Output
    this.raw = new Map();     // ruta -> ArrayBuffer (archivo)
    this.decoded = new Map(); // `${outId}|${ruta}` -> AudioBuffer
    this.info = new Map();    // ruta -> { channels, duration, sampleRate }
    this.players = new Map(); // playerId -> Player
    this.roomVol = new Map(); // sala -> ganancia (v0.16): cada sala tiene su bus en cada salida
    this.prepared = new Map(); // ruta original -> { path, duration, channels, stream } (AC-3/VOB convertidos, archivos largos)
    this.masterGain = 1;
    this.nextId = 1;
    this.crossfader = 50; // 0 = solo A, 100 = solo B
    this.limitDb = null; // techo del limitador (dB) o sin limitar
    this.onChange = () => {};
  }

  // Techo del limitador en dB (null = sin limitar) para todas las salidas.
  setLimit(db) { this.limitDb = db == null || db === '' ? null : Number(db); for (const o of this.outputs.values()) o.setLimit(this.limitDb); }
  async setOutputs(cfgs) {
    const keep = new Set(cfgs.map(c => c.id));
    for (const [id, o] of this.outputs) if (!keep.has(id)) { await o.close(); this.outputs.delete(id); }
    for (const cfg of cfgs) {
      let o = this.outputs.get(cfg.id);
      const needsOpen = !o || o.cfg.deviceId !== cfg.deviceId || !o.ctx;
      if (!o) { o = new Output(cfg, this); this.outputs.set(cfg.id, o); }
      o.cfg = cfg;
      if (needsOpen) {
        await o.open();
        for (const k of [...this.decoded.keys()]) if (k.startsWith(cfg.id + '|')) this.decoded.delete(k);
      } else { o.updateVolume(); o.updateEq(); }
    }
  }
  output(id) { return this.outputs.get(id) || this.outputs.values().next().value; }
  setMasterVolume(p) { this.masterGain = percentToGain(p); for (const o of this.outputs.values()) o.updateVolume(); }
  resumeAll() { for (const o of this.outputs.values()) if (o.ctx && o.ctx.state === 'suspended') o.ctx.resume().catch(() => {}); }

  // Prepara un archivo: convierte AC-3/VOB/DTS (en el proceso principal, con caché) y decide
  // si se carga entero en memoria (sonidos cortos: arranque instantáneo) o se reproduce
  // en streaming desde el disco (pistas largas, p. ej. 20 minutos de un home cinema).
  async prepare(path) {
    if (this.prepared.has(path)) return this.prepared.get(path);
    const job = (async () => {
      const r = await window.tsl.mediaPrepare(path);
      if (r.error) throw new Error(r.error);
      const size = await window.tsl.fileSize(r.path);
      const info = { path: r.path, converted: r.converted, duration: r.duration || 0, channels: r.channels || 0, size };
      if (!info.channels) Object.assign(info, headerInfo(await window.tsl.readHead(r.path, 65536), size));
      // MP3, OGG… de mucha duración: se mira la cabecera (al momento) para no descomprimir una hora entera en memoria.
      if (!info.duration && size <= STREAM_BYTES) info.duration = Number(await window.tsl.mediaDuration?.(r.path).catch(() => 0)) || 0;
      info.stream = size > STREAM_BYTES || info.duration > STREAM_SECONDS;
      if (info.stream && !info.duration) info.duration = await mediaDuration(mediaUrl(r.path));
      if (info.stream) this.info.set(path, { channels: info.channels || 2, duration: info.duration, sampleRate: info.sampleRate || 48000, stream: true, converted: r.converted });
      return info;
    })();
    this.prepared.set(path, job);
    try { return await job; } catch (e) { this.prepared.delete(path); throw e; }
  }
  async loadRaw(path) {
    if (!this.raw.has(path)) { const p = await this.prepare(path); this.raw.set(path, await window.tsl.readFile(p.path)); }
    return this.raw.get(path);
  }
  async buffer(path, out) {
    const key = `${out.cfg.id}|${path}`;
    if (this.decoded.has(key)) return this.decoded.get(key);
    const prep = await this.prepare(path);
    if (prep.stream) return null; // se reproduce en streaming
    const raw = await this.loadRaw(path);
    const buf = await out.ctx.decodeAudioData(raw.slice(0));
    this.decoded.set(key, buf);
    this.info.set(path, { channels: buf.numberOfChannels, duration: buf.duration, sampleRate: buf.sampleRate, converted: prep.converted });
    return buf;
  }
  async probe(path, outId) {
    const out = this.output(outId); if (!out || !out.ctx) return null;
    await this.buffer(path, out);
    return this.info.get(path);
  }
  async preload(items) {
    for (const it of items) {
      if (!it.file) continue;
      try { await this.probe(it.file, it.output); } catch { /* archivo ausente */ }
    }
  }
  forget(path) {
    this.raw.delete(path); this.info.delete(path); this.prepared.delete(path);
    for (const k of [...this.decoded.keys()]) if (k.endsWith('|' + path)) this.decoded.delete(k);
  }

  playersOf(itemId) { return [...this.players.values()].filter(p => (p.item.id === itemId || p.parent === itemId) && !p.stopping); }
  isPlaying(itemId) { return this.playersOf(itemId).length > 0; }

  // Lanza un sonido. opts: { fadeIn: segundos }
  previewOutput() { return [...this.outputs.values()].find(o => o.cfg.role === 'preview'); }

  async play(item, opts = {}) {
    const out = opts.outputId ? this.output(opts.outputId) : this.output(item.output);
    if (!out || !out.ctx) throw new Error('No hay salida de audio configurada.');
    if (out.ctx.state === 'suspended') await out.ctx.resume();
    const buf = await this.buffer(item.file, out);
    const ctx = out.ctx;
    const inf = this.info.get(item.file);
    const total = buf ? buf.duration : inf.duration;
    const fileChannels = buf ? buf.numberOfChannels : inf.channels;
    const start = Math.max(0, Math.min(Number(item.start) || 0, total));
    const endRaw = Number(item.end) > 0 ? Math.min(Number(item.end), total) : total;
    const end = endRaw > start ? endRaw : total;
    const src = buf ? ctx.createBufferSource() : streamSource(ctx, mediaUrl((await this.prepare(item.file)).path), item, start, end);
    // (el bucle con fundido usa su propia copia del sonido: se asigna más abajo)
    const lxf0 = item.loop && buf ? Math.max(0, Number(item.loopXfade) || 0) : 0;
    if (buf && !(lxf0 > 0 && end - start > 2 * lxf0 + 0.1)) src.buffer = buf;
    // Variación aleatoria (gritos y golpes que no suenan siempre igual).
    const vp = Math.max(0, Number(item.varyPitch) || 0) / 100;
    const vv = Math.max(0, Number(item.varyVol) || 0);
    const fx = item.fx && fxActive(item.fx) ? item.fx : null;
    const rate = (Number(item.speed) > 0 ? Number(item.speed) : 1) * (1 + (Math.random() * 2 - 1) * vp) * (fx && Number(fx.pitch) ? Math.pow(2, Number(fx.pitch) / 12) : 1);
    src.playbackRate.value = rate;
    const lxf = item.loop && buf ? Math.max(0, Number(item.loopXfade) || 0) : 0;
    const xfl = lxf > 0 && end - start > 2 * lxf + 0.1 ? loopXfadeBuffer(ctx, buf, start, end, lxf) : null;
    if (xfl) { src.buffer = xfl.buffer; src.loop = true; src.loopStart = xfl.loopStart; src.loopEnd = xfl.loopEnd; }
    else if (item.loop && buf) { src.loop = true; src.loopStart = start; src.loopEnd = end; }

    const gain = ctx.createGain();
    // La ganancia conserva todos los canales del archivo (5.1 -> 6 canales).
    gain.channelCountMode = 'max';
    const volPct = opts.volume != null ? Number(opts.volume) : (item.volume ?? 100);
    const target = percentToGain(volPct) * Math.pow(10, ((Math.random() * 2 - 1) * vv) / 20);
    const fadeIn = Math.max(0, Number(opts.fadeIn ?? 0));
    const now = ctx.currentTime;
    if (fadeIn > 0) { gain.gain.setValueAtTime(0, now); gain.gain.linearRampToValueAtTime(target, now + fadeIn); }
    else gain.gain.setValueAtTime(target, now);
    src.connect(gain);
    // Efectos y «mezcla» (ducking + crossfader A/B) después del volumen del botón.
    let pre = gain; let fxChain = null;
    if (fx) { fxChain = buildFx(ctx, fx, fileChannels); gain.connect(fxChain.input); pre = fxChain.output; }
    const mix = ctx.createGain(); mix.channelCountMode = 'max'; mix.gain.value = this.mixFactor(item, null); pre.connect(mix); pre = mix;

    let tail = pre;
    let motion = null;
    const route = Array.isArray(item.route) ? item.route.filter(i => i < out.channels) : [];
    const mkey = item.motion && MOTIONS[item.motion] && item.motion !== 'none' ? item.motion : null;
    if (mkey && out.channels >= 2) {
      // Panoramizador surround: el sonido (en mono) se mueve entre los altavoces.
      const mono = ctx.createGain(); mono.channelCount = 1; mono.channelCountMode = 'explicit'; mono.channelInterpretation = 'speakers';
      const merger = ctx.createChannelMerger(out.channels);
      const gains = [];
      for (let c = 0; c < out.channels; c++) { const g = ctx.createGain(); g.gain.value = 0; mono.connect(g); g.connect(merger, 0, c); gains.push(g); }
      pre.connect(mono); tail = merger;
      const dur = Math.max(0.5, Number(item.motionTime) || 6);
      let errTarget = Math.random() * 360 - 180, errFrom = errTarget, errT0 = 0;
      const angleAt = (t) => {
        if (mkey !== 'erratic') return MOTIONS[mkey].at(t, dur);
        if (t - errT0 >= dur / 2) { errFrom = errTarget; errTarget = errFrom + (Math.random() * 240 - 120); errT0 = t; }
        const k = Math.min(1, (t - errT0) / (dur / 2)); const e = k * k * (3 - 2 * k);
        return errFrom + (errTarget - errFrom) * e;
      };
      const apply = (first) => {
        const t = ctx.currentTime - now;
        const gs = gainsForAngle(angleAt(t), out.channels);
        gs.forEach((v, c) => first ? gains[c].gain.setValueAtTime(v, ctx.currentTime) : gains[c].gain.setTargetAtTime(v, ctx.currentTime, 0.04));
      };
      apply(true);
      motion = setInterval(() => apply(false), 40);
    } else if (route.length) {
      // Enruta el sonido (mezclado a mono) a los canales/altavoces elegidos.
      const mono = ctx.createGain(); mono.channelCount = 1; mono.channelCountMode = 'explicit'; mono.channelInterpretation = 'speakers';
      const merger = ctx.createChannelMerger(out.channels);
      pre.connect(mono);
      for (const ch of route) mono.connect(merger, 0, ch);
      tail = merger;
    } else if (fileChannels <= 2 && out.cfg.matrix && out.channels > 2) {
      // Matriz de mezcla de la salida (surround mono, traseros…).
      const st = ctx.createGain(); st.channelCount = 2; st.channelCountMode = 'explicit'; st.channelInterpretation = 'speakers';
      const split = ctx.createChannelSplitter(2); const merger = ctx.createChannelMerger(out.channels);
      pre.connect(st); st.connect(split);
      matrixFor(out.cfg.matrix, out.channels, out.cfg.matrixCustom).forEach(([l, r], c) => {
        if (l) { const g = ctx.createGain(); g.gain.value = l; split.connect(g, 0); g.connect(merger, 0, c); }
        if (r) { const g = ctx.createGain(); g.gain.value = r; split.connect(g, 1); g.connect(merger, 0, c); }
      });
      tail = merger;
    } else if (fileChannels === 2 && Number(item.pan)) {
      const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, Number(item.pan) / 100));
      pre.connect(p); tail = p;
    }
    tail.connect(this.busFor(out, opts.room));

    const id = this.nextId++;
    const player = {
      id, item, out, src, gain, target, startCtx: now, offset: start, end, duration: end - start,
      rate: src.playbackRate.value, stopping: false, parent: opts.parent || null, preview: !!opts.outputId, monitor: !!opts.monitor,
      position() {
        if (this.pausedAt != null) return this.pausedAt;
        if (this.src.element) return Math.max(0, (this.src.pending != null ? this.src.pending : this.src.element.currentTime) - start);
        const el = (ctx.currentTime - this.startCtx) * this.rate;
        if (this.xfl) return el < this.duration ? el : this.xfl.loopStart + ((el - this.xfl.loopStart) % this.xfl.period);
        if (item.loop) return this.duration > 0 ? (el % this.duration) : 0;
        return Math.min(el, this.duration);
      },
    };
    player.loading = () => src.pending != null;
    player.buf = buf; player.xfl = xfl; player.volPct = Number(volPct); player.mix = mix; player.fx = fxChain;
    // Para dibujar el fundido en la forma de onda: entrada (s) y salida automática al final.
    player.fadeIn = fadeIn; player.autoFade = (!item.loop && Number(item.fadeOut) > 0 && item.autoFadeOut) ? Number(item.fadeOut) : 0;
    src.onended = player.onEnd = () => {
      if (motion) clearInterval(motion);
      if (player.pausedAt != null && !player.stopping) return; // pausa: el sonido sigue «vivo»
      try { opts.onEnd?.(); } catch {}
      try { tail.disconnect(); gain.disconnect(); mix.disconnect(); } catch {}
      fxChain?.stop();
      if (this.soloId === id) {
        this.soloId = null;
        for (const q of this.players.values()) if (!q.stopping && q.id !== id) q.gain.gain.setTargetAtTime(q.target, q.out.ctx.currentTime, 0.05);
      }
      this.players.delete(id); this.updateMix(); this.onChange();
    };
    if (xfl) src.start(now, 0); else if (item.loop) src.start(now, start); else src.start(now, start, end - start);
    player.stream = !buf;
    // Fundido de salida automático al final (si el sonido lo tiene configurado).
    const fo = Number(item.fadeOut) || 0;
    if (!item.loop && fo > 0 && item.autoFadeOut && end - start > fo) {
      const t = now + (end - start) / player.rate - fo;
      gain.gain.setValueAtTime(target, t); gain.gain.linearRampToValueAtTime(0, t + fo);
    }
    this.players.set(id, player);
    this.updateMix();
    this.onChange();
    return player;
  }

  // Nivel actual del fundido de un sonido (0 = en silencio, 1 = a su volumen).
  // ---------- Salas (v0.16) ----------
  // Bus de una sala en una salida: todo lo que suena en esa sala pasa por él (volumen, silencio y medidor).
  busFor(out, roomId) {
    if (!roomId) return out.master;
    out.rooms ||= new Map(); let b = out.rooms.get(roomId);
    if (!b || b.context !== out.ctx) {
      b = out.ctx.createGain(); b.channelCount = out.channels; b.channelCountMode = 'explicit'; b.channelInterpretation = out.master.channelInterpretation;
      b.gain.value = this.roomVol.get(roomId) ?? 1; b.connect(out.master);
      b.an = out.ctx.createAnalyser(); b.an.fftSize = 512; b.anBuf = new Float32Array(512); b.connect(b.an);
      out.rooms.set(roomId, b);
    }
    return b;
  }
  // Pitido corto para comprobar los altavoces de una sala.
  testTone(outId, route = []) {
    const out = this.output(outId); if (!out?.ctx) return;
    const ctx = out.ctx; const t = ctx.currentTime; const n = out.channels;
    const osc = ctx.createOscillator(); osc.frequency.value = 660; const g = ctx.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.3, t + 0.03); g.gain.setValueAtTime(0.3, t + 0.5); g.gain.linearRampToValueAtTime(0, t + 0.6);
    const m = ctx.createChannelMerger(n); const chs = route.length ? route : [...Array(n).keys()].filter(c => !(n === 6 && c === 3));
    osc.connect(g); for (const c of chs) if (c < n) g.connect(m, 0, c);
    m.connect(out.master); osc.start(t); osc.stop(t + 0.65); osc.onended = () => { try { m.disconnect(); } catch {} };
  }
  setRoomVolume(roomId, percent, fade = 0.05) {
    const g = percent <= 0 ? 0 : percentToGain(percent); this.roomVol.set(roomId, g);
    for (const o of this.outputs.values()) { const b = o.rooms?.get(roomId); if (!b || !o.ctx) continue; const t = o.ctx.currentTime; b.gain.cancelScheduledValues(t); b.gain.setValueAtTime(b.gain.value, t); b.gain.linearRampToValueAtTime(g, t + Math.max(0.03, Number(fade) || 0)); }
  }
  roomLevel(roomId) {
    let mx = 0;
    for (const o of this.outputs.values()) { const b = o.rooms?.get(roomId); if (!b?.an) continue; b.an.getFloatTimeDomainData(b.anBuf); for (const v of b.anBuf) mx = Math.max(mx, Math.abs(v)); }
    return mx;
  }
  // Volumen real de un sonido (0–1, RMS) para las luces que siguen al audio. El analizador se crea al pedirlo.
  rmsOf(p) {
    if (!p?.gain) return 0;
    if (!p.an) { try { p.an = p.out.ctx.createAnalyser(); p.an.fftSize = 1024; p.anBuf = new Float32Array(p.an.fftSize); p.gain.connect(p.an); } catch { return 0; } }
    p.an.getFloatTimeDomainData(p.anBuf); let sum = 0; for (const v of p.anBuf) sum += v * v;
    return Math.sqrt(sum / p.anBuf.length);
  }
  levelOf(p) { const t = p.target || 1; return Math.max(0, Math.min(1, p.gain.gain.value / t)); }
  stopPlayer(id, fade = 0) {
    const p = this.players.get(id); if (!p) return;
    const ctx = p.out.ctx; const now = ctx.currentTime;
    p.stopping = true;
    if (p.pausedAt != null) { p.pausedAt = null; if (p.src.element) { try { p.src.stop(now); } catch {} } else p.onEnd(); this.updateMix(); this.onChange(); return; }
    const g = p.gain.gain;
    g.cancelScheduledValues(now);
    if (fade > 0) {
      p.fadeStop = { at: p.position(), secs: fade * (p.rate || 1), from: g.value / (p.target || 1) };
      g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(0, now + fade);
      try { p.src.stop(now + fade + 0.02); } catch {}
    } else {
      g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(0, now + 0.015);
      try { p.src.stop(now + 0.02); } catch {}
    }
    this.onChange(); this.onFade?.(p);
  }
  stopItem(itemId, fade = 0) { for (const p of this.playersOf(itemId)) this.stopPlayer(p.id, fade); }
  stopAll(fade = 0, except = null) {
    for (const p of [...this.players.values()]) if (!p.stopping && p.id !== except && !p.item.locked) this.stopPlayer(p.id, fade);
  }
  // «Solo»: deja sonar un reproductor y silencia momentáneamente los demás.
  solo(id) {
    this.soloId = this.soloId === id ? null : id;
    for (const p of this.players.values()) {
      if (p.stopping) continue;
      const v = this.soloId && p.id !== this.soloId ? 0 : p.target;
      p.gain.gain.cancelScheduledValues(p.out.ctx.currentTime);
      p.gain.gain.setTargetAtTime(v, p.out.ctx.currentTime, 0.05);
    }
    this.onChange();
  }
  // Llevar un sonido que suena a otro punto (cursor sobre la forma de onda de «Sonando»).
  seek(id, pos) {
    const p = this.players.get(id); if (!p || p.stopping) return;
    pos = Math.max(0, Math.min(Number(pos) || 0, Math.max(0, p.duration - 0.05)));
    if (p.pausedAt != null) { p.pausedAt = pos; if (p.src.element) p.src.element.currentTime = p.offset + pos; this.onChange(); return; }
    if (p.src.element) { p.src.element.currentTime = p.offset + pos; return; }
    this.restartAt(p, pos);
    this.onChange();
  }
  restartAt(p, pos) {
    const ctx = p.out.ctx; const now = ctx.currentTime;
    const old = p.src; old.onended = null; try { old.stop(); old.disconnect(); } catch {}
    const src = ctx.createBufferSource(); src.buffer = p.xfl ? p.xfl.buffer : p.buf; src.playbackRate.value = p.rate;
    if (p.xfl) { src.loop = true; src.loopStart = p.xfl.loopStart; src.loopEnd = p.xfl.loopEnd; }
    else if (p.item.loop) { src.loop = true; src.loopStart = p.offset; src.loopEnd = p.end; }
    src.connect(p.gain); src.onended = p.onEnd; p.src = src;
    // Quita el fundido automático programado para el final antiguo.
    p.gain.gain.cancelScheduledValues(now); p.gain.gain.setValueAtTime(this.soloId && this.soloId !== p.id ? 0 : p.target, now);
    if (p.xfl) src.start(now, pos); else if (p.item.loop) src.start(now, p.offset + pos); else src.start(now, p.offset + pos, p.end - p.offset - pos);
    p.startCtx = now - pos / p.rate;
  }
  // Pausa y continuar.
  pause(id, on = null) {
    const p = this.players.get(id); if (!p || p.stopping) return;
    const want = on ?? p.pausedAt == null;
    if (want && p.pausedAt == null) {
      const pos = p.position(); p.pausedAt = pos;
      if (p.src.element) { p.src.held = true; p.src.element.pause(); }
      else { const old = p.src; old.onended = null; try { old.stop(); old.disconnect(); } catch {} }
    } else if (!want && p.pausedAt != null) {
      const pos = p.pausedAt; p.pausedAt = null;
      if (p.src.element) { p.src.held = false; if (p.src.pending == null) p.src.element.play().catch(() => {}); }
      else this.restartAt(p, pos);
    }
    this.updateMix(); this.onChange();
  }
  isPaused(itemId) { const ps = [...this.players.values()].filter(p => p.item.id === itemId || p.parent === itemId); return ps.length > 0 && ps.every(p => p.pausedAt != null); }
  pauseItem(itemId, on = null) { const ps = this.playersOf(itemId); const want = on ?? !ps.every(p => p.pausedAt != null); for (const p of ps) this.pause(p.id, want); }
  // Ducking (un botón baja a los demás mientras suena) y crossfader A/B.
  mixFactor(item, self) {
    let k = 1;
    if (item.xf === 'A') k *= Math.cos((this.crossfader / 100) * Math.PI / 2);
    else if (item.xf === 'B') k *= Math.sin((this.crossfader / 100) * Math.PI / 2);
    for (const q of this.players.values()) {
      if (q === self || q.stopping || q.pausedAt != null || q.item.id === item.id || !(Number(q.item.duck) > 0) || q.preview) continue;
      k = Math.min(k, k * (1 - Math.min(95, Number(q.item.duck)) / 100));
    }
    return k;
  }
  updateMix() {
    for (const p of this.players.values()) { if (!p.mix || p.stopping) continue; const v = this.mixFactor(p.item, p); p.mix.gain.setTargetAtTime(v, p.out.ctx.currentTime, v < p.mix.gain.value ? 0.12 : 0.35); }
  }
  setCrossfader(v) { this.crossfader = Math.max(0, Math.min(100, Number(v) || 0)); this.updateMix(); }
  // Velocidad (y tono) en directo.
  setPlayerRate(id, rate) {
    const p = this.players.get(id); if (!p || p.stopping) return;
    rate = Math.max(0.25, Math.min(4, Number(rate) || 1));
    const pos = p.position();
    if (p.src.element) p.src.element.playbackRate = rate; else p.src.playbackRate.setTargetAtTime(rate, p.out.ctx.currentTime, 0.02);
    p.rate = rate; p.startCtx = p.out.ctx.currentTime - pos / rate;
  }
  // Forma de onda (picos 0–1) de un archivo, para la lista «Sonando».
  async peaks(file, n = 300) {
    this.peakCache ||= new Map();
    const k = file + '|' + n; if (this.peakCache.has(k)) return this.peakCache.get(k);
    let out = null;
    const buf = [...this.decoded.entries()].find(([key]) => key.endsWith('|' + file))?.[1];
    if (buf) {
      out = new Array(n).fill(0); const len = buf.length; const per = Math.max(1, Math.floor(len / n));
      for (let c = 0; c < buf.numberOfChannels; c++) {
        const d = buf.getChannelData(c);
        for (let i = 0; i < n; i++) { let mx = out[i]; const a = i * per, b = Math.min(len, a + per); for (let j = a; j < b; j += 16) { const v = Math.abs(d[j]); if (v > mx) mx = v; } out[i] = mx; }
      }
    } else if (window.tsl?.mediaPeaks) {
      const r = await window.tsl.mediaPeaks(this.prepared.get(file)?.path || file, n).catch(() => null);
      if (r?.peaks?.length) { out = r.peaks.slice(0, n); }
    }
    if (out) { const mx = Math.max(0.01, ...out); out = out.map(v => v / mx); this.peakCache.set(k, out); }
    return out;
  }
  setPlayerVolume(id, percent) {
    const p = this.players.get(id); if (!p || p.stopping) return;
    p.volPct = Number(percent); p.target = percentToGain(percent);
    if (!this.soloId || this.soloId === id) p.gain.gain.setTargetAtTime(p.target, p.out.ctx.currentTime, 0.03);
  }
}
