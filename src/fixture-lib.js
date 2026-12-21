// Biblioteca de aparatos DMX (v0.18): convierte las fichas de Open Fixture Library (MIT, open-fixture-library.org)
// al formato del programa (papel de cada canal, rueda de colores y gobos) y busca por marca y modelo.
// También lee la tabla de canales pegada desde un manual («1 Pan, 2 Pan fino, 3 Tilt…»).
// © Sergio Moral. Todos los derechos reservados.
'use strict';

const COLOR_ROLE = { Red: 'red', Green: 'green', Blue: 'blue', White: 'white', 'Warm White': 'white', 'Cold White': 'white', Amber: 'amber', UV: 'uv' };
const mid = (r) => Math.round((r[0] + r[1]) / 2);

// Una ficha OFL -> { maker, model, cats, modes: [{ name, channels: [canal] }] }  (null si no se puede usar)
function convertOfl(fx, maker) {
  if (!fx || fx.redirectTo || !Array.isArray(fx.modes)) return null;
  const avail = fx.availableChannels || {}; const wheels = fx.wheels || {};
  const fineOf = new Map();
  for (const [name, ch] of Object.entries(avail)) (ch.fineChannelAliases || []).forEach((a, k) => { if (k === 0) fineOf.set(a, name); });
  const caps = (ch) => ch?.capabilities || (ch?.capability ? [{ dmxRange: [0, 255], ...ch.capability }] : []);
  const conv = (name) => {
    if (fineOf.has(name)) { const base = caps(avail[fineOf.get(name)])[0]?.type; return { role: base === 'Pan' ? 'panFine' : base === 'Tilt' ? 'tiltFine' : 'other', name, def: 0 }; }
    const ch = avail[name]; if (!ch) return null;
    const list = caps(ch); const types = list.map(c => c.type); const main = types[0];
    const noFn = list.find(c => c.type === 'NoFunction');
    const o = { name };
    if (types.includes('Pan') && !types.includes('Tilt')) o.role = 'pan';
    else if (types.includes('Tilt') && !types.includes('Pan')) o.role = 'tilt';
    else if (main === 'Intensity' && list.length <= 2) o.role = 'dimmer';
    else if (main === 'ColorIntensity' && COLOR_ROLE[list[0].color]) o.role = COLOR_ROLE[list[0].color];
    else if (types.includes('PanTiltSpeed')) { o.role = 'ptSpeed'; const c = list.find(x => x.type === 'PanTiltSpeed'); o.def = /slow/i.test(c.speedStart || '') ? 255 : 0; }
    else if (types.includes('ShutterStrobe')) {
      o.role = 'shutter';
      const open = list.find(c => c.type === 'ShutterStrobe' && c.shutterEffect === 'Open');
      const closed = list.find(c => c.type === 'ShutterStrobe' && c.shutterEffect === 'Closed');
      const strobe = list.find(c => c.type === 'ShutterStrobe' && c.shutterEffect === 'Strobe' && c.dmxRange[1] - c.dmxRange[0] > 10);
      o.open = open ? mid(open.dmxRange) : (noFn ? noFn.dmxRange[0] : 255); o.closed = closed ? closed.dmxRange[0] : 0;
      if (strobe) o.strobe = strobe.dmxRange;
    } else if (types.includes('WheelSlot')) {
      const wheelName = list.find(c => c.type === 'WheelSlot').wheel || name; const w = wheels[wheelName];
      const isColor = w?.slots?.some(s => s.type === 'Color') || /colou?r/i.test(name);
      o.role = isColor ? 'colorWheel' : (/gobo/i.test(name) || w?.slots?.some(s => /Gobo/.test(s.type)) ? 'gobo' : 'other');
      const slots = [];
      for (const c of list) {
        if (c.type !== 'WheelSlot' || c.slotNumber == null || !Number.isInteger(Number(c.slotNumber))) continue;
        const s = w?.slots?.[Number(c.slotNumber) - 1];
        if (o.role === 'colorWheel') slots.push({ v: mid(c.dmxRange), name: s?.name || (s?.type === 'Open' ? 'Blanco' : 'Color ' + c.slotNumber), color: s?.type === 'Color' ? (s.colors?.[0] || null) : null });
        else slots.push({ v: mid(c.dmxRange), name: s?.type === 'Open' ? 'Sin gobo' : (s?.name || 'Gobo ' + (Number(c.slotNumber) - 1)) });
      }
      if (slots.length) o.slots = slots; o.def = slots[0]?.v ?? 0;
    } else if (main === 'Zoom') o.role = 'zoom';
    else if (main === 'Focus') { o.role = 'focus'; o.def = 128; }
    else if (types.includes('Fog') || types.includes('FogOutput')) o.role = 'smoke';
    else if (main === 'Prism') { o.role = 'prism'; o.def = noFn ? noFn.dmxRange[0] : 0; }
    else if (types.includes('Maintenance') && !noFn) { o.role = 'reset'; o.def = 0; }
    else { o.role = 'other'; o.def = noFn ? noFn.dmxRange[0] : 0; }
    if (o.role === 'dimmer' && ch.defaultValue != null) delete o.def;
    return o;
  };
  const modes = [];
  for (const m of fx.modes) {
    if (!Array.isArray(m.channels) || m.channels.some(c => typeof c !== 'string')) continue;
    const chans = m.channels.map(conv); if (chans.some(c => !c)) continue;
    modes.push({ name: m.shortName || m.name, long: m.name, channels: chans });
  }
  if (!modes.length) return null;
  return { maker, model: fx.name, cats: fx.categories || [], modes };
}

