// Prueba de humo v0.2: grupos, secuencias con GO, movimiento surround y mando móvil.
// Uso: electron tests/smoke-v2.js <wav51> <wavStereo> <carpeta-capturas>
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');
const [wav51, wav2, outDir] = process.argv.slice(-3);
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const results = {};
app.on('browser-window-created', (_e, win) => {
  win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 3) console.log('CONSOLE', e.message); });
  win.webContents.on('did-finish-load', async () => {
    let stepN = 0; const js = (code) => { const n = ++stepN; return win.webContents.executeJavaScript(code).catch(e => { throw new Error('paso ' + n + ': ' + e.message + ' :: ' + code.slice(0, 80)); }); };
    const shot = async (name) => fs.writeFileSync(path.join(outDir, name), (await win.webContents.capturePage()).toPNG());
    try {
      for (let i = 0; i < 50 && !(await win.webContents.executeJavaScript('!!window.__tsl')); i++) await wait(200);
      await js(`(() => {
        const { state } = window.__tsl;
        const out = state.project.outputs[0].id;
        const base = { volume:100, output: out, route:[], left:'toggle', right:'toggleFade', key:'', fadeIn:0, fadeOut:1, start:0, end:0, speed:1, pan:0, motion:'none', motionTime:6, varyPitch:0, varyVol:0, type:'sound', color:'#891200' };
        const lib = { id:'lib', name:'Biblioteca', color:'#33363a', hidden:true, items:[
          { ...base, id:'g1', name:'Grito 1', file:${JSON.stringify(wav2)} },
          { ...base, id:'g2', name:'Grito 2', file:${JSON.stringify(wav2)}, varyPitch:15 },
          { ...base, id:'g3', name:'Grito 3', file:${JSON.stringify(wav2)} } ] };
        const show = state.project.categories[0];
        show.name = 'Pasaje';
        show.items.push({ ...base, id:'s51', name:'Madrid Terror 5.1', file:${JSON.stringify(wav51)}, key:'1' });
        show.items.push({ ...base, id:'mov', name:'Algo te rodea', file:${JSON.stringify(wav2)}, motion:'circleCW', motionTime:2, loop:true, key:'2' });
        show.items.push({ ...base, type:'group', id:'grp', name:'Gritos al azar', mode:'random', children:['g1','g2','g3'], color:'#3d1a4f', left:'start' });
        show.items.push({ ...base, type:'sequence', id:'seq', name:'Susto con GO', color:'#1d4d2b', repeat:0, steps:[
          { action:'play', target:'g1', delayMin:0, delayMax:0, waitGo:true },
          { action:'play', target:'grp', delayMin:0.1, delayMax:0.3 },
          { action:'fadeAll', waitGo:true, fade:0.5 } ] });
        state.project.categories.push(lib);
      })()`);
      await js(`(async () => { const t = window.__tsl; t.state.activeCat = 0; await t.engine.preload(t.state.project.categories[0].items); document.querySelector('#btnEdit').click(); document.querySelector('#btnEdit').click(); })()`);
      await wait(500);
      // Grupo aleatorio: 6 disparos, nunca el mismo dos veces seguidas
      results.group = await js(`(async () => { const t = window.__tsl; const g = t.findItem('grp'); const picks = []; for (let i=0;i<6;i++){ const k = t.sequencer.pickGroup(g)[0].id; picks.push(k);} return picks; })()`);
      // Secuencia: arranca, espera GO, GO, lanza
      results.seq1 = await js(`(async () => { const t = window.__tsl; t.trigger(t.findItem('seq'), 'toggle'); await new Promise(r=>setTimeout(r,200)); return { running: t.sequencer.isRunning('seq'), waiting: t.sequencer.waiting() }; })()`);
      await js(`void window.__tsl.sequencer.go()`);
      await wait(800);
      results.seq2 = await js(`(() => { const t = window.__tsl; return { players: [...t.engine.players.values()].map(p => p.item.name + (p.parent ? ' ←' + p.parent : '')), waiting: t.sequencer.waiting() }; })()`);
      // Movimiento surround
      await js(`void window.__tsl.trigger(window.__tsl.findItem('mov'), 'toggle')`);
      await wait(400);
      await shot('v02-principal.png');
      // Mando móvil: arrancar servidor y conectar como un móvil
      const info = await js(`window.tsl.remoteStart({ port: 18090, key: '246810' })`);
      results.remoteUrl = info.url; results.addresses = info.addresses;
      const ws = new WebSocket('ws://127.0.0.1:18090/ws');
      const msgs = [];
      ws.on('message', (d) => msgs.push(JSON.parse(d)));
      await new Promise(r => ws.on('open', r));
      ws.send(JSON.stringify({ type: 'auth', key: '246810' }));
      await wait(600);
      ws.send(JSON.stringify({ type: 'cmd', cmd: 'go' }));
      await wait(1200);
      results.remote = { types: [...new Set(msgs.map(m => m.type))], cats: msgs.find(m => m.type === 'state')?.state.categories.map(c => c.name), lastStatus: msgs.filter(m => m.type === 'status').pop()?.status };
      results.afterGo = await js(`({ seqRunning: window.__tsl.sequencer.isRunning('seq'), players: window.__tsl.engine.players.size })`);
      // clave incorrecta
      const bad = new WebSocket('ws://127.0.0.1:18090/ws'); const badMsgs = [];
      bad.on('message', (d) => badMsgs.push(JSON.parse(d).type)); await new Promise(r => bad.on('open', r));
      bad.send(JSON.stringify({ type: 'auth', key: 'nope' })); await wait(300); results.badKey = badMsgs;
      // página del mando
      const http = require('http');
      results.page = await new Promise(r => http.get('http://127.0.0.1:18090/', (res) => { let b = ''; res.on('data', c => b += c); res.on('end', () => r({ status: res.statusCode, hasTitle: b.includes('TSL Mando') })); }));
      results.traversal = await new Promise(r => http.get('http://127.0.0.1:18090/../main.js', (res) => r(res.statusCode)));
      // Captura de diálogos
      await js(`document.querySelector('#btnRemote').click()`); await wait(700); await shot('v02-mando.png');
      await js(`document.querySelector('#dlgOutputs').close(); document.querySelector('#btnEdit').click()`); await wait(300);
      await js(`document.querySelector('.pad[data-id=seq]').click()`); await wait(500); await shot('v02-secuencia.png');
      await js(`document.querySelector('#dlgItem').close(); document.querySelector('.pad[data-id=mov]').click()`); await wait(700); await shot('v02-sonido.png');
      await js(`document.querySelector('#dlgItem').close()`);
      // Móvil: abrir la página del mando en una ventana de tamaño teléfono
      const phone = new BrowserWindow({ width: 390, height: 780, show: true, webPreferences: { contextIsolation: true } });
      await phone.loadURL(info.url.replace(/http:\/\/[^:]+:/, 'http://127.0.0.1:'));
      await wait(1500);
      fs.writeFileSync(path.join(outDir, 'v02-movil.png'), (await phone.webContents.capturePage()).toPNG());
      results.phoneOverflow = await phone.webContents.executeJavaScript('document.documentElement.scrollWidth > innerWidth');
      ws.close(); phone.close();
      console.log('SMOKE2', JSON.stringify(results, null, 1));
    } catch (e) { console.log('SMOKE-ERR', e.stack || e); }
    app.exit(0);
  });
});
require('../src/main.js');
