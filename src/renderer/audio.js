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
    this.channels = Math.min(max, 8);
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
    this.master.connect(dest);
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.master.connect(this.analyser);
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  }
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

export class AudioEngine {
  constructor() {
    this.outputs = new Map(); // id -> Output
    this.raw = new Map();     // ruta -> ArrayBuffer (archivo)
    this.decoded = new Map(); // `${outId}|${ruta}` -> AudioBuffer
    this.info = new Map();    // ruta -> { channels, duration, sampleRate }
    this.players = new Map(); // playerId -> Player
    this.masterGain = 1;
    this.nextId = 1;
    this.onChange = () => {};
  }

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
      } else o.updateVolume();
    }
  }
  output(id) { return this.outputs.get(id) || this.outputs.values().next().value; }
  setMasterVolume(p) { this.masterGain = percentToGain(p); for (const o of this.outputs.values()) o.updateVolume(); }
  resumeAll() { for (const o of this.outputs.values()) if (o.ctx && o.ctx.state === 'suspended') o.ctx.resume().catch(() => {}); }

  async loadRaw(path) {
    if (!this.raw.has(path)) this.raw.set(path, await window.tsl.readFile(path));
    return this.raw.get(path);
  }
  async buffer(path, out) {
    const key = `${out.cfg.id}|${path}`;
    if (this.decoded.has(key)) return this.decoded.get(key);
    const raw = await this.loadRaw(path);
    const buf = await out.ctx.decodeAudioData(raw.slice(0));
    this.decoded.set(key, buf);
    this.info.set(path, { channels: buf.numberOfChannels, duration: buf.duration, sampleRate: buf.sampleRate });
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
    this.raw.delete(path); this.info.delete(path);
    for (const k of [...this.decoded.keys()]) if (k.endsWith('|' + path)) this.decoded.delete(k);
  }

  playersOf(itemId) { return [...this.players.values()].filter(p => p.item.id === itemId && !p.stopping); }
  isPlaying(itemId) { return this.playersOf(itemId).length > 0; }

  // Lanza un sonido. opts: { fadeIn: segundos }
  async play(item, opts = {}) {
    const out = this.output(item.output);
    if (!out || !out.ctx) throw new Error('No hay salida de audio configurada.');
    if (out.ctx.state === 'suspended') await out.ctx.resume();
    const buf = await this.buffer(item.file, out);
    const ctx = out.ctx;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const start = Math.max(0, Math.min(Number(item.start) || 0, buf.duration));
    const endRaw = Number(item.end) > 0 ? Math.min(Number(item.end), buf.duration) : buf.duration;
    const end = endRaw > start ? endRaw : buf.duration;
    src.playbackRate.value = Number(item.speed) > 0 ? Number(item.speed) : 1;
    if (item.loop) { src.loop = true; src.loopStart = start; src.loopEnd = end; }

    const gain = ctx.createGain();
    // La ganancia conserva todos los canales del archivo (5.1 -> 6 canales).
    gain.channelCountMode = 'max';
    const target = percentToGain(item.volume ?? 100);
    const fadeIn = Math.max(0, Number(opts.fadeIn ?? 0));
    const now = ctx.currentTime;
    if (fadeIn > 0) { gain.gain.setValueAtTime(0, now); gain.gain.linearRampToValueAtTime(target, now + fadeIn); }
    else gain.gain.setValueAtTime(target, now);
    src.connect(gain);

    let tail = gain;
    const route = Array.isArray(item.route) ? item.route.filter(i => i < out.channels) : [];
    if (route.length) {
      // Enruta el sonido (mezclado a mono) a los canales/altavoces elegidos.
      const mono = ctx.createGain(); mono.channelCount = 1; mono.channelCountMode = 'explicit'; mono.channelInterpretation = 'speakers';
      const merger = ctx.createChannelMerger(out.channels);
      gain.connect(mono);
      for (const ch of route) mono.connect(merger, 0, ch);
      tail = merger;
    } else if (buf.numberOfChannels === 2 && Number(item.pan)) {
      const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, Number(item.pan) / 100));
      gain.connect(p); tail = p;
    }
    tail.connect(out.master);

    const id = this.nextId++;
    const player = {
      id, item, out, src, gain, target, startCtx: now, offset: start, end, duration: end - start,
      rate: src.playbackRate.value, stopping: false,
      position() {
        const el = (ctx.currentTime - this.startCtx) * this.rate;
        if (item.loop) return this.duration > 0 ? (el % this.duration) : 0;
        return Math.min(el, this.duration);
      },
    };
    src.onended = () => {
      try { tail.disconnect(); gain.disconnect(); } catch {}
      this.players.delete(id); this.onChange();
    };
    if (item.loop) src.start(now, start); else src.start(now, start, end - start);
    // Fundido de salida automático al final (si el sonido lo tiene configurado).
    const fo = Number(item.fadeOut) || 0;
    if (!item.loop && fo > 0 && item.autoFadeOut && end - start > fo) {
      const t = now + (end - start) / player.rate - fo;
      gain.gain.setValueAtTime(target, t); gain.gain.linearRampToValueAtTime(0, t + fo);
    }
    this.players.set(id, player);
    this.onChange();
    return player;
  }

  stopPlayer(id, fade = 0) {
    const p = this.players.get(id); if (!p) return;
    const ctx = p.out.ctx; const now = ctx.currentTime;
    p.stopping = true;
    const g = p.gain.gain;
    g.cancelScheduledValues(now);
    if (fade > 0) {
      g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(0, now + fade);
      try { p.src.stop(now + fade + 0.02); } catch {}
    } else {
      g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(0, now + 0.015);
      try { p.src.stop(now + 0.02); } catch {}
    }
    this.onChange();
  }
  stopItem(itemId, fade = 0) { for (const p of this.playersOf(itemId)) this.stopPlayer(p.id, fade); }
  stopAll(fade = 0, except = null) {
    for (const p of [...this.players.values()]) if (!p.stopping && p.id !== except && !p.item.locked) this.stopPlayer(p.id, fade);
  }
  setPlayerVolume(id, percent) {
    const p = this.players.get(id); if (!p || p.stopping) return;
    p.target = percentToGain(percent);
    p.gain.gain.setTargetAtTime(p.target, p.out.ctx.currentTime, 0.03);
  }
}
