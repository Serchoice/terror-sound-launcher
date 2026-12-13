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
  bucle  o  repetir 4 → el efecto entero se repite`;

function macro(name, n) {
  if (/^rel[aá]mpago/.test(name)) return [{ on: true, color: '#cfe3ff', bri: 100, wait: 0.09 }, { on: false, wait: 0.06, waitMax: 0.14 }, { on: true, color: '#cfe3ff', bri: 100, wait: 0.12 }];
  if (/^parpadeo/.test(name)) return Array.from({ length: Math.max(1, n || 6) }, () => [{ on: true, bri: 90, wait: 0.04, waitMax: 0.16 }, { on: false, wait: 0.04, waitMax: 0.3 }]).flat();
  if (/^latido/.test(name)) return [{ on: true, color: '#ff0000', bri: 100, wait: 0.14 }, { bri: 15, wait: 0.16 }, { bri: 80, wait: 0.14 }, { bri: 2, fade: 0.4, wait: 0.7 }];
  return null;
}

export function parseEffectText(text) {
  const steps = []; const errors = []; let loop = false; let repeat = 1;
  const lines = String(text || '').split(/\n|;/).map(l => l.trim().toLowerCase()).filter(l => l && !l.startsWith('#!') && !l.startsWith('//'));
  lines.forEach((line, i) => {
    let m;
    if (/^(bucle|repetir siempre|en bucle|siempre)$/.test(line)) { loop = true; return; }
    if ((m = /^repetir (\d+)( veces)?$/.exec(line))) { repeat = Number(m[1]); return; }
    if ((m = /^(rel[aá]mpago|parpadeo|latido)\s*(\d+)?/.exec(line))) { steps.push(...macro(m[1], Number(m[2]))); return; }
    const st = {}; let rest = ' ' + line + ' '; let understood = false;
    const take = (re, fn) => { const r = re.exec(rest); if (r) { fn(r); rest = rest.replace(r[0], ' '); understood = true; } };
    take(/\s(apaga|apagar|apagado|apágalas|apagalas|negro|oscuro)\s/, () => { st.on = false; });
    take(/\s(enciende|encender|encendido)\s/, () => { st.on = true; });
    take(/\sespera\s+(\d+(?:[.,]\d+)?)\s*(?:-|a)\s*(\d+(?:[.,]\d+)?)\s*(ms|s|seg\w*)?\s/, (r) => { st.wait = secs(r[1], r[3]); st.waitMax = secs(r[2], r[3]); });
    take(/\s(?:espera|pausa)\s+(\d+(?:[.,]\d+)?)\s*(ms|s|seg\w*)?\s/, (r) => { st.wait = secs(r[1], r[2]); });
    take(/\s(?:en|fundido|fundir|fade)\s+(\d+(?:[.,]\d+)?)\s*(ms|s|seg\w*)\s/, (r) => { st.fade = secs(r[1], r[2]); });
    take(/\s(\d+)\s*(?:veces|x)\s/, (r) => { st.times = Number(r[1]); });
    take(/\s(\d{1,3})\s*%\s/, (r) => { st.bri = Math.min(100, Number(r[1])); });
    take(/\s(al azar|una al azar|luz al azar)\s/, () => { st.target = 'random'; });
    take(/\s(por turnos|una a una|de una en una)\s/, () => { st.target = 'one'; });
    take(/\s(#[0-9a-f]{6})\s/, (r) => { st.color = r[1]; });
    for (const w of Object.keys(COLOR_WORDS).sort((a, b) => b.length - a.length)) {
      if (rest.includes(' ' + w + ' ')) { st.color = COLOR_WORDS[w]; rest = rest.replace(' ' + w + ' ', ' '); understood = true; break; }
    }
    if ((st.color || st.bri != null) && st.on === undefined) st.on = true;
    const left = rest.replace(/\s(y|luz|luces|todas|a|al|con|de|la|las|el)\s/g, ' ').trim();
    if (!understood) errors.push(`Línea ${i + 1}: no entiendo «${line}»`);
    else if (left) errors.push(`Línea ${i + 1}: ignoro «${left}»`);
    if (understood) steps.push(st);
  });
  return { steps, loop, repeat, errors };
}

export function stepsToText(c) {
  const name = Object.fromEntries(Object.entries(COLOR_WORDS).map(([k, v]) => [v, k]));
  const lines = (c.steps || []).map(s => {
    const p = [];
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
