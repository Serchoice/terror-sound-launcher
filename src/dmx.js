// DMX directo (v0.17): envía el universo a una interfaz USB tipo «Open DMX» (FTDI: DSD TECH SH-RS09B,
// Enttec Open DMX…), a una «DMX USB Pro» o por red (Art-Net). Los efectos se calculan aquí, en el
// proceso principal, a ~40 cuadros por segundo: siguen al día aunque la ventana esté minimizada.
// © Sergio Moral. Todos los derechos reservados.
'use strict';
const dgram = require('dgram');
const core = require('./dmx-core');

let SerialPort = null;
function serial() { if (!SerialPort) { try { ({ SerialPort } = require('serialport')); } catch (e) { SerialPort = null; } } return SerialPort; }

class Dmx {
  constructor({ onLog = () => {}, onEnded = () => {}, onStatus = () => {} } = {}) {
    this.onLog = onLog; this.onEnded = onEnded; this.onStatus = onStatus;
    this.cfg = { driver: 'opendmx', port: 'auto', artnetIp: '255.255.255.255', artnetUniverse: 0 };
    this.fixtures = []; this.custom = {};
    this.base = new Map();       // aparato -> estado base (panel en directo, «luces normales» DMX)
    this.runs = new Map();       // runId -> { effect, fixtures, p, t0, data }
    this.nextRun = 1; this.cap = 1;
    this.port = null; this.sock = null; this.connected = false; this.portName = '';
    this.uni = new Uint8Array(512); this.sending = false; this.frames = 0; this.error = '';
    this.timer = setInterval(() => this.tick(), 25);
  }
  configure({ cfg, fixtures, custom } = {}) {
    if (cfg) {
      const changed = cfg.driver !== this.cfg.driver || cfg.port !== this.cfg.port || cfg.artnetIp !== this.cfg.artnetIp;
      this.cfg = { ...this.cfg, ...cfg };
      if (changed && this.connected) this.connect().catch(() => {});
    }
    if (fixtures) this.fixtures = fixtures.filter(f => f && f.id);
    if (custom) this.custom = custom || {};
    return this.status();
  }
  status() { return { connected: this.connected, port: this.portName, driver: this.cfg.driver, error: this.error, frames: this.frames, fps: this.connected ? this.fps || 0 : 0, running: [...this.runs.keys()], universe: Array.from(this.uni) }; }

