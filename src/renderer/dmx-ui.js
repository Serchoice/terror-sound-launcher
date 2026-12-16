// DMX en la interfaz (v0.17): interfaz USB, aparatos, panel en directo, botones de luz DMX y
// efectos de secuencias, shows y luces que siguen al sonido.
// © Sergio Moral. Todos los derechos reservados.
const T = () => window.tsl.dmx;
const GROUPS = { base: '🎨 Básicos', terror: '🩸 Terror', strobe: '✴ Estrobos', ambient: '🌿 Ambiente', party: '🪩 Fiesta', smoke: '🌫 Humo', move: '🎯 Cabezas móviles' };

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
  const cfg = () => { const p = api.state.project; p.dmx ||= {}; p.dmx.fixtures ||= []; p.dmx.custom ||= {}; p.dmx.positions ||= []; p.dmx.base ||= {}; return p.dmx; };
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
  D.statusHtml = () => D.status.connected ? `<b style="color:#3fbf5f">● Conectada</b> · ${esc(D.status.port || '')}` : `<b style="color:var(--red)">● Sin conectar</b>${D.status.error ? ' · ' + esc(D.status.error) : ''}`;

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
  D.effectOptions = (sel, { kinds = null, withEmpty = '' } = {}) => {
    let h = withEmpty ? `<option value="">${esc(withEmpty)}</option>` : '';
    for (const [g, label] of Object.entries(GROUPS)) {
      const list = D.info.effects.filter(e => e.group === g && (!kinds || kinds.includes(e.kind)));
      if (list.length) h += `<optgroup label="${label}">${list.map(e => `<option value="${e.id}" ${e.id === sel ? 'selected' : ''}>${esc(e.label)}</option>`).join('')}</optgroup>`;
    }
    return h;
  };
  const kindOf = (eff) => D.info.effects.find(e => e.id === eff)?.kind;
  const groupOf = (eff) => D.info.effects.find(e => e.id === eff)?.group;

  // ---------- Lanzar y parar ----------
  D.start = async (owner, c, item) => {
    if (!c?.effect || !T()) return null;
    const ids = D.expand(c.fixtures, item); if (!ids.length) return null;
    const pos = c.posId ? cfg().positions.find(p => p.id === c.posId) : null;
    const o = { ...c, fixtures: ids, pos: pos ? ids.map(id => pos.fixtures?.[id] || null) : undefined, pan: c.pan != null ? c.pan / 100 : undefined, tilt: c.tilt != null ? c.tilt / 100 : undefined, size: c.size != null ? c.size / 100 : undefined, smoke: c.smoke != null ? c.smoke / 100 : undefined };
    const r = await T().start(o);
    if (typeof r !== 'number') { if (r?.error) api.status(r.error); return null; }
    if (owner) { if (!D.owners.has(owner)) D.owners.set(owner, new Set()); D.owners.get(owner).add(r); api.onChange?.(); }
    return r;
  };
  D.stop = (owner) => { const s = D.owners.get(owner); if (!s) return; for (const id of s) T().stop(id); D.owners.delete(owner); api.onChange?.(); };
  D.isRunning = (owner) => (D.owners.get(owner)?.size || 0) > 0;
  D.stopAll = () => { T()?.stopAll(); D.owners.clear(); api.onChange?.(); };

  // ---------- Campos de un botón / paso DMX ----------
  D.fields = (c = {}, { withHold = false, withStop = false } = {}) => `
    <label>Efecto</label><select name="dxEffect">${D.effectOptions(c.effect || (withStop ? '' : 'color'), { withEmpty: withStop ? '— sin luz DMX —' : '' })}</select>
    <label class="dx dx-on">Aparatos</label><div class="inline dx dx-on"><select name="dxFix" style="flex:1">${D.fixtureOptions(c.fixtures, { self: withStop })}</select><button type="button" data-a="dxmulti">Elegir varios…</button></div>
    <label class="dx dx-color">Color</label><div class="inline dx dx-color"><input type="color" name="dxColor" value="${c.color || '#ff0000'}"><span class="hint">blanco puro = también el LED blanco del foco</span></div>
    <label class="dx dx-on">Intensidad · velocidad</label><div class="inline dx dx-on"><input type="range" name="dxInt" min="1" max="100" value="${c.intensity ?? 100}" style="flex:1"> <span class="hint">vel.</span><input type="number" name="dxSpeed" min="0.1" max="5" step="any" value="${c.speed ?? 1}" style="width:64px"></div>
    <label class="dx dx-strobe">Estrobo</label><div class="inline dx dx-strobe"><input type="number" name="dxRate" min="0.5" max="25" step="any" value="${c.rate ?? 10}" style="width:70px"> destellos por segundo · <input type="number" name="dxCount" min="0" step="1" value="${c.count ?? 0}" style="width:64px"> veces <span class="hint">(0 = sin parar)</span></div>
    <label class="dx dx-smoke">Humo</label><div class="inline dx dx-smoke"><input type="number" name="dxSmoke" min="1" max="100" value="${c.smoke ?? 100}" style="width:70px"> % durante <input type="number" name="dxSmokeS" min="0.2" step="any" value="${c.duration || 3}" style="width:70px"> s</div>
    <label class="dx dx-move">Posición</label><div class="inline dx dx-move"><select name="dxPos" style="flex:1"><option value="">Pan y tilt de abajo</option>${cfg().positions.map(p => `<option value="${p.id}" ${p.id === c.posId ? 'selected' : ''}>📍 ${esc(p.name)}</option>`).join('')}</select> pan <input type="number" name="dxPan" min="0" max="100" value="${c.pan ?? 50}" style="width:60px">% tilt <input type="number" name="dxTilt" min="0" max="100" value="${c.tilt ?? 50}" style="width:60px">%</div>
    <label class="dx dx-move">Movimiento</label><div class="inline dx dx-move">tamaño <input type="number" name="dxSize" min="1" max="100" value="${c.size ?? 30}" style="width:60px">% <label class="inline"><input type="checkbox" name="dxLight" ${c.light !== false ? 'checked' : ''}> encender la luz con el color e intensidad</label></div>
    <label class="dx dx-dur">Duración</label><div class="inline dx dx-dur"><input type="number" name="dxDur" min="0" step="any" value="${c.duration || ''}" placeholder="hasta apagar" style="width:110px"> s ${withHold ? `<label class="inline"><input type="checkbox" name="dxHold" ${c.hold ? 'checked' : ''}> solo mientras mantienes pulsado</label>` : ''}</div>
    ${withStop ? `<label class="dx dx-on"></label><label class="inline dx dx-on"><input type="checkbox" name="dxStopWith" ${c.stopWithSound ? 'checked' : ''}> Apagar el efecto cuando termine o pares el sonido</label>` : ''}`;
  D.bind = (dlg) => {
    const f = dlg.querySelector('form');
    const sync = () => {
      const e = f.dxEffect.value; const g = groupOf(e); const k = kindOf(e);
      if (!e) { dlg.querySelectorAll('.dx').forEach(x => { x.style.display = 'none'; }); return; }
      const show = { 'dx-on': true, 'dx-color': g !== 'smoke' && !['off'].includes(e) && !['fire', 'police', 'rainbow', 'flashShort', 'flashLong', 'storm'].includes(e), 'dx-strobe': e === 'strobe', 'dx-smoke': g === 'smoke', 'dx-move': g === 'move', 'dx-dur': g !== 'smoke' && k !== 'once' };
      dlg.querySelectorAll('.dx').forEach(x => { x.style.display = [...x.classList].filter(c => c.startsWith('dx-')).some(c => show[c]) ? '' : 'none'; });
    };
    f.dxEffect.onchange = sync; sync();
    dlg.querySelector('[data-a=dxmulti]').onclick = () => D.pickFixtures(f.dxFix.value === 'all' ? ['all'] : f.dxFix.value.split(','), (ids) => { f.dxFix.innerHTML = D.fixtureOptions(ids); });
    return () => {
      const e = f.dxEffect.value; const g = groupOf(e); const v = f.dxFix.value;
      if (!e) return null;
      return { effect: e, fixtures: v === 'all' ? ['all'] : v.split(','), color: f.dxColor.value, intensity: Number(f.dxInt.value) || 100, speed: Number(f.dxSpeed.value) || 1,
        rate: Number(f.dxRate.value) || 10, count: Number(f.dxCount.value) || 0, smoke: Number(f.dxSmoke.value) || 100,
        duration: g === 'smoke' ? Number(f.dxSmokeS.value) || 3 : Number(f.dxDur.value) || 0,
        posId: f.dxPos.value || '', pan: Number(f.dxPan.value), tilt: Number(f.dxTilt.value), size: Number(f.dxSize.value) || 30, light: f.dxLight.checked,
        hold: f.dxHold ? f.dxHold.checked : undefined, stopWithSound: f.dxStopWith ? f.dxStopWith.checked : undefined };
    };
  };
  D.pickFixtures = (cur, onDone) => {
    if (!cfg().fixtures.length) { api.status('No hay aparatos DMX: añádelos en 🎛 DMX.'); return; }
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
          <button type="button" data-a="ident" title="El aparato parpadea en blanco 3 segundos">👁 Identificar</button><button type="button" data-a="del" title="Quitar">🗑</button></div>`; }).join('') || '<div class="hint">Todavía no hay aparatos.</div>'}</div>
        ${bad.size ? '<div class="hint" style="color:var(--red)">⚠ Hay aparatos que se pisan los canales (o pasan del 512): cambia su dirección.</div>' : ''}
        <div class="inline"><button type="button" data-a="add">+ Añadir aparato</button><button type="button" data-a="qxf">⬇ Importar de QLC+…</button><button type="button" data-a="customp">✎ Modelo propio…</button></div>
        <div class="hint">Tus focos <b>LED36PAR</b>: en el foco pulsa MENU hasta <b>d001</b> (modo de 7 canales) y pon la dirección con UP/DOWN; el segundo foco en <b>d008</b>. Guarda con ENTER. Cabezas móviles y otros aparatos: «Importar de QLC+» abre la biblioteca de aparatos de QLC+ que ya tienes instalada.</div>`;
      const live = `
        <div class="hint">Lo que ajustes aquí es el <b>estado de reposo</b>: cómo quedan los aparatos cuando no hay ningún efecto. Se guarda con el proyecto.</div>
        <div class="dxlive">${C.fixtures.map(f => { const b = C.base[f.id] || {}; const mv = D.isMover(f); const sm = D.isSmoke(f); return `<div class="dxl" data-id="${f.id}" style="--rc:${f.color || '#bf190d'}">
          <div class="dxl-h"><b>${esc(f.name)}</b><button type="button" data-a="ident">👁</button></div>
          ${sm ? `<button type="button" class="dxsmoke" data-a="smoke">🌫 Humo (mantén pulsado)</button>` : `<label>Intensidad <input type="range" data-k="dim" min="0" max="100" value="${Math.round((b.dim ?? 0) * 100)}"></label>
          <label>Color <input type="color" data-k="color" value="${b.color || '#ffffff'}"></label>`}
          ${mv ? `<div class="xy" title="Arrastra: izquierda/derecha = pan, arriba/abajo = tilt"><i style="left:${(b.pan ?? 0.5) * 100}%;top:${(1 - (b.tilt ?? 0.5)) * 100}%"></i></div><div class="hint">pan ${Math.round((b.pan ?? 0.5) * 100)}% · tilt ${Math.round((b.tilt ?? 0.5) * 100)}%</div>` : ''}
        </div>`; }).join('') || '<div class="hint">Añade antes tus aparatos en «Configurar».</div>'}</div>
        <div class="inline"><button type="button" data-a="blackout">⚫ Todo a cero</button><button type="button" data-a="stopfx">⏹ Parar efectos DMX</button>${C.fixtures.some(D.isMover) ? '<button type="button" data-a="savepos">📍 Guardar posición de las cabezas…</button>' : ''}</div>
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
      q('[data-a=add]').onclick = () => { const n = C.fixtures.length; C.fixtures.push({ id: api.uid(), name: 'Foco ' + (n + 1), profile: 'led36par-7', addr: nextAddr(), color: api.COLORS[(n + 3) % api.COLORS.length] }); save(); draw(); };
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
      q('[data-a=customp]').onclick = () => customProfile();
      for (const row of dlg.querySelectorAll('.dxrow')) {
        const f = C.fixtures[Number(row.dataset.i)];
        row.querySelectorAll('[data-k]').forEach(x => x.onchange = () => { f[x.dataset.k] = x.dataset.k === 'addr' ? Math.max(1, Math.min(512, Number(x.value) || 1)) : x.value; save(); draw(); });
        row.querySelector('[data-a=ident]').onclick = () => T().identify(f.id);
        row.querySelector('[data-a=del]').onclick = () => { C.fixtures.splice(C.fixtures.indexOf(f), 1); delete C.base[f.id]; save(); draw(); };
      }
    };
    const customProfile = () => {
      const d2 = document.createElement('dialog'); d2.className = 'modal'; let list = ['dimmer', 'red', 'green', 'blue'];
      const rd = () => {
        d2.innerHTML = `<form method="dialog" class="dlg"><header>✎ Modelo propio</header><div class="body"><div class="form"><label>Nombre</label><input type="text" id="cpName" value="Mi aparato">
          ${list.map((r, i) => `<label>Canal ${i + 1}</label><div class="inline"><select data-i="${i}" style="flex:1">${Object.entries(D.info.roles).map(([k, v]) => `<option value="${k}" ${k === r ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select><button type="button" data-del="${i}">✕</button></div>`).join('')}
          <label></label><button type="button" data-a="addc">+ Canal</button></div><div class="hint">Mira en el manual del aparato qué hace cada canal en el modo que vas a usar.</div></div><footer><button value="cancel">Cancelar</button><button value="ok" class="danger">Guardar</button></footer></form>`;
        d2.querySelectorAll('select[data-i]').forEach(s => s.onchange = () => { list[Number(s.dataset.i)] = s.value; });
        d2.querySelectorAll('[data-del]').forEach(b => b.onclick = () => { list.splice(Number(b.dataset.del), 1); rd(); });
        d2.querySelector('[data-a=addc]').onclick = () => { list.push('other'); rd(); };
      };
      rd(); document.body.appendChild(d2);
      d2.onclose = () => { if (d2.returnValue === 'ok' && list.length) { const id = 'own:' + api.uid(); C.custom[id] = { name: d2.querySelector('#cpName').value.trim() || 'Mi aparato', channels: list.map(r => ({ role: r })) }; save(); draw(); } d2.remove(); };
      d2.showModal();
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
      q('[data-a=savepos]')?.addEventListener('click', async () => {
        const name = await api.prompt('Nombre de la posición (por ejemplo «Puerta», «Público», «Techo»):', 'Posición ' + (C.positions.length + 1)); if (!name) return;
        const fixtures = {}; for (const f of C.fixtures) if (D.isMover(f)) fixtures[f.id] = { pan: C.base[f.id]?.pan ?? 0.5, tilt: C.base[f.id]?.tilt ?? 0.5 };
        C.positions.push({ id: api.uid(), name, fixtures }); api.dirty(); draw(); api.status('📍 Posición guardada: úsala en botones DMX con «Posición».');
      });
      dlg.querySelectorAll('[data-delpos]').forEach(a => a.onclick = (e) => { e.preventDefault(); C.positions.splice(C.positions.findIndex(p => p.id === a.dataset.delpos), 1); api.dirty(); draw(); });
    };
    draw(); document.body.appendChild(dlg);
    dlg.onclose = () => { dlg.remove(); api.onChange?.(); };
    dlg.showModal();
  };
  return D;
}
