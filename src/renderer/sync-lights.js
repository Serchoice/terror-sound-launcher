// Luces que siguen al sonido (v0.16):
//  · «marks»: relámpagos (u otro efecto) en los golpes del sonido, detectados al editar el botón y
//    guardados como marcas; suenan siempre en el mismo sitio aunque pauses o saltes en la onda.
//  · «level»: en directo, el brillo sigue al volumen o salta un destello cuando hay un golpe.
// © Sergio Moral. Todos los derechos reservados.

// Golpes de un sonido a partir de su forma de onda (picos por tramo). sens: 0–100 (más = más golpes).
// Devuelve los segundos de cada golpe.
export function detectHits(peaks, duration, { sens = 50, gap = 0.35 } = {}) {
  const n = peaks?.length || 0; if (!n || !(duration > 0)) return [];
  const dt = duration / n; const mx = Math.max(1e-6, ...peaks);
  const env = peaks.map(v => Math.abs(v) / mx);
  const sv = Math.max(0, Math.min(100, Number(sens) || 0)) / 100;
  const k = 2.6 - sv * 1.4;         // cuánto más fuerte que lo anterior
  const floor = 0.6 - sv * 0.45;    // nivel mínimo (respecto al pico más alto)
  const back = Math.max(1, Math.round(0.8 / dt)); const look = Math.max(1, Math.round(0.08 / dt));
  const minGap = Math.max(0.05, Number(gap) || 0.35);
  const hits = []; let sum = 0; let lastT = -1e9;
  for (let i = 0; i < n; i++) {
    const avg = i ? sum / Math.min(i, back) : 0;
    if (env[i] >= floor && env[i] > avg * k + 0.02) {
      // El punto más alto de los próximos 80 ms.
      let j = i; for (let q = i + 1; q < Math.min(n, i + look); q++) if (env[q] > env[j]) j = q;
      const t = i * dt; // el relámpago empieza cuando arranca el golpe, no en su pico
      if (t - lastT >= minGap) { hits.push(Math.round(t * 100) / 100); lastT = t; }
      // Salta el golpe entero para no contarlo dos veces.
      for (; i < j; i++) { sum += env[i]; if (i >= back) sum -= env[i - back]; }
    }
    sum += env[i]; if (i >= back) sum -= env[i - back];
  }
  return hits;
}

// Qué marcas tocan entre dos posiciones (con adelanto para compensar el retraso de las luces).
export function marksBetween(times, from, to, lead = 0) {
  return (times || []).map((t, i) => ({ t, i })).filter(({ t }) => t - lead > from && t - lead <= to).map(x => x.i);
}