  async listPorts() {
    const SP = serial(); if (!SP) return [];
    try {
      const l = await SP.list();
      return l.map(p => ({ path: p.path, name: p.friendlyName || p.manufacturer || p.path, vendorId: (p.vendorId || '').toLowerCase(), ftdi: /^0403$/i.test(p.vendorId || '') || /ftdi/i.test(p.manufacturer || '') }));
    } catch { return []; }
  }
  async connect() {
    await this.disconnect(true); this.error = '';
    try {
      if (this.cfg.driver === 'artnet') {
        this.sock = dgram.createSocket('udp4');
        await new Promise((res, rej) => { this.sock.once('error', rej); this.sock.bind(() => { try { this.sock.setBroadcast(true); } catch {} res(); }); });
        this.portName = 'Art-Net ' + (this.cfg.artnetIp || '255.255.255.255'); this.connected = true;
      } else {
        const SP = serial(); if (!SP) throw new Error('falta el módulo de puertos serie');
        let path = this.cfg.port;
        if (!path || path === 'auto') { const ports = await this.listPorts(); path = (ports.find(p => p.ftdi) || ports[0])?.path; }
        if (!path) throw new Error('No encuentro la interfaz DMX USB. Enchúfala (Windows instala su controlador solo la primera vez).');
        const pro = this.cfg.driver === 'pro';
        this.port = new SP({ path, baudRate: pro ? 57600 : 250000, dataBits: 8, stopBits: 2, parity: 'none', autoOpen: false });
        await new Promise((res, rej) => this.port.open(e => e ? rej(e) : res()));
        this.port.on('error', (e) => { this.error = e.message; this.onLog('DMX: ' + e.message); });
        this.port.on('close', () => { if (this.connected) { this.connected = false; this.error = 'La interfaz DMX se ha desconectado'; this.onStatus(this.status()); } });
        this.portName = path; this.connected = true;
      }
      this.onStatus(this.status());
      return this.status();
    } catch (e) { this.error = e.message; this.connected = false; this.onStatus(this.status()); return this.status(); }
  }
  async disconnect(quiet) {
    this.connected = false;
    const p = this.port; this.port = null;
    if (p) { try { await this.writeFrame(p, new Uint8Array(512)); } catch {} await new Promise(r => { try { p.close(() => r()); } catch { r(); } }); }
    if (this.sock) { try { this.sock.close(); } catch {} this.sock = null; }
    if (!quiet) this.onStatus(this.status());
  }
  // Open DMX: pausa (break) + marca + código 0 + 512 canales. DMX USB Pro: paquete con cabecera 0x7E…0xE7.
  async writeFrame(port, uni) {
    if (this.cfg.driver === 'pro') {
      const n = 513; const msg = Buffer.alloc(n + 5);
      msg[0] = 0x7e; msg[1] = 6; msg[2] = n & 255; msg[3] = n >> 8; msg[4] = 0; Buffer.from(uni).copy(msg, 5); msg[n + 4] = 0xe7;
      await new Promise((res, rej) => port.write(msg, e => e ? rej(e) : res()));
      return;
    }
    // Pausa (break) de al menos 0,12 ms. Antes se esperaba con un temporizador de 1 ms, que en Windows
    // puede tardar hasta 15 ms y bajaba mucho los cuadros por segundo (estrobos lentos y a saltos).
    await new Promise((res, rej) => port.set({ brk: true }, e => e ? rej(e) : res()));
    const t0 = process.hrtime.bigint(); while (process.hrtime.bigint() - t0 < 120000n) { /* espera activa muy corta */ }
    await new Promise((res, rej) => port.set({ brk: false }, e => e ? rej(e) : res()));
    const buf = Buffer.alloc(513); Buffer.from(uni).copy(buf, 1);
    await new Promise((res, rej) => port.write(buf, e => e ? rej(e) : res()));
    await new Promise((res) => port.drain(() => res()));
  }
  artnet(uni) {
    const b = Buffer.alloc(18 + 512); b.write('Art-Net\0', 0, 'latin1'); b.writeUInt16LE(0x5000, 8); b[10] = 0; b[11] = 14;
    b[12] = (this.seq = ((this.seq || 0) % 255) + 1); b[13] = 0; b.writeUInt16LE(Number(this.cfg.artnetUniverse) || 0, 14); b.writeUInt16BE(512, 16);
    Buffer.from(uni).copy(b, 18);
    this.sock.send(b, 6454, this.cfg.artnetIp || '255.255.255.255');
  }
  tick() {
    // Con la interfaz USB ocupada enviando el cuadro anterior no se calcula uno nuevo: así cada cuadro
    // calculado es un cuadro que sale de verdad y los efectos rápidos (estrobo) no se saltan destellos.
    if (this.port && this.connected && this.sending) return;
    const now = performance.now() / 1000;
    const sec = Math.floor(now); if (sec !== this._sec) { this.fps = this.frames - (this._f0 || 0); this._f0 = this.frames; this._sec = sec; }
    const runs = [...this.runs.values()];
    const { uni, ended, states } = core.frame(this.fixtures, this.custom, this.base, runs, now, this.cap);
    this.uni = uni; this.states = states;
    for (const r of ended) this.finish(r.id, r.restore !== false);
    if (!this.connected || this.sending) return;
    if (this.sock) { try { this.artnet(uni); this.frames++; } catch (e) { this.error = e.message; } return; }
    if (!this.port) return;
    this.sending = true;
    this.writeFrame(this.port, uni).then(() => { this.frames++; }).catch(e => { this.error = e.message; }).finally(() => { this.sending = false; });
  }
  // ---------- Efectos ----------
  resolve(ids) {
    if (!ids?.length || ids.includes('all')) return this.fixtures.map(f => f.id);
    return ids.map(String).filter(id => this.fixtures.some(f => f.id === id));
  }
  start(o = {}) {
    // Fundido de entrada del botón (toggle con fundido, fade in): desde como estaba el aparato.
    if (!(Number(o.fade) > 0) && Number(o.fadeIn) > 0) o = { ...o, fade: Number(o.fadeIn) };
    const def = core.EFFECTS[o.effect]; if (!def) return { error: 'Efecto DMX desconocido: ' + o.effect };
    const fixtures = this.resolve(o.fixtures); if (!fixtures.length) return null;
    const p = core.params(o); const id = this.nextRun++;
    const run = { id, effect: o.effect, fixtures, p, t0: performance.now() / 1000 - Math.max(0, Number(o.offset) || 0), kind: def.kind, restore: o.restoreAfter !== false };
    run.data = def.setup ? def.setup(p) : {};
    // Cómo estaba cada aparato justo ahora: desde ahí sale el fundido (p.fade).
    if (p.fade > 0 || def.needFrom) { const now = performance.now() / 1000; const cur = core.frame(this.fixtures, this.custom, this.base, [...this.runs.values()], now, 1).states; run.from = fixtures.map(f => cur.get(f) || null); run.data.from = run.from; }
    if (def.needFrom && !(p.fade > 0)) run.from = undefined; // solo para el efecto (no hace fundido de entrada)
    if (o.effect === 'live') p.live = () => run.live ?? 0;
    // Un efecto nuevo sustituye a los anteriores del mismo tipo de propiedad en esos aparatos
    // (salvo los «fijos», que se quedan debajo como en Hue).
    const moves = def.group === 'move'; const smoke = def.group === 'smoke'; const mv = core.isMoverFx(o.effect);
    for (const r of [...this.runs.values()]) {
      if (!r.fixtures.some(f => fixtures.includes(f))) continue;
      const rd = core.EFFECTS[r.effect];
      if (rd.group === 'smoke' || smoke) continue;
      // Un efecto de cabeza móvil manda en todo (luz y movimiento): sustituye a lo que hubiera en esas cabezas.
      if (mv || core.isMoverFx(r.effect)) { this.finish(r.id, false); continue; }
      if ((rd.group === 'move') !== moves) continue;
      if (rd.kind === 'state' && def.kind !== 'state') continue;
      this.finish(r.id, false);
    }
    this.runs.set(id, run);
    if (Number(o.duration) > 0 && def.kind !== 'once' && o.effect !== 'fadeIn' && !def.durFade) setTimeout(() => this.finish(id, true), Number(o.duration) * 1000);
    return id;
  }
  // El panel de cabezas móviles toma el control: se paran los efectos que usan esos aparatos.
  release(ids) { const set = new Set((ids || []).map(String)); for (const r of [...this.runs.values()]) if (r.fixtures.some(f => set.has(f))) this.finish(r.id, false); return true; }
  live(id, v) { const r = this.runs.get(Number(id)); if (r) r.live = Number(v) || 0; return !!r; }
  finish(id, _restore) { if (!this.runs.delete(Number(id))) return; this.onEnded(Number(id)); }
  stop(id, fade = 0) {
    const r = this.runs.get(Number(id)); if (!r) return;
    if (Number(fade) > 0) { if (!r.out) r.out = { t: performance.now() / 1000, dur: Number(fade) }; return; }
    this.finish(id, true);
  }
  stopAll() { for (const id of [...this.runs.keys()]) this.finish(id, true); }
  // Estado actual de cada aparato (para el panel de cabezas móviles y para grabar).
  current() { const o = {}; for (const [id, st] of this.states || []) o[id] = { pan: st.pan, tilt: st.tilt, dim: st.dim, rgb: st.rgb, w: st.w, gobo: st.gobo }; return o; }
  // Panel en directo: cambia el estado base de un aparato (lo que se ve sin efectos).
  set(fixtureId, st) {
    const cur = this.base.get(fixtureId) || {}; const nxt = { ...cur };
    if (st.dim != null) nxt.dim = Math.max(0, Math.min(1, Number(st.dim)));
    if (st.color) { const p = core.params({ color: st.color }); nxt.rgb = p.rgb; nxt.w = p.w; }
    if (st.gobo != null) nxt.gobo = Math.max(0, Math.round(Number(st.gobo)) || 0);
    for (const k of ['pan', 'tilt', 'smoke', 'ptSpeed', 'zoom']) if (st[k] != null) nxt[k] = Math.max(0, Math.min(1, Number(st[k])));
    if (st.raw) nxt.raw = { ...(cur.raw || {}), ...st.raw };
    if (st.reset) { this.base.delete(fixtureId); return true; }
    this.base.set(fixtureId, nxt); return true;
  }
  setBase(map) {
    this.base = new Map();
    for (const [id, b] of Object.entries(map || {})) { const st = { ...b }; if (b.color) { const p = core.params({ color: b.color }); st.rgb = p.rgb; st.w = p.w; delete st.color; } this.base.set(id, st); }
  }
  setCap(pct) { this.cap = Math.max(0, Math.min(1, (Number(pct) || 100) / 100)); return Math.round(this.cap * 100); }
  // Identificar: el aparato parpadea en blanco 3 s.
  identify(fixtureId) { return this.start({ effect: 'strobe', fixtures: [fixtureId], color: '#ffffff', rate: 4, count: 12, intensity: 100 }); }
}

module.exports = { Dmx, effectList: core.effectList, PROFILES: core.PROFILES, ROLES: core.ROLES };
