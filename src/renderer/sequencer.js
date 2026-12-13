// Motor de secuencias (cues con GO) y de grupos (simultáneo / aleatorio).
// © Sergio Moral. Todos los derechos reservados.
//
// Una secuencia es una lista de pasos. Cada paso puede esperar un tiempo
// aleatorio (mín.–máx.), esperar a que pulses GO y/o esperar a que termine
// el sonido que lanza. La secuencia puede repetirse (bucle infinito o N veces)
// y SIEMPRE se puede parar: pulsando su botón otra vez, con PARAR TODO o desde el móvil.

export const STEP_ACTIONS = {
  play: 'Lanzar',
  playFade: 'Lanzar con fade in',
  stop: 'Parar',
  fade: 'Fundir hasta parar',
  fadeAll: 'Fundir todo',
  stopAll: 'Parar todo',
  wait: 'Solo esperar',
};

const rand = (a, b) => { a = Math.max(0, Number(a) || 0); b = Math.max(a, Number(b) || 0); return a + Math.random() * (b - a); };

export class Sequencer {
  constructor({ engine, findItem, playItem, stopItem, stopAll, onChange }) {
    Object.assign(this, { engine, findItem, playItem, stopItem, stopAll, onChange });
    this.runs = new Map(); // seqId -> run
    this.groupState = new Map(); // groupId -> { last, bag }
  }
  isRunning(id) { return this.runs.has(id); }

  // ---------- Grupos ----------
  pickGroup(group) {
    const kids = (group.children || []).map(id => this.findItem(id)).filter(Boolean);
    if (!kids.length) return [];
    const mode = group.mode || 'all';
    if (mode === 'all') return kids;
    const st = this.groupState.get(group.id) || { last: -1, bag: [] };
    let idx;
    if (mode === 'sequential') idx = (st.last + 1) % kids.length;
    else if (mode === 'shuffle') {
      // Baraja: no repite hasta haber sonado todos.
      if (!st.bag.length) {
        st.bag = kids.map((_, i) => i);
        for (let i = st.bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [st.bag[i], st.bag[j]] = [st.bag[j], st.bag[i]]; }
        if (st.bag.length > 1 && st.bag[0] === st.last) st.bag.push(st.bag.shift());
      }
      idx = st.bag.shift();
    } else {
      idx = Math.floor(Math.random() * kids.length);
      if (kids.length > 1 && idx === st.last) idx = (idx + 1 + Math.floor(Math.random() * (kids.length - 1))) % kids.length; // nunca dos veces seguidas el mismo
    }
    st.last = idx; this.groupState.set(group.id, st);
    return [kids[idx]];
  }
  async playGroup(group, opts = {}) {
    const kids = this.pickGroup(group);
    const players = [];
    for (const k of kids) {
      const delay = rand(group.delayMin, group.delayMax);
      const go = () => this.playItem(k, { ...opts, parent: opts.parent || group.id, groupVolume: group.volume });
      if (delay > 0 && group.mode === 'all') setTimeout(go, delay * 1000); else players.push(await go());
    }
    return players;
  }

  // ---------- Secuencias ----------
  toggle(seq) { if (this.runs.has(seq.id)) this.stop(seq.id, true); else this.start(seq); }

  start(seq) {
    if (!seq.steps?.length) return;
    const run = { seq, idx: 0, loop: 0, timers: new Set(), waitingGo: false, cancelled: false, resolveGo: null };
    this.runs.set(seq.id, run);
    this.onChange();
    this.exec(run);
  }

  stop(seqId, fadeSounds = false, fade = 2) {
    const run = this.runs.get(seqId); if (!run) return;
    run.cancelled = true;
    for (const t of run.timers) clearTimeout(t);
    if (run.resolveGo) run.resolveGo(false);
    this.runs.delete(seqId);
    if (fadeSounds) this.engine.stopItem(seqId, fade);
    this.onChange();
  }
  stopAllRuns(fade = 0) {
    for (const [id, run] of [...this.runs]) if (!run.seq.locked) this.stop(id, false, fade);
  }

  sleep(run, s) {
    return new Promise(res => { if (s <= 0) return res(); const t = setTimeout(() => { run.timers.delete(t); res(); }, s * 1000); run.timers.add(t); });
  }
  waitEnd(run, players) {
    return new Promise(res => {
      const check = () => {
        if (run.cancelled) return res();
        if (!players.some(p => this.engine.players.has(p.id) && !p.stopping)) return res();
        const t = setTimeout(() => { run.timers.delete(t); check(); }, 100); run.timers.add(t);
      };
      check();
    });
  }
  waitGo(run) {
    run.waitingGo = true; this.onChange();
    return new Promise(res => { run.resolveGo = (ok) => { run.waitingGo = false; run.resolveGo = null; res(ok); }; });
  }

  // GO: avanza la secuencia que lleva más tiempo esperando.
  go() {
    for (const run of this.runs.values()) if (run.waitingGo) { run.resolveGo(true); this.onChange(); return true; }
    return false;
  }
  waiting() {
    return [...this.runs.values()].filter(r => r.waitingGo).map(r => {
      const st = r.seq.steps[r.idx]; const target = st?.target ? this.findItem(st.target) : null;
      return { id: r.seq.id, name: r.seq.name, next: `${STEP_ACTIONS[st?.action] || ''} ${target ? target.name : ''}`.trim() };
    });
  }

  async exec(run) {
    const { seq } = run;
    while (!run.cancelled) {
      if (run.idx >= seq.steps.length) {
        run.loop++;
        const reps = Number(seq.repeat) || 0; // 0 = una vez, -1 = infinito, N = repetir N veces más
        if (reps === -1 || run.loop <= reps) { run.idx = 0; continue; }
        break;
      }
      const step = seq.steps[run.idx];
      if (step.waitGo) { const ok = await this.waitGo(run); if (!ok || run.cancelled) return; }
      await this.sleep(run, rand(step.delayMin, step.delayMax));
      if (run.cancelled) return;
      const target = step.target ? this.findItem(step.target) : null;
      let launched = [];
      try {
        switch (step.action) {
          case 'play': if (target) launched = await this.playItem(target, { parent: seq.id }); break;
          case 'playFade': if (target) launched = await this.playItem(target, { parent: seq.id, fadeIn: Number(step.fade) || 2 }); break;
          case 'stop': if (target) this.stopItem(target.id, 0); break;
          case 'fade': if (target) this.stopItem(target.id, Number(step.fade) || 2); break;
          case 'fadeAll': this.stopAll(Number(step.fade) || 2, seq.id); break;
          case 'stopAll': this.stopAll(0, seq.id); break;
        }
      } catch (e) { console.warn('Paso de secuencia', e); }
      launched = [].concat(launched || []).filter(Boolean);
      if (step.waitEnd && launched.length) await this.waitEnd(run, launched);
      run.idx++;
      this.onChange();
    }
    if (this.runs.get(seq.id) === run) { this.runs.delete(seq.id); this.onChange(); }
  }
}
