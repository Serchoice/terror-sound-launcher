// Prueba de humo v0.13: imagen en el tapiz (mover, redimensionar proporcional), mover categorías arrastrando,
// «Todos» en altavoces fijos y el buscador recordando la última búsqueda.
// Uso: TSL_TEST=1 xvfb-run -a electron --no-sandbox tests/smoke-v13.js <carpeta-con-muestras (medio.wav, plano.png 400x200)>
const { app, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const dir = process.argv[process.argv.length - 1];
const S = (f) => JSON.stringify(path.join(dir, f));
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const results = {};
const capt = '/mnt/project-files/capturas';
let started = false;
app.on('browser-window-created', (_e, win) => {
  if (started) return; started = true;
  ipcMain.removeHandler('confirm'); ipcMain.handle('confirm', () => 0);
  ipcMain.removeHandler('everything-status'); ipcMain.handle('everything-status', () => ({ ok: true, installed: true, code: 0 }));
  ipcMain.removeHandler('everything-search'); ipcMain.handle('everything-search', () => ({ ok: true, code: 0, files: [] }));
  win.setSize(1400, 860);
  win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level >= 3) console.log('CONSOLE', e.message); });
  win.webContents.once('did-finish-load', async () => {
    const js = (c) => win.webContents.executeJavaScript(c);
    const T = 'window.__tsl';
    const shot = async (name) => { const png = (await win.webContents.capturePage()).toPNG(); fs.writeFileSync(path.join(dir, name), png); if (process.env.CAPT) { try { fs.mkdirSync(capt, { recursive: true }); fs.writeFileSync(path.join(capt, name), png); } catch {} } };
    try {
      for (let i = 0; i < 50 && !(await js('!!window.__tsl')); i++) await wait(200);
      await js(`localStorage.removeItem('tsl.draft'); localStorage.removeItem('tsl.searchLast')`);
      await js(`(async () => { const { state } = ${T}; state.project = ${T}.normalize({ name: 'v13', categories: [{ name: 'Uno', items: [] }, { name: 'Dos', items: [] }, { name: 'Tres', items: [] }] });
        const out = state.project.outputs[0].id; const c = state.project.categories[0].items;
        for (let i = 0; i < 8; i++) c.push({ type:'sound', id:'s'+i, name:'Sonido '+i, file:${S('medio.wav')}, volume:100, output: out, left:'toggle', right:'toggle', color:'#891200' });
        state.project = ${T}.normalize(state.project); state.editing = true; ${T}.render(); })()`);
      await wait(500);
      // 1) Imagen: se añade a la derecha y los botones le dejan sitio
      await js(`${T}.addImage(${S('plano.png')})`); await wait(800);
      results.added = await js(`(() => { const im = ${T}.state.project.categories[0].images[0]; return { w: im.w, h: im.h, ratio: im.ratio, marginRight: document.querySelector('#grid').style.marginRight }; })()`);
      // 2) Redimensionar desde la esquina inferior derecha: mantiene la proporción 2:1
      const drag = (sel, dx, dy, shift = false) => js(`(() => { const el = document.querySelector('${sel}'); const r = el.getBoundingClientRect(); const x = r.left + r.width / 2, y = r.top + r.height / 2;
        const pimg = el.closest('.pimg'); const o = { bubbles: true, pointerId: 1, button: 0, shiftKey: ${shift} };
        el.dispatchEvent(new PointerEvent('pointerdown', { ...o, clientX: x, clientY: y }));
        pimg.dispatchEvent(new PointerEvent('pointermove', { ...o, clientX: x + ${dx}, clientY: y + ${dy} }));
        pimg.dispatchEvent(new PointerEvent('pointerup', { ...o, clientX: x + ${dx}, clientY: y + ${dy} })); })()`);
      await drag('.pimg .hd.se', 80, 10); await wait(100);
      results.resized = await js(`(() => { const im = ${T}.state.project.categories[0].images[0]; return { w: im.w, h: im.h, ratioKept: Math.abs(im.w / im.h - 2) < 0.05 }; })()`);
      await drag('.pimg .hd.se', -40, 60, true); await wait(100);
      results.freeResize = await js(`(() => { const im = ${T}.state.project.categories[0].images[0]; return { w: im.w, h: im.h }; })()`);
      // 3) Moverla a la izquierda: los botones se apartan hacia la derecha
      await js(`(() => { const im = ${T}.state.project.categories[0].images[0]; im.keep = true; im.h = Math.round(im.w / 2); ${T}.renderImages(${T}.state.project.categories[0]); })()`);
      const startX = await js(`${T}.state.project.categories[0].images[0].x`);
      await drag('.pimg img', -(startX - 6), 0); await wait(150);
      results.moved = await js(`(() => { const im = ${T}.state.project.categories[0].images[0]; const g = document.querySelector('#grid').style; return { x: im.x, marginLeft: g.marginLeft, marginRight: g.marginRight }; })()`);
      await shot('v13-imagen-tapiz.png');
      // Fuera del modo edición la imagen no estorba a los botones
      await js(`${T}.state.editing = false; ${T}.render()`); await wait(200);
      results.normalMode = await js(`getComputedStyle(document.querySelector('.pimg')).pointerEvents`);
      await js(`${T}.state.editing = true; ${T}.render()`); await wait(200);
      // 4) Mover categorías arrastrando la pestaña «Tres» delante de «Uno»
      await js(`(() => { const tabs = [...document.querySelectorAll('#tabs .tab:not(.add)')]; const dt = new DataTransfer(); const a = tabs[2], b = tabs[0]; const r = b.getBoundingClientRect();
        a.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
        b.dispatchEvent(new DragEvent('dragover', { bubbles: true, dataTransfer: dt, clientX: r.left + 3, clientY: r.top + 5 }));
        b.dispatchEvent(new DragEvent('drop', { bubbles: true, dataTransfer: dt, clientX: r.left + 3, clientY: r.top + 5 }));
        a.dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer: dt })); })()`); await wait(300);
      results.cats = await js(`({ order: ${T}.state.project.categories.map(c => c.name), active: ${T}.state.project.categories[${T}.state.activeCat].name })`);
      await shot('v13-categorias.png');
      // 5) «Todos» en altavoces fijos
      await js(`${T}.editItem(${T}.findItem('s1'))`); await wait(600);
      await js(`(() => { const a = document.querySelector('#routeBox [data-all]'); a.checked = true; a.dispatchEvent(new Event('change')); })()`);
      results.routeAll = await js(`[...document.querySelectorAll('#routeBox input[data-ch]')].every(x => x.checked)`);
      await js(`document.querySelector('#dlgItem').close('cancel')`); await wait(300);
      // 6) El buscador recuerda la última búsqueda
      await js(`void ${T}.soundSearch(0)`); await wait(400);
      await js(`(() => { const d = [...document.querySelectorAll('dialog')].find(x => x.__search && x.open); const i = d.querySelector('#sq'); i.value = 'trueno'; i.dispatchEvent(new Event('input')); d.close(); })()`); await wait(300);
      await js(`void ${T}.soundSearch(0)`); await wait(400);
      results.lastSearch = await js(`[...document.querySelectorAll('dialog')].find(x => x.__search && x.open).querySelector('#sq').value`);
    } catch (e) { results.error = String(e && e.stack || e); }
    console.log('SMOKE13', JSON.stringify(results, null, 1));
    app.exit(0);
  });
});
require('../src/main.js');
