// Prueba de humo v0.16: teclas globales, salas (salida, altavoces, luces, volumen, parar), relámpagos en los
// golpes del sonido (marcas en la onda) y luces que siguen al volumen.
// Uso: TSL_TEST=1 xvfb-run -a electron --no-sandbox tests/smoke-v16.js <carpeta-con-muestras>
// Muestras: medio.wav (10 s) y trueno.wav (10 s con golpes a 2, 5 y 8 s).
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
    const L = (n) => ({ name: n, type: 'Extended color light', state: { on: true, bri: 100, xy: [0.4, 0.4], colormode: 'xy', reachable: true } });
    if (req.url === '/api/TESTUSER/lights') return res.end(JSON.stringify({ 1: L('Pasillo'), 2: L('Quirófano') }));
    if (req.url === '/api/TESTUSER/groups') return res.end(JSON.stringify({}));
    if (req.method === 'PUT') { hueLog.push({ t: Date.now(), url: req.url, body: JSON.parse(b || '{}') }); return res.end(JSON.stringify([{ success: {} }])); }
    res.end('[]');
  });
}).listen(18768);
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
    try {
      for (let i = 0; i < 50 && !(await js('!!window.__tsl')); i++) await wait(200);
      await js(`localStorage.removeItem('tsl.draft')`);
      await js(`window.tsl.hue.pair('http://127.0.0.1:18768')`);
      await js(`(async () => { const { state } = ${T}; state.project = ${T}.normalize({ name: 'Pasaje', categories: [{ name: 'Sustos', items: [] }] });
        const out = state.project.outputs[0].id;
        state.project.rooms = [{ id: 'r1', name: 'Quirófano', color: '#3a86ff', output: out, route: [0], lights: ['2'], volume: 100, ambient: 'amb' }, { id: 'r2', name: 'Sótano', color: '#1d4d2b', output: out, route: [1], lights: ['1'], volume: 80 }];
        const c = state.project.categories[0].items;
        c.push({ type:'sound', id:'s1', name:'Grito', file:${S('medio.wav')}, volume:100, output: out, room: 'r1', left:'toggle', right:'toggle', color:'#891200', key: 'F7' });
        c.push({ type:'sound', id:'amb', name:'Ambiente quirófano', file:${S('medio.wav')}, volume:60, output: out, room: 'r1', loop: true, left:'toggle', right:'toggle', color:'#16324f', key: 'A' });
        c.push({ type:'sound', id:'tr', name:'Trueno', file:${S('trueno.wav')}, volume:100, output: out, left:'toggle', right:'toggle', color:'#5c0d07', lightSync: { mode: 'marks', effect: 'flashShort', lights: ['all'], lead: 0, sens: 50, gap: 0.35, times: [] } });
        c.push({ type:'sound', id:'lv', name:'Música', file:${S('trueno.wav')}, volume:100, output: out, left:'toggle', right:'toggle', color:'#3d1a4f', lightSync: { mode: 'level', style: 'follow', lights: ['1'], color: '#ff0000', min: 5, max: 100 } });
        c.push({ type:'light', id:'lq', name:'Rojo quirófano', color:'#db0000', left:'toggle', right:'toggle', hue: { mode: 'fixed', effect:'color', color:'#ff0000', lights:['room:r1'], intensity: 100 } });
        c.push({ type:'sequence', id:'sq', name:'Bajar sótano', color:'#555', left:'toggle', right:'toggle', steps: [{ action: 'roomVol', room: 'r2', value: 30, wait: 0 }] });
        state.project = ${T}.normalize(state.project); await ${T}.afterProjectChange(); })()`);
      await js(`${T}.lights.init()`); await wait(1200);
      // 1) Teclas globales
      await js(`${T}.state.project.settings.globalKeys = 'safe'`);
      results.globalList = await js(`${T}.globalKeyList().map(k => k.accel + '→' + (k.id || k.cmd))`);
      results.accel = await js(`[${T}.keyToAccel('Num1'), ${T}.keyToAccel('Alt+Ctrl+K'), ${T}.keyToAccel('ArrowUp'), ${T}.keyToAccel('Escape')]`);
      results.globalFailed = await js(`window.tsl.globalKeys(${T}.globalKeyList())`);
      await js(`${T}.handleRemote({ cmd: 'trigger', id: 's1', button: 'left', global: true })`); await wait(600);
      // 2) Salas: sale por la salida y el altavoz de la sala, con su bus
      results.roomPlayer = await js(`(() => { const p = [...${T}.engine.players.values()].find(p => p.item.id === 's1'); return p ? { route: p.item.route, room: p.item.room, bus: !!p.out.rooms?.get('r1') } : null; })()`);
      await js(`${T}.renderRooms()`); await wait(300);
      results.strip = await js(`[...document.querySelectorAll('#roomsStrip .room .rn')].map(x => x.textContent)`);
      await js(`${T}.setRoomVol('r1', 0)`);
      results.roomMuted = await js(`${T}.engine.roomVol.get('r1')`);
      await js(`${T}.setRoomVol('r1', 100)`);
      await shot('v16-salas-panel.png');
      await js(`${T}.stopRoom('r1', 0)`); await wait(300);
      results.roomStopped = await js(`[...${T}.engine.players.values()].filter(p => p.item.room === 'r1' && !p.stopping).length`);
      // Luces de la sala
      hueLog.length = 0;
      await js(`void ${T}.trigger(${T}.findItem('lq'), 'toggle')`); await wait(900);
      results.roomLights = [...new Set(hueLog.map(h => h.url.match(/lights\/(\d+)/)?.[1]))];
      await js(`void ${T}.trigger(${T}.findItem('lq'), 'toggle')`); await wait(500);
      // Secuencia: volumen de una sala
      await js(`void ${T}.trigger(${T}.findItem('sq'), 'toggle')`); await wait(500);
      results.seqRoomVol = await js(`${T}.roomOf('r2').volume`);
      // Diálogo de salas
      await js(`${T}.roomsDialog()`); await wait(500); await shot('v16-salas.png');
      await js(`document.querySelector('dialog[open] button[value=cancel]').click()`); await wait(200);
      // 3) Relámpagos en los golpes: detectar en el diálogo
      await js(`${T}.editAny(${T}.findItem('tr'))`); await wait(800);
      await js(`document.querySelector('#dlgItem [data-a=lsdetect]').click()`); await wait(2500);
      results.detectInfo = await js(`document.querySelector('#dlgItem .lscount').textContent`);
      await js(`document.querySelector('#dlgItem .lswave').scrollIntoView()`); await wait(300);
      await shot('v16-relampagos.png');
      await js(`document.querySelector('#dlgItem button[value=ok]').click()`); await wait(400);
      results.times = await js(`${T}.findItem('tr').lightSync.times`);
      hueLog.length = 0; const t0 = Date.now();
      await js(`void ${T}.trigger(${T}.findItem('tr'), 'toggle')`); await wait(9500);
      const flashes = hueLog.filter(h => h.body.on === true && h.body.bri === 254 && h.body.transitiontime === 0).map(h => (h.t - t0) / 1000);
      const groups = []; for (const t of flashes) if (!groups.length || t - groups.at(-1) > 1) groups.push(t);
      results.flashAt = groups.map(t => Math.round(t * 10) / 10);
      await js(`${T}.stopEverything(0)`); await wait(500);
      // 4) Luces según el volumen
      hueLog.length = 0;
      await js(`void ${T}.trigger(${T}.findItem('lv'), 'toggle')`); await wait(6000);
      const bris = hueLog.filter(h => h.url.includes('/lights/1/') && h.body.bri != null).map(h => h.body.bri);
      results.levelBri = { n: bris.length, min: Math.min(...bris), max: Math.max(...bris) };
      await js(`${T}.stopEverything(0)`); await wait(800);
      results.levelRestored = hueLog.at(-1)?.body;
      // 5) Configuración: teclas globales
      await js(`${T}.configDialog()`); await wait(500);
      results.cfgGlobal = await js(`document.querySelector('#cGKeys')?.value`);
    } catch (e) { results.error = String(e.stack || e); }
    console.log('RESULTS ' + JSON.stringify(results, null, 1));
    app.exit(0);
  });
});

require('../src/main.js');
