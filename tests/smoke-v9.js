// Prueba de humo v0.9: proyecto con cambios sin guardar (aviso, recuperar al abrir, preguntar al salir),
// fundidos en la forma de onda, borde pulsante, selección de varios botones, luces enlazadas,
// «Luces normales» configurable, vídeo delante en la misma pantalla y mando móvil (fondo y luces).
// Uso: TSL_TEST=1 xvfb-run -a electron --no-sandbox tests/smoke-v9.js <carpeta-con-muestras>
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const http = require('http');
const dir = process.argv[process.argv.length - 1];
const S = (f) => JSON.stringify(path.join(dir, f));
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const results = {};
const desk = '/tmp/v9-escritorio';
fs.rmSync(desk, { recursive: true, force: true }); fs.mkdirSync(desk, { recursive: true });
// Puente Hue falso
const hueLog = [];
http.createServer((req, res) => {
  let b = ''; req.on('data', d => b += d); req.on('end', () => {
    res.setHeader('Content-Type', 'application/json');
    if (req.method === 'POST' && req.url === '/api') return res.end(JSON.stringify([{ success: { username: 'TESTUSER' } }]));
    if (req.url === '/api/TESTUSER/lights') return res.end(JSON.stringify({ 1: { name: 'Pasillo', type: 'Extended color light', state: { on: true, bri: 100, xy: [0.4, 0.4], reachable: true } }, 2: { name: 'Celda', type: 'Extended color light', state: { on: false, bri: 50, xy: [0.3, 0.3], reachable: true } }, 3: { name: 'Sótano', type: 'Extended color light', state: { on: true, bri: 200, xy: [0.6, 0.3], reachable: true } } }));
    if (req.url === '/api/TESTUSER/groups') return res.end(JSON.stringify({}));
    if (req.method === 'PUT') { hueLog.push({ url: req.url, body: JSON.parse(b || '{}') }); return res.end(JSON.stringify([{ success: {} }])); }
    res.end('[]');
  });
}).listen(18766);
// Respuestas automáticas a los avisos del programa (cola: se usa la primera; si no hay, 0).
const answers = []; const asked = [];
let started = false;
app.on('browser-window-created', (_e, win) => {
  if (started) return; started = true;
  ipcMain.removeHandler('confirm');
  ipcMain.handle('confirm', (_e2, a) => { asked.push(a.message); return answers.length ? answers.shift() : 0; });
  win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 3) console.log('CONSOLE', e.message); });
  win.webContents.once('did-finish-load', async () => {
    const js = (c) => win.webContents.executeJavaScript(c);
    const T = 'window.__tsl';
    const shot = async (name, w = win) => fs.writeFileSync(path.join(dir, name), (await w.webContents.capturePage()).toPNG());
    try {
      for (let i = 0; i < 50 && !(await js('!!window.__tsl')); i++) await wait(200);
      await js(`localStorage.removeItem('tsl.draft')`);
      // 1) Proyecto nuevo, se añaden botones SIN guardar → marca ● y al abrir el .tsl ofrece recuperarlos.
      const c = await js(`window.tsl.createProject({ name: 'Pasaje', base: ${JSON.stringify(desk)} })`);
      await js(`(async () => { const { state } = ${T}; state.project = ${T}.normalize({ name: 'Pasaje', categories: [{ name: 'Sonidos', items: [] }] }); state.filePath = ${JSON.stringify(c.filePath)}; await ${T}.save(); })()`);
      await wait(400);
      results.savedEmpty = JSON.parse(fs.readFileSync(c.filePath, 'utf8')).categories[0].items.length;
      await js(`(() => { const { state } = ${T}; const out = state.project.outputs[0].id;
        const base = { type:'sound', volume:100, output: out, left:'toggle', right:'toggleFade', color:'#891200', fadeIn:0, fadeOut:2 };
        const cat = state.project.categories[0];
        cat.items.push({ ...base, id:'a', name:'Viento', file:${S('largo.wav')}, fadeIn:2 });
        cat.items.push({ ...base, id:'b', name:'Grito', file:${S('mono.wav')}, icon:'😱' });
        cat.items.push({ ...base, id:'c', name:'Golpe', file:${S('estereo.wav')} });
        cat.items.push({ ...base, id:'d', name:'Puerta', file:${S('estereo.wav')} });
        cat.items.push({ ...base, type:'video', id:'vid', name:'Vídeo', file:${S('video.mp4')}, fade:0, volume:50, display:0 });
        state.project = ${T}.normalize(state.project); ${T}.render(); })()`);
      await js(`(() => { const { state } = ${T}; state.project.categories[0].items.length; })()`);
      await js(`document.querySelector('#masterVol').dispatchEvent(new Event('input'))`); // dirty()
      await wait(700);
      results.unsavedTitle = await js(`document.querySelector('#projectName').textContent`);
      answers.push(0); // «Recuperar los cambios»
      await js(`${T}.load(${JSON.stringify(c.filePath)})`);
      results.recoverAsked = asked[asked.length - 1];
      results.recoveredItems = await js(`${T}.state.project.categories[0].items.length`);
      results.recoveredPads = await js(`document.querySelectorAll('#grid .pad[data-id]').length`);
      results.stillUnsaved = await js(`${T}.checkUnsaved()`);
      results.dbgMissing = await js(`[...${T}.state.missing].join(',') + ' | ' + ${T}.findItem('a').file + ' | ' + !!document.querySelector('dialog[open]')`);
      // Al salir con cambios: pregunta. «Cancelar» = no se cierra.
      await wait(1500); await js(`${T}.state.project.categories[0].name = 'Sonidos 2'`); await wait(100);
      const closeAns = new Promise(r => ipcMain.once('close-answer', (_e3, ok) => r(ok)));
      answers.push(1); win.webContents.send('ask-close');
      results.closeCancel = await closeAns; results.closeAsked = asked[asked.length - 1];
      await js(`${T}.save().then(() => 0)`); await wait(500);
      results.afterSaveUnsaved = await js(`${T}.checkUnsaved()`);
      results.fileItems = JSON.parse(fs.readFileSync(c.filePath, 'utf8')).categories[0].items.length;
      // Doble clic en otro proyecto con el borrador de este sin guardar: se ofrece guardar.
      // 2) Fundido visual en la onda
      await js(`void ${T}.trigger(${T}.findItem('a'), 'toggle')`); await wait(500);
      results.fadeIn = await js(`(() => { const w = document.querySelector('.player .wave'); return { dir: w.dataset.dir, lv: Number(w.style.getPropertyValue('--lv')) }; })()`);
      await shot('v09-fadein.png');
      await wait(2000);
      results.afterFadeIn = await js(`document.querySelector('.player .wave').dataset.dir`);
      // 3) Borde pulsante azul en el botón que suena
      results.pulse = await js(`(() => { const p = document.querySelector('.pad[data-id=a]'); const cs = getComputedStyle(p); return { playing: p.classList.contains('playing'), anim: cs.animationName, border: cs.borderTopColor }; })()`);

      await js(`(() => { const p = [...${T}.engine.players.values()][0]; ${T}.engine.stopPlayer(p.id, 3); })()`); await wait(1200);
      results.fadeOut = await js(`(() => { const w = document.querySelector('.player .wave'); return { dir: w.dataset.dir, lv: Number(w.style.getPropertyValue('--lv')) }; })()`);
      await shot('v09-fadeout.png');
      await wait(2500);
      // 4) Selección múltiple y cambios comunes
      await js(`document.querySelector('#btnEdit').click()`); await wait(200);
      await js(`document.querySelector('[data-a=selmode]').click()`);
      await js(`['b','c','d'].forEach(id => document.querySelector('.pad[data-id=' + id + ']').click())`);
      results.selBar = await js(`document.querySelector('.selbar b')?.textContent`);
      await wait(300); await shot('v09-seleccion.png');
      await js(`document.querySelector('[data-a=bulk]').click()`); await wait(500);
      await shot('v09-cambiar.png');
      await js(`(() => { const d = [...document.querySelectorAll('dialog[open]')].pop(); const f = d.querySelector('form');
        d.querySelectorAll('.swatches i')[12].click(); f.volume.value = '70'; f.loop.value = '1'; f.left.value = 'toggleFade'; d.close('ok'); })()`); await wait(300);
      results.bulk = await js(`['b','c','d','a'].map(id => { const it = ${T}.findItem(id); return [it.color, it.volume, it.loop, it.left].join('/'); })`);
      answers.push(0);
      await js(`document.querySelector('[data-a=bdel]').click()`); await wait(300);
      results.afterDelete = await js(`${T}.state.project.categories[0].items.map(x => x.id)`);
      await js(`document.querySelector('#btnEdit').click()`);
      // 5) Hue: luces enlazadas y «Luces normales» configurable
      await js(`void window.tsl.hue.pair('http://127.0.0.1:18766')`); await js(`${T}.lights.refresh().then(() => 0)`);
      await js(`${T}.toggleHueLink('1'); ${T}.toggleHueLink('3')`);
      hueLog.length = 0; await js(`void ${T}.hueSet('1', { on: true, briPct: 40, transitiontime: 1 })`); await wait(400);
      results.linkedSet = [...new Set(hueLog.map(h => h.url.split('/')[4]))].sort();
      await js(`void ${T}.toggleHuePanel(true)`); await wait(400); await shot('v09-panel-luces.png');
      results.panelLinkedRows = await js(`document.querySelectorAll('.hp-row.linked').length`);
      hueLog.length = 0; await js(`void ${T}.hueEffect('blood', '3')`); await wait(600);
      results.linkedFx = [...new Set(hueLog.map(h => h.url.split('/')[4]))].sort();
      await js(`void ${T}.toggleHuePanel(false)`);
      await js(`${T}.state.project.settings.normalLights = { mode: 'custom', effect: 'color', color: '#00ff00', intensity: 30, lights: ['2'] }`);
      hueLog.length = 0; await js(`void ${T}.normalLights()`); await wait(1300);
      results.normal = hueLog.filter(h => h.url.includes('/lights/2/')).map(h => h.body).pop();
      await js(`void ${T}.configDialog()`); await wait(300); await js(`document.querySelector('[data-a=normalcfg]').click()`); await wait(300); await shot('v09-luces-normales.png');
      await js(`[...document.querySelectorAll('dialog[open]')].reverse().forEach(d => d.close())`);
      // 6) Vídeo en la misma pantalla: siempre delante
      await js(`void ${T}.trigger(${T}.findItem('vid'), 'toggle')`); await wait(1500);
      const scr = BrowserWindow.getAllWindows().find(w => w !== win && w.getTitle().startsWith('Pantalla'));
      results.videoOnTop = scr ? scr.isAlwaysOnTop() : 'sin ventana';
      await js(`void ${T}.trigger(${T}.findItem('vid'), 'toggle')`); await wait(300);
      // 7) Mando móvil: fondo del escritorio, borde azul y pestaña de luces
      await js(`${T}.state.project.settings.background = ${JSON.stringify(path.resolve(__dirname, '../build/icon-256.png'))}; ${T}.publishState()`);
      await js(`void ${T}.startRemote({ port: 18093, key: '4321' })`); await wait(500);
      const mob = new BrowserWindow({ width: 390, height: 844, show: true });
      mob.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 3) console.log('MOB', e.message); });
      await mob.loadURL('http://127.0.0.1:18093/?k=4321'); await wait(1500);
      const mj = (code) => mob.webContents.executeJavaScript(code);
      results.mobBg = await mj(`document.body.classList.contains('hasbgimg') && getComputedStyle(document.body).backgroundImage.includes('/img/__bg')`);
      results.mobBgLoads = await mj(`fetch('/img/__bg?k=4321').then(r => r.status + ' ' + r.headers.get('content-type'))`);
      await js(`void ${T}.trigger(${T}.findItem('a'), 'toggle')`); await wait(800);
      results.mobPulse = await mj(`getComputedStyle(document.querySelector('.pad.playing')).animationName`);
      await shot('v09-movil.png', mob);
      await js(`void ${T}.stopEverything(0)`);
      await mj(`document.querySelector('#lightsBtn').click()`); await wait(800);
      results.mobLights = await mj(`({ rows: document.querySelectorAll('.lrow[data-id]').length, linked: document.querySelectorAll('.lrow.linked').length, fx: document.querySelectorAll('#lFx option').length })`);
      await shot('v09-movil-luces.png', mob);
      hueLog.length = 0;
      await mj(`(() => { const r = document.querySelector('.lrow[data-id="3"] [data-k=bri]'); r.value = 25; r.dispatchEvent(new Event('change')); })()`); await wait(600);
      results.mobLinkedSet = [...new Set(hueLog.map(h => h.url.split('/')[4]))].sort();
      hueLog.length = 0;
      await mj(`document.querySelector('#lTo').value = 'linked'; document.querySelector('#lTo').dispatchEvent(new Event('change')); document.querySelector('#lGo').click()`); await wait(800);
      results.mobFx = [...new Set(hueLog.map(h => h.url.split('/')[4]))].sort();
      await mj(`document.querySelector('.lrow[data-id="2"] [data-k=link]').click()`); await wait(600);
      results.mobLinkAdd = await js(`${T}.state.project.settings.hueLinked`);
      // Tailscale en la lista de redes
      const { lanAddresses } = require('../src/remote-server.js');
      results.lan = lanAddresses().map(a => a.address);
      mob.close();
    } catch (e) { console.log('SMOKE-ERR', e.stack || e); }
    console.log('RESULTS', JSON.stringify(results, null, 1));
    app.exit(0);
  });
});
require('../src/main.js');
