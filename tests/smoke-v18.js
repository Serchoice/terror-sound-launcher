// Prueba de humo v0.18: biblioteca de aparatos, UKing 50 W (rueda de colores y gobos), panel de cabezas
// móviles (apuntar, calibrar, escenas con fundido, grabar), efectos propios en DMX, «también en DMX» de
// los botones Hue y escenas en la onda de un sonido. Se lee lo que sale por Art-Net a 127.0.0.1.
// Uso: TSL_TEST=1 xvfb-run -a electron --no-sandbox tests/smoke-v18.js <carpeta-con-muestras> (medio.wav de 10 s)
const { app, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const dgram = require('dgram');
const dir = process.argv[process.argv.length - 1];
const S = (f) => JSON.stringify(path.join(dir, f));
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const results = {};
const capt = '/mnt/project-files/capturas';
let last = new Uint8Array(512);
const udp = dgram.createSocket('udp4');
udp.on('message', (m) => { if (m.toString('latin1', 0, 7) === 'Art-Net') last = m.subarray(18); });
udp.bind(6454, '127.0.0.1');
let started = false;
app.on('browser-window-created', (_e, win) => {
  if (started) return; started = true;
  ipcMain.removeHandler('confirm'); ipcMain.handle('confirm', () => 0);
  win.setSize(1400, 900);
  win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 3) console.log('CONSOLE', e.message); });
  win.webContents.once('did-finish-load', async () => {
    const js = (c) => win.webContents.executeJavaScript(c);
    const T = 'window.__tsl';
    const shot = async (name) => { const png = (await win.webContents.capturePage()).toPNG(); fs.writeFileSync(path.join(dir, name), png); try { fs.mkdirSync(capt, { recursive: true }); fs.writeFileSync(path.join(capt, name), png); } catch {} };
    const answer = async (text) => { for (let i = 0; i < 20 && !(await js(`!!document.querySelector('#askV')`)); i++) await wait(100); await js(`(() => { const i = document.querySelector('#askV'); i.value = ${JSON.stringify(text)}; i.closest('form').querySelector('button[value=ok]').click(); })()`); };
    const ch = (a, n) => [...last.slice(a - 1, a - 1 + n)];
    try {
      for (let i = 0; i < 50 && !(await js('!!window.__tsl')); i++) await wait(200);
      await js(`localStorage.removeItem('tsl.draft')`);
      await js(`window.tsl.dmx.setCfg({ driver: 'artnet', artnetIp: '127.0.0.1' })`);
      results.connect = await js(`window.tsl.dmx.connect().then(s => s.connected)`);
      // Biblioteca
      results.libUking = await js(`window.tsl.dmx.libSearch('uking').then(l => l.map(f => f.maker + ' ' + f.model))`);
      results.libMovers = await js(`window.tsl.dmx.libSearch('cabeza movil').then(l => l.length)`);
      results.table = await js(`window.tsl.dmx.libTable('1 Pan\\n2 Pan fino\\n3 Tilt\\n4 Tilt fino\\n5 Velocidad\\n6 Dimmer').then(l => l.map(c => c.role))`);
      await js(`(async () => { const { state } = ${T}; state.project = ${T}.normalize({ name: 'Cabezas', categories: [{ name: 'Escenario', items: [] }] });
        const out = state.project.outputs[0].id;
        state.project.dmx = { fixtures: [{ id: 'u1', name: 'Cabeza izquierda', profile: 'uking50-11', addr: 1, color: '#ff9900' }, { id: 'u2', name: 'Cabeza derecha', profile: 'uking50-11', addr: 12, color: '#3a86ff' }, { id: 'p', name: 'PAR', profile: 'led36par-7', addr: 30, color: '#db0000' }], custom: {}, positions: [], base: {}, cal: {}, tracks: [] };
        state.project.hueEffects = [{ id: 'fx1', name: 'Sirena', text: 'rojo 100%\\nespera 0,5 s\\napaga\\nespera 0,5 s\\nbucle', steps: [{ on: true, color: '#ff0000', bri: 100, wait: 0.5 }, { on: false, wait: 0.5 }], loop: true }];
        const c = state.project.categories[0].items;
        c.push({ type: 'dmx', id: 'own', name: 'Sirena DMX', color: '#db0000', left: 'toggle', right: 'toggle', dmx: { effect: 'custom:fx1', fixtures: ['p'], intensity: 100 } });
        c.push({ type: 'light', id: 'hue', name: 'Rojo Hue + DMX', color: '#bf190d', left: 'toggle', right: 'toggle', hue: { mode: 'fixed', effect: 'color', color: '#00ff00', lights: ['all'], intensity: 100, dmxAlso: ['p'] } });
        c.push({ type: 'sound', id: 'snd', name: 'Entrada del actor', file: ${S('medio.wav')}, volume: 60, output: out, left: 'toggle', right: 'toggle', color: '#5c0d07' });
        state.project = ${T}.normalize(state.project); await ${T}.afterProjectChange(); })()`);
      await wait(400);
      // 1) Efecto propio en el PAR por DMX (sirena roja en bucle)
      await js(`void ${T}.trigger(${T}.findItem('own'), 'toggle')`); await wait(200);
      results.ownOn = ch(30, 2); await wait(500); results.ownOff = ch(30, 1);
      await js(`void ${T}.trigger(${T}.findItem('own'), 'toggle')`); await wait(200);
      // 2) Botón Hue con «también en DMX» (sin puente Hue: solo sale por DMX)
      await js(`void ${T}.trigger(${T}.findItem('hue'), 'toggle')`); await wait(300);
      results.hueDmx = ch(30, 4);
      await js(`void ${T}.trigger(${T}.findItem('hue'), 'toggle')`); await wait(300);
      results.hueDmxOff = ch(30, 1);
      // 3) Panel de cabezas: apuntar con el ratón (pan/tilt directo, sin calibrar)
      await js(`${T}.dmx.movers.open()`); await wait(500);
      const pad = await js(`(() => { const r = document.querySelector('.mv-stage').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; })()`);
      const click = async (fx, fy) => { const x = pad.x + pad.w * fx, y = pad.y + pad.h * fy; win.webContents.sendInputEvent({ type: 'mouseDown', x, y, button: 'left', clickCount: 1 }); await wait(60); win.webContents.sendInputEvent({ type: 'mouseUp', x, y, button: 'left', clickCount: 1 }); await wait(250); };
      await click(0.25, 0.25);
      results.aim = { u1: [last[0], last[2]], u2: [last[11], last[13]] };
      await js(`(() => { const r = document.querySelector('#mvDim'); r.value = 80; r.dispatchEvent(new Event('input')); document.querySelector('.mv-sw [data-col="#ff0000"]').click(); })()`); await wait(300);
      await js(`document.querySelector('.mv-gobo [data-gobo="3"]').click()`); await wait(300);
      results.look = { dim: last[7], color: last[4], gobo: last[5] }; // v0.21: tabla buena de la UKing
      await shot('v18-cabezas.png');
      // 4) Calibración (4 esquinas) de la cabeza izquierda y luego apuntar al centro del escenario
      await js(`document.querySelector('.movers [data-h=u2]').click()`); await wait(200);
      await js(`document.querySelector('.movers [data-a=cal]').click()`); await wait(300);
      await shot('v18-calibrar.png');
      for (const [fx, fy] of [[0.3, 0.3], [0.7, 0.3], [0.8, 0.7], [0.2, 0.7]]) { await click(fx, fy); await js(`document.querySelector('.mv-cal [data-c=next]').click()`); await wait(200); }
      results.cal = await js(`${T}.state.project.dmx.cal.u1?.pts?.length`);
      await js(`document.querySelector('.movers [data-h=u2]').click()`); await wait(200);
      await click(0.5, 0.5);
      results.center = { u1: [last[0], last[2]] };
      await shot('v18-escenario.png');
      // 5) Escena guardada y fundido
      await js(`document.querySelector('.movers [data-a=save]').click()`); await answer('Centro escenario'); await wait(300);
      await click(0.05, 0.05); await wait(200);
      results.before = last[0];
      await js(`(() => { const f = document.querySelector('#mvFade'); f.value = 1; f.dispatchEvent(new Event('change')); document.querySelector('.movers [data-go]').click(); })()`);
      await wait(500); results.mid = last[0]; await wait(900); results.after = last[0];
      // 6) Grabar movimiento (sin sonido)
      await js(`document.querySelector('.movers [data-a=rec]').click()`); await wait(150);
      for (const f of [0.2, 0.4, 0.6, 0.8]) await click(f, 0.5);
      await shot('v18-grabando.png');
      await js(`document.querySelector('.movers [data-a=stoprec]').click()`); await answer('Barrido'); await wait(300);
      results.track = await js(`(() => { const t = ${T}.state.project.dmx.tracks[0]; return t && { name: t.name, n: t.fx.u1.p.length, first: t.fx.u1.p[0], lastP: t.fx.u1.p.at(-1) }; })()`);
      await js(`document.querySelector('.movers button[value=ok]').click()`); await wait(200);
      // 7) Escena en la onda del sonido (en el segundo 1,5)
      await js(`(() => { const it = ${T}.findItem('snd'); it.dmxCues = [{ t: 1.5, posId: ${T}.state.project.dmx.positions[0].id, fade: 0 }]; })()`);
      await js(`window.tsl.dmx.set('u1', { pan: 0 }); window.tsl.dmx.release(['u1','u2'])`); await wait(200);
      results.cueBefore = last[0];
      await js(`void ${T}.trigger(${T}.findItem('snd'), 'toggle')`); await wait(2000);
      results.cueAfter = last[0];
      await js(`${T}.stopEverything(0)`); await wait(300);
      // 8) Ventanas para el manual
      await js(`${T}.dmx.dialog()`); await wait(700);
      await js(`document.querySelector('.dmxdlg [data-t=setup]').click()`); await wait(400); await shot('v18-dmx-configurar.png');
      await js(`document.querySelector('.dmxdlg [data-a=add]').click()`); await wait(400);
      await js(`(() => { const q = document.querySelector('#libQ'); q.value = 'uking'; q.dispatchEvent(new Event('input')); })()`); await wait(600);
      await js(`[...document.querySelectorAll('.liblist .li')].find(x => /Gobo/.test(x.textContent))?.click()`); await wait(500);
      await shot('v18-biblioteca.png');
      results.libAdd = await js(`(() => { const b = [...document.querySelectorAll('#libPick [data-m]')].find(x => /11/.test(x.textContent)); b?.click(); return ${T}.state.project.dmx.fixtures.length; })()`);
      await wait(400);
      await js(`document.querySelector('.dmxdlg [data-a=customp]').click()`); await wait(300);
      await js(`(() => { document.querySelector('#tbText').value = 'CH1 Pan\\nCH2 Pan fine\\nCH3 Tilt\\nCH4 Tilt fine\\nCH5 Speed\\nCH6 Dimmer\\nCH7 Strobe\\nCH8 Color\\nCH9 Gobo\\nCH10 Auto\\nCH11 Reset'; document.querySelector('[data-a=parse]').click(); })()`); await wait(500);
      await shot('v18-tabla.png');
      await js(`document.querySelectorAll('dialog[open]').forEach(d => d.close())`); await wait(300);
      await js(`${T}.editAny(${T}.findItem('snd'))`); await wait(700);
      await js(`document.querySelector('#dlgItem .cues')?.scrollIntoView()`); await wait(200); await shot('v18-onda.png');
      await js(`document.querySelector('#dlgItem button[value=cancel]').click()`); await wait(300);
      await js(`${T}.editAny(${T}.findItem('hue'))`); await wait(600); await js(`document.querySelector('#dlgItem [name=hueDmx]')?.scrollIntoView({ block: 'center' })`); await wait(200); await shot('v18-boton-hue-dmx.png');
      results.hueDmxSel = await js(`document.querySelector('#dlgItem [name=hueDmx]')?.value`);
      await js(`document.querySelector('#dlgItem button[value=cancel]').click()`); await wait(300);
      await js(`${T}.dmx.dialog()`); await wait(500); await js(`document.querySelector('.dmxdlg [data-a=myfx]').click()`); await wait(600); await shot('v18-mis-efectos.png');
    } catch (e) { results.error = String(e.stack || e); }
    console.log('RESULTS ' + JSON.stringify(results));
    app.exit(0);
  });
});
require('../src/main.js');
