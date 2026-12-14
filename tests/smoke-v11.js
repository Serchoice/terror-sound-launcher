// Prueba de humo v0.11: estrobos y presets agrupados, volver al estado anterior con fundido, duración, botón «mientras pulsas»,
// luces normales al abrir, saltar en el Modo Show, reloj en pantalla, grabar todo el programa, iconos por temáticas,
// paleta ampliada, Eliminar en el menú, Ctrl+Z / Ctrl+Y y Parar junto a Probar.
// Uso: TSL_TEST=1 xvfb-run -a electron --no-sandbox tests/smoke-v11.js <carpeta-con-muestras>
const { app, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const http = require('http');
const dir = process.argv[process.argv.length - 1];
const S = (f) => JSON.stringify(path.join(dir, f));
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const results = {};
const capt = '/mnt/project-files/capturas';
const hueLog = [];
http.createServer((req, res) => {
  let b = ''; req.on('data', d => b += d); req.on('end', () => {
    res.setHeader('Content-Type', 'application/json');
    if (req.method === 'POST' && req.url === '/api') return res.end(JSON.stringify([{ success: { username: 'TESTUSER' } }]));
    if (req.url === '/api/TESTUSER/lights') return res.end(JSON.stringify({ 1: { name: 'Pasillo', type: 'Extended color light', state: { on: true, bri: 100, xy: [0.4, 0.4], colormode: 'xy', reachable: true } }, 2: { name: 'Celda', type: 'Extended color light', state: { on: false, bri: 50, xy: [0.3, 0.3], colormode: 'xy', reachable: true } } }));
    if (req.url === '/api/TESTUSER/groups') return res.end(JSON.stringify({}));
    if (req.method === 'PUT') { hueLog.push({ t: Date.now(), url: req.url, body: JSON.parse(b || '{}') }); return res.end(JSON.stringify([{ success: {} }])); }
    res.end('[]');
  });
}).listen(18767);
let started = false;
app.on('browser-window-created', (_e, win) => {
  if (started) return; started = true;
  ipcMain.removeHandler('confirm'); ipcMain.handle('confirm', () => 0);
  win.setSize(1400, 860);
  win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 3) console.log('CONSOLE', e.message); });
  win.webContents.once('did-finish-load', async () => {
    const js = (c) => win.webContents.executeJavaScript(c);
    const T = 'window.__tsl';
    const shot = async (name) => { const png = (await win.webContents.capturePage()).toPNG(); fs.writeFileSync(path.join(dir, name), png); try { fs.mkdirSync(capt, { recursive: true }); fs.writeFileSync(path.join(capt, name), png); } catch {} };
    const key = (type, keyCode) => win.webContents.sendInputEvent({ type, keyCode });
    try {
      for (let i = 0; i < 50 && !(await js('!!window.__tsl')); i++) await wait(200);
      await js(`localStorage.removeItem('tsl.draft')`);
      await js(`window.tsl.hue.pair('http://127.0.0.1:18767')`);
      await js(`(async () => { const { state } = ${T}; state.project = ${T}.normalize({ name: 'Luces', categories: [{ name: 'Luces', items: [] }] });
        state.project.settings.normalLights = { mode: 'custom', effect: 'color', color: '#00ff00', intensity: 50, lights: ['all'], onOpen: true };
        const out = state.project.outputs[0].id;
        const c = state.project.categories[0].items;
        c.push({ type:'sound', id:'s1', name:'Viento', file:${S('medio.wav')}, volume:100, output: out, left:'toggle', right:'toggle', color:'#891200', icon:'svg:cascada' });
        c.push({ type:'light', id:'st', name:'Estrobo', color:'#ffffff', left:'toggle', right:'toggle', key:'Q', hue: { effect:'strobe', lights:['1'], strobe:{ rate: 5, color:'#ffffff' }, hold: true, restoreAfter: true, restoreFade: 2 } });
        c.push({ type:'light', id:'lb', name:'Ráfaga', color:'#ff006e', left:'toggle', right:'toggle', hue: { effect:'strobeBurst', lights:['1'], strobe:{ count: 3, rate: 4 }, restoreAfter: true, restoreFade: 2 } });
        c.push({ type:'light', id:'dur', name:'Policía 2 s', color:'#3a86ff', left:'toggle', right:'toggle', hue: { effect:'police', lights:['all'], duration: 2, restoreAfter: true, restoreFade: 1.5 } });
        c.push({ type:'show', id:'sh', name:'Show', color:'#db0000', left:'toggle', right:'toggle', masters:[{ id:'s1', xfade:0 }], events:[] });
        state.project = ${T}.normalize(state.project); ${T}.render(); })()`);
      await js(`${T}.lights.init()`); await wait(1200);
      // 1) Grupos de presets
      results.fxGroups = await js(`(() => { const g = {}; ${T}.lights.effects.forEach(e => g[e.group] = (g[e.group] || 0) + 1); return g; })()`);
      // 2) Luces normales al abrir
      hueLog.length = 0; await js(`${T}.afterProjectChange ? 0 : 0`);
      await js(`${T}.applyNormalOnOpen()`); await wait(800);
      results.normalOnOpen = hueLog.some(h => h.body.on && h.body.xy);
      // 3) Ráfaga de 3 destellos y vuelta al estado anterior con fundido de 2 s
      hueLog.length = 0;
      await js(`void ${T}.trigger(${T}.findItem('lb'), 'toggle')`); await wait(2500);
      const l1 = hueLog.filter(h => h.url.includes('/lights/1/'));
      results.burstOn = l1.filter(h => h.body.on === true && h.body.transitiontime === 0).length;
      results.burstRestore = l1.at(-1)?.body;
      // 4) Duración 2 s → se apaga sola y restaura con 1,5 s
      hueLog.length = 0;
      await js(`void ${T}.trigger(${T}.findItem('dur'), 'toggle')`); await wait(1000);
      results.durRunning = await js(`${T}.lights.isRunning('dur')`);
      await wait(1800);
      results.durStopped = !(await js(`${T}.lights.isRunning('dur')`));
      results.durRestoreTT = hueLog.at(-1)?.body?.transitiontime;
      // 5) Estrobo mientras se mantiene pulsada la tecla Q
      hueLog.length = 0;
      key('keyDown', 'Q'); await wait(1200);
      results.holdRunning = await js(`${T}.lights.isRunning('st')`);
      key('keyUp', 'Q'); await wait(400);
      results.holdStopped = !(await js(`${T}.lights.isRunning('st')`));
      results.holdFlashes = hueLog.filter(h => h.body.on === true && h.body.transitiontime === 0).length;
      // 6) Editor de luz: estrobo, modo mantener, volver al estado anterior
      await js(`${T}.editAny(${T}.findItem('st'))`); await wait(500);
      results.lightEditor = await js(`({ optgroups: [...document.querySelectorAll('#dlgItem [name=hueEffect] optgroup')].map(o => o.label), strobeRow: getComputedStyle(document.querySelector('#dlgItem .only-strobe')).display !== 'none', hold: document.querySelector('#dlgItem [name=hueHold]').checked, stopBtn: !!document.querySelector('#dlgItem [data-a=stoptest]') })`);
      await shot('v11-boton-luz.png');
      await js(`document.querySelector('#dlgItem').close('')`); await wait(200);
      // 7) Iconos por temáticas, svg y paleta
      await js(`${T}.editAny(${T}.findItem('s1'))`); await wait(500);
      await js(`document.querySelector('#dlgItem [data-a=iconemo]').click(); document.querySelector('#dlgItem .icon-tabs button[data-g="2"]').click()`); await wait(200);
      results.icons = await js(`({ tabs: [...document.querySelectorAll('#dlgItem .icon-tabs button')].map(b => b.textContent), animals: document.querySelectorAll('#dlgItem .icon-set[data-g="2"] i').length, gaviota: !!document.querySelector('#dlgItem .icon-set[data-g="2"] i[data-e="svg:gaviota"] svg'), colors: document.querySelectorAll('#dlgItem .swatches i').length, free: !!document.querySelector('#dlgItem .swatches .swfree input') })`);
      await shot('v11-iconos.png');
      // Probar y Parar
      await js(`document.querySelector('#dlgItem [data-a=test]').click()`); await wait(700);
      results.testPlaying = await js(`[...${T}.engine.players.values()].some(p => p.item.id === 'preview')`);
      await js(`document.querySelector('#dlgItem [data-a=stoptest]').click()`); await wait(600);
      results.testStopped = !(await js(`[...${T}.engine.players.values()].some(p => p.item.id === 'preview' && !p.stopping)`));
      await js(`document.querySelector('#dlgItem').close('')`); await wait(200);
      results.svgOnPad = await js(`!!document.querySelector('.pad[data-id="s1"] .svgicon svg')`);
      // 8) Modo edición: menú con Eliminar, Ctrl+Z y Ctrl+Y
      await js(`document.querySelector('#btnEdit').click()`); await wait(300);
      results.menu = await js(`(() => { const r = document.querySelector('.pad[data-id="lb"]').getBoundingClientRect(); ${T}.padMenu({ clientX: r.left + 10, clientY: r.top + 10, preventDefault(){} }, ${T}.findItem('lb')); return [...document.querySelectorAll('.ctxmenu button, .menu button, #ctxMenu button')].map(b => b.textContent.trim()).filter(Boolean); })()`);
      await shot('v11-menu-eliminar.png');
      await js(`document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))`);
      await js(`void ${T}.deleteItems(['lb'])`); await wait(500);
      results.deleted = !(await js(`!!${T}.findItem('lb')`));
      win.webContents.focus();
      win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Z', modifiers: ['control'] }); await wait(500);
      results.undo = await js(`!!${T}.findItem('lb')`);
      win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Y', modifiers: ['control'] }); await wait(500);
      results.redo = !(await js(`!!${T}.findItem('lb')`));
      results.undoBtn = await js(`!!document.querySelector('#editBar [data-a=undo]')`);
      await js(`document.querySelector('#btnEdit').click()`); await wait(300);
      // 9) Reloj en pantalla
      await js(`${T}.state.project.settings.clockPos = 'board'; ${T}.extras.renderClock()`); await wait(400);
      results.clockBoard = await js(`!document.querySelector('#clockBoard').hidden && document.querySelector('#clockBoard .ck-time').textContent`);
      await shot('v11-reloj.png');
      await js(`${T}.state.project.settings.clockPos = 'top'; ${T}.extras.renderClock()`); await wait(300);
      results.clockTop = await js(`!document.querySelector('#clockTop').hidden`);
      // 10) Grabar todo lo del programa
      await js(`void ${T}.trigger(${T}.findItem('s1'), 'toggle')`); await wait(300);
      await js(`void ${T}.extras.record('all')`); await wait(1500);
      await js(`void ${T}.extras.record('all')`); await wait(1500);
      results.recButton = await js(`${T}.state.project.categories.flatMap(c => c.items).some(i => /Grabación/.test(i.name))`);
      await js(`void ${T}.stopEverything(0)`);
      // 11) Modo Show: pinchar en la barra salta a ese momento
      await js(`void ${T}.trigger(${T}.findItem('sh'), 'toggle')`); await wait(600);
      await js(`${T}.showMode(true)`); await wait(500);
      const bar = await js(`(() => { const r = document.querySelector('.sm-st i').getBoundingClientRect(); return { x: r.left + r.width * 0.6, y: r.top + r.height / 2 }; })()`);
      win.webContents.sendInputEvent({ type: 'mouseDown', x: Math.round(bar.x), y: Math.round(bar.y), button: 'left', clickCount: 1 });
      win.webContents.sendInputEvent({ type: 'mouseUp', x: Math.round(bar.x), y: Math.round(bar.y), button: 'left', clickCount: 1 }); await wait(900);
      results.seekT = await js(`+${T}.sequencer.showTime('sh').t.toFixed(1)`);
      await shot('v11-modo-show.png');
      key('keyDown', 'Escape'); await wait(300);
      await js(`void ${T}.stopEverything(0)`);
    } catch (e) { console.log('SMOKE-ERR', e.stack || e); }
    console.log('RESULTS', JSON.stringify(results, null, 1));
    app.exit(0);
  });
});
require('../src/main.js');
