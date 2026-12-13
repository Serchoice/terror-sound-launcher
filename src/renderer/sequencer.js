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
  light: 'Luz Hue (efecto)',
  lightStop: 'Luces: parar efectos y restaurar',
  master: 'Volumen general a…',
  tab: 'Ir a la categoría…',
  pause: 'Pausa / continuar',
  next: 'Siguiente pista (lista)',
  black: 'Pantalla en negro',
  wait: 'Solo esperar',
};
// Acciones de un evento de la línea de tiempo del show.
export const SHOW_ACTIONS = {
  play: 'Lanzar botón',
  playFade: 'Lanzar con fade in',
  stop: 'Parar botón',
  fade: 'Fundir botón',
  light: 'Luz Hue (efecto)',
  lightStop: 'Luces: parar y restaurar',
  master: 'Volumen general a…',
  fadeAll: 'Fundir todo',
  stopAll: 'Parar todo',
  pause: 'Pausa / continuar',
  black: 'Pantalla en negro',
};
export const needsTarget = (a) => ['play', 'playFade', 'stop', 'fade', 'pause', 'next'].includes(a);

const rand = (a, b) => { a = Math.max(0, Number(a) || 0); b = Math.max(a, Number(b) || 0); return a + Math.random() * (b - a); };

export class Sequencer {
  constructor({ engine, findItem, playItem, stopItem, stopAll, onChange, light = async () => {}, lightStop = () => {}, extra = () => {} }) {
    Object.assign(this, { engine, findItem, playItem, stopItem, stopAll, onChange, light, lightStop, extra });
    this.stepIdx = new Map(); // secuencias «paso a paso»: siguiente paso de cada una
    this.runs = new Map(); // seqId -> run
    this.groupState = new Map(); // groupId -> { last, bag }
    this.children = new Map(); // secuencia -> secuencias que lanzó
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
    // Luces del grupo: se encienden con cada lanzamiento y se apagan con el grupo.
    for (const lid of group.lightIds || []) { const l = this.findItem(lid); if (l?.type === 'light') this.playItem(l, { ...opts, parent: opts.parent || group.id }); }
    for (let k of kids) {
      // Volumen propio de este sonido dentro del grupo (vacío = el del botón).
      const v = group.childVol?.[k.id];
      if (v != null && v !== '' && k.type === 'sound') k = { ...k, volume: Number(v) };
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

  // Para la secuencia y TODO lo que lanzó: sus sonidos (aunque la secuencia ya hubiera
  // terminado sus pasos), las secuencias que lanzó y sus luces, que vuelven a como estaban.
  stop(seqId, fadeSounds = false, fade = 2) {
    const run = this.runs.get(seqId);
    if (run) {
      run.cancelled = true;
      for (const t of run.timers) { clearTimeout(t); clearInterval(t); }
      if (run.resolveGo) run.resolveGo(false);
      this.runs.delete(seqId);
      if (run.master) this.engine.stopPlayer(run.master.id, fadeSounds ? fade : 0.05);
    }
    if (fadeSounds) this.engine.stopItem(seqId, fade);
    const kids = this.children.get(seqId); this.children.delete(seqId);
    for (const k of kids || []) if (k !== seqId) this.stop(k, fadeSounds, fade);
    this.lightStop(seqId, true);
    this.onChange();
  }
  // Secuencias o shows lanzados desde otra secuencia: se apagan con ella.
  adopt(parent, childId) { if (!parent || parent === childId) return; if (!this.children.has(parent)) this.children.set(parent, new Set()); this.children.get(parent).add(childId); }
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

  // Ejecuta la acción de un paso o de un evento. Devuelve los sonidos lanzados.
  async doAction(owner, st) {
    if (st.disabled) return [];
    // Probabilidad: el paso solo ocurre a veces (sustos impredecibles).
    if (st.chance != null && st.chance !== '' && Number(st.chance) < 100 && Math.random() * 100 >= Number(st.chance)) return [];
    let target = st.target ? this.findItem(st.target) : null;
    if (target && st.skipIfPlaying && ['play', 'playFade'].includes(st.action) && (this.engine.isPlaying(target.id) || this.isRunning(target.id))) return [];
    if (target && target.type === 'sound' && st.vol != null && st.vol !== '' && ['play', 'playFade'].includes(st.action)) target = { ...target, volume: Number(st.vol) };
    try {
      switch (st.action) {
        case 'play': return target ? await this.playItem(target, { parent: owner }) : [];
        case 'playFade': return target ? await this.playItem(target, { parent: owner, fadeIn: Number(st.fade) || 2 }) : [];
        case 'master': case 'tab': case 'black': case 'pause': case 'next': this.extra(owner, st); break;
        case 'stop': if (target) this.stopItem(target.id, 0); break;
        case 'fade': if (target) this.stopItem(target.id, Number(st.fade) || 2); break;
        case 'fadeAll': this.stopAll(Number(st.fade) || 2, owner); break;
        case 'stopAll': this.stopAll(0, owner); break;
        case 'light': await this.light(owner, st); break;
        case 'lightStop': this.lightStop(owner, true, true); break;
      }
    } catch (e) { console.warn('Acción', e); }
    return [];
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
      // Los pasos marcados «a la vez que el anterior» se ejecutan juntos (cada uno con su espera).
      const batch = [seq.steps[run.idx]];
      while (seq.steps[run.idx + batch.length]?.with) batch.push(seq.steps[run.idx + batch.length]);
      if (batch[0].waitGo) { const ok = await this.waitGo(run); if (!ok || run.cancelled) return; }
      const results = await Promise.all(batch.map(async (step) => {
        let launched = [];
        const times = Math.max(1, Number(step.times) || 1);
        for (let k = 0; k < times && !run.cancelled; k++) {
          await this.sleep(run, rand(step.delayMin, step.delayMax));
          if (run.cancelled) break;
          const got = [].concat(await this.doAction(seq.id, step) || []).filter(Boolean);
          if (times > 1 && step.waitEnd && got.length) await this.waitEnd(run, got);
          launched = launched.concat(got);
        }
        return { step, launched };
      }));
      if (run.cancelled) return;
      const toWait = results.filter(r => r.step.waitEnd).flatMap(r => r.launched);
      if (toWait.length) await this.waitEnd(run, toWait);
      run.idx += batch.length;
      this.onChange();
    }
    if (this.runs.get(seq.id) === run) { this.runs.delete(seq.id); this.onChange(); }
  }

  // ---------- Secuencia «paso a paso» (como una multiacción alterna del Stream Deck) ----------
  // Cada pulsación del botón ejecuta el siguiente paso (o grupo de pasos «a la vez») y avanza.
  async stepPress(seq) {
    const steps = seq.steps || []; if (!steps.length) return;
    let idx = this.stepIdx.get(seq.id) || 0; if (idx >= steps.length) idx = 0;
    const batch = [steps[idx]];
    while (steps[idx + batch.length]?.with) batch.push(steps[idx + batch.length]);
    this.stepIdx.set(seq.id, (idx + batch.length) % steps.length);
    this.onChange();
    const run = { timers: new Set(), cancelled: false };
    await Promise.all(batch.map(async (st) => { await this.sleep(run, rand(st.delayMin, st.delayMax)); return this.doAction(seq.id, st); }));
  }
  stepInfo(seq) { const n = seq.steps?.length || 0; return n ? `${(this.stepIdx.get(seq.id) || 0) + 1}/${n}` : ''; }
  resetSteps(id) { this.stepIdx.delete(id); this.onChange(); }

  // ---------- Línea de tiempo del show ----------
  // Los eventos se disparan en su segundo exacto. Si hay pista maestra, el reloj
  // del show se sincroniza con ella (el relámpago cae justo en el trueno).
  async startShow(show, { from = 0 } = {}) {
    if (this.runs.has(show.id)) this.stop(show.id, true, 0.05);
    const events = [...(show.events || [])].sort((a, b) => a.t - b.t);
    const run = { seq: show, show: true, idx: 0, loop: 0, timers: new Set(), cancelled: false, waitingGo: false, fired: new Set(), base: performance.now() - from * 1000, master: null, from };
    events.forEach((e, i) => { if (e.t < from - 0.001) run.fired.add(i); });
    this.runs.set(show.id, run);
    const master = show.master ? this.findItem(show.master) : null;
    if (master && master.type === 'sound') {
      const ps = await this.playItem({ ...master, start: (Number(master.start) || 0) + from, loop: false, autoFadeOut: false }, { parent: show.id });
      run.master = ps?.[0] || null;
    }
    run.clock = () => {
      if (run.master && this.engine.players.has(run.master.id) && !run.master.stopping) run.base = performance.now() - (from + run.master.position()) * 1000;
      return (performance.now() - run.base) / 1000;
    };
    const duration = Math.max(Number(show.duration) || 0, events.length ? events[events.length - 1].t + 0.5 : 0);
    run.duration = duration;
    this.onChange();
    const iv = setInterval(() => {
      if (run.cancelled) return clearInterval(iv);
      const t = run.clock();
      events.forEach((e, i) => { if (!run.fired.has(i) && e.t <= t) { run.fired.add(i); this.doAction(show.id, e); } });
      const masterOn = run.master && this.engine.players.has(run.master.id);
      if (t >= duration && !masterOn && run.fired.size >= events.length) {
        clearInterval(iv);
        if (this.runs.get(show.id) === run) { this.runs.delete(show.id); this.onChange(); }
        if (Number(show.repeat) === -1 && !run.cancelled) this.startShow(show);
      }
    }, 8);
    run.timers.add(iv);
    return run;
  }
  showTime(id) { const r = this.runs.get(id); return r?.show ? { t: r.clock(), duration: r.duration } : null; }
}