// Búsqueda por palabras (marca, modelo, tipo, vatios…), sin tildes.
const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 .+\-\/]/g, '');
const CAT_ES = { 'Moving Head': 'cabeza movil moving head', 'Color Changer': 'foco color par', Strobe: 'estrobo', Smoke: 'humo niebla', Hazer: 'humo niebla hazer', Dimmer: 'regulador', Scanner: 'scanner escaner', Laser: 'laser', 'Pixel Bar': 'barra', Effect: 'efecto', Fan: 'ventilador', Blinder: 'cegadora' };
function search(list, q, max = 60) {
  const words = norm(q).split(/\s+/).filter(Boolean);
  const scored = [];
  for (const f of list) {
    const hay = norm(`${f.maker} ${f.model} ${(f.cats || []).map(c => c + ' ' + (CAT_ES[c] || '')).join(' ')} ${(f.aka || []).join(' ')}`);
    if (!words.every(w => hay.includes(w))) continue;
    const name = norm(f.maker + ' ' + f.model);
    scored.push([words.filter(w => name.includes(w)).length * 10 + (f.featured ? 50 : 0) - name.length / 100, f]);
  }
  return scored.sort((a, b) => b[0] - a[0]).slice(0, max).map(x => x[1]);
}

// Tabla de canales copiada de un manual. Acepta «1 Pan», «CH1: Pan 540°», «Canal 2 - Pan fino», «3. Tilt»…
const WORDS = [
  [/pan.*(fin|fine|16)|fin.*pan/i, 'panFine'], [/tilt.*(fin|fine|16)|fin.*tilt/i, 'tiltFine'],
  [/(velocidad|speed).*(pan|tilt|p\/t|xy|mov)|(pan|p\/t|xy).*(velocidad|speed)|vector/i, 'ptSpeed'],
  [/\bpan\b|giro horizontal|horizontal/i, 'pan'], [/\btilt\b|vertical|inclinaci/i, 'tilt'],
  [/estrob|strob|shutter|obturador/i, 'shutter'], [/gobo/i, 'gobo'], [/rueda.*color|colou?r ?wheel|^colou?r$|^color\b(?!.*(rojo|red))/i, 'colorWheel'],
  [/master|dimmer|intensidad|brillo|atenuac/i, 'dimmer'], [/\brojo\b|\bred\b|^r$/i, 'red'], [/\bverde\b|\bgreen\b|^g$/i, 'green'], [/\bazul\b|\bblue\b|^b$/i, 'blue'],
  [/\bblanco\b|\bwhite\b|^w$/i, 'white'], [/[aá]mbar|amber/i, 'amber'], [/\buv\b|ultravioleta/i, 'uv'], [/zoom/i, 'zoom'], [/focus|enfoque|nitidez/i, 'focus'], [/prism/i, 'prism'],
  [/reset|reinic/i, 'reset'], [/humo|smoke|fog|niebla/i, 'smoke'], [/ventilad|fan\b/i, 'fan'], [/auto|sonido|sound|programa|funci[oó]n|macro|mode|modo|effect|efecto/i, 'other'],
];
function parseChannelTable(text) {
  const out = []; const seen = new Set();
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.trim(); if (!line) continue;
    const m = /^(?:ch(?:annel)?|canal|c)?\s*(\d{1,2})\s*[:.)\-–\s]\s*(.+)$/i.exec(line); if (!m) continue;
    const n = Number(m[1]); if (n < 1 || n > 64 || seen.has(n)) continue;
    const desc = m[2].replace(/\s+/g, ' ').trim();
    const hit = WORDS.find(([re]) => re.test(desc)); seen.add(n);
    out.push({ n, name: desc.slice(0, 40), role: hit ? hit[1] : 'other' });
  }
  // «Velocidad» a secas en un aparato con pan/tilt es la velocidad del movimiento.
  if (out.some(c => c.role === 'pan')) for (const c of out) if (c.role === 'other' && /^(velocidad|speed)\b/i.test(c.name) && !/(color|gobo|strob|auto|program|efect|effect)/i.test(c.name)) c.role = 'ptSpeed';
  return out.sort((a, b) => a.n - b.n);
}

