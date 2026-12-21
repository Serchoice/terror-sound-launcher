// Pruebas v0.18: rueda de colores y gobos (UKing 50 W), fundidos, efectos propios en DMX, escenas,
// movimientos grabados, calibración del escenario, biblioteca de aparatos y tabla de canales pegada.
const assert = require('assert');
const core = require('../src/dmx-core');
const { Dmx } = require('../src/dmx');
const lib = require('../src/fixture-lib');
const run = (effect, o = {}, fixtures = ['u']) => ({ effect, fixtures, p: core.params(o), t0: 0, data: core.EFFECTS[effect].setup ? core.EFFECTS[effect].setup(core.params(o)) : {} });
// v0.21: la UKing 50 W de Sergio (manual ZQ02006): pan, pan fino, tilt, tilt fino, color, gobo, estrobo, intensidad, velocidad, auto, reinicio.
const uk2 = [{ id: 'u', profile: 'uking50-11', addr: 1 }];
assert.deepStrictEqual([...core.frame(uk2, {}, new Map(), [run('color', { color: '#ff0000', intensity: 100 })], 1).uni.slice(0, 11)], [128, 0, 128, 0, 15, 4, 0, 255, 0, 0, 0]);
assert.strictEqual(core.frame(uk2, {}, new Map(), [run('color', { color: '#ffffff' })], 1).uni[4], 5);
assert.strictEqual(core.frame([{ id: 'u', profile: 'uking50-9', addr: 1 }], {}, new Map(), [run('color', { color: '#0000ff', intensity: 100 })], 1).uni[2], 35);
// La otra versión de la tabla (la que traía la v0.18): pan, pan fino, tilt, tilt fino, velocidad, intensidad, estrobo, color, gobo, modo, reinicio.
const uk = [{ id: 'u', profile: 'uking50-11b', addr: 1 }];
let u = core.frame(uk, {}, new Map(), [run('color', { color: '#ff0000', intensity: 100 })], 1).uni;
assert.deepStrictEqual([...u.slice(0, 11)], [128, 0, 128, 0, 0, 255, 0, 24, 4, 0, 0]);
// Azul oscuro sigue siendo el hueco azul; blanco = hueco abierto.
assert.strictEqual(core.frame(uk, {}, new Map(), [run('color', { color: '#000060' })], 1).uni[7], 56);
assert.strictEqual(core.frame(uk, {}, new Map(), [run('color', { color: '#ffffff' })], 1).uni[7], 8);
// Escena: posición, color, intensidad y gobo.
u = core.frame(uk, {}, new Map(), [run('scene', { scene: [{ pan: 0.25, tilt: 0.75, dim: 0.5, color: '#00ff00', gobo: 2 }] })], 1).uni;
assert.deepStrictEqual([u[0], u[2], u[5], u[7], u[8]], [64, 191, 128, 40, 20]);
// Fundido de 2 s desde otra posición: a mitad de camino.
const r = run('scene', { scene: [{ pan: 1, tilt: 0.5, dim: 1 }], fade: 2 }); r.from = [{ pan: 0, tilt: 0.5, dim: 0 }];
u = core.frame(uk, {}, new Map(), [r], 1).uni;
assert.ok(Math.abs(u[0] - 128) <= 1 && Math.abs(u[5] - 128) <= 1, 'mitad del fundido ' + u[0] + ' ' + u[5]);
assert.strictEqual(core.frame(uk, {}, new Map(), [r], 3).uni[0], 255);
// Efecto propio (los pasos de «Mis efectos»): rojo, espera, apaga en 1 s; bucle.
const custom = { steps: [{ on: true, color: '#ff0000', bri: 100, wait: 1 }, { on: false, fade: 1, wait: 1 }], loop: true };
const fx2 = [{ id: 'a', profile: 'led36par-7', addr: 1 }];
const cr = run('steps', { custom, seed: 3 }, ['a']);
assert.deepStrictEqual([...core.frame(fx2, {}, new Map(), [cr], 0.5).uni.slice(0, 2)], [255, 255]);
assert.ok(Math.abs(core.frame(fx2, {}, new Map(), [cr], 1.5).uni[0] - 128) <= 2);
assert.strictEqual(core.frame(fx2, {}, new Map(), [cr], 2.5).uni[0], 255); // bucle: vuelve a empezar
// Sin bucle acaba solo.
const once = run('steps', { custom: { steps: [{ on: true, bri: 100, wait: 0.5 }, { on: false }] }, seed: 1 }, ['a']);
assert.ok(core.frame(fx2, {}, new Map(), [once], 5).ended.includes(once));
// Posición en un efecto propio (para cabezas móviles).
const pr = run('steps', { custom: { steps: [{ pt: [{ pan: 1, tilt: 0 }], on: true, bri: 100, wait: 1 }] }, seed: 1 });
assert.strictEqual(core.frame(uk, {}, new Map(), [pr], 0.2).uni[0], 255);
// Movimiento grabado: muestras a 10 por segundo, interpolado.
const trk = [{ p: [0, 1000], t: [500, 500], d: [1000, 1000], c: [[0, '#0000ff']], g: [[0, 3]] }];
u = core.frame(uk, {}, new Map(), [run('track', { trk, trackDur: 0.1, trackRate: 10 })], 0.05).uni;
assert.ok(Math.abs(u[0] - 128) <= 1 && u[7] === 56 && u[8] === 28, 'grabación ' + [u[0], u[7], u[8]]);
// Calibración: las 4 esquinas y el punto central.
const cal = { pts: [[0.4, 0.6], [0.6, 0.6], [0.7, 0.3], [0.3, 0.3]] };
assert.deepStrictEqual(core.stageToPT(cal, 0, 0), { pan: 0.4, tilt: 0.6 });
const c = core.stageToPT(cal, 0.5, 0.5); assert.ok(Math.abs(c.pan - 0.5) < 1e-9 && Math.abs(c.tilt - 0.45) < 1e-9);
const back = core.ptToStage(cal, c.pan, c.tilt); assert.ok(Math.abs(back.x - 0.5) < 1e-3 && Math.abs(back.y - 0.5) < 1e-3);
// Biblioteca: buscar por marca y modelo; la UKing de mini gobo tiene rueda de colores con huecos.
const all = require('../src/fixtures/ofl.json').fixtures;
assert.ok(all.length > 400);
const g = lib.search(all, 'uking gobo')[0]; assert.ok(g && /Gobo/.test(g.model));
const m11 = g.modes.find(m => m.channels.length === 11); assert.ok(m11.channels.find(x => x.role === 'colorWheel').slots.length >= 8);
assert.ok(lib.search(all, 'cabeza movil').length > 20);
// Tabla pegada del manual.
const t = lib.parseChannelTable('CH1: Pan 540°\nCH2 Pan fino\n3 - Tilt 270°\n4. Tilt fine\n5 Velocidad Pan/Tilt\n6 Dimmer\n7 Estrobo\n8 Color\n9 Gobo\n10 Auto / sonido\n11 Reset');
assert.deepStrictEqual(t.map(x => x.role), ['pan', 'panFine', 'tilt', 'tiltFine', 'ptSpeed', 'dimmer', 'shutter', 'colorWheel', 'gobo', 'other', 'reset']);
// En marcha: la escena con fundido guarda cómo estaba el aparato.
const d = new Dmx(); clearInterval(d.timer); d.configure({ fixtures: uk }); d.tick();
d.set('u', { pan: 0, tilt: 0.5, dim: 1 }); d.tick();
const id = d.start({ effect: 'scene', fixtures: ['u'], scene: [{ pan: 1 }], fade: 2 });
assert.strictEqual(d.runs.get(id).from[0].pan, 0);
console.log('OK: DMX v0.18 (rueda de colores, gobos, fundidos, efectos propios, escenas, grabaciones, calibración, biblioteca)');
