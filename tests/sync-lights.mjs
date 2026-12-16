import { detectHits, marksBetween } from '../src/renderer/sync-lights.js';
import assert from 'node:assert';
// 20 s de ruido de lluvia suave con 3 truenos en 4 s, 9.5 s y 15 s.
const n = 2000, dur = 20; const peaks = [];
for (let i = 0; i < n; i++) { const t = i * dur / n; let v = 0.08 + 0.03 * Math.sin(i * 1.7);
  for (const h of [4, 9.5, 15]) if (t >= h && t < h + 1.2) v = Math.max(v, 1 - (t - h) / 1.4); peaks.push(v); }
const hits = detectHits(peaks, dur, { sens: 50 });
assert.strictEqual(hits.length, 3, 'tres truenos: ' + hits);
hits.forEach((h, i) => assert.ok(Math.abs(h - [4, 9.5, 15][i]) < 0.05, 'en su sitio: ' + h));
assert.strictEqual(detectHits(peaks.map(() => 0.1), dur).length <= 1, true, 'ruido plano: casi nada');
assert.deepStrictEqual(marksBetween([1, 2, 3], 0.9, 2.0, 0), [0, 1]);
assert.deepStrictEqual(marksBetween([1, 2, 3], 0.7, 0.9, 0.15), [0]);
console.log('sync-lights OK', hits);
