// Prueba de humo v0.14: ondas de «Sonando» por delante de la imagen del tapiz, copiar/mover imágenes entre
// categorías, Stream Deck (API /api/boton y diálogo con icono) y capturas del mando móvil.
// Uso: TSL_TEST=1 xvfb-run -a electron --no-sandbox tests/smoke-v14.js <carpeta (medio.wav, largo.wav, plano.png)>
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const http = require('http');
const dir = process.argv[process.argv.length - 1];
const S = (f) => JSON.stringify(path.join(dir, f));
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const get = (u) => new Promise((res) => http.get(u, (r) => { let b = ''; r.on('data', d => b += d); r.on('end', () => res(r.statusCode + ' ' + b)); }).on('error', e => res('ERR ' + e.message)));
const results = {};
const capt = '/mnt/project-files/capturas';
let started = false;
app.on('browser-window-created', (_e, win) => {
  if (started) return; started = true;
  ipcMain.removeHandler('confirm'); ipcMain.handle('confirm', () => 0);
  win.setSize(1400, 860);
  win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level >= 3) console.log('CONSOLE', e.message); });
  win.webContents.once('did-finish-load', async () => {
    const js = (c) => win.webContents.executeJavaScript(c);
    const T = 'window.__tsl';
    const shot = async (name, w = win) => { const png = (await w.webContents.capturePage()).toPNG(); fs.writeFileSync(path.join(dir, name), png); if (process.env.CAPT) { try { fs.mkdirSync(capt, { recursive: true }); fs.writeFileSync(path.join(capt, name), png); } catch {} } };
    try {
      for (let i = 0; i < 50 && !(await js('!!window.__tsl')); i++) await wait(200);
      await js(`localStorage.removeItem('tsl.draft')`);
      await js(`(async () => { const { state } = ${T}; state.project = ${T}.normalize({ name: 'v14', categories: [{ name: 'Sala 1', items: [] }, { name: 'Pasillo', items: [] }, { name: 'Luces', items: [] }] });
        const out = state.project.outputs[0].id; const c = state.project.categories[0].items;
        c.push({ type:'sound', id:'a', name:'Viento', file:${S('medio.wav')}, volume:100, output: out, left:'toggle', right:'toggle', color:'#891200', icon:'svg:gaviota' });
        c.push({ type:'sound', id:'b', name:'Ambiente de la cripta con nombre largo', file:${S('largo.wav')}, volume:80, output: out, left:'toggle', right:'toggle', color:'#335500', icon:'🦇' });
        c.push({ type:'sound', id:'c', name:'Plano', file:${S('medio.wav')}, volume:100, output: out, left:'toggle', right:'toggle', color:'#16324f', icon:'img:' + ${S('plano.png')}, iconMode:'bg' });
        c.push({ type:'sound', id:'d', name:'Golpe', file:${S('medio.wav')}, volume:100, output: out, left:'toggle', right:'toggle', color:'#5a2a7a' });
        state.project.categories[0].images = [{ id:'im1', file:${S('plano.png')}, x: 0, y: 0, w: 380, h: 190, keep: true }];
        state.project.categories[2].items.push({ type:'light', id:'l1', name:'Relámpago', color:'#3355aa', left:'toggle', right:'toggle', hue:{ effect:'lightning', lights:['all'], hold:true } });
        state.project.settings.playingMain = 'always';
        state.project = ${T}.normalize(state.project); ${T}.render(); })()`);
      await wait(600);
      // 1) «Sonando» en el escritorio se aparta de la imagen y va por delante
      await js(`void ${T}.trigger(${T}.findItem('a'), 'toggle'); void ${T}.trigger(${T}.findItem('b'), 'toggle')`); await wait(1200);
      results.playing = await js(`(() => { const mp = document.querySelector('#mainPlaying'); const im = document.querySelector('.pimg'); const a = mp.getBoundingClientRect(), b = im.getBoundingClientRect();
        return { visible: !mp.hidden, marginLeft: mp.style.marginLeft, overlap: !(a.left >= b.right || a.right <= b.left || a.top >= b.bottom || a.bottom <= b.top), z: getComputedStyle(mp).zIndex }; })()`);
      await shot('v14-sonando-imagen.png');
      // 2) Copiar y mover la imagen a otra categoría
      await js(`(() => { const s = ${T}.state; const c0 = s.project.categories[0]; ${T}.copyImageTo(c0.images[0], s.project.categories[1]); })()`);
      await js(`(() => { const s = ${T}.state; s.imgClip = structuredClone(s.project.categories[0].images[0]); s.activeCat = 2; ${T}.pasteImage(); s.activeCat = 0; ${T}.render(); })()`);
      results.images = await js(`${T}.state.project.categories.map(c => (c.images || []).length)`);
      results.imgIdsUnique = await js(`new Set(${T}.state.project.categories.flatMap(c => (c.images || []).map(i => i.id))).size`);
      await js(`${T}.stopEverything(0)`); await wait(600);
      // 3) Stream Deck: API web del mando y orden de la línea de comandos
      await js(`void ${T}.startRemote({ port: 18094, key: '4321' })`); await wait(600);
      results.apiBad = await get('http://127.0.0.1:18094/api/boton/a?k=mal');
      results.apiOk = await get('http://127.0.0.1:18094/api/boton/a?k=4321'); await wait(500);
      results.apiPlaying = await js(`[...${T}.engine.players.values()].map(p => p.item.id)`);
      results.apiStop = await get('http://127.0.0.1:18094/api/parar?k=4321'); await wait(400);
      app.emit('second-instance', {}, ['exe', '--boton=d']); await wait(600);
      results.cliPlaying = await js(`[...${T}.engine.players.values()].map(p => p.item.id)`);
      app.emit('second-instance', {}, ['exe', '--parar']); await wait(500);
      results.cliStopped = await js(`${T}.engine.players.size`);
      const dlgInfo = await js(`(async () => { const d = await ${T}.streamDeckDialog(${T}.findItem('a')); return { cmd: d.__sd.cmd, api: d.__sd.api, png: (d.__sd.png || '').length }; })()`);
      results.sd = dlgInfo; await wait(300);
      await shot('v14-stream-deck.png');
      const png = await js(`${T}.sdIconPng(${T}.findItem('b'))`);
      fs.writeFileSync(path.join(dir, 'v14-icono-sd.png'), Buffer.from(png.split(',')[1], 'base64'));
      if (process.env.CAPT) fs.copyFileSync(path.join(dir, 'v14-icono-sd.png'), path.join(capt, 'v14-icono-sd.png'));
      await js(`document.querySelectorAll('dialog[open]').forEach(d => d.close())`);
      // 4) Mando móvil con el proyecto
      const mob = new BrowserWindow({ width: 390, height: 844, show: true });
      mob.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 3) console.log('MOB', e.message); });
      await mob.loadURL('http://127.0.0.1:18094/?k=4321'); await wait(1800);
      await js(`void ${T}.trigger(${T}.findItem('b'), 'toggle')`); await wait(900);
      await shot('v14-movil.png', mob);
      const mj = (code) => mob.webContents.executeJavaScript(code);
      results.mobTabs = await mj(`[...document.querySelectorAll('#tabs .tab, .tabs .tab, nav button')].map(t => t.textContent.trim()).slice(0, 8)`);
      results.mobDom = await mj(`document.body.innerHTML.length`);
    } catch (e) { results.error = String(e && e.stack || e); }
    console.log('SMOKE14', JSON.stringify(results, null, 1));
    app.exit(0);
  });
});
require('../src/main.js');
