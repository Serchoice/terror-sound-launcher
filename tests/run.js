// Pruebas rápidas sin interfaz. © Sergio Moral
const assert = require('assert');
const { fitBounds } = require('../src/window-fit');
const area = { x: 0, y: 0, width: 1920, height: 1040 };
// Ventana más grande que el monitor -> se reduce al área de trabajo
assert.deepStrictEqual(fitBounds({ x: -50, y: -30, width: 2500, height: 1400 }, area), { x: 0, y: 0, width: 1920, height: 1040 });
// Ventana desplazada fuera por la derecha/abajo -> se mete dentro
assert.deepStrictEqual(fitBounds({ x: 1800, y: 900, width: 800, height: 600 }, area), { x: 1120, y: 440, width: 800, height: 600 });
// Segundo monitor a la izquierda (coordenadas negativas)
const left = { x: -1280, y: 0, width: 1280, height: 984 };
assert.deepStrictEqual(fitBounds({ x: -2000, y: 50, width: 1000, height: 700 }, left), { x: -1280, y: 50, width: 1000, height: 700 });
// Pantalla pequeña (portátil 1366x728 útil)
const small = { x: 0, y: 0, width: 1366, height: 728 };
const r = fitBounds({ x: 100, y: 100, width: 1600, height: 900 }, small);
assert.ok(r.x >= 0 && r.y >= 0 && r.x + r.width <= 1366 && r.y + r.height <= 728);
console.log('OK: ajuste de ventana a pantalla (4 casos)');
