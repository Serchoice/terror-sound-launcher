// DMX en la interfaz (v0.17): interfaz USB, aparatos, panel en directo, botones de luz DMX y
// efectos de secuencias, shows y luces que siguen al sonido.
// © Sergio Moral. Todos los derechos reservados.
const T = () => window.tsl.dmx;
const GROUPS = { custom: '🎛 Mis efectos (Hue y DMX)', mvBase: '🎯 Cabeza: aparecer y quedarse', mvMove: '💃 Cabeza: moverse', mvTerror: '😱 Cabeza: terror', mvUtil: '🔧 Cabeza: utilidades', base: '🎨 Básicos', terror: '🩸 Terror', strobe: '✴ Estrobos', ambient: '🌿 Ambiente', party: '🪩 Fiesta', smoke: '🌫 Humo', move: '🎯 Cabezas móviles: posiciones y grabaciones' };
const isMvGroup = (g) => /^mv/.test(g || '');

// ---------- Importar aparatos de QLC+ (.qxf) ----------
const PRESET_ROLE = {
  IntensityMasterDimmer: 'dimmer', IntensityDimmer: 'dimmer', IntensityRed: 'red', IntensityGreen: 'green', IntensityBlue: 'blue', IntensityWhite: 'white',
  IntensityAmber: 'amber', IntensityUV: 'uv', PositionPan: 'pan', PositionPanFine: 'panFine', PositionTilt: 'tilt', PositionTiltFine: 'tiltFine',
  SpeedPanTiltSlowFast: 'ptSpeed', SpeedPanTiltFastSlow: 'ptSpeed', ShutterStrobeSlowFast: 'shutter', ShutterStrobeFastSlow: 'shutter', ColorWheel: 'colorWheel', ColorMacro: 'colorWheel', GoboWheel: 'gobo',
};
export function parseQxf(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('El archivo no es un aparato de QLC+ válido');
  const q = (el, sel) => el.getElementsByTagName(sel)[0];
  const maker = q(doc, 'Manufacturer')?.textContent?.trim() || ''; const model = q(doc, 'Model')?.textContent?.trim() || 'Aparato';
  const chans = new Map();
  for (const ch of doc.getElementsByTagName('Channel')) {
    if (!ch.getAttribute('Name') || ch.parentNode.nodeName !== 'FixtureDefinition') continue;
    const name = ch.getAttribute('Name'); const preset = ch.getAttribute('Preset') || '';
    const grp = q(ch, 'Group'); const g = grp?.textContent?.trim() || ''; const fine = grp?.getAttribute('Byte') === '1';
    const colour = q(ch, 'Colour')?.textContent?.trim() || '';
    let role = PRESET_ROLE[preset];
    if (!role) {
      if (/fog|smoke|haze|humo|niebla/i.test(name)) role = /fan|ventil/i.test(name) ? 'fan' : 'smoke';
      else if (g === 'Pan') role = fine ? 'panFine' : 'pan';
      else if (g === 'Tilt') role = fine ? 'tiltFine' : 'tilt';
      else if (g === 'Intensity') role = { Red: 'red', Green: 'green', Blue: 'blue', White: 'white', Amber: 'amber', UV: 'uv' }[colour] || (/red|rojo/i.test(name) ? 'red' : /green|verde/i.test(name) ? 'green' : /blue|azul/i.test(name) ? 'blue' : /white|blanco/i.test(name) ? 'white' : 'dimmer');
      else if (g === 'Shutter') role = 'shutter';
      else if (g === 'Speed' && /pan|tilt|p\/t|move/i.test(name)) role = 'ptSpeed';
      else if (g === 'Colour') role = 'colorWheel';
      else if (g === 'Gobo') role = 'gobo';
      else role = 'other';
    }
    const caps = [...ch.getElementsByTagName('Capability')].map(c => ({ min: Number(c.getAttribute('Min')), max: Number(c.getAttribute('Max')), preset: c.getAttribute('Preset') || '', text: c.textContent.trim() }));
    const open = caps.find(c => /ShutterOpen/.test(c.preset) || /\bopen\b|abiert/i.test(c.text) && !/close/i.test(c.text));
    const closed = caps.find(c => /ShutterClose/.test(c.preset) || /clos|cerrad|blackout/i.test(c.text));
    const neutral = caps.find(c => /no function|nothing|open|white|off|no effect/i.test(c.text));
    const o = { role, name };
    if (role === 'shutter') { o.open = open ? open.min : 255; o.closed = closed ? closed.min : 0; }
    if (role === 'other' || role === 'colorWheel' || role === 'gobo') o.def = neutral ? neutral.min : 0;
    chans.set(name, o);
  }
  const modes = [...doc.getElementsByTagName('Mode')].map(m => {
    const list = [...m.getElementsByTagName('Channel')].sort((a, b) => Number(a.getAttribute('Number')) - Number(b.getAttribute('Number')));
    return { name: m.getAttribute('Name') || 'Modo', channels: list.map(c => chans.get(c.textContent.trim()) || { role: 'other', name: c.textContent.trim(), def: 0 }) };
  });
  return { maker, model, modes };
}

