// v0.19.2: «Configurar luces normales» probado como lo usa Sergio, con clics de ratón reales.
const { app, ipcMain } = require('electron');
const fs = require('fs'); const path = require('path');
const dir = process.argv[process.argv.length - 1];
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const results = {}; const capt = '/mnt/project-files/capturas';
let started = false;
app.on('browser-window-created', (_e, win) => {
  if (started) return; started = true;
  ipcMain.removeHandler('confirm'); ipcMain.handle('confirm', () => 0);
  win.setSize(1400, 900);
  win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level >= 3) console.log('CONSOLE', e.message); });
  win.webContents.once('did-finish-load', async () => {
    const js = (c) => win.webContents.executeJavaScript(c);
    const T = 'window.__tsl'; const D = `[...document.querySelectorAll('dialog[open]')].pop()`;
    const shot = async (name) => { const png = (await win.webContents.capturePage()).toPNG(); fs.writeFileSync(path.join(dir, name), png); if (process.env.CAPT) { try { fs.mkdirSync(capt, { recursive: true }); fs.writeFileSync(path.join(capt, name), png); } catch {} } };
    // Clic de ratón de verdad en el centro del elemento (como Sergio).
    const click = async (sel) => {
      const r = await js(`(() => { const e = ${sel}; if (!e) return null; e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) }; })()`);
      if (!r) throw new Error('No encuentro ' + sel);
      for (const type of ['mouseDown', 'mouseUp']) win.webContents.sendInputEvent({ type, x: r.x, y: r.y, button: 'left', clickCount: 1 });
      await wait(250);
    };
    const choose = (sel, v) => js(`(() => { const e = ${sel}; e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    const openDlg = async () => {
      await click(`document.querySelector('#btnConfig')`); await wait(500);
      await click(`document.querySelector('#dlgOutputs [data-a=normalcfg]')`); await wait(400);
    };
    try {
      for (let i = 0; i < 50 && !(await js('!!window.__tsl')); i++) await wait(200);
      await js(`localStorage.removeItem('tsl.draft')`);
      const setup = (withDmx) => js(`(async () => { const { state } = ${T}; state.project = ${T}.normalize({ name: 'v192', categories: [{ name: 'A', items: [] }] });
        ${withDmx ? `state.project.dmx = { fixtures: [{ id: 'p', name: 'PAR', profile: 'led36par-7', addr: 1, color: '#db0000' }], custom: {}, positions: [], base: {}, cal: {}, tracks: [] };` : ''}
        state.project.settings.normalLights = { mode: 'restore' };
        state.project = ${T}.normalize(state.project); await ${T}.afterProjectChange(); ${T}.render(); })()`);

      // A) Proyecto con focos DMX, ventana recién abierta en «dejar como estaban»
      await setup(true); await wait(600);
      await openDlg();
      await choose(`${D}.querySelector('#nlTargets')`, 'dmx'); await wait(200);
      results.hueRowHidden = await js(`getComputedStyle(${D}.querySelector('form').hueLights.closest('.inline')).display === 'none'`);
      results.dmxLabel = await js(`${D}.querySelector('form').hueDmx.closest('.inline').previousElementSibling.textContent`);
      await click(`${D}.querySelector('[data-hm=fixed]')`);
      results.fixedOn = await js(`${D}.querySelector('[data-hm=fixed]').classList.contains('on')`);
      results.modeAfterTab = await js(`${D}.querySelector('#nlMode').value`);
      await click(`${D}.querySelector('.fixsw[data-fc="#00ff00"]')`);
      await shot('v192-luces-normales.png');
      await click(`${D}.querySelector('button[value=ok]')`); await wait(300);
      results.saved = await js(`(({ mode, hueMode, effect, color, targets }) => ({ mode, hueMode, effect, color, targets }))(${T}.state.project.settings.normalLights)`);
      await js(`document.querySelector('#dlgOutputs').close()`); await wait(200);
      await click(`document.querySelector('#btnLights')`); await wait(600);
      results.dmxNow = await js(`window.tsl.dmx.current()`);
      results.running = await js(`${T}.dmx.isRunning('__normal')`);

      // B) Proyecto sin focos DMX: avisa en la ventana. «Elegir varias» sin Hue: avisa en la ventana.
      await setup(false); await wait(600);
      await openDlg();
      await choose(`${D}.querySelector('#nlTargets')`, 'dmx'); await wait(200);
      results.warnNoDmx = await js(`${D}.querySelector('#nlWarn').textContent`);
      await choose(`${D}.querySelector('#nlTargets')`, 'hue'); await wait(200);
      await click(`${D}.querySelector('[data-a=huemulti]')`);
      results.multiHint = await js(`${D}.querySelector('.multi-none')?.textContent || ''`);
      results.modeAfterMulti = await js(`${D}.querySelector('#nlMode').value`);
      await click(`${D}.querySelector('button[value=cancel]')`); await wait(200);

      const rgb = results.dmxNow?.p?.rgb || [];
      const ok = results.hueRowHidden && results.dmxLabel === 'Focos DMX' && results.fixedOn && results.modeAfterTab === 'custom'
        && results.saved.mode === 'custom' && results.saved.hueMode === 'fixed' && results.saved.color === '#00ff00' && results.saved.targets === 'dmx'
        && results.running && rgb[1] > 200 && rgb[0] < 30 && rgb[2] < 30
        && /no tiene focos DMX/.test(results.warnNoDmx) && /No hay luces Hue/.test(results.multiHint);
      console.log(JSON.stringify(results, null, 1));
      console.log(ok ? 'SMOKE v0.19.2 OK' : 'SMOKE v0.19.2 FALLO');
      app.exit(ok ? 0 : 1);
    } catch (e) { console.log('ERROR', e.stack || e); console.log(JSON.stringify(results, null, 1)); app.exit(1); }
  });
});
require('../src/main.js');
