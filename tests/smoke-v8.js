// Prueba de humo v0.8: pestaña «Más» y funciones de Sound Show 2: vídeo/imagen a pantalla, lista de
// reproducción, voz, QLC+ (servidor falso), OSC de entrada y salida, HTTP, efectos de audio, ducking,
// crossfader, pausa, volumen del próximo, deshacer, buscador, favoritos, programaciones, temporizadores,
// historial, grabar y editor de forma de onda.
// Uso: TSL_TEST=1 xvfb-run electron --no-sandbox tests/smoke-v8.js <carpeta-con-muestras>
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const http = require('http');
const dgram = require('dgram');
const { WebSocketServer } = require('ws');
const { oscEncode, oscDecode, parseArgs } = require('../src/integrations');
const dir = process.argv[process.argv.length - 1];
const S = (f) => JSON.stringify(path.join(dir, f));
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const results = {};
// QLC+ falso
const qlcLog = [];
const wss = new WebSocketServer({ port: 19999, path: '/qlcplusWS' });
wss.on('connection', (ws) => ws.on('message', (m) => {
  m = String(m); qlcLog.push(m);
  if (m === 'QLC+API|getFunctionsList') ws.send('QLC+API|getFunctionsList|1|Escena roja|2|Chaser estroboscopio');
  if (m === 'QLC+API|getWidgetsList') ws.send('QLC+API|getWidgetsList|7|Botón humo');
}));
// Receptor OSC y HTTP falsos
const oscGot = []; const udp = dgram.createSocket('udp4'); udp.on('message', (m) => oscGot.push(...oscDecode(m))); udp.bind(19100);
const httpGot = []; const web = http.createServer((req, res) => { httpGot.push(req.method + ' ' + req.url); res.end('ok'); }).listen(19101);

