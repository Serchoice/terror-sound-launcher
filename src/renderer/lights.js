// Philips Hue en la interfaz: efectos que lanzan los botones, secuencias y shows.
// © Sergio Moral. Todos los derechos reservados.
const hue = () => window.tsl.hue;

export class Lights {
  constructor({ onChange = () => {}, onLog = () => {} } = {}) {
    this.effects = []; this.kinds = {}; this.paired = false; this.list = []; this.groups = [];
    this.owners = new Map(); // dueño (botón / secuencia / show) -> Set(runId)
    this.onChange = onChange; this.onLog = onLog;
    this.customOf = () => null; // efectos propios del proyecto (los pone la interfaz)
  }
  async init() {
    this.effects = await hue().effects();
    this.kinds = Object.fromEntries(this.effects.map(e => [e.id, e.kind]));
    hue().onLog((m) => this.onLog(m));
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
  label(effect) { if (String(effect).startsWith('custom:')) return '🎛 ' + (this.customOf(effect.slice(7))?.name || 'Efecto propio'); return this.effects.find(e => e.id === effect)?.label || effect; }
  lightNames(ids) {
    if (!ids?.length || ids.includes('all')) return 'todas las luces';
    return ids.map(id => this.list.find(l => l.id === id)?.name || ('luz ' + id)).join(', ');
  }
  isRunning(owner) { return (this.owners.get(owner)?.size || 0) > 0; }

  // cfg: { effect, lights, color, speed }
  async start(owner, cfg) {
    if (!cfg?.effect) return null;
    if (!this.paired) { this.onLog('Philips Hue no está vinculado (botón 💡 Hue).'); return null; }
    const custom = String(cfg.effect).startsWith('custom:') ? this.customOf(cfg.effect.slice(7)) : null;
    if (String(cfg.effect).startsWith('custom:') && !custom) { this.onLog('Efecto propio no encontrado.'); return null; }
    const r = await hue().start({ effect: cfg.effect, lights: cfg.lights?.length ? cfg.lights : ['all'], color: cfg.color || null, speed: Number(cfg.speed) || 1,
      intensity: Number(cfg.intensity) || 100, custom: custom ? { steps: custom.steps, loop: !!custom.loop, repeat: custom.repeat } : undefined });
    if (r && r.error) { this.onLog('Hue: ' + r.error); return null; }
    if (r == null) return null;
    const kind = custom ? (custom.loop ? 'loop' : 'once') : this.kinds[cfg.effect];
    if (kind === 'loop' || kind === 'once') {
      if (!this.owners.has(owner)) this.owners.set(owner, new Set());
      this.owners.get(owner).add(r);
      // Los efectos de una sola vez (relámpagos) se quitan solos de la lista.
      if (kind === 'once') setTimeout(() => { this.owners.get(owner)?.delete(r); this.onChange(); }, 2500);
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
