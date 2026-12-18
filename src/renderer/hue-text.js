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
  gobo 3              → gobo de las cabezas móviles (0 = sin gobo)`;

function macro(name, n) {
  if (/^rel[aá]mpago/.test(name)) return [{ on: true, color: '#cfe3ff', bri: 100, wait: 0.09 }, { on: false, wait: 0.06, waitMax: 0.14 }, { on: true, color: '#cfe3ff', bri: 100, wait: 0.12 }];
  if (/^parpadeo/.test(name)) return Array.from({ length: Math.max(1, n || 6) }, () => [{ on: true, bri: 90, wait: 0.04, waitMax: 0.16 }, { on: false, wait: 0.04, waitMax: 0.3 }]).flat();
  if (/^latido/.test(name)) return [{ on: true, color: '#ff0000', bri: 100, wait: 0.14 }, { bri: 15, wait: 0.16 }, { bri: 80, wait: 0.14 }, { bri: 2, fade: 0.4, wait: 0.7 }];
  return null;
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

const VOCAB = ['posición', 'gobo', 'apaga', 'enciende', 'espera', 'en', 'veces', 'al azar', 'por turnos', 'relámpago', 'parpadeo', 'latido', 'bucle', 'repetir', ...Object.keys(COLOR_WORDS)];
function lev(a, b) { const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j; for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; }
export function suggestWord(w) {
  let best = null, bd = 9;
  for (const v of VOCAB) { const dd = lev(w, v); if (dd < bd) { bd = dd; best = v; } }
  return bd <= (w.length <= 4 ? 1 : 2) ? best : null;
}

export function parseEffectText(text) {
  const steps = []; const errors = []; let loop = false; let repeat = 1;
  const lines = String(text || '').split(/\n|;/).map(l => l.trim()).filter(l => l && !l.startsWith('#!') && !l.startsWith('//'));
  const info = [];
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
    if ((m = /^(?:posici[oó]n|apunta a|apuntar a|escena)\s+(.+?)(?:\s+en\s+(\d+(?:[.,]\d+)?)\s*s)?(?:\s+espera\s+(\d+(?:[.,]\d+)?)\s*s)?$/.exec(line))) {
      const st = { pos: m[1].trim() }; if (m[2]) st.fade = num(m[2]); if (m[3]) st.wait = num(m[3]); steps.push(st); info.push({ n: i + 1, text: orig, ok: true, as: '' }); return;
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
    if (s.gobo != null) p.push('gobo ' + s.gobo);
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
  ['Cabezas móviles (DMX)', ['posición Centro en 2 s', 'gobo 2', 'blanco 100% gobo 0']],
];
