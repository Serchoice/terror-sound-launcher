// Prueba de humo v0.9.1: guardar crea la carpeta «proyecto _ nombre» y, si cambias el nombre del
// proyecto (⚙ Configuración), al guardar la carpeta y el .tsl pasan a llamarse igual, con sus sonidos.
// Uso: TSL_TEST=1 xvfb-run -a electron --no-sandbox tests/smoke-v9-guardar.js <carpeta-con-muestras>
const { app, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const dir = process.argv[process.argv.length - 1];
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const desk = '/tmp/v91-escritorio';
fs.rmSync(desk, { recursive: true, force: true }); fs.mkdirSync(desk, { recursive: true });
const results = {};
let started = false;
app.on('browser-window-created', (_e, win) => {
  if (started) return; started = true;
  ipcMain.removeHandler('confirm'); ipcMain.handle('confirm', () => 0);
  win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 3) console.log('CONSOLE', e.message, e.lineNumber, e.sourceId); });
  win.webContents.once('did-finish-load', async () => {
    const js = (c) => win.webContents.executeJavaScript(c); const T = 'window.__tsl';
    try {
      for (let i = 0; i < 50 && !(await js('!!window.__tsl')); i++) await wait(200);
      const c = await js(`window.tsl.createProject({ name: 'Mi espectáculo', base: ${JSON.stringify(desk)} })`);
      await js(`(async () => { const { state } = ${T}; state.project = ${T}.normalize({ name: 'Mi espectáculo', categories: [{ name: 'Sonidos', items: [
        { id: 'a', type: 'sound', name: 'Grito', file: ${JSON.stringify(path.join(dir, 'mono.wav'))} }] }] }); state.filePath = ${JSON.stringify(c.filePath)}; await ${T}.save(); })()`);
      await wait(600);
      results.first = fs.readdirSync(desk);
      // Cambiar el nombre en Configuración y Guardar
      await js(`(async () => { await ${T}.configDialog(); const i = document.querySelector('#cName'); i.value = 'Pasaje del terror'; i.dispatchEvent(new Event('input')); document.querySelector('dialog[open]').close(); await ${T}.save(); })()`);
      await wait(800);
      results.afterRename = fs.readdirSync(desk);
      const nd = path.join(desk, 'proyecto _ Pasaje del terror');
      results.inside = fs.existsSync(nd) ? fs.readdirSync(nd).sort() : null;
      results.filePath = await js(`${T}.state.filePath`);
      results.soundPath = await js(`${T}.findItem('a').file`);
      results.soundExists = fs.existsSync(results.soundPath);
      results.missing = await js(`${T}.state.missing.size`);
      results.tsl = JSON.parse(fs.readFileSync(path.join(nd, 'Pasaje del terror.tsl'), 'utf8')).categories[0].items[0].file;
      results.title = await js(`document.querySelector('#projectName').textContent`);
    } catch (e) { console.log('SMOKE-ERR', e.stack || e); }
    console.log('RESULTS', JSON.stringify(results, null, 1));
    app.exit(0);
  });
});
require('../src/main.js');
