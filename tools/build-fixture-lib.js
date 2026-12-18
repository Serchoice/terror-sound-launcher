// Genera src/fixtures/ofl.json desde una copia de Open Fixture Library (https://github.com/OpenLightingProject/open-fixture-library, MIT).
// Uso: node tools/build-fixture-lib.js <carpeta-de-open-fixture-library>
'use strict';
const fs = require('fs'); const path = require('path');
const { convertOfl } = require('../src/fixture-lib');
const root = process.argv[2]; if (!root) { console.error('Falta la carpeta de open-fixture-library'); process.exit(1); }
const dir = path.join(root, 'fixtures');
const makers = JSON.parse(fs.readFileSync(path.join(dir, 'manufacturers.json'), 'utf8'));
const read = (rel) => JSON.parse(fs.readFileSync(path.join(dir, rel + '.json'), 'utf8'));
const out = []; let skipped = 0;
for (const m of fs.readdirSync(dir)) {
  const md = path.join(dir, m); if (!fs.statSync(md).isDirectory()) continue;
  for (const f of fs.readdirSync(md)) {
    if (!f.endsWith('.json')) continue;
    let fx = read(m + '/' + f.slice(0, -5)); let aka = [];
    if (fx.redirectTo) { const name = fx.name; const to = fx.redirectTo; try { fx = { ...read(to), name }; aka = [to.split('/')[0]]; } catch { skipped++; continue; } }
    const c = convertOfl(fx, makers[m]?.name || m);
    if (!c) { skipped++; continue; }
    out.push({ id: 'ofl:' + m + '/' + f.slice(0, -5), ...c, ...(aka.length ? { aka } : {}) });
  }
}
out.sort((a, b) => (a.maker + a.model).localeCompare(b.maker + b.model));
fs.mkdirSync(path.join(__dirname, '..', 'src', 'fixtures'), { recursive: true });
fs.writeFileSync(path.join(__dirname, '..', 'src', 'fixtures', 'ofl.json'), JSON.stringify({ source: 'Open Fixture Library (MIT) · open-fixture-library.org', date: new Date().toISOString().slice(0, 10), fixtures: out }));
console.log(`${out.length} aparatos (${skipped} sin usar)`);
