// Pruebas del panoramizador surround. © Sergio Moral
import assert from 'assert';
import { gainsForAngle } from '../src/renderer/audio.js';
const r = (a) => a.map(x => Math.round(x * 100) / 100);
assert.deepStrictEqual(r(gainsForAngle(0, 6)), [0, 0, 1, 0, 0, 0]);          // delante = centro
assert.deepStrictEqual(r(gainsForAngle(-110, 6)), [0, 0, 0, 0, 1, 0]);       // trasero izquierdo
const back = r(gainsForAngle(180, 6)); assert.ok(back[4] === back[5] && back[4] > 0.7); // detrás = SL+SR por igual
for (let a = -180; a <= 180; a += 7) { const g = gainsForAngle(a, 6); const p = g.reduce((s, x) => s + x * x, 0); assert.ok(Math.abs(p - 1) < 1e-6, 'potencia constante ' + a); assert.strictEqual(g[3], 0); }
console.log('OK: panoramizador surround (potencia constante, LFE excluido)');
