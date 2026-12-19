// Philips Hue en la interfaz: efectos que lanzan los botones, secuencias y shows.
// © Sergio Moral. Todos los derechos reservados.
const hue = () => window.tsl.hue;

export class Lights {
  constructor({ onChange = () => {}, onLog = () => {} } = {}) {
    this.effects = []; this.kinds = {}; this.paired = false; this.list = []; this.groups = [];
    this.owners = new Map(); // dueño (botón / secuencia / show) -> Set(runId)
    this.onChange = onChange; this.onLog = onLog;
    this.customOf = () => null; // efectos propios del proyecto (los pone la interfaz)
    this.expand = (ids) => ids; // salas → sus luces (lo pone la interfaz)
  }
  async init() {
    this.effects = await hue().effects();
    this.kinds = Object.fromEntries(this.effects.map(e => [e.id, e.kind]));
    hue().onLog((m) => this.onLog(m));
    // Un efecto que acaba solo o que otro sustituye deja de contar como «encendido» en su botón.
    hue().onEnded?.((id) => { let ch = false; for (const [o, set] of this.owners) if (set.delete(id)) { ch = true; if (!set.size) this.owners.delete(o); } if (ch) this.onChange(); });
    await this.refresh();
  }
  async refresh() {
    const st = await hue().status(); this.paired = st.paired; this.ip = st.ip;
    if (this.paired) {
      const r = await hue().lights();
      if (!r.error) { this.list = r.lights; this.groups = r.groups; } else this.onLog('Hue: ' + r.error);
    } else { this.list = []; this.groups = []; }
    this.onChange();
  }
  label(effect) { if (/^(custom|lib):/.test(String(effect))) return '🎛 ' + (this.customOf(effect)?.name || 'Efecto propio'); return this.effects.find(e => e.id === effect)?.label || effect; }
  lightNames(ids) {
    if (!ids?.length || ids.includes('all')) return 'todas las luces';
    return ids.map(id => this.list.find(l => l.id === id)?.name || ('luz ' + id)).join(', ');
  }
  isRunning(owner) { return (this.owners.get(owner)?.size || 0) > 0; }

  // cfg: { effect, lights, color, speed }
  async start(owner, cfg) {
    if (!cfg?.effect) return null;
    if (!this.paired) { this.onLog('Philips Hue no está vinculado (botón 💡 Hue).'); return null; }
    const isCustom = /^(custom|lib):/.test(String(cfg.effect));
    const custom = isCustom ? this.customOf(cfg.effect) : null;
    if (isCustom && !custom) { this.onLog('Efecto propio no encontrado.'); return null; }
    const ids = this.expand(cfg.lights?.length ? cfg.lights : ['all']);
    if (!ids.length || ids[0] === 'none') return null; // sala sin luces
    const r = await hue().start({ effect: cfg.effect, lights: ids, color: cfg.color || null, speed: Number(cfg.speed) || 1,
      intensity: Number(cfg.intensity) || 100, restoreAfter: cfg.restoreAfter, restoreFade: cfg.restoreFade, duration: cfg.duration, strobe: cfg.strobe, storm: cfg.storm, custom: custom ? { steps: custom.steps, loop: !!custom.loop, repeat: custom.repeat } : undefined });
    if (r && r.error) { this.onLog('Hue: ' + r.error); return null; }
    if (r == null) return null;
    const kind = custom ? (custom.loop ? 'loop' : 'once') : this.kinds[cfg.effect];
    // Bucles, efectos de una vez y colores fijos quedan a nombre de su botón: al apagarlo se paran
    // y las luces vuelven a como estaban. Los de una vez se quitan solos al acabar (aviso hue-ended).
    if (kind === 'loop' || kind === 'once' || kind === 'state') {
      if (!this.owners.has(owner)) this.owners.set(owner, new Set());
      this.owners.get(owner).add(r);
      this.onChange();
    }
    return r;
  }
  stop(owner, restore = true) {
    const set = this.owners.get(owner); if (!set) return;
    for (const id of set) hue().stop(id, restore);
    this.owners.delete(owner); this.onChange();
  }
  set(id, st) { return hue().set(id, st); }
  stopAll(restore = true) { hue().stopAll(restore); this.owners.clear(); this.onChange(); }
}
