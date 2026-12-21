// Lenguaje sencillo en español para crear efectos de luz propios (gratis y sin internet).
// Una orden por línea. Ejemplo:
//   rojo 100%
//   espera 0,5 s
//   apaga
//   espera 0,1-0,4 s
//   parpadeo 6
//   relámpago
//   bucle
// © Sergio Moral. Todos los derechos reservados.

export const COLOR_WORDS = {
  'rojo sangre': '#a00000', 'blanco frío': '#cfe3ff', 'blanco frio': '#cfe3ff', 'blanco cálido': '#ffb46b', 'blanco calido': '#ffb46b',
  rojo: '#ff0000', granate: '#7a0000', naranja: '#ff6a00', ambar: '#ffae00', 'ámbar': '#ffae00', amarillo: '#ffe000', verde: '#2bff00',
  'verde tóxico': '#7dff00', 'verde toxico': '#7dff00', cian: '#00e5ff', turquesa: '#00e5c0', azul: '#0030ff', morado: '#7a00ff', violeta: '#9a00ff',
  rosa: '#ff3c9a', magenta: '#ff00d0', blanco: '#ffffff', 'cálido': '#ffb46b', calido: '#ffb46b', 'frío': '#cfe3ff', frio: '#cfe3ff', fuego: '#ff3c00',
};
const num = (s) => Number(String(s).replace(',', '.'));
const secs = (v, unit = 's') => (/^ms/.test(unit) ? num(v) / 1000 : num(v));

export const HELP = `Una orden por línea:
  rojo 80%            → color e intensidad (rojo, naranja, verde, azul, morado, blanco frío, #ff0000…)
  en 2 s              → fundido (añádelo a la línea: «azul 50% en 2 s»)
  espera 0,5 s        → pausa (o «espera 0,2-1 s» para un tiempo al azar)
  apaga / enciende    → apagar o encender
  3 veces             → repetir esa línea («apaga espera 0,1 s 3 veces»)
  al azar / por turnos → solo una luz al azar / una luz cada vez
  relámpago · parpadeo 8 · latido   → atajos ya hechos
  bucle  o  repetir 4 → el efecto entero se repite
  posición Centro     → cabezas móviles DMX a una escena guardada (añade «en 2 s» para fundir)
  gobo 3              → gobo de las cabezas móviles (0 = sin gobo; «gobo 3 vibrando»)
Solo cabezas móviles:
  pan 30% tilt 70%    → apuntar (pan = izquierda-derecha, tilt = arriba-abajo; con «en 2 s» se mueve despacio)
  posición Puerta a oscuras → se apaga, va allí sin que se vea y aparece
  baile 6 s · círculo 4 s · ocho 4 s · barrido 3 s · temblor 2 s  → movimientos (añade «tamaño 40%», «rápido» o «lento»)
  estrobo 6           → estrobo propio de la cabeza, 6 destellos por segundo («sin estrobo» lo quita)`;

function macro(name, n) {
  if (/^rel[aá]mpago/.test(name)) return [{ on: true, color: '#cfe3ff', bri: 100, wait: 0.09 }, { on: false, wait: 0.06, waitMax: 0.14 }, { on: true, color: '#cfe3ff', bri: 100, wait: 0.12 }];
  if (/^parpadeo/.test(name)) return Array.from({ length: Math.max(1, n || 6) }, () => [{ on: true, bri: 90, wait: 0.04, waitMax: 0.16 }, { on: false, wait: 0.04, waitMax: 0.3 }]).flat();
  if (/^latido/.test(name)) return [{ on: true, color: '#ff0000', bri: 100, wait: 0.14 }, { bri: 15, wait: 0.16 }, { bri: 80, wait: 0.14 }, { bri: 2, fade: 0.4, wait: 0.7 }];
  return null;
}

// Movimientos de cabezas móviles: una lista de puntos (pan/tilt) alrededor del centro con fundidos cortos.
function moveMacro(kind, dur, size, center, speed) {
  const n = kind === 'temblor' ? Math.max(6, Math.round(dur * 10)) : Math.max(8, Math.round(dur * 4 * speed));
  const step = dur / n; const s = size / 2; const [cx, cy] = center; const out = [];
  const r = (k) => ((Math.sin(k * 12.9898 + n) * 43758.5453) % 1 + 1) % 1;
  for (let k = 1; k <= n; k++) {
    const a = (k / n) * 2 * Math.PI * Math.max(1, Math.round(dur * speed / 4));
    let x = cx, y = cy;
    if (kind === 'círculo') { x += s * Math.cos(a); y += s * Math.sin(a); }
    else if (kind === 'ocho') { x += s * Math.sin(a); y += s * Math.sin(2 * a) / 2; }
    else if (kind === 'barrido') x += s * Math.sin(a);
    else if (kind === 'temblor') { x += (r(k) - 0.5) * 0.04 * (size / 0.3); y += (r(k + 50) - 0.5) * 0.04 * (size / 0.3); }
    else { x += s * (r(k) * 2 - 1); y += s * 0.7 * (r(k + 99) * 2 - 1); }
    const c = (v) => Math.round(Math.max(0, Math.min(1, v)) * 1000) / 1000;
    out.push({ pan: c(x), tilt: c(y), fade: step, wait: step });
  }
  out.push({ pan: cx, tilt: cy, fade: step, wait: step });
  return out;
}