export class LightSync {
  constructor({ engine, lights, hue, dmx = null, allowed = () => true, resolve = (ids) => ids }) {
    this.engine = engine; this.lights = lights; this.hue = hue; this.dmx = dmx; this.allowed = allowed; this.resolve = resolve;
    this.st = new Map(); // id del reproductor -> estado
    this.timer = setInterval(() => this.tick(), 33);
  }
  cfgOf(p) { const c = p.item?.lightSync; return c && (c.mode === 'marks' || c.mode === 'level') ? c : null; }
  hasDmx(c) { return !!(this.dmx && c.dmxFixtures?.length); }
  hasHue(c) { return this.lights.paired && c.lights?.[0] !== 'none'; }
  flash(c, owner, item) {
    // DMX: los focos responden al instante (sin «dueño»: el relámpago acaba solo).
    if (this.hasDmx(c)) this.dmx.start(null, { effect: c.effect || 'flashShort', fixtures: c.dmxFixtures, color: c.color, intensity: c.intensity || 100, rate: 12, count: 3 }, item);
    // v0.22: las cabezas móviles no hacen el relámpago de los focos: saltan a otro sitio a oscuras y dan un fogonazo.
    if (this.hasDmx(c) && c.dmxMovers) this.dmx.start('sync:mv', { effect: 'mvHit', fixtures: c.dmxFixtures, intensity: c.intensity || 100 }, item);
    if (!this.hasHue(c)) return null;
    return this.lights.start(owner, { effect: c.effect || 'flashShort', lights: this.resolve(c.lights?.length ? c.lights : ['all'], item), color: c.color, intensity: c.intensity || 100, speed: 1, restoreAfter: true, restoreFade: 0.3 });
  }
  tick() {
    const seen = new Set();
    for (const p of this.engine.players.values()) {
      const c = this.cfgOf(p); if (!c || p.preview || p.monitor) continue;
      seen.add(p.id);
      let s = this.st.get(p.id);
      if (!s) { s = { last: p.position() - 0.001, env: 0, peak: 0.05, avg: 0, lastHit: -1e9, run: null }; this.st.set(p.id, s); }
      if ((!this.hasHue(c) && !this.hasDmx(c)) || !this.allowed()) continue;
      if (c.mode === 'marks') {
        // El adelanto es para Hue (lenta); si solo hay DMX no hace falta.
        const pos = p.position(); const lead = this.hasHue(c) ? (Number(c.lead) || 0) / 1000 : 0;
        // Pausa: no avanza. Bucle o salto atrás: vuelve a empezar. Salto adelante grande: no dispara lo saltado.
        if (pos < s.last - 0.05 || pos - s.last > 0.6) { s.last = pos - 0.001; }
        if (!p.stopping) for (const i of marksBetween(c.times, s.last, pos, lead)) this.flash(c, 'sync:' + p.id + ':' + i, p.item);
        s.last = pos;
      } else {
        const v = this.engine.rmsOf(p);
        // Envolvente: sube rápido y baja despacio; el tope se adapta al sonido.
        s.env = v > s.env ? v : s.env * 0.88 + v * 0.12;
        s.peak = Math.max(0.02, s.env > s.peak ? s.env : s.peak * 0.998);
        const x = Math.min(1, s.env / s.peak);
        if (c.style === 'hits') {
          const sv = (Number(c.sens) || 50) / 100; const k = 2.4 - sv * 1.2;
          const now = performance.now();
          if (v > s.avg * k + 0.01 && v / s.peak > 0.5 - sv * 0.35 && now - s.lastHit > (Number(c.gap) || 0.35) * 1000) { s.lastHit = now; this.flash(c, 'sync:' + p.id + ':h', p.item); }
          s.avg = s.avg * 0.95 + v * 0.05;
        } else {
          if (this.hasDmx(c) && !s.drun && !s.dstarting) {
            s.dstarting = true;
            this.dmx.start(null, { effect: 'live', fixtures: c.dmxFixtures, color: c.color || '#ffffff', intensity: c.intensity || 100 }, p.item)
              .then(r => { s.dstarting = false; if (typeof r === 'number') { if (this.st.get(p.id) === s) s.drun = r; else window.tsl.dmx.stop(r); } }).catch(() => { s.dstarting = false; });
          }
          if (this.hasHue(c) && !s.run && !s.starting) {
            const ids = this.lights.expand(this.resolve(c.lights?.length ? c.lights : ['all'], p.item));
            if (ids[0] !== 'none') {
              s.starting = true;
              this.hue.start({ effect: 'live', lights: ids, color: c.color || null, intensity: c.intensity || 100, restoreAfter: true, restoreFade: 0.5 })
                .then(r => { s.starting = false; if (typeof r === 'number') { if (this.st.get(p.id) === s) s.run = r; else this.hue.stop(r, true); } })
                .catch(() => { s.starting = false; });
            } else s.starting = true; // sala sin bombillas: no se vuelve a intentar
          }
          const lo = Math.max(0, Math.min(100, Number(c.min ?? 5))) / 100; const hi = Math.max(lo, Math.min(100, Number(c.max ?? 100))) / 100;
          const lv = p.stopping ? lo : lo + (hi - lo) * Math.pow(x, 1.5);
          if (s.run) this.hue.live(s.run, lv);
          if (s.drun) window.tsl.dmx.live(s.drun, lv);
        }
      }
    }
    for (const [id, s] of this.st) if (!seen.has(id)) { if (s.run) this.hue.stop(s.run, true); if (s.drun) window.tsl.dmx.stop(s.drun); this.st.delete(id); }
  }
}
