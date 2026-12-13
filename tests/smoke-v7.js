// Prueba de humo v0.7: carpeta única del proyecto (todo dentro y copia de todo, también de otras carpetas
// del Escritorio), proyecto dañado con aviso, salto en la forma de onda, mando móvil (iluminado,
// «Sonando», imágenes de los botones, salto desde el móvil, ping).
// Uso: TSL_TEST=1 xvfb-run electron --no-sandbox tests/smoke-v7.js <carpeta-con-muestras>
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const WebSocket = require('ws');
const dir = process.argv[process.argv.length - 1];
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const results = {};
const desk = '/tmp/v7-escritorio';
fs.rmSync(desk, { recursive: true, force: true });
fs.mkdirSync(path.join(desk, 'Mi show - archivos', 'sonidos'), { recursive: true });
fs.copyFileSync(path.join(dir, 'mono.wav'), path.join(desk, 'Mi show - archivos', 'sonidos', 'grito.wav')); // exportación antigua
fs.writeFileSync(path.join(desk, 'roto.tsl'), '{ esto no es json');
let started = false;
app.on('browser-window-created', (_e, win) => {
  if (started) return; started = true;
  win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 3) console.log('CONSOLE', e.message); });
  win.webContents.once('did-finish-load', async () => {
    const js = (c) => win.webContents.executeJavaScript(c);
    const shot = async (name, w = win) => fs.writeFileSync(path.join(dir, name), (await w.webContents.capturePage()).toPNG());
    try {
      for (let i = 0; i < 50 && !(await js('!!window.__tsl')); i++) await wait(200);
      // 1) Proyecto nuevo: crea «proyecto _ Mi show» con el .tsl dentro; al guardar copia TODO.
      const c = await js(`window.tsl.createProject({ name: 'Mi show', base: ${JSON.stringify(desk)} })`);
      results.created = c;
      await js(`(() => { const { state } = window.__tsl; const out = state.project.outputs[0].id;
        const base = { type:'sound', volume:100, output: out, left:'toggle', right:'toggleFade', color:'#891200' };
        const cat = state.project.categories[0]; cat.items.length = 0;
        cat.items.push({ ...base, id:'a', name:'Viento', file:${JSON.stringify(path.join(dir, 'estereo.wav'))}, icon:'img:' + ${JSON.stringify(path.resolve(__dirname, '../build/icon-256.png'))}, iconMode:'bg' });
        cat.items.push({ ...base, id:'b', name:'Grito', file:${JSON.stringify(path.join(desk, 'Mi show - archivos', 'sonidos', 'grito.wav'))}, icon:'😱' });
        cat.items.push({ ...base, id:'c', name:'Largo', file:${JSON.stringify(path.join(dir, 'largo.wav'))} });
        state.project = window.__tsl.normalize(state.project); state.project.name = 'Mi show'; state.filePath = ${JSON.stringify(c.filePath)}; window.__tsl.render(); })()`);
      await js(`window.__tsl.save()`); await wait(800);
      const pdir = path.dirname(c.filePath);
      results.folder = fs.readdirSync(pdir).sort(); results.sounds = fs.readdirSync(path.join(pdir, 'sonidos')).sort();
      results.images = fs.existsSync(path.join(pdir, 'imagenes')) ? fs.readdirSync(path.join(pdir, 'imagenes')) : [];
      results.paths = await js(`window.__tsl.state.project.categories[0].items.map(i => i.file.startsWith(${JSON.stringify(pdir)}))`);
      results.localCopy = await js(`window.__tsl.state.project.settings.localCopy`);
      await js(`window.__tsl.save()`); await wait(500);
      results.secondSaveNoDup = fs.readdirSync(path.join(pdir, 'sonidos')).length === results.sounds.length;
      // 2) Proyecto dañado: avisa, no se cuelga.
      setTimeout(() => win.webContents.executeJavaScript(`document.querySelector('dialog[open]')?.close()`).catch(() => {}), 1500);
      const before = await js(`window.__tsl.state.filePath`);
      await js(`window.tsl.openProject(${JSON.stringify(path.join(desk, 'roto.tsl'))})`).then(r => { results.broken = r; });
      // y el guardado se vuelve a abrir bien
      results.reopen = await js(`window.tsl.openProject(${JSON.stringify(c.filePath)}).then(r => !!r && !r.error && r.data.categories[0].items.length)`);
      // 3) Mando móvil
      await js(`window.__tsl.startRemote({ port: 18091, key: '4321' })`); await wait(500);
      const mob = new BrowserWindow({ width: 390, height: 844, show: true });
      mob.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 3) console.log('MOB', e.message); });
      await mob.loadURL('http://127.0.0.1:18091/?k=4321'); await wait(1500);
      const mj = (code) => mob.webContents.executeJavaScript(code);
      results.mobEmpty = await mj(`document.querySelector('#playing').offsetHeight > 0 && document.querySelector('#players').textContent.trim()`);
      results.mobImg = await mj(`(() => { const p = document.querySelector('.pad.hasbg'); return p && p.style.backgroundImage; })()`);
      results.mobImgLoads = await mj(`(async () => { const u = document.querySelector('.pad.hasbg').style.backgroundImage.slice(5, -2); const r = await fetch(u); return r.status + ' ' + r.headers.get('content-type'); })()`);
      results.imgNoKey = await mj(`fetch('/img/a').then(r => r.status)`);
      await mj(`(() => { const p = [...document.querySelectorAll('.pad')].find(x => x.textContent.includes('Largo')); p.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); p.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); })()`);
      await wait(1500);
      results.mobGlow = await mj(`[...document.querySelectorAll('.pad.playing')].map(p => p.textContent.trim())`);
      results.mobPlaying = await mj(`[...document.querySelectorAll('.pl .t')].map(t => t.textContent)`);
      await mj(`(() => { const m = document.querySelector('.pl .mw'); const r = m.getBoundingClientRect(); m.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: r.left + r.width * .5, clientY: r.top + 5 })); })()`);
      await wait(600);
      results.mobSeek = await js(`[...window.__tsl.engine.players.values()][0]?.position()`);
      results.stale = await mj(`document.querySelector('#stale').textContent`);
      await shot('v07-movil.png', mob);
      // 4) Desktop: salto con ratón real en la forma de onda
      const r = await js(`(() => { const b = document.querySelector('#players .wave').getBoundingClientRect(); return { x: Math.round(b.left + b.width * .2), y: Math.round(b.top + b.height / 2) }; })()`);
      win.webContents.sendInputEvent({ type: 'mouseMove', x: r.x, y: r.y }); await wait(100);
      win.webContents.sendInputEvent({ type: 'mouseDown', x: r.x, y: r.y, button: 'left', clickCount: 1 }); await wait(50);
      win.webContents.sendInputEvent({ type: 'mouseUp', x: r.x, y: r.y, button: 'left', clickCount: 1 }); await wait(300);
      results.deskSeek = await js(`[...window.__tsl.engine.players.values()][0]?.position()`);
      results.tip = await js(`document.querySelector('#players .wave .tip').textContent`);
      await shot('v07-principal.png');
      // 5) ping directo
      const ws = new WebSocket('ws://127.0.0.1:18091/ws'); const got = [];
      await new Promise(res => ws.on('open', res)); ws.send(JSON.stringify({ type: 'auth', key: '4321' }));
      ws.on('message', m => got.push(JSON.parse(m)));
      await wait(300); got.length = 0; ws.send(JSON.stringify({ type: 'ping' })); await wait(300);
      results.pingReply = got.some(m => m.type === 'status' && m.status.players.length > 0);
      results.helloVersion = null; ws.close();
      await js(`window.__tsl.engine.stopAll(0)`);
      mob.close();
      // 6) Diálogo de proyecto nuevo
      js(`window.__tsl.newProjectDialog().then(v => window.__np = v)`); await wait(500); await shot('v07-nuevo.png');
      await js(`document.querySelector('#npName').value = 'Pasaje 2'; document.querySelector('#npOk').click()`); await wait(200);
      results.newDlg = await js(`window.__np`);
      console.log('SMOKE7', JSON.stringify(results, null, 1));
    } catch (e) { console.log('SMOKE-ERR', e.stack || e); }
    app.exit(0);
  });
});
require('../src/main.js');