export function createDmx(api) {
  const D = { info: { effects: [], profiles: [], roles: {} }, owners: new Map(), status: { connected: false }, ports: [] };
  const esc = api.esc;
  const cfg = () => { const p = api.state.project || {}; p.dmx ||= {}; p.dmx.fixtures ||= []; p.dmx.custom ||= {}; p.dmx.positions ||= []; p.dmx.base ||= {}; p.dmx.cal ||= {}; p.dmx.tracks ||= []; return p.dmx; };
  D.cfg = cfg;
  D.init = async () => {
    if (!T()) return;
    D.info = await T().info();
    T().onEnded((id) => { let ch = false; for (const [o, set] of D.owners) if (set.delete(id)) { ch = true; if (!set.size) D.owners.delete(o); } if (ch) api.onChange?.(); });
    T().onStatus((st) => { D.status = st; api.onStatus?.(st); const el = document.querySelector('#dmxState'); if (el) el.innerHTML = D.statusHtml(); });
    D.status = await T().status();
  };
  D.sync = () => T()?.fixtures({ fixtures: cfg().fixtures, custom: cfg().custom, base: cfg().base });
  D.profileName = (id) => cfg().custom[id]?.name || D.info.profiles.find(p => p.id === id)?.name || id;
  D.profile = (id) => cfg().custom[id] || D.info.profiles.find(p => p.id === id) || null;
  const chans = (prof) => (prof?.channels || []).map(c => typeof c === 'string' ? { role: c } : c);
  D.isMover = (fx) => chans(D.profile(fx.profile)).some(c => c.role === 'pan' || c.role === 'tilt');
  D.isSmoke = (fx) => chans(D.profile(fx.profile)).some(c => c.role === 'smoke');
  D.hasFixtures = () => cfg().fixtures.length > 0;
  D.statusHtml = () => D.status.connected ? `<b style="color:#3fbf5f">● Conectada</b> · ${esc(D.status.port || '')}${D.status.fps ? ` · <span title="Cuadros DMX que salen por segundo. Con 25 o más, los estrobos rápidos salen bien.">${D.status.fps} cuadros/s</span>` : ''}` : `<b style="color:var(--red)">● Sin conectar</b>${D.status.error ? ' · ' + esc(D.status.error) : ''}`;

  // ---------- Qué aparatos ----------
  // 'all', 'room:<id>', 'room:@' (la sala del botón) o ids de aparatos.
  D.expand = (ids, item) => {
    const all = cfg().fixtures.map(f => f.id); const out = [];
    for (let x of ids?.length ? ids : ['all']) {
      if (x === 'room:@') x = item?.room ? 'room:' + item.room : 'all';
      if (x === 'all') return all;
      if (String(x).startsWith('room:')) { const r = api.roomOf(String(x).slice(5)); out.push(...(r?.dmx || [])); continue; }
      out.push(x);
    }
    return [...new Set(out)].filter(id => all.includes(id));
  };
  D.names = (ids) => { if (!ids?.length || ids.includes('all')) return 'todos los aparatos'; return ids.map(id => String(id).startsWith('room:') ? '🚪 ' + (api.roomOf(String(id).slice(5))?.name || 'sala') : cfg().fixtures.find(f => f.id === id)?.name || '?').join(', '); };
  D.fixtureOptions = (sel, { self = false } = {}) => {
    const s = (sel?.length ? sel : ['all']).join(',');
    let h = `<option value="all" ${s === 'all' ? 'selected' : ''}>Todos los aparatos</option>`;
    if (self) h += `<option value="room:@" ${s === 'room:@' ? 'selected' : ''}>Los de la sala del botón</option>`;
    const rs = api.rooms().filter(r => r.dmx?.length);
    if (rs.length) h += `<optgroup label="Salas">${rs.map(r => `<option value="room:${r.id}" ${s === 'room:' + r.id ? 'selected' : ''}>🚪 ${esc(r.name)}</option>`).join('')}</optgroup>`;
    if (cfg().fixtures.length) h += `<optgroup label="Aparatos">${cfg().fixtures.map(f => `<option value="${f.id}" ${s === f.id ? 'selected' : ''}>${esc(f.name)}</option>`).join('')}</optgroup>`;
    if (s !== 'all' && s !== '__none' && !s.startsWith('room:') && !cfg().fixtures.some(f => f.id === s)) h += `<option value="${esc(s)}" selected>Varios: ${esc(D.names(sel))}</option>`;
    return h;
  };
  // movers: true = solo cabezas móviles (sus efectos propios); false = sin cabezas (los de focos); null = todos.
  D.effectOptions = (sel, { kinds = null, withEmpty = '', movers = null } = {}) => {
    let h = withEmpty ? `<option value="">${esc(withEmpty)}</option>` : '';
    const own = (api.customList?.() || []);
    if (own.length && (!kinds || kinds.includes('once'))) h += `<optgroup label="${GROUPS.custom}">${own.map(e => `<option value="${e.id}" ${e.id === sel ? 'selected' : ''}>${esc(e.label)}</option>`).join('')}</optgroup>`;
    for (const [g, label] of Object.entries(GROUPS)) {
      if (g === 'custom') continue;
      if (movers === true && !isMvGroup(g) && g !== 'move') continue;
      if (movers === false && (isMvGroup(g) || g === 'move')) continue;
      const list = D.info.effects.filter(e => e.group === g && (!kinds || kinds.includes(e.kind)) && (e.id !== 'track' || cfg().tracks.length));
      if (list.length) h += `<optgroup label="${label}">${list.map(e => `<option value="${e.id}" ${e.id === sel ? 'selected' : ''}>${esc(e.label)}</option>`).join('')}</optgroup>`;
    }
    return h;
  };
  const isCustom = (eff) => /^(custom|lib):/.test(String(eff || ''));
  const kindOf = (eff) => isCustom(eff) ? 'loop' : D.info.effects.find(e => e.id === eff)?.kind;
  const groupOf = (eff) => isCustom(eff) ? 'custom' : D.info.effects.find(e => e.id === eff)?.group;
  const fxDef = (eff) => D.info.effects.find(e => e.id === eff) || null;
  D.isMoverFx = (eff) => isMvGroup(groupOf(eff));
  // ¿Los aparatos elegidos son todos cabezas móviles? (true / false / null si no hay ninguno)
  D.allMovers = (sel, item) => { const ids = D.expand(sel, item); if (!ids.length) return null; const fx = ids.map(id => cfg().fixtures.find(f => f.id === id)).filter(Boolean); return fx.length ? fx.every(D.isMover) : null; };
  // Gobos de la primera cabeza elegida (para elegir el gobo en los efectos de cabeza).
  D.goboSlots = (sel, item) => { for (const id of D.expand(sel, item)) { const f = cfg().fixtures.find(x => x.id === id); const g = f && chans(D.profile(f.profile)).find(c => c.role === 'gobo' && c.slots?.length); if (g) return { slots: g.slots, shake: !!g.shake }; } return null; };
  D.scene = (id) => cfg().positions.find(p => p.id === id) || null;
  D.sceneByName = (name) => cfg().positions.find(p => p.name.trim().toLowerCase() === String(name || '').trim().toLowerCase()) || null;
  // Los efectos Hue que tienen su equivalente en DMX (para «también en DMX» de los botones de luz).
  const FROM_HUE = { flashShort: ['flashShort'], flashLong: ['flashLong'], storm: ['storm'], stormAmb: ['storm', { speed: 0.6 }], fluoro: ['flicker', { color: '#cfe3ff' }], dying: ['flicker'], spark: ['flashShort'],
    heartbeat: ['pulse', { color: '#ff0000' }], tachy: ['pulse', { color: '#ff0000', speed: 1.6 }], candle: ['fire'], candleSoft: ['fire', { speed: 0.6 }], hellfire: ['fire'], fireplace: ['fire'],
    alarm: ['police'], police: ['police'], strobe: ['strobe'], strobeBurst: ['strobe', { count: 12 }], strobePanic: ['strobe', { rate: 14 }], strobeColors: ['strobe'], strobeAlt: ['strobe'], strobeRandom: ['strobe'], strobeChase: ['chase', { speed: 3 }],
    blackout: ['off'], fadeOff: ['off'], scare: ['color', { color: '#ff0000' }], color: ['color'], blood: ['color', { color: '#a00000' }], redDim: ['color', { color: '#ff0000', intensity: 30 }], toxic: ['color', { color: '#7dff00' }],
    morgue: ['color', { color: '#9fe0c0', intensity: 30 }], night: ['color', { color: '#0020a0', intensity: 30 }], cinema: ['color', { color: '#0030ff', intensity: 35 }], normal: ['color', { color: '#ffb46b' }], warmDim: ['color', { color: '#ffb46b', intensity: 30 }], daylight: ['color', { color: '#ffffff' }],
    ghost: ['breathe', { color: '#7a00ff' }], breathRed: ['breathe', { color: '#ff0000' }], relax: ['breathe', { color: '#00e5c0' }], rainbow: ['rainbow'], carouselRainbow: ['rainbow'], party: ['rainbow', { speed: 2 }], disco: ['rainbow', { speed: 4 }],
    chase: ['chase'], carousel: ['chase'], pingpong: ['chase'], redLightning: ['flashShort'], explosion: ['flashLong'], photo: ['flashShort'], gunshots: ['strobe', { count: 5, rate: 8 }] };
  // c.dmxIntensity: intensidad propia de los focos DMX en «También en DMX» (si no hay, la de las Hue).
  D.fromHue = (c) => {
    if (!c?.effect) return null;
    const int = Number(c.dmxIntensity ?? c.intensity ?? 100) || 100;
    if (c.mode === 'fixed') return { effect: 'color', color: c.color, intensity: int };
    if (isCustom(c.effect)) return { effect: c.effect, intensity: int, speed: c.speed };
    const m = FROM_HUE[c.effect]; if (!m) return null;
    const sb = c.strobe || {}; const extra = { ...(m[1] || {}) };
    // Tormenta: poco frecuente = relámpagos más espaciados; con el sonido, los pone el sonido de truenos.
    if (c.effect === 'storm' && c.storm?.freq === 'sound') return null;
    if (c.effect === 'storm' && c.storm?.freq === 'rare') extra.speed = (Number(c.speed) || 1) * 0.3;
    if (extra.intensity != null) extra.intensity = Math.max(1, Math.round(extra.intensity * int / 100));
    return { effect: m[0], color: c.color || '#ffffff', intensity: int, speed: c.speed, ...(m[0] === 'strobe' ? { rate: sb.rate || 10, count: Number(sb.count) || 0, color: sb.color || '#ffffff' } : {}), ...extra, duration: c.duration };
  };
  D.hueHasDmx = (effect, mode) => mode === 'fixed' || isCustom(effect) || !!FROM_HUE[effect];

  // ---------- Lanzar y parar ----------
  D.start = async (owner, c, item) => {
    if (!c?.effect || !T()) return null;
    let ids = D.expand(c.fixtures, item); if (!ids.length) return null;
    // v0.22: un efecto de focos mandado a «Todos» o a una sala no toca las cabezas móviles (tienen los suyos).
    const broad = !c.fixtures?.length || c.fixtures.some(x => x === 'all' || String(x).startsWith('room:'));
    const mover = (id) => { const f = cfg().fixtures.find(x => x.id === id); return f && D.isMover(f); };
    const moveLike = D.isMoverFx(c.effect) || ['move'].includes(groupOf(c.effect)) || isCustom(c.effect) || c.effect === 'off';
    if (broad && !moveLike) ids = ids.filter(id => !mover(id));
    if (D.isMoverFx(c.effect)) ids = ids.filter(mover);
    if (!ids.length) return null;
    const gs = D.goboSlots(ids, item);
    const pos = c.posId ? cfg().positions.find(p => p.id === c.posId) : null;
    const extra = {};
    if (isCustom(c.effect)) {
      const own = api.customOf?.(c.effect); if (!own) { api.status('Efecto propio no encontrado.'); return null; }
      // «posición Centro» dentro del efecto: cada cabeza va a su pan/tilt de esa escena.
      const steps = (own.steps || []).map(st => { if (!st.pos) return st; const sc = D.sceneByName(st.pos); return sc ? { ...st, pt: ids.map(id => sc.fixtures?.[id] ? { pan: sc.fixtures[id].pan, tilt: sc.fixtures[id].tilt } : null) } : st; });
      Object.assign(extra, { effect: 'steps', custom: { steps, loop: !!own.loop, repeat: own.repeat } });
    }
    if (c.effect === 'scene') { if (!pos) { api.status('Elige una escena guardada.'); return null; } extra.scene = ids.map(id => pos.fixtures?.[id] || null); extra.fade = Number(c.fade) || 0; }
    if (c.effect === 'track') {
      const tr = cfg().tracks.find(t => t.id === c.trackId); if (!tr) { api.status('Elige un movimiento grabado.'); return null; }
      Object.assign(extra, { trk: ids.map(id => tr.fx?.[id] || null), trackDur: tr.dur, trackRate: tr.rate, loop: !!c.loop });
    }
    if (c.effect === 'position' && Number(c.fade) > 0) extra.fade = Number(c.fade);
    const o = { ...c, ...extra, goboCount: gs ? Math.max(1, gs.slots.length - 1) : 7, fixtures: ids, pos: pos ? ids.map(id => pos.fixtures?.[id] || null) : undefined, pan: c.pan != null ? c.pan / 100 : undefined, tilt: c.tilt != null ? c.tilt / 100 : undefined, size: c.size != null ? c.size / 100 : undefined, smoke: c.smoke != null ? c.smoke / 100 : undefined };
    const r = await T().start(o);
    if (typeof r !== 'number') { if (r?.error) api.status(r.error); return null; }
    if (owner) { if (!D.owners.has(owner)) D.owners.set(owner, new Set()); D.owners.get(owner).add(r); api.onChange?.(); }
    return r;
  };
  D.stop = (owner, fade = 0) => { const s = D.owners.get(owner); if (!s) return; for (const id of s) T().stop(id, fade); D.owners.delete(owner); api.onChange?.(); };
  D.isRunning = (owner) => (D.owners.get(owner)?.size || 0) > 0;
  D.stopAll = () => { T()?.stopAll(); D.owners.clear(); api.onChange?.(); };

  // ---------- Campos de un botón / paso DMX ----------
  D.fields = (c = {}, { withHold = false, withStop = false, item = null } = {}) => { const am = D.allMovers(c.fixtures, item); const gs = D.goboSlots(c.fixtures, item); return `
    <label>Efecto</label><select name="dxEffect">${D.effectOptions(c.effect || (withStop ? '' : am ? 'mvFixed' : 'color'), { withEmpty: withStop ? '— sin luz DMX —' : '', movers: am === null ? null : am ? true : (cfg().fixtures.some(D.isMover) ? false : null) })}</select>
    <label class="dx dx-desc"></label><div class="hint dx dx-desc" data-v="dxDesc"></div>
    <label class="dx dx-on">Aparatos</label><div class="inline dx dx-on"><select name="dxFix" style="flex:1">${D.fixtureOptions(c.fixtures, { self: withStop })}</select><button type="button" data-a="dxmulti">Elegir varios…</button></div>
    <label class="dx dx-color">Color</label><div class="inline dx dx-color"><input type="color" name="dxColor" value="${c.color || '#ff0000'}"><span class="hint">blanco puro = también el LED blanco del foco</span></div>
    <label class="dx dx-int">Intensidad</label><div class="inline dx dx-int"><input type="range" name="dxInt" min="1" max="100" value="${c.intensity ?? 100}" style="flex:1"><span class="hint" data-v="dxInt" style="width:40px;text-align:right">${c.intensity ?? 100}%</span></div>
    <label class="dx dx-speed">Velocidad</label><div class="inline dx dx-speed"><input type="number" name="dxSpeed" min="0.1" max="5" step="any" value="${c.speed ?? 1}" style="width:64px"><span class="hint">× (1 = normal, 2 = el doble de rápido, 0,5 = la mitad)</span></div>
    <label class="dx dx-strobe">Estrobo</label><div class="inline dx dx-strobe"><input type="number" name="dxRate" min="0.5" max="25" step="any" value="${c.rate ?? 10}" style="width:70px"> destellos por segundo · <input type="number" name="dxCount" min="0" step="1" value="${c.count ?? 0}" style="width:64px"> destellos en total <span class="hint">(0 = sin parar)</span></div>
    <label class="dx dx-strobe"></label><div class="hint dx dx-strobe">Ejemplo: 4 destellos muy seguidos = 15 destellos por segundo y 4 en total. El ritmo máximo real depende de la interfaz USB (lo ves en 🎛 DMX › Configurar, «cuadros/s»): con unos 30 cuadros/s llega a unos 15 destellos por segundo. Si pides más, salen todos igualmente, lo más seguidos posible. Aquí no se usa «Velocidad».</div>
    <label class="dx dx-smoke">Humo</label><div class="inline dx dx-smoke"><input type="number" name="dxSmoke" min="1" max="100" value="${c.smoke ?? 100}" style="width:70px"> % durante <input type="number" name="dxSmokeS" min="0.2" step="any" value="${c.duration || 3}" style="width:70px"> s</div>
    <label class="dx dx-scene">Escena</label><div class="inline dx dx-scene"><select name="dxScene" style="flex:1">${cfg().positions.length ? '' : '<option value="">(guarda antes una escena en 🎯 Cabezas móviles)</option>'}${cfg().positions.map(p => `<option value="${p.id}" ${p.id === c.posId ? 'selected' : ''}>🎬 ${esc(p.name)}</option>`).join('')}</select> fundido <input type="number" name="dxFade" min="0" max="60" step="any" value="${c.fade ?? 1}" style="width:64px"> s</div>
    <label class="dx dx-track">Grabación</label><div class="inline dx dx-track"><select name="dxTrack" style="flex:1">${cfg().tracks.map(t => `<option value="${t.id}" ${t.id === c.trackId ? 'selected' : ''}>⏺ ${esc(t.name)} (${Math.round(t.dur)} s)</option>`).join('') || '<option value="">(graba antes un movimiento en 🎯 Cabezas móviles)</option>'}</select><label class="inline"><input type="checkbox" name="dxLoop" ${c.loop ? 'checked' : ''}> en bucle</label></div>
    <label class="dx dx-gobo">Gobo</label><div class="inline dx dx-gobo"><select name="dxGobo" style="flex:1"><option value="">Sin cambiar</option>${(gs?.slots || [{ name: 'Sin gobo' }, ...Array.from({ length: 7 }, (_, k) => ({ name: 'Gobo ' + (k + 1) }))]).map((g, k) => `<option value="${k}" ${String(c.gobo ?? '') === String(k) ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select><label class="inline dx dx-gobo dx-shake"><input type="checkbox" name="dxShake" ${c.shake ? 'checked' : ''}> vibrando</label></div>
    <label class="dx dx-strobeon">Estrobo</label><div class="inline dx dx-strobeon"><label class="inline"><input type="checkbox" name="dxStrobeOn" ${c.strobeOn ? 'checked' : ''}> con estrobo propio de la cabeza (seco)</label> <input type="number" name="dxRate2" min="0.5" max="25" step="any" value="${c.rate ?? 6}" style="width:64px"> destellos por segundo</div>
    <label class="dx dx-move dx-pos">Posición</label><div class="inline dx dx-move dx-pos"><select name="dxPos" style="flex:1"><option value="">Pan y tilt de abajo</option>${cfg().positions.map(p => `<option value="${p.id}" ${p.id === c.posId ? 'selected' : ''}>📍 ${esc(p.name)}</option>`).join('')}</select> pan <input type="number" name="dxPan" min="0" max="100" value="${c.pan ?? 50}" style="width:60px">% tilt <input type="number" name="dxTilt" min="0" max="100" value="${c.tilt ?? 50}" style="width:60px">%</div>
    <label class="dx dx-move dx-size">Movimiento</label><div class="inline dx dx-move dx-size">tamaño <input type="number" name="dxSize" min="1" max="100" value="${c.size ?? 30}" style="width:60px">% <label class="inline dx-light"><input type="checkbox" name="dxLight" ${c.light !== false ? 'checked' : ''}> encender la luz con el color e intensidad</label></div>
    <label class="dx dx-dur">Duración</label><div class="inline dx dx-dur"><input type="number" name="dxDur" min="0" step="any" value="${c.duration || ''}" placeholder="hasta apagar" style="width:110px"> s ${withHold ? `<label class="inline"><input type="checkbox" name="dxHold" ${c.hold ? 'checked' : ''}> solo mientras mantienes pulsado</label>` : ''}</div>
    ${withStop ? `<label class="dx dx-on"></label><label class="inline dx dx-on"><input type="checkbox" name="dxStopWith" ${c.stopWithSound ? 'checked' : ''}> Apagar el efecto cuando termine o pares el sonido</label>` : ''}`; };
  D.bind = (dlg) => {
    const f = dlg.querySelector('form');
    const sync = () => {
      const e = f.dxEffect.value; const g = groupOf(e); const k = kindOf(e);
      if (!e) { dlg.querySelectorAll('.dx').forEach(x => { x.style.display = 'none'; }); return; }
      const def = fxDef(e); const desc = dlg.querySelector('[data-v=dxDesc]'); if (desc) desc.textContent = def?.desc || '';
      // Efectos de cabeza móvil: cada uno dice qué opciones usa.
      if (def?.uses) {
        const U = new Set(def.uses); const on = { 'dx-on': true, 'dx-desc': !!def.desc, 'dx-pos': U.has('pos'), 'dx-size': U.has('size'), 'dx-speed': U.has('speed'), 'dx-color': U.has('color'), 'dx-int': U.has('int'), 'dx-gobo': U.has('gobo') || U.has('shake'), 'dx-dur': U.has('dur'), 'dx-strobeon': U.has('strobe') };
        dlg.querySelectorAll('.dx').forEach(x => { x.style.display = [...x.classList].filter(c => c.startsWith('dx-')).some(c => on[c]) && !(x.classList.contains('dx-move') && !x.classList.contains('dx-pos') && !x.classList.contains('dx-size')) ? '' : 'none'; });
        dlg.querySelectorAll('.dx-light').forEach(x => { x.style.display = 'none'; });
        const sel = f.dxGobo; if (sel) { sel.style.display = U.has('gobo') ? '' : 'none'; }
        const sh = dlg.querySelector('.dx-shake'); if (sh) sh.style.display = U.has('shake') || U.has('gobo') ? '' : 'none';
        return;
      }
      dlg.querySelectorAll('.dx-light').forEach(x => { x.style.display = ''; });
      const mv = g === 'move' && !['scene', 'track'].includes(e);
      const SPEED = ['storm', 'flicker', 'pulse', 'breathe', 'fire', 'police', 'chase', 'rainbow', 'circle', 'eight', 'sweep', 'searchlight'];
      const show = { 'dx-int': g !== 'smoke' && !['off', 'track'].includes(e), 'dx-speed': SPEED.includes(e) || g === 'custom',
        'dx-on': true, 'dx-color': g !== 'smoke' && g !== 'custom' && !['off', 'scene', 'track'].includes(e) && !['fire', 'police', 'rainbow', 'flashShort', 'flashLong', 'storm'].includes(e), 'dx-strobe': e === 'strobe', 'dx-smoke': g === 'smoke', 'dx-move': mv, 'dx-scene': e === 'scene', 'dx-track': e === 'track', 'dx-dur': g !== 'smoke' && k !== 'once' && e !== 'scene' };
      dlg.querySelectorAll('.dx').forEach(x => { x.style.display = [...x.classList].filter(c => c.startsWith('dx-')).some(c => show[c]) ? '' : 'none'; });
    };
    f.dxEffect.onchange = sync; sync();
    // Al cambiar los aparatos: si son todos cabezas móviles, solo salen sus efectos (y al revés).
    const refreshFx = () => {
      const v = f.dxFix.value; const sel = v === 'all' ? ['all'] : v.split(','); const am = D.allMovers(sel);
      const cur = f.dxEffect.value; const empty = f.dxEffect.querySelector('option[value=""]')?.textContent || '';
      const movers = am === null ? null : am ? true : (cfg().fixtures.some(D.isMover) ? false : null);
      f.dxEffect.innerHTML = D.effectOptions(cur, { withEmpty: empty, movers });
      if (![...f.dxEffect.options].some(o => o.value === cur)) f.dxEffect.value = empty && !cur ? '' : (am ? 'mvFixed' : 'color');
      const gs = D.goboSlots(sel); if (gs && f.dxGobo) { const g = f.dxGobo.value; f.dxGobo.innerHTML = '<option value="">Sin cambiar</option>' + gs.slots.map((x, k) => `<option value="${k}">${esc(x.name)}</option>`).join(''); f.dxGobo.value = g; }
      sync();
    };
    f.dxFix.addEventListener('change', refreshFx);
    f.dxInt.oninput = () => { const v = dlg.querySelector('[data-v=dxInt]'); if (v) v.textContent = f.dxInt.value + '%'; };
    dlg.querySelector('[data-a=dxmulti]').onclick = () => D.pickFixtures(f.dxFix.value === 'all' ? ['all'] : f.dxFix.value.split(','), (ids) => { f.dxFix.innerHTML = D.fixtureOptions(ids); refreshFx(); });
    return () => {
      const e = f.dxEffect.value; const g = groupOf(e); const v = f.dxFix.value;
      if (!e) return null;
      return { effect: e, fixtures: v === 'all' ? ['all'] : v.split(','), color: f.dxColor.value, intensity: Number(f.dxInt.value) || 100, speed: Number(f.dxSpeed.value) || 1,
        rate: Number(f.dxRate.value) || 10, count: Number(f.dxCount.value) || 0, smoke: Number(f.dxSmoke.value) || 100,
        duration: g === 'smoke' ? Number(f.dxSmokeS.value) || 3 : Number(f.dxDur.value) || 0,
        posId: e === 'scene' ? f.dxScene.value : (f.dxPos.value || ''), fade: e === 'scene' ? Math.max(0, Number(f.dxFade.value) || 0) : undefined, trackId: e === 'track' ? f.dxTrack.value : undefined, loop: e === 'track' ? f.dxLoop.checked : undefined, pan: Number(f.dxPan.value), tilt: Number(f.dxTilt.value), size: Number(f.dxSize.value) || 30, light: f.dxLight.checked,
        hold: f.dxHold ? f.dxHold.checked : undefined, stopWithSound: f.dxStopWith ? f.dxStopWith.checked : undefined,
        ...(D.isMoverFx(e) ? { gobo: f.dxGobo?.value !== '' ? Number(f.dxGobo.value) : undefined, shake: !!f.dxShake?.checked, strobeOn: !!f.dxStrobeOn?.checked, rate: e === 'mvFixed' ? Number(f.dxRate2.value) || 6 : Number(f.dxRate.value) || 10, light: true } : {}) };
    };
  };
  D.pickFixtures = (cur, onDone) => {
    if (!cfg().fixtures.length) { api.status('No hay aparatos DMX: añádelos en 💡 Luces › DMX.'); return; }
    const dlg = document.createElement('dialog'); dlg.className = 'modal';
    dlg.innerHTML = `<form method="dialog" class="dlg"><header>🎛 Aparatos</header><div class="body"><div class="list">${cfg().fixtures.map(f => `<label class="inline"><input type="checkbox" value="${f.id}" ${cur.includes(f.id) || cur.includes('all') ? 'checked' : ''}> ${esc(f.name)} <span class="hint">${esc(D.profileName(f.profile))}</span></label>`).join('')}</div></div><footer><button value="cancel">Cancelar</button><button value="ok" class="danger">Aceptar</button></footer></form>`;
    document.body.appendChild(dlg);
    dlg.onclose = () => { if (dlg.returnValue === 'ok') { const ids = [...dlg.querySelectorAll('input:checked')].map(x => x.value); onDone(ids.length === cfg().fixtures.length ? ['all'] : ids); } dlg.remove(); };
    dlg.showModal();
  };

  // ---------- Ventana DMX: interfaz, aparatos y panel en directo ----------
  const nextAddr = () => { let a = 1; for (const f of cfg().fixtures) a = Math.max(a, (Number(f.addr) || 1) + chans(D.profile(f.profile)).length); return Math.min(512, a); };
  const overlaps = () => {
    const used = new Map(); const bad = new Set();
    for (const f of cfg().fixtures) { const n = chans(D.profile(f.profile)).length; for (let c = Number(f.addr); c < Number(f.addr) + n; c++) { if (used.has(c) || c > 512) { bad.add(f.id); bad.add(used.get(c)); } used.set(c, f.id); } }
    return bad;
  };
  D.dialog = async () => {
    const dlg = document.createElement('dialog'); dlg.className = 'modal dmxdlg';
    const C = cfg(); let pcfg = (await T().info()).cfg;
    D.ports = await T().ports(); D.status = await T().status();
    let tab = C.fixtures.length ? 'live' : 'setup';
    const draw = () => {
      const bad = overlaps();
      const profOpts = (sel) => D.info.profiles.map(p => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(p.name)}</option>`).join('') + (Object.keys(C.custom).length ? `<optgroup label="Importados y propios">${Object.entries(C.custom).map(([id, p]) => `<option value="${id}" ${id === sel ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</optgroup>` : '');
      const setup = `
        <h4>Interfaz</h4><div class="form">
          <label>Tipo</label><select id="dxDriver"><option value="opendmx" ${pcfg.driver !== 'pro' && pcfg.driver !== 'artnet' ? 'selected' : ''}>Cable USB «Open DMX» (DSD TECH SH-RS09B, Enttec Open DMX, cables FTDI)</option><option value="pro" ${pcfg.driver === 'pro' ? 'selected' : ''}>USB DMX Pro (Enttec DMX USB Pro, Eurolite USB-DMX512 PRO)</option><option value="artnet" ${pcfg.driver === 'artnet' ? 'selected' : ''}>Por red (Art-Net)</option></select>
          <label class="dxusb">Puerto</label><div class="inline dxusb"><select id="dxPort" style="flex:1"><option value="auto">Automático (la primera interfaz FTDI)</option>${D.ports.map(p => `<option value="${esc(p.path)}" ${p.path === pcfg.port ? 'selected' : ''}>${esc(p.path)} · ${esc(p.name)}${p.ftdi ? ' (FTDI)' : ''}</option>`).join('')}</select><button type="button" data-a="ports" title="Volver a buscar">↻</button></div>
          <label class="dxnet">IP del nodo</label><input class="dxnet" type="text" id="dxIp" value="${esc(pcfg.artnetIp || '255.255.255.255')}" placeholder="255.255.255.255 = a toda la red">
          <label>Estado</label><div class="inline"><span id="dmxState" style="flex:1">${D.statusHtml()}</span><button type="button" data-a="conn">${D.status.connected ? 'Desconectar' : 'Conectar'}</button></div>
          <label></label><div class="hint">Montaje: PC → cable USB-DMX → <b>DMX IN</b> del primer foco → su <b>DMX OUT</b> al <b>DMX IN</b> del siguiente… y el <b>terminador de 120 Ω</b> en el DMX OUT del último. La interfaz queda elegida en este PC y se conecta sola al abrir el programa.</div>
        </div>
        <h4>Aparatos</h4>
        <div class="dxfix">${C.fixtures.map((f, i) => { const n = chans(D.profile(f.profile)).length; return `<div class="dxrow ${bad.has(f.id) ? 'bad' : ''}" data-i="${i}">
          <input type="color" data-k="color" value="${f.color || '#bf190d'}"><input type="text" data-k="name" value="${esc(f.name)}" style="width:150px">
          <select data-k="profile" style="flex:1">${profOpts(f.profile)}</select>
          <label class="inline" title="Dirección DMX: la que pones en el aparato (d001, d008…)">dir. <input type="number" data-k="addr" min="1" max="512" value="${f.addr}" style="width:64px"></label>
          <span class="hint">${f.addr}–${Number(f.addr) + n - 1}</span>
          ${chans(D.profile(f.profile)).some(c => c.slots?.length) ? '<button type="button" data-a="wheel" title="Ajustar los valores de la rueda de colores y los gobos">🎨 Rueda y gobos</button>' : ''}<button type="button" data-a="setup" class="danger" title="Te guía paso a paso: qué poner en el menú del aparato, el cable y pruebas de un clic">▶ Poner en marcha</button><button type="button" data-a="ident" title="El aparato parpadea en blanco 3 segundos">👁 Identificar</button><button type="button" data-a="del" title="Quitar">🗑</button></div>
          ${D.profile(f.profile)?.approx && !f.ready ? '<div class="hint" style="margin:-4px 0 6px 34px">Plantilla según su manual. Pulsa «▶ Poner en marcha»: te dice qué poner en el menú de la cabeza y la prueba contigo.</div>' : ''}`; }).join('') || '<div class="hint">Todavía no hay aparatos.</div>'}</div>
        ${bad.size ? '<div class="hint" style="color:var(--red)">⚠ Hay aparatos que se pisan los canales (o pasan del 512): cambia su dirección.</div>' : ''}
        <div class="inline"><button type="button" data-a="add" class="danger">＋ Luz nueva (buscar y poner en marcha)…</button><button type="button" data-a="howto" title="Paso a paso: menú del foco, cables, interfaz y alta en el programa">📖 Cómo montar los focos LED36PAR</button><button type="button" data-a="customp">📋 Pegar la tabla del manual…</button><button type="button" data-a="qxf">⬇ Importar .qxf de QLC+…</button></div>
        <div class="hint">Busca tu aparato por marca y modelo (biblioteca de ${'Open Fixture Library'} con cientos de modelos, más los de QLC+ si lo tienes instalado). Si no sale, copia la tabla de canales del manual y pégala: el programa reconoce cada canal. Tus focos <b>LED36PAR</b>: en el foco pulsa MENU hasta <b>d001</b> (7 canales) y pon la dirección con UP/DOWN; el segundo en <b>d008</b>.</div>`;
      const live = `
        <div class="hint">Lo que ajustes aquí es el <b>estado de reposo</b>: cómo quedan los aparatos cuando no hay ningún efecto. Se guarda con el proyecto.</div>
        <div class="dxlive">${C.fixtures.map(f => { const b = C.base[f.id] || {}; const mv = D.isMover(f); const sm = D.isSmoke(f); return `<div class="dxl" data-id="${f.id}" style="--rc:${f.color || '#bf190d'}">
          <div class="dxl-h"><b>${esc(f.name)}</b><button type="button" data-a="ident">👁</button></div>
          ${sm ? `<button type="button" class="dxsmoke" data-a="smoke">🌫 Humo (mantén pulsado)</button>` : `<label>Intensidad <input type="range" data-k="dim" min="0" max="100" value="${Math.round((b.dim ?? 0) * 100)}"></label>
          <label>Color <input type="color" data-k="color" value="${b.color || '#ffffff'}"></label>`}
          ${mv ? `<div class="xy" title="Arrastra: izquierda/derecha = pan, arriba/abajo = tilt"><i style="left:${(b.pan ?? 0.5) * 100}%;top:${(1 - (b.tilt ?? 0.5)) * 100}%"></i></div><div class="hint">pan ${Math.round((b.pan ?? 0.5) * 100)}% · tilt ${Math.round((b.tilt ?? 0.5) * 100)}%</div>` : ''}
        </div>`; }).join('') || '<div class="hint">Añade antes tus aparatos en «Configurar».</div>'}</div>
        <div class="inline"><button type="button" data-a="blackout">⚫ Todo a cero</button><button type="button" data-a="stopfx">⏹ Parar efectos DMX</button>${C.fixtures.some(D.isMover) ? '<button type="button" class="danger" data-a="movers">🎯 Panel de cabezas móviles…</button><button type="button" data-a="savepos">📍 Guardar posición de las cabezas…</button>' : ''}<button type="button" data-a="myfx">🎛 Mis efectos de luz…</button></div>
        ${C.positions.length ? `<div class="hint">Posiciones guardadas: ${C.positions.map(p => `<span class="tag">📍 ${esc(p.name)} <a href="#" data-delpos="${p.id}" title="Borrar">✕</a></span>`).join(' ')}</div>` : ''}`;
      dlg.innerHTML = `<form method="dialog" class="dlg wide"><header>🎛 <em>DMX</em> · focos, humo y cabezas móviles</header><div class="body">
        <div class="seg dxtabs"><button type="button" data-t="live" class="${tab === 'live' ? 'on' : ''}">🎚 En directo</button><button type="button" data-t="setup" class="${tab === 'setup' ? 'on' : ''}">⚙ Configurar</button></div>
        ${tab === 'setup' ? setup : live}
      </div><footer><button value="ok" class="danger">Cerrar</button></footer></form>`;
      dlg.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tab = b.dataset.t; draw(); });
      if (tab === 'setup') bindSetup(); else bindLive();
    };
    const save = () => { api.dirty(); D.sync(); };
    const bindSetup = () => {
      const q = (s) => dlg.querySelector(s);
      const syncDrv = () => { const net = q('#dxDriver').value === 'artnet'; dlg.querySelectorAll('.dxnet').forEach(x => x.style.display = net ? '' : 'none'); dlg.querySelectorAll('.dxusb').forEach(x => x.style.display = net ? 'none' : ''); };
      const saveCfg = async () => { pcfg = await T().setCfg({ driver: q('#dxDriver').value, port: q('#dxPort').value, artnetIp: q('#dxIp').value.trim() }); };
      q('#dxDriver').onchange = async () => { syncDrv(); await saveCfg(); }; syncDrv();
      q('#dxPort').onchange = saveCfg; q('#dxIp').onchange = saveCfg;
      q('[data-a=ports]').onclick = async () => { D.ports = await T().ports(); draw(); };
      q('[data-a=conn]').onclick = async () => { await saveCfg(); D.status = D.status.connected ? await T().disconnect() : await T().connect(); D.sync(); draw(); };
      q('[data-a=add]').onclick = () => D.libraryDialog(() => draw());
      q('[data-a=howto]').onclick = () => { dlg.close(); api.openManual?.('led36par'); };
      q('[data-a=qxf]').onclick = async () => {
        const r = await T().pickQxf(); if (!r) return; if (r.error) return api.status(r.error);
        try {
          const d = parseQxf(r.text); if (!d.modes.length) throw new Error('Ese aparato no tiene modos');
          const pick = d.modes.length === 1 ? 0 : await api.choose(`¿Qué modo tiene puesto el aparato «${d.model}»?`, d.modes.map(m => `${m.name} (${m.channels.length} canales)`));
          if (pick == null || pick < 0) return;
          const m = d.modes[pick]; const id = 'qxf:' + (d.maker + ' ' + d.model + ' ' + m.name).replace(/\s+/g, '-').toLowerCase();
          C.custom[id] = { name: `${d.maker} ${d.model} · ${m.name}`.trim(), channels: m.channels };
          const n = C.fixtures.length; C.fixtures.push({ id: api.uid(), name: d.model, profile: id, addr: nextAddr(), color: api.COLORS[(n + 3) % api.COLORS.length] });
          save(); draw(); api.status(`✔ Importado: ${d.model} (${m.channels.length} canales)`);
        } catch (e) { api.status('No se pudo importar: ' + e.message); }
      };
      q('[data-a=customp]').onclick = () => D.tableDialog(() => draw());
      for (const row of dlg.querySelectorAll('.dxrow')) {
        const f = C.fixtures[Number(row.dataset.i)];
        row.querySelectorAll('[data-k]').forEach(x => x.onchange = () => { f[x.dataset.k] = x.dataset.k === 'addr' ? Math.max(1, Math.min(512, Number(x.value) || 1)) : x.value; save(); draw(); });
        row.querySelector('[data-a=ident]').onclick = () => T().identify(f.id);
        row.querySelector('[data-a=setup]').onclick = () => D.setupWizard(f, () => draw());
        row.querySelector('[data-a=wheel]')?.addEventListener('click', () => D.wheelDialog(f, () => draw()));
        row.querySelector('[data-a=del]').onclick = () => { C.fixtures.splice(C.fixtures.indexOf(f), 1); delete C.base[f.id]; save(); draw(); };
      }
    };
    const bindLive = () => {
      for (const box of dlg.querySelectorAll('.dxl')) {
        const id = box.dataset.id; const b = (C.base[id] ||= {});
        box.querySelector('[data-a=ident]').onclick = () => T().identify(id);
        const dim = box.querySelector('[data-k=dim]'); if (dim) dim.oninput = () => { b.dim = Number(dim.value) / 100; T().set(id, { dim: b.dim }); api.dirty(); };
        const col = box.querySelector('[data-k=color]'); if (col) col.oninput = () => { b.color = col.value; T().set(id, { color: col.value }); if (!(b.dim > 0)) { b.dim = 1; T().set(id, { dim: 1 }); if (dim) dim.value = 100; } api.dirty(); };
        const sm = box.querySelector('[data-a=smoke]');
        if (sm) { sm.onpointerdown = () => T().set(id, { smoke: 1 }); sm.onpointerup = sm.onpointerleave = () => T().set(id, { smoke: 0 }); }
        const xy = box.querySelector('.xy');
        if (xy) {
          const mv = (e) => { const r = xy.getBoundingClientRect(); b.pan = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); b.tilt = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / r.height)); const dot = xy.querySelector('i'); dot.style.left = b.pan * 100 + '%'; dot.style.top = (1 - b.tilt) * 100 + '%'; xy.nextElementSibling.textContent = `pan ${Math.round(b.pan * 100)}% · tilt ${Math.round(b.tilt * 100)}%`; T().set(id, { pan: b.pan, tilt: b.tilt }); };
          xy.onpointerdown = (e) => { xy.setPointerCapture(e.pointerId); mv(e); xy.onpointermove = mv; };
          xy.onpointerup = () => { xy.onpointermove = null; api.dirty(); };
        }
      }
      const q = (s) => dlg.querySelector(s);
      q('[data-a=blackout]').onclick = () => { for (const f of C.fixtures) { C.base[f.id] = {}; T().set(f.id, { reset: true }); } api.dirty(); draw(); };
      q('[data-a=stopfx]').onclick = () => D.stopAll();
      q('[data-a=movers]')?.addEventListener('click', () => { dlg.close(); D.movers?.open(); });
      q('[data-a=myfx]').onclick = () => api.effectsDialog?.();
      q('[data-a=savepos]')?.addEventListener('click', async () => {
        const name = await api.prompt('Nombre de la posición (por ejemplo «Puerta», «Público», «Techo»):', 'Posición ' + (C.positions.length + 1)); if (!name) return;
        const fixtures = {}; for (const f of C.fixtures) if (D.isMover(f)) { const b = C.base[f.id] || {}; fixtures[f.id] = { pan: b.pan ?? 0.5, tilt: b.tilt ?? 0.5, dim: b.dim ?? 1, color: b.color || '#ffffff', ...(b.gobo != null ? { gobo: b.gobo } : {}) }; }
        C.positions.push({ id: api.uid(), name, fixtures }); api.dirty(); draw(); api.status('📍 Posición guardada: úsala en botones DMX con «Posición».');
      });
      dlg.querySelectorAll('[data-delpos]').forEach(a => a.onclick = (e) => { e.preventDefault(); C.positions.splice(C.positions.findIndex(p => p.id === a.dataset.delpos), 1); api.dirty(); draw(); });
    };
    draw(); document.body.appendChild(dlg);
    // Estado y cuadros por segundo al día mientras la ventana está abierta.
    const poll = setInterval(async () => { const el = dlg.querySelector('#dmxState'); if (!el) return; D.status = await T().status(); el.innerHTML = D.statusHtml(); }, 1000);
    dlg.onclose = () => { clearInterval(poll); dlg.remove(); api.onChange?.(); };
    dlg.showModal();
  };


  // ---------- Panel «🎚 Luces en directo» (v0.22): focos DMX y cabezas móviles ----------
  D.panelHtml = () => {
    const C = cfg(); if (!C.fixtures.length) return '';
    return `<div class="hp-dmx"><div class="hp-title">🎛 DMX</div>${C.fixtures.map(f => { const b = C.base[f.id] || {}; const mv = D.isMover(f); const sm = D.isSmoke(f); const gs = mv && D.goboSlots([f.id]);
      return `<div class="hp-row" data-dx="${f.id}"><span title="${esc(f.name)}">${mv ? '🎯 ' : ''}${esc(f.name)}</span>${sm ? '<button type="button" data-k="smoke" style="grid-column:span 3">🌫 Humo (mantén)</button>' : `<input type="checkbox" data-k="on" ${b.dim > 0 ? 'checked' : ''} title="Encender / apagar"><input type="range" data-k="dim" min="0" max="100" value="${Math.round((b.dim ?? 0) * 100)}" title="Intensidad"><input type="color" data-k="color" value="${b.color || '#ffffff'}" title="Color">`}
        ${mv ? `<div class="hp-mv">${gs ? `<select data-k="gobo" title="Gobo">${gs.slots.map((g, k) => `<option value="${k}" ${Number(b.gobo ?? 0) === k ? 'selected' : ''}>${esc(g.name)}</option>`).join('')}</select>` : ''}<button type="button" data-k="move" title="Abre el panel de cabezas: apuntar con el ratón, escenas y grabar">🎯 Mover…</button></div>` : ''}</div>`; }).join('')}
      <div class="hp-fx"><button type="button" data-dxa="zero">⚫ DMX a cero</button><button type="button" data-dxa="stop">⏹ Parar efectos DMX</button></div></div>`;
  };
  D.panelBind = (root) => {
    const C = cfg();
    root.querySelectorAll('[data-dx]').forEach(row => {
      const id = row.dataset.dx; const b = (C.base[id] ||= {}); const q = (k) => row.querySelector(`[data-k=${k}]`);
      const put = (st) => { T().set(id, st); api.dirty(); };
      q('on')?.addEventListener('change', (e) => { b.dim = e.target.checked ? Math.max(0.05, Number(q('dim').value) / 100 || 1) : 0; if (e.target.checked && q('dim').value === '0') q('dim').value = 100; put({ dim: b.dim }); });
      q('dim')?.addEventListener('input', (e) => { b.dim = Number(e.target.value) / 100; q('on').checked = b.dim > 0; put({ dim: b.dim }); });
      q('color')?.addEventListener('input', (e) => { b.color = e.target.value; if (!(b.dim > 0)) { b.dim = 1; q('dim').value = 100; q('on').checked = true; put({ dim: 1 }); } put({ color: b.color }); });
      q('gobo')?.addEventListener('change', (e) => { b.gobo = Number(e.target.value); put({ gobo: b.gobo }); });
      q('move')?.addEventListener('click', () => D.movers?.open());
      const sm = q('smoke'); if (sm) { sm.onpointerdown = () => T().set(id, { smoke: 1 }); sm.onpointerup = sm.onpointerleave = () => T().set(id, { smoke: 0 }); }
    });
    root.querySelector('[data-dxa=zero]')?.addEventListener('click', () => { for (const f of C.fixtures) { C.base[f.id] = {}; T().set(f.id, { reset: true }); } api.dirty(); root.querySelectorAll('[data-dx] [data-k=on]').forEach(x => { x.checked = false; }); root.querySelectorAll('[data-dx] [data-k=dim]').forEach(x => { x.value = 0; }); });
    root.querySelector('[data-dxa=stop]')?.addEventListener('click', () => D.stopAll());
  };

  // ---------- Poner en marcha (v0.21): menú del aparato, cable y pruebas de un clic ----------
  const pad3 = (n) => String(n).padStart(3, '0');
  D.setupWizard = (fx, onDone) => {
    const C = cfg(); const dlg = document.createElement('dialog'); dlg.className = 'modal'; dlg.id = 'dmxWizard';
    const ans = {}; let anim = 0; let tip = '';
    const stopAnim = () => { clearInterval(anim); anim = 0; T().release([fx.id]); };
    const send = (st) => T().set(fx.id, st);
    const neutral = () => { stopAnim(); T().set(fx.id, { reset: true }); };
    const draw = () => {
      const prof = D.profile(fx.profile) || { channels: [] }; const ch = chans(prof); const n = ch.length;
      const has = (r) => ch.some(c => c.role === r); const mover = has('pan') || has('tilt');
      const colorful = has('colorWheel') || has('red'); const gobo = ch.find(c => c.role === 'gobo' && c.slots?.length > 1);
      const strobeCh = mover && ch.find(c => c.role === 'shutter' && c.strobe);
      const setup = (prof.setup || [`En el menú del aparato pon la dirección DMX <b>${fx.addr}</b> (en la pantalla suele salir como <b>A${pad3(fx.addr)}</b> o <b>d${pad3(fx.addr)}</b>).`, `Elige el modo de <b>${n} canales</b> (sale como «${n}CH», «CH${n}» o similar).`, 'Si tiene modo automático o de sonido, quítalo: tiene que estar en modo <b>DMX</b>.'])
        .map(t => t.replaceAll('{addr}', pad3(fx.addr)).replaceAll('{n}', n));
      const tests = [
        { k: 'light', t: '💡 Encender en blanco', q: '¿Se ha encendido?', run: () => { stopAnim(); send({ dim: 1, color: '#ffffff', ...(gobo ? { gobo: 0 } : {}) }); } },
        ...(mover ? [{ k: 'move', t: '↔ Mover de lado a lado', q: '¿Se mueve de lado a lado?', run: () => { stopAnim(); let s = 0; send({ dim: 1, color: '#ffffff', tilt: 0.5 }); anim = setInterval(() => { s++; send({ pan: s % 2 ? 0.35 : 0.65 }); if (s > 5) stopAnim(); }, 900); } },
          { k: 'tilt', t: '↕ Subir y bajar', q: '¿Sube y baja?', run: () => { stopAnim(); let s = 0; send({ dim: 1, color: '#ffffff', pan: 0.5 }); anim = setInterval(() => { s++; send({ tilt: s % 2 ? 0.3 : 0.7 }); if (s > 5) stopAnim(); }, 900); } }] : []),
        ...(colorful ? [{ k: 'color', t: '🔴 Poner en rojo', q: '¿Está en rojo?', run: () => { stopAnim(); send({ dim: 1, color: '#ff0000' }); } }] : []),
        ...(gobo ? [{ k: 'gobo', t: '✳ Poner el gobo 1', q: '¿Sale un dibujo (gobo)?', run: () => { stopAnim(); send({ dim: 1, color: '#ffffff', gobo: 1 }); } }] : []),
        ...(strobeCh ? [{ k: 'strobe', t: '✴ Estrobo seco (4 por segundo)', q: '¿Hace unos 4 destellos por segundo?', run: () => { stopAnim(); window.tsl.dmx.start({ effect: 'strobe', fixtures: [fx.id], color: '#ffffff', rate: 4, intensity: 100, duration: 6 }); } }] : []),
      ];
      const done = tests.every(x => ans[x.k] === true);
      const altBtn = prof.alt && D.profile(prof.alt) ? `<button type="button" data-a="alt">🔁 Probar la otra versión de la tabla</button>` : '';
      const tips = {
        light: `Comprueba: 1) el aparato tiene la dirección <b>${fx.addr}</b> y el modo de <b>${n} canales</b>; 2) el cable va del PC al <b>DMX IN</b>; 3) arriba pone <b>● Conectada</b>. Si todo está bien, prueba esto: <button type="button" data-a="shutter">🔆 Abrir el obturador al máximo</button> ${altBtn}`,
        move: `Si se ha movido otra cosa (el color, el gobo…), el orden de canales no es el de tu aparato. ${altBtn || 'Revisa el modo de canales en su menú o pega la tabla del manual.'} Si no se mueve nada: mira que el modo sea DMX y no «auto» o «sonido».`,
        tilt: `Revisa que el modo de canales del menú sea <b>${n}</b>. ${altBtn}`,
        color: `${has('colorWheel') ? 'Si sale otro color, ajusta los valores de la rueda: <button type="button" data-a="wheel">🎨 Ajustar rueda y gobos</button>' : 'Revisa el modo de canales.'} ${altBtn}`,
        gobo: `Ajusta los valores de los gobos: <button type="button" data-a="wheel">🎨 Ajustar rueda y gobos</button> ${altBtn}`,
        strobe: `Cuenta los destellos durante unos segundos y dime cómo va: <button type="button" data-st="fast">Va más rápido</button> <button type="button" data-st="slow">Va más lento</button> Después vuelve a pulsar «✴ Estrobo seco».`,
      };
      dlg.innerHTML = `<form method="dialog" class="dlg wide"><header>▶ Poner en marcha · ${esc(fx.name)}</header><div class="body">
        <h4>1 · En el aparato</h4><ol class="wz">${setup.map(t => `<li>${t}</li>`).join('')}</ol>
        <div class="hint">Aparato: <b>${esc(D.profileName(fx.profile))}</b> · dirección <b>${fx.addr}</b> (canales ${fx.addr}–${Number(fx.addr) + n - 1}).</div>
        <h4>2 · Cable e interfaz</h4>
        <div class="inline"><span id="wzState" style="flex:1">${D.statusHtml()}</span>${D.status.connected ? '' : '<button type="button" data-a="conn" class="danger">Conectar</button>'}</div>
        <div class="hint">PC → interfaz USB-DMX → <b>DMX IN</b> del aparato. Si hay más, su DMX OUT al DMX IN del siguiente y el terminador en el último.</div>
        <h4>3 · Pruebas de un clic</h4>
        <div class="wzt">${tests.map(x => `<div class="inline wzrow ${ans[x.k] === true ? 'ok' : ans[x.k] === false ? 'bad' : ''}" data-k="${x.k}"><button type="button" data-run="${x.k}" style="min-width:200px">${x.t}</button><span style="flex:1">${x.q}</span><button type="button" data-yes="${x.k}">✔ Sí</button><button type="button" data-no="${x.k}">✖ No</button></div>${ans[x.k] === false ? `<div class="hint wztip">${tips[x.k]}</div>` : ''}`).join('')}</div>
        ${tip ? `<div class="hint" style="color:var(--orange)">${tip}</div>` : ''}
        ${done ? '<div class="wzdone">✔ Lista para usar. Ya puedes usarla en botones «Luz DMX», salas, shows y en el panel de cabezas.</div>' : ''}
      </div><footer><button value="ok" class="danger">${done ? 'Terminar' : 'Cerrar'}</button></footer></form>`;
      const q = (s) => dlg.querySelector(s);
      q('[data-a=conn]')?.addEventListener('click', async () => { D.status = await T().connect(); D.sync(); draw(); });
      dlg.querySelectorAll('[data-run]').forEach(b => b.onclick = () => tests.find(x => x.k === b.dataset.run).run());
      dlg.querySelectorAll('[data-yes]').forEach(b => b.onclick = () => { ans[b.dataset.yes] = true; tip = ''; if (tests.every(x => ans[x.k] === true)) { fx.ready = true; api.dirty(); } draw(); });
      dlg.querySelectorAll('[data-no]').forEach(b => b.onclick = () => { ans[b.dataset.no] = false; fx.ready = false; draw(); });
      dlg.querySelectorAll('[data-a=alt]').forEach(b => b.onclick = () => {
        fx.profile = prof.alt; api.dirty(); D.sync(); for (const k in ans) delete ans[k];
        tip = `🔁 Cambiado a «${esc(D.profileName(fx.profile))}». Vuelve a hacer las pruebas.`; neutral(); draw();
      });
      dlg.querySelectorAll('[data-a=wheel]').forEach(b => b.onclick = () => D.wheelDialog(fx, () => draw()));
      // Calibrar el estrobo propio: se cambia el tramo de destellos por segundo de su canal (copia propia del modelo).
      dlg.querySelectorAll('[data-st]').forEach(b => b.onclick = () => {
        const k = ch.findIndex(c => c.role === 'shutter' && c.strobe); if (k < 0) return;
        let pid = fx.profile; const copy = structuredClone(prof); copy.channels = chans(copy);
        if (!C.custom[pid]) { pid = 'own:' + api.uid(); copy.name = prof.name + ' (ajustado)'; }
        const [lo, hi] = copy.channels[k].strobeHz || [1, 20]; const f2 = b.dataset.st === 'fast' ? 1.35 : 1 / 1.35;
        copy.channels[k].strobeHz = [lo, Math.max(3, Math.min(80, Math.round(hi * f2 * 10) / 10))];
        C.custom[pid] = copy; fx.profile = pid; api.dirty(); D.sync(); delete ans.strobe;
        tip = `✴ Ajustado (${b.dataset.st === 'fast' ? 'más lento' : 'más rápido'}). Vuelve a pulsar «✴ Estrobo seco» y cuenta otra vez.`; draw();
      });
      q('[data-a=shutter]')?.addEventListener('click', () => {
        const k = ch.findIndex(c => c.role === 'shutter');
        if (k < 0) { tip = 'Este aparato no tiene canal de obturador: revisa la dirección, el modo y el cable.'; draw(); return; }
        send({ dim: 1, color: '#ffffff', raw: { [k]: 255 } });
        api.confirm?.('¿Se ha encendido ahora?').then(ok => {
          send({ raw: { [k]: null } });
          if (!ok) { tip = 'Sigue sin encenderse: revisa la dirección, el modo, el cable y que arriba ponga «Conectada».'; draw(); return; }
          let pid = fx.profile; const copy = structuredClone(prof); copy.channels = chans(copy);
          if (!C.custom[pid]) { pid = 'own:' + api.uid(); copy.name = prof.name + ' (ajustado)'; }
          Object.assign(copy.channels[k], { open: 255 }); C.custom[pid] = copy; fx.profile = pid; api.dirty(); D.sync();
          ans.light = true; tip = '✔ Guardado: este aparato necesita el obturador abierto al máximo.'; draw();
        });
      });
    };
    draw(); document.body.appendChild(dlg);
    const poll = setInterval(async () => { const el = dlg.querySelector('#wzState'); if (!el) return; D.status = await T().status(); el.innerHTML = D.statusHtml(); }, 1500);
    dlg.onclose = () => { clearInterval(poll); neutral(); D.sync(); dlg.remove(); onDone?.(); api.onChange?.(); };
    dlg.showModal();
  };
  // ---------- Añadir aparatos: biblioteca por marca y modelo ----------
  const addFixtures = (profileId, prof, name, count) => {
    const C = cfg(); if (prof) C.custom[profileId] = prof;
    const added = [];
    for (let k = 0; k < count; k++) { const n = C.fixtures.length; const fx = { id: api.uid(), name: count > 1 ? `${name} ${k + 1}` : name, profile: profileId, addr: nextAddr(), color: api.COLORS[(n + 3) % api.COLORS.length] }; C.fixtures.push(fx); added.push(fx); }
    api.dirty(); D.sync(); return added;
  };
  D.libraryDialog = (onDone) => {
    const dlg = document.createElement('dialog'); dlg.className = 'modal';
    dlg.innerHTML = `<form method="dialog" class="dlg wide"><header>＋ <em>Luz nueva</em> · buscar, configurar y poner en marcha</header><div class="body">
      <div class="hint">1) Escribe la marca y el modelo (o pega el enlace de Amazon). 2) Elige tu aparato y el modo de canales. 3) El programa le pone una dirección libre y te guía para dejarlo funcionando.</div>
      <div class="inline"><input type="search" id="libQ" placeholder="Marca y modelo (uking 50w, stairville, par, humo…) o pega el enlace de Amazon" style="flex:1" autofocus><label class="inline">cuántos <input type="number" id="libN" min="1" max="16" value="1" style="width:56px"></label></div>
      <div id="libRes" class="list liblist"></div>
      <div class="inline"><button type="button" data-a="web" title="Busca en la biblioteca completa de Open Fixture Library (Internet)">🌐 Buscar en Internet</button><button type="button" data-a="manual" title="Abre en el navegador la búsqueda del manual con la tabla de canales">📄 Buscar el manual</button><span id="libWeb" class="hint" style="flex:1"></span></div>
      <div id="libWebRes" class="list liblist" style="display:none"></div>
      <div id="libPick"></div>
      <div class="hint">Biblioteca: modelos incluidos, <b>Open Fixture Library</b> (gratuita, licencia MIT) y los aparatos de <b>QLC+</b> si está instalado en este PC. Muchas marcas de Amazon venden el mismo aparato con otro nombre: si no encuentras el tuyo, busca por tipo y vatios («spot 60w») o pega la tabla de canales del manual.</div>
    </div><footer><button type="button" class="left" data-a="table">📋 Pegar la tabla del manual…</button><button value="cancel">Cerrar</button></footer></form>`;
    document.body.appendChild(dlg);
    const q = (x) => dlg.querySelector(x); let timer = 0;
    const row = (f, i, k = 'i') => `<div class="li" data-${k}="${i}">${f.web ? '🌐 ' : ''}<b>${esc(f.maker)}</b> ${esc(f.model)} <span class="hint">${esc((f.cats || []).join(', '))}${f.modes.length ? ' · ' + f.modes.map(m => esc(m.name) + ' (' + m.n + ' can.)').join(' · ') : ''}</span></div>`;
    let webList = [];
    const web = async (auto) => {
      const text = q('#libQ').value.trim(); if (!text) { q('#libWeb').textContent = 'Escribe antes la marca y el modelo.'; return; }
      q('#libWeb').textContent = '🌐 Buscando en Internet…';
      const r = await T().libWeb(text);
      if (!r?.ok) { q('#libWeb').textContent = `No se pudo buscar en Internet${r?.error ? ' (' + r.error + ')' : ''}. Comprueba la conexión o usa «📄 Buscar el manual».`; return; }
      webList = r.list; const box = q('#libWebRes');
      box.style.display = webList.length ? '' : 'none';
      box.innerHTML = webList.map((f, i) => row(f, i, 'w')).join('');
      box.querySelectorAll('[data-w]').forEach(el => el.onclick = () => pick(webList[Number(el.dataset.w)]));
      q('#libWeb').textContent = webList.length ? `🌐 ${webList.length} más en Internet (de ${r.total} aparatos).` : (auto ? '' : `🌐 Tampoco está en Internet (${r.total} aparatos). Pulsa «📄 Buscar el manual» y pega su tabla de canales.`);
    };
    const find = async () => {
      const list = await T().libSearch(q('#libQ').value.trim());
      q('#libRes').innerHTML = list.map((f, i) => `<div class="li" data-i="${i}"><b>${esc(f.maker)}</b> ${esc(f.model)} <span class="hint">${esc((f.cats || []).join(', '))}${f.modes.length ? ' · ' + f.modes.map(m => esc(m.name) + ' (' + m.n + ' can.)').join(' · ') : ''}</span></div>`).join('') || '<div class="hint">No hay resultados. Prueba con menos palabras o pega la tabla de canales del manual.</div>';
      q('#libRes').querySelectorAll('[data-i]').forEach(el => el.onclick = () => pick(list[Number(el.dataset.i)]));
      q('#libWebRes').style.display = 'none'; q('#libWeb').textContent = '';
      if (!list.length && q('#libQ').value.trim().length > 3) web(true);
    };
    const pick = async (f) => {
      const full = await T().libGet(f.id); if (!full || full.error) return api.status('No se pudo leer el aparato: ' + (full?.error || ''));
      let modes = full.modes || [];
      if (full.qxf) { try { const d = parseQxf(full.qxf); modes = d.modes.map(m => ({ name: m.name, channels: m.channels })); } catch (e) { return api.status('No se pudo leer: ' + e.message); } }
      q('#libPick').innerHTML = `<h4>${esc(f.maker)} ${esc(f.model)}</h4><div class="hint">¿Qué modo tiene puesto el aparato? (en su pantalla o en el manual: «9CH», «11CH»…). En las cabezas móviles elige el de más canales: trae el movimiento fino y suave.</div>
        <div class="inline" style="flex-wrap:wrap">${modes.map((m, i) => `<button type="button" data-m="${i}" ${i === modes.length - 1 ? 'class="danger"' : ''}>${esc(m.name)} · ${m.channels.length} canales</button>`).join('')}</div>
        <div class="hint">${modes.map(m => `<b>${esc(m.name)}</b>: ${m.channels.map((c, k) => (k + 1) + ' ' + esc(D.info.roles[c.role] || c.role)).join(', ')}`).join('<br>')}</div>`;
      q('#libPick').querySelectorAll('[data-m]').forEach(b => b.onclick = () => {
        const m = modes[Number(b.dataset.m)]; const n = Math.max(1, Math.min(16, Number(q('#libN').value) || 1));
        const model = full.model || f.model;
        const added = f.id.startsWith('tsl:') ? addFixtures(m.pid || f.id.slice(4), null, (f.maker !== 'Incluido' ? f.maker + ' ' : '') + model.split(' · ')[0], n)
          : addFixtures((f.id.replace(/^oflweb:/, 'ofl:') + '#' + m.name).replace(/\s+/g, '-').toLowerCase(), { name: `${f.maker} ${model} · ${m.name}`, channels: m.channels }, model, n);
        api.status(`✔ Añadido: ${f.maker} ${model} (${m.channels.length} canales)${n > 1 ? ' × ' + n : ''}. Ahora te guío para ponerlo en marcha.`);
        dlg.close(); if (added[0]) D.setupWizard(added[0]);
      });
      q('#libPick').scrollIntoView({ block: 'nearest' });
    };
    q('#libQ').oninput = () => { clearTimeout(timer); timer = setTimeout(find, 150); };
    q('[data-a=table]').onclick = () => { dlg.close(); D.tableDialog(onDone); };
    q('[data-a=web]').onclick = () => web(false);
    q('[data-a=manual]').onclick = () => { const t = q('#libQ').value.trim(); if (!t) return api.status('Escribe antes la marca y el modelo.'); window.open('https://www.google.com/search?q=' + encodeURIComponent(`${/^https?:/.test(t) ? t : t + ' manual'} DMX channel chart pdf`), '_blank'); api.status('📄 Búsqueda del manual abierta en el navegador. Copia la tabla de canales y pégala con «📋 Pegar la tabla del manual».'); };
    dlg.onclose = () => { dlg.remove(); onDone?.(); };
    dlg.showModal(); find();
  };
  // Pegar la tabla de canales del manual («1 Pan», «CH2: Pan fino»…). Cada canal se puede corregir.
  D.tableDialog = (onDone) => {
    const dlg = document.createElement('dialog'); dlg.className = 'modal'; let list = []; let name = 'Mi cabeza móvil';
    const draw = () => {
      dlg.innerHTML = `<form method="dialog" class="dlg wide"><header>📋 Aparato desde la <em>tabla de canales</em></header><div class="body">
        <div class="hint">Copia del manual la tabla de canales del modo que vas a usar (una línea por canal: «1 Pan», «CH2 Pan fino», «3: Tilt»…) y pégala aquí. Si el manual es una foto, escríbela tal cual: el programa entiende español e inglés.</div>
        <div class="form"><label>Nombre</label><input type="text" id="tbName" value="${esc(name)}">
          <label>Tabla</label><textarea id="tbText" rows="7" placeholder="1 Pan\n2 Pan fino\n3 Tilt\n4 Tilt fino\n5 Velocidad pan/tilt\n6 Dimmer\n7 Estrobo\n8 Color\n9 Gobo\n10 Auto\n11 Reset"></textarea>
          <label></label><button type="button" data-a="parse">🔍 Reconocer canales</button></div>
        ${list.length ? `<div class="form">${list.map((c, i) => `<label>Canal ${i + 1}</label><div class="inline"><span class="hint" style="width:180px">${esc(c.name || '')}</span><select data-i="${i}" style="flex:1">${Object.entries(D.info.roles).map(([k, v]) => `<option value="${k}" ${k === c.role ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select><button type="button" data-del="${i}">✕</button></div>`).join('')}<label></label><button type="button" data-a="addc">+ Canal</button></div>` : ''}
      </div><footer><button value="cancel">Cancelar</button><button value="ok" class="danger" ${list.length ? '' : 'disabled'}>Añadir aparato</button></footer></form>`;
      const q = (x) => dlg.querySelector(x);
      q('#tbName').oninput = () => { name = q('#tbName').value; };
      q('[data-a=parse]').onclick = async () => { const t = q('#tbText').value; list = (await T().libTable(t)).map(c => ({ role: c.role, name: c.name })); if (!list.length) api.status('No reconozco la tabla: pon una línea por canal empezando por su número.'); draw(); q('#tbText').value = t; };
      dlg.querySelectorAll('select[data-i]').forEach(x => x.onchange = () => { list[Number(x.dataset.i)].role = x.value; });
      dlg.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { list.splice(Number(b.dataset.del), 1); draw(); });
      q('[data-a=addc]')?.addEventListener('click', () => { list.push({ role: 'other', name: '' }); draw(); });
    };
    draw(); document.body.appendChild(dlg);
    dlg.onclose = () => {
      if (dlg.returnValue === 'ok' && list.length) {
        const chans2 = list.map(c => { const o = { role: c.role, name: c.name }; if (c.role === 'colorWheel') o.slots = D.info.profiles.find(p => p.id === 'uking50-11')?.channels.find(x => x.role === 'colorWheel')?.slots; if (c.role === 'gobo') o.slots = D.info.profiles.find(p => p.id === 'uking50-11')?.channels.find(x => x.role === 'gobo')?.slots; if (c.role === 'shutter') { o.open = 0; o.closed = 0; } return o; });
        const added = addFixtures('own:' + api.uid(), { name, channels: chans2, approx: chans2.some(c => c.slots) }, name, 1);
        api.status('✔ Aparato añadido. Ahora te guío para ponerlo en marcha.');
        if (added[0]) setTimeout(() => D.setupWizard(added[0]), 0);
      }
      dlg.remove(); onDone?.();
    };
    dlg.showModal();
  };
  // Rueda de colores y gobos: valor DMX de cada hueco, con prueba en directo.
  D.wheelDialog = (fx, onDone) => {
    const C = cfg(); const src = D.profile(fx.profile); if (!src) return;
    let pid = fx.profile; let prof = structuredClone(src);
    if (!C.custom[pid]) { pid = 'own:' + api.uid(); prof.name = src.name + ' (ajustado)'; }
    prof.channels = chans(prof);
    const dlg = document.createElement('dialog'); dlg.className = 'modal';
    const rows = (role) => { const ch = prof.channels.find(c => c.role === role); return ch?.slots ? ch.slots.map((s, i) => `<div class="inline"><button type="button" data-try="${role}:${i}" title="Probar">▶</button>${role === 'colorWheel' ? `<input type="color" data-c="${i}" value="${s.color || '#ffffff'}">` : ''}<input type="text" data-n="${role}:${i}" value="${esc(s.name)}" style="flex:1"><label class="inline">valor <input type="number" data-v="${role}:${i}" min="0" max="255" value="${s.v}" style="width:64px"></label></div>`).join('') : '<div class="hint">No tiene.</div>'; };
    dlg.innerHTML = `<form method="dialog" class="dlg wide"><header>🎨 Rueda de colores y gobos · ${esc(fx.name)}</header><div class="body">
      <div class="hint">Pulsa ▶ para que la cabeza ponga ese hueco. Si sale otro color o gobo, cambia el valor (en el manual vienen los tramos: «0–15 blanco, 16–31 rojo…»; pon un número del medio del tramo).</div>
      <div class="cols2"><div><h4>Colores</h4>${rows('colorWheel')}</div><div><h4>Gobos</h4>${rows('gobo')}</div></div>
    </div><footer><button value="cancel">Cancelar</button><button value="ok" class="danger">Guardar</button></footer></form>`;
    document.body.appendChild(dlg);
    const read = () => { for (const role of ['colorWheel', 'gobo']) { const ch = prof.channels.find(c => c.role === role); ch?.slots?.forEach((s, i) => { s.v = Math.max(0, Math.min(255, Number(dlg.querySelector(`[data-v="${role}:${i}"]`).value) || 0)); s.name = dlg.querySelector(`[data-n="${role}:${i}"]`).value; if (role === 'colorWheel') { const c = dlg.querySelector(`[data-c="${i}"]`).value; s.color = /^#?ffffff$/i.test(c) ? null : c; } }); } };
    dlg.querySelectorAll('[data-try]').forEach(b => b.onclick = () => {
      read(); const [role, i] = b.dataset.try.split(':'); const k = prof.channels.findIndex(c => c.role === role);
      T().set(fx.id, { dim: 1, raw: { [k]: prof.channels[k].slots[Number(i)].v } });
    });
    dlg.onclose = () => {
      const k1 = prof.channels.findIndex(c => c.role === 'colorWheel'), k2 = prof.channels.findIndex(c => c.role === 'gobo');
      T().set(fx.id, { raw: { [k1]: null, [k2]: null } });
      if (dlg.returnValue === 'ok') { read(); C.custom[pid] = prof; fx.profile = pid; api.dirty(); D.sync(); api.status('🎨 Rueda y gobos guardados'); }
      dlg.remove(); onDone?.();
    };
    dlg.showModal();
  };
  return D;
}
