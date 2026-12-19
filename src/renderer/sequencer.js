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
  dmx: 'Luz DMX (efecto)',
  lightStop: 'Luces Hue y DMX: parar efectos y restaurar',
  master: 'Volumen general a…',
  roomVol: 'Volumen de una sala a…',
  roomStop: 'Parar una sala',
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
  dmx: 'Luz DMX (efecto)',
  lightStop: 'Luces Hue y DMX: parar y restaurar',
  master: 'Volumen general a…',
  roomVol: 'Volumen de una sala a…',
  roomStop: 'Parar una sala',
  fadeAll: 'Fundir todo',
  stopAll: 'Parar todo',
  pause: 'Pausa / continuar',
  black: 'Pantalla en negro',
};
export const needsTarget = (a) => ['play', 'playFade', 'stop', 'fade', 'pause', 'next'].includes(a);

// Tramos de las pistas maestras de un show: { item, start, dur, xfade } (los segundos de la línea de tiempo).
// Admite el formato antiguo (una sola «master»).
export function showMasters(show) {
  if (Array.isArray(show.masters) && show.masters.length) return show.masters.filter(m => m && m.id);
  return show.master ? [{ id: show.master, xfade: 0 }] : [];
}
export function trackDuration(item, engine) {
  const info = engine?.info?.get(item.file); const full = info?.duration || 0;
  const st = Number(item.start) || 0, en = Number(item.end) || 0;
  return Math.max(0, (en > st ? en : full) - st);
}
// Lo que dura cada sonido que lanza un evento del show (para la línea de tiempo y la duración del show).
export function eventSpans(events, findItem, engine) {
  return events.map(e => {
    if (!['play', 'playFade'].includes(e.action)) return null;
    const it = findItem(e.target); if (!it || it.type !== 'sound') return null;
    const sp = Number(it.speed) > 0 ? Number(it.speed) : 1;
    return { item: it, dur: trackDuration(it, engine) / sp, loop: !!it.loop };
  });
}
export function showSegments(show, findItem, engine) {
  const out = []; let t = 0;
  for (const [k, m] of showMasters(show).entries()) {
    const item = findItem(m.id); if (!item || item.type !== 'sound') continue;
    const dur = Number(m.dur) || trackDuration(item, engine) || 0;
    const xfade = k > 0 && out.length ? Math.max(0, Math.min(Number(m.xfade) || 0, dur / 2, out[out.length - 1].dur / 2)) : 0;
    const start = out.length ? t - xfade : 0;
    out.push({ item, start, dur, xfade }); t = start + dur;
  }
  return out;
}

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
    if (this.showGen?.has(seqId)) this.showGen.set(seqId, this.showGen.get(seqId) + 1);
    const run = this.runs.get(seqId);
    if (run) {
      run.cancelled = true;
      for (const t of run.timers) { clearTimeout(t); clearInterval(t); }
      if (run.resolveGo) run.resolveGo(false);
      this.runs.delete(seqId);
      for (const m of run.masters?.length ? run.masters : run.master ? [run.master] : []) if (this.engine.players.has(m.id)) this.engine.stopPlayer(m.id, fadeSounds ? fade : 0.05);
      if (run.show) this.onShowEnd(seqId, run);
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
        case 'play': case 'playFade': {
          if (!target) return [];
          const gen0 = this.showGen?.get(owner);
          const ps = [].concat(await this.playItem(target, { parent: owner, ...(st.action === 'playFade' && !(st.at > 0) ? { fadeIn: Number(st.fade) || 2 } : st.at > 0 ? { fadeIn: 0.05 } : {}) }) || []).filter(Boolean);
          // El show se paró (o se volvió a lanzar) mientras este sonido se abría: no se queda sonando suelto.
          if (gen0 != null && this.showGen.get(owner) !== gen0) { for (const p of ps) if (p?.id != null && this.engine.players.has(p.id)) this.engine.stopPlayer(p.id, 0.05); return []; }
          // Empezar a mitad (probar un show desde el cabezal): cada sonido salta a su punto.
          if (st.at > 0) for (const p of ps) if (p?.id != null && this.engine.players.has(p.id)) this.engine.seek(p.id, st.at * (p.rate || 1));
          return ps;
        }
        case 'master': case 'roomVol': case 'roomStop': case 'dmx': case 'tab': case 'black': case 'pause': case 'next': this.extra(owner, st); break;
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
  async startShow(show, { from = 0, fadeIn: loopIn = 0 } = {}) {
    if (this.runs.has(show.id)) this.stop(show.id, true, 0.05);
    // Cada arranque lleva su número: si mientras se leen las pistas llega otro «Probar» o un «Parar»,
    // este arranque se cancela (antes quedaban dos shows sonando y uno volvía a empezar).
    this.showGen ||= new Map(); const gen = (this.showGen.get(show.id) || 0) + 1; this.showGen.set(show.id, gen);
    // Duración fija opcional: lo que pase de ahí no suena y todo se funde al llegar.
    const maxDur = Number(show.maxDur) > 0 ? Number(show.maxDur) : 0;
    const endFade = Math.max(0, Number(show.endFade ?? 3) || 0);
    // Bucle con fundido: la vuelta empieza antes de acabar y se funde con el final.
    const loopFade = Number(show.repeat) === -1 ? Math.max(0, Number(show.loopFade) || 0) : 0;
    const events = [...(show.events || [])].filter(e => !maxDur || e.t < maxDur).sort((a, b) => a.t - b.t);
    // Antes de calcular tiempos, lee la duración de las pistas que aún no se conocen (si no, una pista
    // maestra sin leer duraba «0 s» y el show se saltaba la maestra o acababa enseguida).
    const need = [...showMasters(show).map(m => this.findItem(m.id)), ...events.filter(e => ['play', 'playFade'].includes(e.action)).map(e => this.findItem(e.target))]
      .filter(it => it?.type === 'sound' && it.file && !this.engine.info?.get(it.file));
    if (need.length && this.engine.probe) await Promise.all(need.map(it => this.engine.probe(it.file, it.output).catch(() => null)));
    if (this.showGen.get(show.id) !== gen) return null;
    if (this.runs.has(show.id)) this.stop(show.id, true, 0.05), this.showGen.set(show.id, gen);
    const spans = eventSpans(events, (id) => this.findItem(id), this.engine);
    const run = { seq: show, show: true, idx: 0, loop: 0, timers: new Set(), cancelled: false, waitingGo: false, fired: new Set(), base: performance.now() - from * 1000, master: null, masters: [], from, paused: false };
    events.forEach((e, i) => { if (e.t < from - 0.001) run.fired.add(i); });
    // Reloj del show. Con pista maestra va con ella (el relámpago cae justo en el trueno); mientras la pista
    // aún se está abriendo, el reloj no se mueve hacia atrás (antes la línea saltaba al principio).
    run.clock = () => {
      if (run.paused) return run.pausedAt;
      const m = run.master;
      if (m && this.engine.players.has(m.id) && !m.stopping && m.pausedAt == null && !m.loading?.()) run.base = performance.now() - (m.segStart + m.position()) * 1000;
      return (performance.now() - run.base) / 1000;
    };
    this.runs.set(show.id, run);
    // Probar desde el cabezal (o saltar): los sonidos lanzados antes de ese punto que seguirían sonando
    // arrancan ya, por el sitio que les toca (un ambiente lanzado en 0:05 suena si pruebas desde 0:20).
    if (from > 0) events.forEach((e, i) => {
      const sp = spans[i]; if (!sp || e.t >= from - 0.001 || (!sp.loop && e.t + sp.dur <= from + 0.05)) return;
      this.doAction(show.id, { ...e, action: 'play', at: sp.loop && sp.dur > 0 ? (from - e.t) % sp.dur : from - e.t });
    });
    // Pistas maestras en orden; cada una entra fundiéndose con la anterior (crossfade).
    const segs = showSegments(show, (id) => this.findItem(id), this.engine).filter(sg => !maxDur || sg.start < maxDur);
    run.segs = segs;
    // Limitador del show (techo en dB) mientras suena.
    if (show.limit !== '' && show.limit != null) { run.limit = Number(show.limit); this.onLimit?.(show.id, run.limit); }
    const startSeg = async (k, offset = 0) => {
      const sg = segs[k]; if (!sg || run.cancelled) return;
      sg.started = true;
      const fadeIn = offset > 0 ? 0.05 : (k > 0 ? sg.xfade : loopIn);
      const ps = await this.playItem({ ...sg.item, start: (Number(sg.item.start) || 0) + offset, loop: false, autoFadeOut: false }, { parent: show.id, fadeIn });
      if (run.cancelled) { for (const x of ps || []) if (x?.id != null && this.engine.players.has(x.id)) this.engine.stopPlayer(x.id, 0.05); return; }
      const p = ps?.[0] || null; sg.player = p; if (p) { run.masters.push(p); run.master = p; p.segStart = sg.start + offset; }
      // La anterior se funde mientras entra esta.
      if (k > 0 && sg.xfade > 0) { const prev = segs[k - 1]; if (prev.player && this.engine.players.has(prev.player.id)) this.engine.stopPlayer(prev.player.id, sg.xfade); }
    };
    for (let k = 0; k < segs.length; k++) { if (segs[k].start + segs[k].dur <= from) segs[k].started = true; }
    const first = segs.findIndex(sg => !sg.started);
    if (first >= 0 && segs[first].start <= from) await startSeg(first, from - segs[first].start);
    if (run.cancelled) return run;
    const lastSeg = segs[segs.length - 1];
    // El show dura hasta que acaba lo último: maestras, eventos y los sonidos que lanzan los eventos.
    const duration = Math.max(Number(show.duration) || 0, lastSeg ? lastSeg.start + lastSeg.dur : 0, events.length ? events[events.length - 1].t + 0.5 : 0,
      ...events.map((e, i) => spans[i] && !spans[i].loop ? e.t + spans[i].dur : 0));
    run.duration = maxDur || duration;
    this.onChange();
    const iv = setInterval(() => {
      if (run.cancelled) return clearInterval(iv);
      if (run.paused) return;
      const t = run.clock();
      segs.forEach((sg, k) => { if (!sg.started && t >= sg.start) startSeg(k, Math.max(0, t - sg.start - 0.02)); });
      events.forEach((e, i) => { if (!run.fired.has(i) && e.t <= t) { run.fired.add(i); this.doAction(show.id, e); } });
      if (loopFade && !run.looped && !run.cancelled && t >= run.duration - loopFade) {
        // Traspaso: lo que suena se funde y arranca la siguiente vuelta fundiéndose a la vez.
        run.looped = true; run.cancelled = true; clearInterval(iv);
        const left = Math.max(0.05, Math.min(loopFade, run.duration - t));
        for (const p of [...this.engine.players.values()]) if (p.parent === show.id && !p.stopping) this.engine.stopPlayer(p.id, left);
        if (this.runs.get(show.id) === run) this.runs.delete(show.id);
        this.startShow(show, { fadeIn: left });
        return;
      }
      if (maxDur && !run.ending && t >= maxDur - endFade) {
        run.ending = true; segs.forEach(sg => { sg.started = true; });
        for (const p of [...this.engine.players.values()]) if (p.parent === show.id && !p.stopping) this.engine.stopPlayer(p.id, Math.max(0.05, maxDur - t));
      }
      const masterOn = run.masters.some(p => this.engine.players.has(p.id));
      if (t >= run.duration && !masterOn && run.fired.size >= events.length && segs.every(sg => sg.started)) {
        clearInterval(iv);
        if (this.runs.get(show.id) === run) { this.runs.delete(show.id); this.onShowEnd(show.id, run); this.onChange(); }
        if (Number(show.repeat) === -1 && !run.cancelled) this.startShow(show);
      }
    }, 8);
    run.timers.add(iv);
    return run;
  }
  onShowEnd(id, run) { if (run.limit != null) this.onLimit?.(id, null); }
  // Pausa / continúa un show: congela su reloj y pausa todo lo que suena desde él.
  pauseShow(id, on = null) {
    const run = this.runs.get(id); if (!run?.show) return false;
    const want = on ?? !run.paused;
    if (want === run.paused) return run.paused;
    if (want) { run.pausedAt = run.clock(); run.paused = true; }
    for (const p of [...this.engine.players.values()]) if ((p.parent === id || p.item.id === id) && !p.stopping) this.engine.pause(p.id, want);
    if (!want) { run.base = performance.now() - run.pausedAt * 1000; run.paused = false; }
    this.onChange();
    return run.paused;
  }
  isPaused(id) { return !!this.runs.get(id)?.paused; }
  showTime(id) { const r = this.runs.get(id); return r?.show ? { t: r.clock(), duration: r.duration } : null; }
}