// Búsqueda flexible (v0.21): para textos largos como el título de Amazon. Puntúa cada palabra que coincide
// (la marca vale doble) y devuelve los que tengan al menos 2 puntos.
const STOP = new Set(['led', 'light', 'lights', 'luz', 'luces', 'dmx', 'dmx512', '512', 'with', 'and', 'for', 'the', 'con', 'para', 'por', 'de', 'del', 'la', 'el', 'los', 'las', 'y', 'dj', 'stage', 'disco', 'party', 'parties', 'set', 'pack', 'pcs', 'sound', 'activated', 'control', 'wedding', 'club', 'show', 'live', 'church', 'bar', 'ktv']);
function searchLoose(list, q, max = 60) {
  const words = [...new Set(norm(q).split(/[\s\/]+/).filter(w => w.length >= 2 && !STOP.has(w)))].slice(0, 12);
  if (!words.length) return [];
  const scored = [];
  for (const f of list) {
    const maker = norm(f.maker).replace(/\s+/g, ''); const name = norm(`${f.model} ${(f.cats || []).map(c => c + ' ' + (CAT_ES[c] || '')).join(' ')}`);
    let sc = 0; for (const w of words) { if (maker && (maker === w || maker.includes(w) && w.length >= 4)) sc += 2; else if (name.includes(w)) sc += 1; }
    if (sc >= 2) scored.push([sc + (f.featured ? 0.5 : 0) - name.length / 1000, f]);
  }
  return scored.sort((a, b) => b[0] - a[0]).slice(0, max).map(x => x[1]);
}
// Texto de búsqueda a partir de un enlace de tienda (Amazon: el título va en la dirección, antes de /dp/).
function queryFromUrl(text) {
  const t = String(text || '').trim(); if (!/^https?:\/\//i.test(t)) return t;
  try {
    const u = new URL(t); const parts = u.pathname.split('/').filter(Boolean).map(x => decodeURIComponent(x));
    const dp = parts.findIndex(x => /^(dp|gp)$/i.test(x));
    const slug = dp > 0 ? parts[dp - 1] : parts.filter(x => /[a-z].*-.*[a-z]/i.test(x)).sort((a, b) => b.length - a.length)[0];
    return slug ? slug.replace(/[-_+]+/g, ' ').replace(/`/g, '') : '';
  } catch { return ''; }
}

module.exports = { convertOfl, search, searchLoose, queryFromUrl, parseChannelTable, norm };
