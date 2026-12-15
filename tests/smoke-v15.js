// Prueba de humo v0.15: asistente de programas complementarios (simulando Windows con TSL_FAKE_WIN=1).
// Uso: TSL_TEST=1 TSL_FAKE_WIN=1 xvfb-run -a electron --no-sandbox tests/smoke-v15.js <carpeta>
const { app, ipcMain } = require('electron');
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
      await wait(3500); // el asistente se abre solo a los 2,5 s
      results.autoOpened = await js(`!!document.querySelector('dialog[open] #depList')`);
      results.items = await js(`[...document.querySelectorAll('#depList .deprow')].map(r => r.dataset.id + ':' + r.querySelector('input').checked + ':' + r.querySelector('.dstate').textContent.trim())`);
      await shot('v15-asistente.png');
      await js(`document.querySelector('dialog[open] [data-a=go]').click()`); await wait(800);
      results.after = await js(`[...document.querySelectorAll('#depList .deprow .dstate')].map(x => x.textContent.trim())`);
      await js(`document.querySelector('dialog[open]').close()`); await wait(300);
      results.saved = JSON.parse(fs.readFileSync(path.join(app.getPath('userData'), 'asistente.json'), 'utf8'));
      results.reopen = await js(`${T}.depsAssistant(true).then(d => !!d)`);
    } catch (e) { results.error = String(e && e.stack || e); }
    console.log('SMOKE15', JSON.stringify(results, null, 1));
    app.exit(0);
  });
});
require('../src/main.js');