let started = false;
app.on('browser-window-created', (_e, win) => {
  if (started) return; started = true;
  win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 3) console.log('CONSOLE', e.message, e.sourceId || '', e.lineNumber || ''); });
  win.webContents.once('did-finish-load', async () => {
    const js = (c) => win.webContents.executeJavaScript(c);
    const shot = async (name, w = win) => fs.writeFileSync(path.join(dir, name), (await w.webContents.capturePage()).toPNG());
    const T = 'window.__tsl';
    try {
      for (let i = 0; i < 50 && !(await js('!!window.__tsl')); i++) await wait(200);
      results.oscCodec = JSON.stringify(oscDecode(oscEncode('/a/b', parseArgs('1 0.5 "hola mundo"'))));
      await js(`(() => {
        const { state, extras } = ${T}; const out = state.project.outputs[0].id;
        const base = { type:'sound', volume:100, output: out, left:'toggle', right:'toggleFade', color:'#891200', fadeIn:0, fadeOut:0, start:0, end:0, speed:1, pan:0, motion:'none', route:[], key:'' };
        const c = state.project.categories[0]; c.items.length = 0;
        c.items.push({ ...base, id:'amb', name:'Viento', file:${S('largo.wav')}, xf:'A', fav:true, tags:'ambiente fondo' });
        c.items.push({ ...base, id:'voz', name:'Aviso', file:${S('estereo.wav')}, duck:60 });
        c.items.push({ ...base, id:'gr', name:'Grito', file:${S('mono.wav')}, fx:{ preset:'ultratumba', eq:[5,2,0,-2,-4], pitch:-5, reverb:45, reverbSize:3.5, lp:5000 } });
        c.items.push({ ...base, type:'video', id:'vid', name:'Vídeo', file:${S('video.mp4')}, fade:0.2, volume:50, end:'black' });
        c.items.push({ ...base, type:'video', id:'img', name:'Imagen', file:${JSON.stringify(path.resolve(__dirname, '../build/icon-256.png'))}, fade:0.2, duration:0 });
        c.items.push({ ...base, type:'playlist', id:'pl', name:'Lista', tracks:[${S('mono.wav')}, ${S('estereo.wav')}], order:'seq', loop:true, xfade:0, right:'next' });
        c.items.push({ ...base, type:'qlc', id:'q', name:'Escena roja', qlcMode:'function', qlcId:'1', qlcAction:'toggle' });
        c.items.push({ ...base, type:'net', id:'osc', name:'OSC', netMode:'osc', host:'127.0.0.1', port:19100, address:'/luz/1', args:'1 0.5 "hola"' });
        c.items.push({ ...base, type:'net', id:'web', name:'Web', netMode:'http', url:'http://127.0.0.1:19101/susto?x=1', method:'GET' });
        c.items.push({ ...base, type:'link', id:'lnk', name:'Enlace al grito', target:'gr' });
        c.items.push({ ...base, type:'tts', id:'tts', name:'Voz', text:'Hola', fx:null });
        state.project = ${T}.normalize(state.project); ${T}.render();
      })()`);
      await js(`${T}.engine.preload(${T}.state.project.categories[0].items)`); await wait(800);
      const P = (id) => `[...${T}.engine.players.values()].find(p => p.item.id === '${id}' || p.parent === '${id}')`;
      // Efectos
      await js(`void ${T}.trigger(${T}.findItem('gr'), 'toggle')`); await wait(300);
      results.fx = await js(`(() => { const p = ${P('gr')}; return p ? { fx: !!p.fx, rate: Math.round(p.rate * 1000) / 1000 } : null; })()`);
      await js(`void ${T}.engine.stopAll(0)`); await wait(200);
      // Ducking y crossfader
      await js(`void ${T}.trigger(${T}.findItem('amb'), 'toggle')`); await wait(300);
      results.mixBefore = await js(`Math.round(${P('amb')}.mix.gain.value * 100) / 100`);
      await js(`void ${T}.trigger(${T}.findItem('voz'), 'toggle')`); await wait(900);
      results.ducked = await js(`Math.round(${P('amb')}.mix.gain.value * 100) / 100`);
      await js(`void ${T}.stopItem('voz', 0)`); await wait(1200);
      results.unducked = await js(`Math.round(${P('amb')}.mix.gain.value * 100) / 100`);
      await js(`${T}.engine.setCrossfader(100)`); await wait(900);
      results.xfB = await js(`Math.round(${P('amb')}.mix.gain.value * 100) / 100`);
      await js(`${T}.engine.setCrossfader(50)`);
      // Pausa
      await js(`void ${T}.trigger(${T}.findItem('amb'), 'pause')`); const pa = await js(`${P('amb')}.position()`); await wait(500);
      results.paused = { same: Math.abs((await js(`${P('amb')}.position()`)) - pa) < 0.01, active: await js(`${T}.isActive(${T}.findItem('amb'))`) };
      await js(`void ${T}.trigger(${T}.findItem('amb'), 'pause')`); await wait(500);
      results.resumed = (await js(`${P('amb')}.position()`)) > pa + 0.2;
      await shot('v08-sonando.png');
      await js(`void ${T}.engine.stopAll(0)`); await wait(200);
      // Volumen del próximo
      await js(`${T}.state.nextVolume = 30; void ${T}.trigger(${T}.findItem('voz'), 'toggle')`); await wait(200);
      results.nextVol = { vol: await js(`${P('voz')}.volPct`), reset: await js(`${T}.state.nextVolume`) };
      await js(`void ${T}.engine.stopAll(0)`);
      // Lista
      await js(`void ${T}.trigger(${T}.findItem('pl'), 'toggle')`); await wait(300);
      results.pl1 = await js(`${P('pl')}?.item.file.split('/').pop()`);
      await js(`void ${T}.trigger(${T}.findItem('pl'), 'next')`); await wait(400);
      results.pl2 = await js(`[...${T}.engine.players.values()].filter(p => p.parent === 'pl' && !p.stopping).map(p => p.item.file.split('/').pop())`);
      await js(`void ${T}.trigger(${T}.findItem('pl'), 'toggle')`); await wait(300);
      results.plStopped = !(await js(`${T}.isActive(${T}.findItem('pl'))`));
      // Enlace
      await js(`void ${T}.trigger(${T}.findItem('lnk'), 'toggle')`); await wait(300);
      results.link = await js(`${T}.engine.isPlaying('gr')`);
      await js(`void ${T}.engine.stopAll(0)`);
      // Vídeo e imagen
      await js(`void ${T}.trigger(${T}.findItem('vid'), 'toggle')`); await wait(1500);
      const scr = BrowserWindow.getAllWindows().find(w => w !== win && w.getTitle().startsWith('Pantalla'));
      results.screen = { open: !!scr, layers: scr ? await scr.webContents.executeJavaScript(`document.querySelectorAll('.layer').length`) : 0, active: await js(`${T}.isActive(${T}.findItem('vid'))`) };
      if (scr) await shot('v08-pantalla.png', scr);
      await js(`void ${T}.trigger(${T}.findItem('img'), 'toggle')`); await wait(800);
      results.imgReplaces = scr ? await scr.webContents.executeJavaScript(`[...document.querySelectorAll('.layer')].map(e => e.tagName)`) : null;
      await js(`${T}.stopEverything(0)`); await wait(600);
      results.screenAfterStop = scr ? await scr.webContents.executeJavaScript(`document.querySelectorAll('.layer').length`) : null;
      // QLC+
      const qc = await js(`window.tsl.qlcConnect('127.0.0.1:19999')`); await wait(400);
      results.qlcConnect = qc; results.qlcInfo = await js(`window.tsl.qlcInfo().then(i => i.functions.map(f => f.name))`);
      await js(`void ${T}.trigger(${T}.findItem('q'), 'toggle')`); await wait(200);
      results.qlcOn = await js(`${T}.isActive(${T}.findItem('q'))`);
      await js(`void ${T}.trigger(${T}.findItem('q'), 'toggle')`); await wait(200);
      results.qlcLog = qlcLog.filter(m => m.includes('setFunctionStatus'));
      // OSC y HTTP de salida
      await js(`void ${T}.trigger(${T}.findItem('osc'), 'toggle')`); await js(`void ${T}.trigger(${T}.findItem('web'), 'toggle')`); await wait(500);
      results.oscOut = oscGot.map(m => m.address + ' ' + m.args.join(' ')); results.httpOut = httpGot;
      // OSC de entrada
      await js(`${T}.state.project.settings.oscIn = 19102; void ${T}.extras.applySettings()`); await wait(300);
      const tx = dgram.createSocket('udp4'); tx.send(oscEncode('/tsl/trigger', parseArgs('"Grito"')), 19102, '127.0.0.1'); await wait(500);
      results.oscIn = await js(`${T}.engine.isPlaying('gr')`);
      tx.send(oscEncode('/tsl/stop', []), 19102, '127.0.0.1'); await wait(300); tx.close();
      results.oscStop = !(await js(`${T}.engine.isPlaying('gr')`));
      // Voz (sin voces de Windows en Linux: no debe colgarse)
      await js(`void ${T}.trigger(${T}.findItem('tts'), 'toggle')`); await wait(500);
      // Programación «a la hora» y temporizador
      const hm = await js(`(() => { const d = new Date(); return String(d.getHours()).padStart(2,'0') + ':' + String(d.getMinutes()).padStart(2,'0'); })()`);
      await js(`void ${T}.engine.stopAll(0); ${T}.state.project.schedules = [{ id:'s1', itemId:'voz', mode:'at', time:'${hm}', enabled:true }]`); await wait(800);
      results.schedule = await js(`${T}.engine.isPlaying('voz')`);
      await js(`void ${T}.engine.stopAll(0)`);
      // Historial
      results.history = await js(`document.querySelector('#btnMore').click(), [...document.querySelectorAll('#morePanel details')].map(d => d.dataset.k)`);
      await js(`document.querySelector('#morePanel details[data-k=hist]').open = true`); await wait(200);
      results.histRows = await js(`document.querySelectorAll('#m-hist .hist > div').length`);
      await js(`document.querySelector('#morePanel details[data-k=time]').open = true`); await wait(200);
      await js(`document.querySelector('#tName').value = 'Grupo 3'; document.querySelector('#tMin').value = '0.02'; document.querySelector('#tItem').value = 'voz'; document.querySelector('#tAdd').click()`);
      await wait(2000);
      results.timer = await js(`${T}.engine.isPlaying('voz')`);
      results.timerStatus = await js(`${T}.extras.timersStatus().timers`);
      await js(`void ${T}.engine.stopAll(0)`);
      await shot('v08-mas.png');
      // Grabar lo que sale por la salida principal
      await js(`document.querySelector('#morePanel details[data-k=rec]').open = true`); await wait(200);
      await js(`void ${T}.trigger(${T}.findItem('voz'), 'toggle')`);
      await js(`void ${T}.extras.record('${'out1'}')`); await wait(1500); await js(`void ${T}.extras.record()`); await wait(1500);
      results.rec = await js(`${T}.state.project.categories[0].items.filter(x => x.name.startsWith('Grabación')).map(x => x.file.includes('grabaciones'))`);
      // Deshacer
      await js(`${T}.toggleEdit ? 0 : 0; document.querySelector('#btnEdit').click()`); await wait(400);
      results.beforeUndo = await js(`${T}.state.project.categories.map(c => c.items.map(x => x.id).join(','))`);
      await js(`${T}.findItem('voz').name = 'CAMBIADO'; void ${T}.extras.snapshot()`); await wait(600);
      await js(`void ${T}.extras.undo()`); await wait(200);
      results.undo = await js(`${T}.findItem('voz').name`);
      await js(`document.querySelector('#btnEdit').click()`);
      // Buscador y favoritos
      results.favs = await js(`[...document.querySelectorAll('#favBar .fav')].map(b => b.textContent)`);
      await js(`void ${T}.extras.search()`); await wait(100);
      await js(`(() => { const i = document.querySelector('#searchBox input'); i.value = 'grito'; i.dispatchEvent(new Event('input')); })()`); await wait(100);
      await shot('v08-buscar.png');
      await js(`document.querySelector('#searchBox input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }))`); await wait(300);
      results.search = await js(`${T}.engine.isPlaying('gr')`);
      await js(`void ${T}.engine.stopAll(0)`);
      // Pantallazos de diálogos
      await js(`void ${T}.extras.fxDialog({ preset: 'ultratumba' }, () => {})`); await wait(300); await shot('v08-efectos.png');
      await js(`document.querySelector('dialog[open] [data-a=cancel]').click()`); await wait(200);
      js(`void ${T}.extras.waveEditor(${T}.findItem('voz'), () => {})`); await wait(1200); await shot('v08-editor.png');
      await js(`document.querySelector('dialog[open] [data-a=cancel]').click()`); await wait(200);
      await js(`void ${T}.extras.editExtra(${T}.findItem('vid'))`); await wait(300); await shot('v08-video.png');
      await js(`document.querySelector('#dlgItem').close()`);
      await js(`void ${T}.extras.editExtra(${T}.findItem('net'.length ? 'osc' : ''))`); await wait(300); await shot('v08-osc.png');
      await js(`document.querySelector('#dlgItem').close()`);
      await js(`document.querySelector('#btnEdit').click()`); await wait(200);
      await js(`${T}.addChooserTest && ${T}.addChooserTest()`);
      results.overflow = await js(`document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight`);
      console.log('SMOKE8', JSON.stringify(results, null, 1));
    } catch (e) { console.log('SMOKE-ERR', e.stack || e, JSON.stringify(results)); }
    wss.close(); udp.close(); web.close(); app.exit(0);
  });
});
require('../src/main.js');
