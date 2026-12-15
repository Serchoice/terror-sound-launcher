// Micrófono en directo (v0.15): la voz de una actriz (diadema o corbata) sale por la salida y los altavoces
// elegidos, mezclada con los sonidos, con un efecto base (un poco de reverb…) y cambios de voz al momento
// (monstruo, fantasma…) que se lanzan desde botones. Sin cancelación de eco ni supresión de ruido del
// navegador: añaden retardo y estropean la voz. La cadena va en el AudioContext de la salida elegida.
import { buildFx, fxActive } from './audio.js';

export class LiveMic {
  constructor(engine) {
    this.engine = engine; this.on = false; this.stream = null; this.out = null;
    this.cfg = null; this.chain = null; this.override = null; this.error = null; this.onChange = () => {};
  }
  get latencyMs() {
    const c = this.out?.ctx; if (!c) return null;
    const outL = (c.baseLatency || 0) + (c.outputLatency || 0);
    const inL = this.stream?.getAudioTracks()[0]?.getSettings?.().latency || 0.01;
    const pitch = this.chain?.pitch ? 0.02 : 0;
    return Math.round((outL + inL + pitch) * 1000);
  }
  async start(cfg) {
    await this.stop(true);
    this.cfg = { ...cfg }; this.error = null;
    const out = this.engine.output(cfg.output); if (!out?.ctx) { this.error = 'La salida elegida no está abierta'; this.onChange(); return false; }
    this.out = out; const ctx = out.ctx;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: { deviceId: cfg.deviceId && cfg.deviceId !== 'default' ? { exact: cfg.deviceId } : undefined, echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1, latency: 0 } });
    } catch (e) { this.error = 'No se pudo abrir el micrófono: ' + e.message; this.onChange(); return false; }
    try { if (!ctx.__tslPitch) { await ctx.audioWorklet.addModule('pitch-worklet.js'); ctx.__tslPitch = true; } } catch { ctx.__tslPitch = false; }
    this.src = ctx.createMediaStreamSource(this.stream);
    this.inGain = ctx.createGain(); this.inGain.channelCount = 1; this.inGain.channelCountMode = 'explicit';
    this.src.connect(this.inGain);
    this.analyser = ctx.createAnalyser(); this.analyser.fftSize = 512; this.inGain.connect(this.analyser);
    this.outGain = ctx.createGain(); this.outGain.gain.value = this.volGain(cfg.volume);
    this.router = this.makeRouter(ctx, out, cfg.route);
    this.outGain.connect(this.router.input); this.router.output.connect(out.master);
    this.applyFx(this.currentFx(), 0);
    this.on = true; this.onChange(); return true;
  }
  volGain(v) { const p = Math.max(0, Math.min(200, Number(v ?? 100))) / 100; return p * p; }
  setVolume(v) { if (this.cfg) this.cfg.volume = v; if (this.outGain) this.outGain.gain.setTargetAtTime(this.volGain(v), this.out.ctx.currentTime, 0.03); }
  // Altavoces: mono a los canales elegidos (todos si no se elige ninguno → como un sonido mono normal).
  makeRouter(ctx, out, route) {
    const n = out.channels; const r = (Array.isArray(route) ? route : []).filter(c => c < n);
    const input = ctx.createGain(); input.channelCount = 1; input.channelCountMode = 'explicit'; input.channelInterpretation = 'speakers';
    if (!r.length && n <= 2) return { input, output: input };
    if (!r.length) r.push(0, 1); // en 5.1, por defecto los delanteros izquierdo y derecho
    const merger = ctx.createChannelMerger(n); for (const c of r) input.connect(merger, 0, c);
    return { input, output: merger };
  }
  setRoute(route) {
    if (!this.on) return; this.cfg.route = route;
    try { this.outGain.disconnect(); this.router.output.disconnect(); } catch {}
    this.router = this.makeRouter(this.out.ctx, this.out, route); this.outGain.connect(this.router.input); this.router.output.connect(this.out.master);
  }
  currentFx() { return this.override?.fx || this.cfg?.fx || null; }
  // Cambia el efecto con un fundido corto (sin cortes ni chasquidos).
  applyFx(fx, fadeMs = 80) {
    const ctx = this.out?.ctx; if (!ctx) return;
    const old = this.chain; const t = ctx.currentTime; const fade = Math.max(0.005, fadeMs / 1000);
    const g = ctx.createGain(); g.gain.value = old ? 0 : 1;
    let head = this.inGain; let pitch = null; let fxc = null;
    const st = Number(fx?.pitch) || 0;
    if (st && ctx.__tslPitch) { pitch = new AudioWorkletNode(ctx, 'tsl-pitch', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] }); pitch.parameters.get('ratio').value = Math.pow(2, st / 12); head.connect(pitch); head = pitch; }
    // Voz directa por la tarjeta (sin retardo): la app solo añade la reverb/eco del efecto base, no la voz.
    const wetOnly = !!this.cfg?.direct && !this.override;
    if (fx && fxActive({ ...fx, pitch: 0 })) { fxc = buildFx(ctx, { ...fx, pitch: 0 }, 1, wetOnly); head.connect(fxc.input); head = fxc.output; }
    else { const pass = ctx.createGain(); if (!wetOnly) head.connect(pass); head = pass; }
    head.connect(g); g.connect(this.outGain);
    if (old) { g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(1, t + fade); old.g.gain.setValueAtTime(old.g.gain.value, t); old.g.gain.linearRampToValueAtTime(0, t + fade); setTimeout(() => this.dropChain(old), fadeMs + 120); }
    this.chain = { g, pitch, fxc, head };
  }
  dropChain(c) { try { c.fxc?.stop(); c.pitch?.disconnect(); c.head?.disconnect(); c.g.disconnect(); } catch {} }
  setDirect(on) { if (this.cfg) this.cfg.direct = !!on; if (this.on) this.applyFx(this.currentFx()); }
  setBaseFx(fx) { if (this.cfg) this.cfg.fx = fx; if (this.on && !this.override) this.applyFx(fx); }
  // Cambio de voz de un botón (override): se pone encima del efecto base y se quita al soltar/volver a pulsar.
  setOverride(id, fx, label) { this.override = id ? { id, fx, label } : null; if (this.on) this.applyFx(this.currentFx()); this.onChange(); }
  level() { if (!this.analyser) return 0; const a = new Float32Array(this.analyser.fftSize); this.analyser.getFloatTimeDomainData(a); let m = 0; for (const v of a) m = Math.max(m, Math.abs(v)); return m; }
  async stop(quiet = false) {
    if (this.chain) { this.dropChain(this.chain); this.chain = null; }
    try { this.src?.disconnect(); this.inGain?.disconnect(); this.outGain?.disconnect(); this.router?.output.disconnect(); this.analyser?.disconnect(); } catch {}
    this.stream?.getTracks().forEach(t => t.stop()); this.stream = null; this.on = false;
    if (!quiet) this.onChange();
  }
}
