// Prueba del plugin de Stream Deck (v0.14): un «Stream Deck» falso carga plugin.html, y se comprueba que las
// teclas lanzan botones, se iluminan al sonar, y que el dial cambia el volumen general y las luces.
// Uso: TSL_TEST=1 TSL_SD_PORT=18095 xvfb-run -a electron --no-sandbox tests/smoke-sd.js <carpeta (medio.wav)>
const { app, BrowserWindow, ipcMain } = require('electron');
const path = require('path');
const fs = require('fs');
const { WebSocketServer } = require('ws');
const dir = process.argv[process.argv.length - 1];
const S = (f) => JSON.stringify(path.join(dir, f));
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const results = {}; const fromPlugin = [];
let started = false;
app.on('browser-window-created', (_e, win) => {
  if (started) return; started = true;
  ipcMain.removeHandler('confirm'); ipcMain.handle('confirm', () => 0);
  win.webContents.once('did-finish-load', async () => {
    const js = (c) => win.webContents.executeJavaScript(c); const T = 'window.__tsl';
    try {
      for (let i = 0; i < 50 && !(await js('!!window.__tsl')); i++) await wait(200);
      await js(`localStorage.removeItem('tsl.draft')`);
      await js(`(async () => { const { state } = ${T}; state.project = ${T}.normalize({ name: 'sd', categories: [{ name: 'Sala', items: [] }] });
        const out = state.project.outputs[0].id;
        state.project.categories[0].items.push({ type:'sound', id:'a', name:'Viento', file:${S('medio.wav')}, volume:100, output: out, left:'toggle', right:'toggle', color:'#891200', icon:'🌬' });
        state.project = ${T}.normalize(state.project); ${T}.render(); })()`);
      await wait(400);
      // Stream Deck falso
      const wss = new WebSocketServer({ port: 18096 }); let sock;
      wss.on('connection', (ws) => { sock = ws; ws.on('message', (m) => fromPlugin.push(JSON.parse(m))); });
      const sd = (o) => sock.send(JSON.stringify(o));
      const plug = new BrowserWindow({ show: false });
      await plug.loadFile(path.join(__dirname, '..', 'streamdeck', 'com.sergiomoral.tsl.sdPlugin', 'plugin.html'));
      plug.webContents.on('console-message', (e) => console.log('PLUGIN', e.message));
      await plug.webContents.executeJavaScript(`TSL.APP = 'ws://127.0.0.1:18095'; connectElgatoStreamDeckSocket(18096, 'PLUG', 'registerPlugin', '{}')`);
      await wait(1500);
      results.registered = fromPlugin.some(m => m.event === 'registerPlugin' && m.uuid === 'PLUG');
      results.appClients = await js(`${T}.state.sdClients`);
      sd({ event: 'willAppear', action: 'com.sergiomoral.tsl.boton', context: 'k1', payload: { settings: { id: 'a' }, controller: 'Keypad' } });
      sd({ event: 'willAppear', action: 'com.sergiomoral.tsl.volumen', context: 'v1', payload: { settings: {}, controller: 'Encoder' } });
      sd({ event: 'willAppear', action: 'com.sergiomoral.tsl.parar', context: 'p1', payload: { settings: {}, controller: 'Keypad' } });
      await wait(500);
      const imgs = () => fromPlugin.filter(m => m.event === 'setImage' && m.context === 'k1').length;
      const before = imgs();
      sd({ event: 'keyDown', action: 'com.sergiomoral.tsl.boton', context: 'k1', payload: { settings: { id: 'a' } } });
      await wait(900);
      results.playing = await js(`[...${T}.engine.players.values()].map(p => p.item.id)`);
      results.keyRepainted = imgs() > before;
      const lastImg = fromPlugin.filter(m => m.event === 'setImage' && m.context === 'k1').pop();
      if (lastImg) fs.writeFileSync(path.join(dir, 'sd-tecla-sonando.png'), Buffer.from(lastImg.payload.image.split(',')[1], 'base64'));
      sd({ event: 'dialRotate', action: 'com.sergiomoral.tsl.volumen', context: 'v1', payload: { settings: {}, ticks: -2 } }); await wait(500);
      results.master = await js(`${T}.state.project.settings.masterVolume`);
      results.feedback = fromPlugin.filter(m => m.event === 'setFeedback' && m.context === 'v1').pop()?.payload;
      sd({ event: 'dialDown', action: 'com.sergiomoral.tsl.volumen', context: 'v1', payload: { settings: {} } }); await wait(400);
      results.muted = await js(`${T}.state.project.settings.masterVolume`);
      sd({ event: 'dialDown', action: 'com.sergiomoral.tsl.volumen', context: 'v1', payload: { settings: {} } }); await wait(400);
      results.restored = await js(`${T}.state.project.settings.masterVolume`);
      sd({ event: 'willAppear', action: 'com.sergiomoral.tsl.luces', context: 'l1', payload: { settings: { mode: 'set', value: 40 }, controller: 'Keypad' } }); await wait(200);
      sd({ event: 'keyDown', action: 'com.sergiomoral.tsl.luces', context: 'l1', payload: { settings: { mode: 'set', value: 40 } } }); await wait(400);
      results.lightCap = await js(`${T}.state.lightCap`);
      sd({ event: 'keyDown', action: 'com.sergiomoral.tsl.parar', context: 'p1', payload: { settings: {} } }); await wait(600);
      results.afterStop = await js(`${T}.engine.players.size`);
      sd({ event: 'propertyInspectorDidAppear', action: 'com.sergiomoral.tsl.boton', context: 'k1', payload: {} }); await wait(300);
      results.piList = fromPlugin.filter(m => m.event === 'sendToPropertyInspector').pop()?.payload?.buttons?.map(b => b.name);
      // Página web intentando conectar: se rechaza
      plug.destroy(); wss.close();
    } catch (e) { results.error = String(e && e.stack || e); }
    // Conexión con Origin de una web: debe cerrarse
    const WebSocket = require('ws');
    results.webOrigin = await new Promise((r) => { const w = new WebSocket('ws://127.0.0.1:18095', { origin: 'https://malo.example' }); w.on('open', () => r('abierta (MAL)')); w.on('error', () => r('rechazada')); });
    console.log('SMOKESD', JSON.stringify(results, null, 1));
    app.exit(0);
  });
});
require('../src/main.js');
