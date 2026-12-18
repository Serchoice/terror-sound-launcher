// Pruebas del DMX sin aparatos: canales del LED36PAR, efectos, cabezas móviles 16 bits, solapes y trama Open DMX.
const assert = require('assert');
const core = require('../src/dmx-core');
const { Dmx } = require('../src/dmx');
const fx = [{ id: 'a', profile: 'led36par-7', addr: 1 }, { id: 'b', profile: 'led36par-7', addr: 8 }];
const run = (effect, o = {}, fixtures = ['a', 'b']) => ({ effect, fixtures, p: core.params(o), t0: 0, data: core.EFFECTS[effect].setup ? core.EFFECTS[effect].setup(core.params(o)) : {} });
// Color rojo al 100 %: canal 1 intensidad, 2 rojo, 3–5 a cero, 6 modo manual (0).
let u = core.frame(fx, {}, new Map(), [run('color', { color: '#ff0000' })], 1).uni;
assert.deepStrictEqual([...u.slice(0, 14)], [255, 255, 0, 0, 0, 0, 0, 255, 255, 0, 0, 0, 0, 0]);
// Blanco puro: también el LED blanco.
u = core.frame(fx, {}, new Map(), [run('color', { color: '#ffffff', intensity: 50 })], 1).uni;
assert.deepStrictEqual([...u.slice(0, 5)], [128, 255, 255, 255, 255]);
// Estrobo a 10 Hz: encendido y apagado alternan.
const sr = run('strobe', { rate: 10 });
const st = [0.01, 0.06].map(t => core.frame(fx, {}, new Map(), [sr], t).uni[0]);
assert.deepStrictEqual(st, [255, 0]);
// Estrobo de 4 destellos con una interfaz lenta (12 cuadros/s) y 25 destellos/s pedidos: salen los 4, seguidos, sin perder ninguno.
{
  const r4 = run('strobe', { rate: 25, count: 4 }); const seq = []; let ended = false;
  for (let f = 0; f < 30 && !ended; f++) { const o = core.frame(fx, {}, new Map(), [r4], f / 12); seq.push(o.uni[0] ? 1 : 0); ended = o.ended.includes(r4); }
  const flashes = seq.join('').split(/0+/).filter(Boolean).length;
  assert.strictEqual(flashes, 4, 'cuatro destellos: ' + seq.join(''));
  assert.ok(seq.length <= 10, 'seguidos: ' + seq.join(''));
}
// A 40 cuadros/s y 10 destellos/s, 3 destellos duran unos 0,3 s.
{
  const r3 = run('strobe', { rate: 10, count: 3 }); let f = 0, on = 0, prev = 0;
  for (; f < 200; f++) { const o = core.frame(fx, {}, new Map(), [r3], f / 40); const v = o.uni[0] ? 1 : 0; if (v && !prev) on++; prev = v; if (o.ended.includes(r3)) break; }
  assert.strictEqual(on, 3); assert.ok(f / 40 < 0.35, 'duración ' + f / 40);
}
// Relámpago corto: se enciende y acaba solo.
const r = run('flashShort', { seed: 7 });
assert.ok(core.frame(fx, {}, new Map(), [r], 0.02).uni[0] > 200);
assert.ok(core.frame(fx, {}, new Map(), [r], 5).ended.includes(r));
// Tope del Modo Show al 50 %.
assert.strictEqual(core.frame(fx, {}, new Map(), [run('color', {})], 1, 0.5).uni[0], 128);
// Cabeza móvil 16 bits en el centro y posición guardada por aparato.
const mv = [{ id: 'm', profile: 'moving-16', addr: 20 }];
u = core.frame(mv, {}, new Map(), [run('position', { pan: 0.5, tilt: 0.25 }, ['m'])], 1).uni;
assert.deepStrictEqual([...u.slice(19, 23)], [128, 0, 64, 0]);
u = core.frame(mv, {}, new Map(), [run('position', { pos: [{ pan: 1, tilt: 0 }] }, ['m'])], 1).uni;
assert.deepStrictEqual([...u.slice(19, 23)], [255, 255, 0, 0]);
// Humo: canal de humo a tope durante 3 s y luego a cero.
const sm = [{ id: 's', profile: 'smoke1', addr: 100 }];
assert.strictEqual(core.frame(sm, {}, new Map(), [run('smoke', { duration: 3 }, ['s'])], 1).uni[99], 255);
assert.strictEqual(core.frame(sm, {}, new Map(), [run('smoke', { duration: 3 }, ['s'])], 4).uni[99], 0);
// Solapes de canales.
assert.strictEqual(core.overlaps(fx).length, 0);
assert.ok(core.overlaps([...fx, { id: 'c', profile: 'rgb3', addr: 6 }]).length > 0);
// Trama Open DMX: pausa (break), fin de pausa y 513 bytes (código 0 + 512 canales).
(async () => {
  const d = new Dmx(); clearInterval(d.timer);
  const calls = []; const port = { set: (o, cb) => { calls.push(o.brk ? 'break' : 'mark'); cb(); }, write: (b, cb) => { calls.push(b.length + ':' + b[0] + ':' + b[1]); cb(); }, drain: (cb) => cb() };
  const uni = new Uint8Array(512); uni[0] = 200;
  await d.writeFrame(port, uni);
  assert.deepStrictEqual(calls, ['break', 'mark', '513:0:200']);
  // DMX USB Pro: paquete 0x7E, etiqueta 6, 513 bytes, 0xE7.
  d.cfg.driver = 'pro'; calls.length = 0; let pk = null; port.write = (b, cb) => { pk = b; cb(); };
  await d.writeFrame(port, uni);
  assert.deepStrictEqual([pk[0], pk[1], pk[2], pk[3], pk[4], pk[5], pk.at(-1), pk.length], [0x7e, 6, 1, 2, 0, 200, 0xe7, 518]);
  // Efectos en marcha: un estado fijo queda debajo de un relámpago.
  d.configure({ fixtures: fx });
  const base = d.start({ effect: 'color', fixtures: ['all'], color: '#ff0000' });
  const fl = d.start({ effect: 'flashShort', fixtures: ['a'] });
  assert.ok(d.runs.has(base) && d.runs.has(fl));
  d.stopAll(); assert.strictEqual(d.runs.size, 0);
  console.log('OK: DMX (canales LED36PAR, efectos, cabezas móviles, humo, trama Open DMX y Pro)');
})().catch(e => { console.error(e); process.exit(1); });
