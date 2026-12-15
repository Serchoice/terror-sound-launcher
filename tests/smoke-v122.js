// Prueba de humo v0.12.2: buscador de sonidos con Everything (es.exe simulado) y aviso para instalarlo.
// Uso: TSL_TEST=1 xvfb-run -a electron --no-sandbox tests/smoke-v122.js <carpeta-con-muestras>
const { app, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const dir = process.argv[process.argv.length - 1];
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const results = {}; const calls = [];
const capt = '/mnt/project-files/capturas';
let started = false; let evMode = { ok: true, installed: true, code: 0 };
const FAKE = ['D:\\Sonidos\\Viento largo.wav', 'D:\\Sonidos\\Puerta.wav', 'D:\\Otros\\largo eco.mp3', path.join(dir, 'largo.wav')];
app.on('browser-window-created', (_e, win) => {
  if (started) return; started = true;
  ipcMain.removeHandler('confirm'); ipcMain.handle('confirm', () => 0);
  ipcMain.removeHandler('everything-status'); ipcMain.handle('everything-status', () => evMode);
  ipcMain.removeHandler('everything-search'); ipcMain.handle('everything-search', (_e, a) => { calls.push(a); const w = a.words.map(x => x.toLowerCase()); return { ok: true, code: 0, files: FAKE.filter(f => w.every(x => f.toLowerCase().includes(x))) }; });
  ipcMain.removeHandler('everything-install'); ipcMain.handle('everything-install', () => { evMode = { ok: true, installed: true, code: 0 }; return { ok: true }; });
  win.setSize(1400, 860);
  win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level >= 3) console.log('CONSOLE', e.message); });
  win.webContents.once('did-finish-load', async () => {
    const js = (c) => win.webContents.executeJavaScript(c);
    const T = 'window.__tsl';
    const shot = async (name) => { const png = (await win.webContents.capturePage()).toPNG(); fs.writeFileSync(path.join(dir, name), png); if (process.env.CAPT) { try { fs.mkdirSync(capt, { recursive: true }); fs.writeFileSync(path.join(capt, name), png); } catch {} } };
    const D = `[...document.querySelectorAll('dialog')].find(x => x.__search && x.open)`;
    try {
      for (let i = 0; i < 50 && !(await js('!!window.__tsl')); i++) await wait(200);
      await js(`localStorage.removeItem('tsl.draft')`);
      await js(`(async () => { const { state } = ${T}; state.project = ${T}.normalize({ name: 'v122', categories: [{ name: 'Sonidos', items: [] }] }); ${T}.render(); })()`);
      await js(`${T}.setSearchFolders(['D:\\\\Sonidos'])`);
      // 1) Con Everything: resultados al escribir, sin leer el disco
      await js(`void ${T}.soundSearch(0)`); await wait(600);
      await js(`(() => { const i = ${D}.querySelector('#sq'); i.value = 'larg'; i.dispatchEvent(new Event('input')); })()`); await wait(500);
      results.ev = await js(`(() => { const d = ${D}; return { bar: d.querySelector('#sEv').textContent.trim().slice(0, 40), shown: d.__search.shown.map(f => f.split(/[\\\\/]/).pop()) }; })()`);
      results.evCall = calls.at(-1);
      await shot('v122-everything.png');
      await js(`${D}.__search.finish()`); await wait(800);
      results.added = await js(`${T}.state.project.categories[0].items.map(x => x.name)`);
      // 2) Sin Everything: aviso con botón para instalarlo y se busca con el índice propio
      evMode = { ok: false, installed: false, code: -1 };
      await js(`${T}.setSearchFolders([${JSON.stringify(dir)}])`);
      await js(`void ${T}.soundSearch(0)`); await wait(1500);
      results.noEv = await js(`(() => { const d = ${D}; return { install: !!d.querySelector('[data-a=evinst]') }; })()`);
      await js(`(() => { const i = ${D}.querySelector('#sq'); i.value = 'medio'; i.dispatchEvent(new Event('input')); })()`); await wait(300);
      results.local = await js(`${D}.__search.shown.map(f => f.split('/').pop())`);
      await shot('v122-sin-everything.png');
      // 3) Instalar desde el aviso: pasa a Everything
      await js(`${D}.querySelector('[data-a=evinst]').click()`); await wait(3500);
      await js(`(() => { const i = ${D}.querySelector('#sq'); i.value = 'puerta'; i.dispatchEvent(new Event('input')); })()`); await wait(400);
      results.afterInstall = await js(`${D}.__search.shown.map(f => f.split(/[\\\\/]/).pop())`);
    } catch (e) { results.error = String(e && e.stack || e); }
    console.log('SMOKE122', JSON.stringify(results, null, 1));
    app.exit(0);
  });
});
require('../src/main.js');