// ---------- Sinónimos: se acepta lenguaje más libre y se traduce a la forma corta ----------
const NUMS = { un: 1, uno: 1, una: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10, medio: 0.5 };
const SYN = [
  [/\b(un|uno|una|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\b(?=\s*(segundos?|segs?|s|ms|milisegundos?|veces|%)\b)/g, (m) => String(NUMS[m])],
  [/\b(\d+(?:[.,]\d+)?)\s*(segundos?|segs?|sg)\b/g, '$1 s'],
  [/\b(\d+(?:[.,]\d+)?)\s*(milisegundos?|mseg)\b/g, '$1 ms'],
  [/\bmedio segundo\b/g, '0,5 s'],
  [/\b(esperar|espérate|esperate|pausa de|pausa|durante|aguanta|mantener|mantén|manten)\b/g, 'espera'],
  [/\bespera de\b/g, 'espera'],
  [/\b(fundido de|fundido en|fundir en|fundir|fundido|desvanecer en|desvanecer|poco a poco en|lentamente en|tarda|tardando)\b/g, 'en'],
  [/\b(apagar|apágate|apagate|apague|off|oscuridad)\b/g, 'apaga'],
  [/\b(encender|enciéndete|enciendete|encienda|on)\b/g, 'enciende'],
  [/\b(?:intensidad|brillo|al)\s+(\d{1,3})\s*(%|por ?ciento)?/g, '$1%'],
  [/\b(\d{1,3})\s*por ?ciento\b/g, '$1%'],
  [/\b(repite|repítelo|repitelo|repetirlo)\b/g, 'repetir'],
  [/\b(para siempre|infinito|sin parar|en bucle|continuo|loop)\b/g, 'bucle'],
  [/\b(aleatorio|aleatoria|aleatoriamente|azar)\b/g, 'al azar'], [/\bal al azar\b/g, 'al azar'],
  [/\b(roja)\b/g, 'rojo'], [/\b(morada)\b/g, 'morado'], [/\b(amarilla)\b/g, 'amarillo'], [/\b(blanca)\b/g, 'blanco'],
  [/\b(relampago|rayo|flash)\b/g, 'relámpago'], [/\b(parpadear|parpadea|parpadeos)\b/g, 'parpadeo'],
];
export function normalizeLine(line) { let l = ' ' + String(line).toLowerCase().trim() + ' '; for (const [re, to] of SYN) l = l.replace(re, to); return l.replace(/\s+/g, ' ').trim(); }

const VOCAB = ['posición', 'gobo', 'pan', 'tilt', 'estrobo', 'vibrando', 'baile', 'círculo', 'ocho', 'barrido', 'temblor', 'tamaño', 'rápido', 'lento', 'oscuras', 'apaga', 'enciende', 'espera', 'en', 'veces', 'al azar', 'por turnos', 'relámpago', 'parpadeo', 'latido', 'bucle', 'repetir', ...Object.keys(COLOR_WORDS)];
function lev(a, b) { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }
export function suggestWord(w) {
  let best = null, bd = 9;
  for (const v of VOCAB) { const dd = lev(w, v); if (dd < bd) { bd = dd; best = v; } }
  return bd <= (w.length <= 4 ? 1 : 2) ? best : null;
}

export function parseEffectText(text) {
  const steps = []; const errors = []; let loop = false; let repeat = 1;
  const lines = String(text || '').split(/\n|;/).map(l => l.trim()).filter(l => l && !l.startsWith('#!') && !l.startsWith('//'));
  const info = []; let lastPT = [0.5, 0.5];
  lines.forEach((orig, i) => {
    const line = normalizeLine(orig);
    let m;
    const nErr = errors.length, nSteps = steps.length;
    const report = () => {
      const added = steps.slice(nSteps);
      const as = added.length === 1 ? stepsToText({ steps: added }) : line;
      info.push({ n: i + 1, text: orig, ok: errors.length === nErr, as: (as !== orig.toLowerCase().trim() ? as : ''), msg: errors.slice(nErr).join(' ') });
    };
    if (/^(bucle|repetir siempre|repetir bucle|siempre)$/.test(line)) { loop = true; report(); return; }
    if ((m = /^repetir (\d+)( veces)?$/.exec(line))) { repeat = Number(m[1]); report(); return; }
    // Movimientos de cabeza: «baile 6 s tamaño 40% rápido», «círculo 4 s», «temblor 2 s»…
    if ((m = /^(baile|bailar|c[ií]rculo|circulo|ocho|barrido|temblor|temblar)(?:\s+(\d+(?:[.,]\d+)?)\s*s)?(?:\s+(?:tama[nñ]o\s+)?(\d{1,3})\s*%)?(?:\s+(r[aá]pido|lento|muy r[aá]pido|muy lento))?(?:\s+(\d+(?:[.,]\d+)?)\s*s)?$/.exec(line))) {
      const kind = /^bail/.test(m[1]) ? 'baile' : /^c/.test(m[1]) ? 'círculo' : /^temb/.test(m[1]) ? 'temblor' : m[1];
      const sp = !m[4] ? 1 : /muy r/.test(m[4]) ? 2.5 : /r/.test(m[4][0]) ? 1.7 : /muy/.test(m[4]) ? 0.4 : 0.6;
      const dur = num(m[2] || m[5] || 4); const size = (Number(m[3]) || (kind === 'temblor' ? 30 : 40)) / 100;
      steps.push(...moveMacro(kind, dur, size, lastPT, sp)); info.push({ n: i + 1, text: orig, ok: true, as: '' }); return;
    }
    if ((m = /^(?:posici[oó]n|apunta a|apuntar a|escena)\s+(.+?)(\s+a oscuras)?(?:\s+en\s+(\d+(?:[.,]\d+)?)\s*s)?(?:\s+espera\s+(\d+(?:[.,]\d+)?)\s*s)?$/.exec(line))) {
      let name = m[1].trim(); let dark = !!m[2]; if (/\sa oscuras$/.test(name)) { name = name.replace(/\s+a oscuras$/, ''); dark = true; }
      const st = { pos: name }; if (m[3]) st.fade = num(m[3]); if (m[4]) st.wait = num(m[4]);
      if (dark) steps.push({ on: false, fade: 0.2, wait: 0.25 }, { ...st, fade: 0, wait: 1.1 }, { on: true, fade: Number(st.fade) || 0.4, wait: st.wait || 0 });
      else steps.push(st);
      info.push({ n: i + 1, text: orig, ok: true, as: '' }); return;
    }
    if ((m = /^(rel[aá]mpago|parpadeo|latido)\s*(\d+)?( veces)?$/.exec(line))) { steps.push(...macro(m[1], Number(m[2]))); info.push({ n: i + 1, text: orig, ok: true, as: '' }); return; }
    const st = {}; let rest = ' ' + line + ' '; let understood = false;
    const take = (re, fn) => { const r = re.exec(rest); if (r) { fn(r); rest = rest.replace(r[0], ' '); understood = true; } };
    take(/\s(apaga|apagar|apagado|apágalas|apagalas|negro|oscuro)\s/, () => { st.on = false; });
    take(/\s(enciende|encender|encendido)\s/, () => { st.on = true; });
    take(/\sespera\s+(\d+(?:[.,]\d+)?)\s*(?:-|a)\s*(\d+(?:[.,]\d+)?)\s*(ms|s|seg\w*)?\s/, (r) => { st.wait = secs(r[1], r[3]); st.waitMax = secs(r[2], r[3]); });
    take(/\s(?:espera|pausa)\s+(\d+(?:[.,]\d+)?)\s*(ms|s|seg\w*)?\s/, (r) => { st.wait = secs(r[1], r[2]); });
    take(/\s(?:en|fundido|fundir|fade)\s+(\d+(?:[.,]\d+)?)\s*(ms|s|seg\w*)?\s/, (r) => { st.fade = secs(r[1], r[2]); });
    take(/\s(\d+)\s*(?:veces|x)\s/, (r) => { st.times = Number(r[1]); });
    // Cabezas móviles: pan/tilt en %, estrobo propio y gobo vibrando.
    take(/\span\s+(\d{1,3})\s*%?\s/, (r) => { st.pan = Math.min(100, Number(r[1])) / 100; });
    take(/\stilt\s+(\d{1,3})\s*%?\s/, (r) => { st.tilt = Math.min(100, Number(r[1])) / 100; });
    take(/\ssin estrobo\s/, () => { st.strobe = 0; });
    take(/\sestrobo\s+(\d+(?:[.,]\d+)?)\s/, (r) => { st.strobe = Math.min(25, num(r[1])); });
    take(/\s(vibrando|vibra|temblando)\s/, () => { st.shake = true; });
    take(/\s(\d{1,3})\s*%\s/, (r) => { st.bri = Math.min(100, Number(r[1])); });
    take(/\s(al azar|una al azar|luz al azar)\s/, () => { st.target = 'random'; });
    take(/\s(por turnos|una a una|de una en una)\s/, () => { st.target = 'one'; });
    take(/\s(#[0-9a-f]{6})\s/, (r) => { st.color = r[1]; });
    take(/\sgobo\s+(\d{1,2})\s/, (r) => { st.gobo = Number(r[1]); });
    for (const w of Object.keys(COLOR_WORDS).sort((a, b) => b.length - a.length)) {
      if (rest.includes(' ' + w + ' ')) { st.color = COLOR_WORDS[w]; rest = rest.replace(' ' + w + ' ', ' '); understood = true; break; }
    }
    if ((st.color || st.bri != null) && st.on === undefined) st.on = true;
    const left = rest.replace(/\s(y|luz|luces|todas|a|al|con|de|la|las|el|lo|los|después|despues|luego|y luego|que|se|muy)\s/g, ' ').replace(/\s(y|luz|luces|todas|a|al|con|de|la|las|el|lo|los|después|despues|luego|que|se|muy)\s/g, ' ').trim();
    const hints = left.split(/\s+/).filter(Boolean).map(w => { const sg = suggestWord(w); return sg ? `«${w}» → ¿«${sg}»?` : `«${w}»`; });
    if (!understood) errors.push(`Línea ${i + 1}: no entiendo ${hints.join(', ') || '«' + orig + '»'}`);
    else if (left) errors.push(`Línea ${i + 1}: no entiendo ${hints.join(', ')}`);
    if (st.pan != null || st.tilt != null) lastPT = [st.pan ?? lastPT[0], st.tilt ?? lastPT[1]];
    if (understood) steps.push(st);
    report();
  });
  return { steps, loop, repeat, errors, info };
}

export function stepsToText(c) {
  const name = Object.fromEntries(Object.entries(COLOR_WORDS).map(([k, v]) => [v, k]));
  const lines = (c.steps || []).map(s => {
    const p = [];
    if (s.pos) return `posición ${s.pos}${s.fade ? ` en ${String(s.fade).replace('.', ',')} s` : ''}${s.wait ? ` espera ${String(s.wait).replace('.', ',')} s` : ''}`;
    if (s.pan != null) p.push('pan ' + Math.round(s.pan * 100) + '%'); if (s.tilt != null) p.push('tilt ' + Math.round(s.tilt * 100) + '%');
    if (s.gobo != null) p.push('gobo ' + s.gobo + (s.shake ? ' vibrando' : ''));
    if (s.strobe != null) p.push(s.strobe ? 'estrobo ' + s.strobe : 'sin estrobo');
    if (s.on === false) p.push('apaga');
    else { if (s.color) p.push(name[s.color] || s.color); if (s.bri != null) p.push(s.bri + '%'); if (!s.color && s.bri == null && s.on) p.push('enciende'); }
    if (s.fade) p.push(`en ${String(s.fade).replace('.', ',')} s`);
    if (s.target === 'random') p.push('al azar'); if (s.target === 'one') p.push('por turnos');
    if (s.wait || s.waitMax) p.push(`espera ${String(s.wait || 0).replace('.', ',')}${s.waitMax ? '-' + String(s.waitMax).replace('.', ',') : ''} s`);
    if (s.times > 1) p.push(`${s.times} veces`);
    return p.join(' ');
  });
  if (c.loop) lines.push('bucle'); else if (c.repeat > 1) lines.push(`repetir ${c.repeat}`);
  return lines.join('\n');
}

// Chuleta de ejemplos para el panel lateral (clic = se añade al texto).
export const EXAMPLES = [
  ['Encender y colores', ['rojo 100%', 'azul 40%', 'blanco frío 80%', 'naranja 60%', '#ff00aa 70%', 'enciende']],
  ['Fundidos', ['rojo 100% en 3 s', 'apaga en 2 s', 'morado 10% en 5 s', 'blanco 100% en 0,5 s']],
  ['Apagar', ['apaga', 'apaga en 4 s']],
  ['Esperas', ['espera 1 s', 'espera 0,5 s', 'espera 0,2-1,5 s', 'espera 200 ms']],
  ['Repetir', ['apaga espera 0,1 s 5 veces', 'repetir 3', 'bucle']],
  ['Qué luces', ['rojo 100% al azar', 'blanco 100% por turnos espera 0,3 s 4 veces']],
  ['Atajos', ['relámpago', 'parpadeo 8', 'latido']],
  ['Cabezas móviles (DMX)', ['posición Centro en 2 s', 'posición Puerta a oscuras', 'pan 30% tilt 70% en 2 s', 'gobo 2', 'gobo 3 vibrando', 'blanco 100% gobo 0', 'estrobo 6', 'sin estrobo']],
  ['Movimientos (cabezas)', ['baile 6 s', 'baile 8 s tamaño 60% lento', 'círculo 4 s', 'ocho 5 s', 'barrido 3 s rápido', 'temblor 2 s']],
];
