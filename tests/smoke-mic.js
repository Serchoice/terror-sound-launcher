// Prueba del micrófono en directo (v0.15) con el micrófono falso de Chromium (pitido).
// Uso: TSL_TEST=1 xvfb-run -a electron --no-sandbox tests/smoke-mic.js <carpeta>
const { app, ipcMain } = require('electron');
app.commandLine.appendSwitch('use-fake-device-for-media-stream'); app.commandLine.appendSwitch('use-fake-ui-for-media-stream');
const fs = require('fs'); const path = require('path');
const dir = process.argv[process.argv.length - 1];
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const results = {}; const capt = '/mnt/project-files/capturas';
let started = false;
app.on('browser-window-created', (_e, win) => {
  if (started) return; started = true;
  ipcMain.removeHandler('confirm'); ipcMain.handle('confirm', () => 0);
  win.setSize(1400, 860);
  win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level >= 3) console.log('CONSOLE', e.message); });
  win.webContents.once('did-finish-load', async () => {
    const js = (c) => win.webContents.executeJavaScript(c); const T = 'window.__tsl';
    const shot = async (name) => { const png = (await win.webContents.capturePage()).toPNG(); fs.writeFileSync(path.join(dir, name), png); if (process.env.CAPT) { try { fs.mkdirSync(capt, { recursive: true }); fs.writeFileSync(path.join(capt, name), png); } catch {} } };
    try {
      for (let i = 0; i < 50 && !(await js('!!window.__tsl')); i++) await wait(200);
      await js(`localStorage.removeItem('tsl.draft')`);
      await js(`(async () => { const { state } = ${T}; state.project = ${T}.normalize({ name: 'micro', categories: [{ name: 'Cuentacuentos', items: [] }] });
        state.project.categories[0].items.push({ ...${T}.newExtraFor('mic'), id: 'v1', name: '👹 Demonio', micAction: 'voice', hold: false });
        state.project.categories[0].items.push({ ...${T}.newExtraFor('mic'), id: 'v2', name: 'Fantasma (mantener)', micAction: 'voice', hold: true, fx: { reverb: 50, reverbSize: 4, pitch: 3, chorus: 55, hp: 300, eq: [0,0,0,0,0] } });
        state.project.categories[0].items.push({ ...${T}.newExtraFor('mic'), id: 'm1', name: 'Micro', micAction: 'onoff', icon: '🎤' });
        state.project = ${T}.normalize(state.project); ${T}.render(); })()`);
      await wait(400);
      await js(`void ${T}.trigger(${T}.findItem('m1'), 'toggle')`); await wait(1500);
      results.on = await js(`${T}.mic.on`); results.err = await js(`${T}.mic.error`);
      results.level = await js(`new Promise(r => { let m = 0, k = 0; const t = setInterval(() => { m = Math.max(m, ${T}.mic.level()); if (++k > 40) { clearInterval(t); r(+m.toFixed(3)); } }, 50); })`);
      results.latency = await js(`${T}.mic.latencyMs`);
      await js(`void ${T}.trigger(${T}.findItem('v1'), 'toggle')`); await wait(400);
      results.voice = await js(`({ id: ${T}.mic.override?.id, pitch: !!${T}.mic.chain?.pitch })`);
      results.padActive = await js(`document.querySelector('.pad[data-id=v1]').classList.contains('playing')`);
      await js(`${T}.extras.toggleMore?.(true)`);
      await js(`(() => { ${T}.toggleMore(true); const d = document.querySelector('#morePanel details[data-k=mic]'); d.open = true; d.dispatchEvent(new Event('toggle')); d.scrollIntoView(); })()`); await wait(800);
      await shot('v15-micro.png');
      await js(`void ${T}.trigger(${T}.findItem('v1'), 'toggle')`); await wait(300);
      results.voiceOff = await js(`${T}.mic.override`);
      await js(`${T}.handleRemote({ cmd: 'hold', id: 'v2' })`); await wait(300);
      results.holdOn = await js(`${T}.mic.override?.id`);
      await js(`${T}.handleRemote({ cmd: 'release', id: 'v2' })`); await wait(300);
      results.holdOff = await js(`${T}.mic.override`);
      await js(`${T}.mic.setDirect(true)`); await wait(300);
      results.direct = await js(`({ on: ${T}.mic.on, chain: !!${T}.mic.chain, wet: !!${T}.mic.chain?.fxc })`);
      await js(`${T}.mic.setDirect(false)`);
      await js(`${T}.mic.setRoute([0])`); results.routed = await js(`${T}.mic.on`);
      await js(`void ${T}.trigger(${T}.findItem('m1'), 'toggle')`); await wait(300);
      results.off = await js(`${T}.mic.on`);
    } catch (e) { results.error = String(e && e.stack || e); }
    console.log('SMOKEMIC', JSON.stringify(results, null, 1));
    app.exit(0);
  });
});
require('../src/main.js');
