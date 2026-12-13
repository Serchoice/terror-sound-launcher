// Prueba de humo v0.6: toggle de secuencias con luces que vuelven a su estado, grupos con luces y
// volumen propio, etiquetas de canales, cursor en «Sonando», copiar/pegar/mover y colocación libre,
// candado de Monitorizar, Guardar copia los archivos, mando móvil (estado con la ventana oculta,
// editar, control en directo, menú que se cierra).
// Uso: xvfb-run electron --no-sandbox tests/smoke-v6.js <carpeta-con-muestras>
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const path = require('path');
const http = require('http');
const WebSocket = require('ws');
const dir = process.argv[process.argv.length - 1];
const S = (f) => JSON.stringify(path.join(dir, f));
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const results = {};
const hueLog = [];
const bridge = http.createServer((req, res) => {
  let b = ''; req.on('data', d => b += d); req.on('end', () => {
    res.setHeader('Content-Type', 'application/json');
    if (req.method === 'POST' && req.url === '/api') return res.end(JSON.stringify([{ success: { username: 'TESTUSER' } }]));
    if (req.url === '/api/TESTUSER/lights') return res.end(JSON.stringify({ 1: { name: 'Pasillo', type: 'Extended color light', state: { on: true, bri: 100, xy: [0.4, 0.4], colormode: 'xy', reachable: true } }, 2: { name: 'Celda', type: 'Extended color light', state: { on: false, bri: 50, ct: 300, colormode: 'ct', reachable: true } } }));
    if (req.url === '/api/TESTUSER/groups') return res.end(JSON.stringify({ 1: { name: 'Sótano', type: 'Room', lights: ['1', '2'] } }));
    if (req.method === 'PUT') { hueLog.push({ t: Date.now(), url: req.url, body: JSON.parse(b || '{}') }); return res.end(JSON.stringify([{ success: {} }])); }
    res.end('[]');
  });
}).listen(18766);
const lastPer = () => { const m = {}; for (const h of hueLog) m[h.url.split('/')[4]] = h.body; return m; };

let started = false;
app.on('browser-window-created', (_e, win) => {
  if (started) return; started = true;
  win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 3) console.log('CONSOLE', e.message); });
  win.webContents.once('did-finish-load', async () => {
    let n = 0; const js = (code) => { const k = ++n; return win.webContents.executeJavaScript(code).catch(e => { throw new Error('paso ' + k + ': ' + e.message); }); };
    const shot = async (name, w = win) => fs.writeFileSync(path.join(dir, name), (await w.webContents.capturePage()).toPNG());
    try {
      for (let i = 0; i < 50 && !(await win.webContents.executeJavaScript('!!window.__tsl')); i++) await wait(200);
      await js(`window.tsl.hue.pair('http://127.0.0.1:18766')`); await js(`window.__tsl.lights.refresh()`);
      await js(`(() => {
        const { state, newLight, newGroup } = window.__tsl;
        const out = state.project.outputs[0].id;
        const base = { volume:100, output: out, route:[], left:'toggle', right:'toggleFade', key:'', fadeIn:0, fadeOut:1, start:0, end:0, speed:1, pan:0, motion:'none', motionTime:6, varyPitch:0, varyVol:0, type:'sound', color:'#891200', icon:'' };
        const c = state.project.categories[0]; c.name = 'Pasaje'; c.items.length = 0;
        c.items.push({ ...base, id:'amb', name:'Viento (bucle)', file:${S('estereo.wav')}, loop:true, icon:'🌀', locked:false });
        c.items.push({ ...base, id:'est', name:'Puerta que cruje', file:${S('estereo.wav')}, icon:'img:' + ${JSON.stringify(path.resolve(__dirname, '../build/icon-256.png'))} });
        c.items.push({ ...base, id:'grito', name:'Grito', file:${S('mono.wav')}, icon:'😱' });
        c.items.push({ ...base, id:'s51', name:'Tormenta 5.1', file:${S('prueba-5.1.wav')}, icon:'🌩️' });
        c.items.push({ ...base, id:'vid', name:'Audio del vídeo', file:${S('video.mp4')}, icon:'🎞' });
        c.items.push({ ...newLight(), id:'rojo', name:'Rojo sangre', icon:'🩸', hue:{ effect:'blood', lights:['all'] } });
        c.items.push({ ...base, type:'sequence', id:'seqT', name:'Viento + rojo (toggle)', color:'#1d4d2b', icon:'▶', repeat:0, left:'toggle', right:'toggleFade', steps:[
          { action:'play', target:'amb', delayMin:0, delayMax:0 }, { action:'light', effect:'blood', lights:['all'], with:true, delayMin:0, delayMax:0 } ] });
        c.items.push({ ...newGroup(), id:'g', name:'Grupo con luz', left:'toggle', mode:'all', children:['grito'], childVol:{ grito: 30 }, lightIds:['rojo'] });
        state.project.categories.push({ id:'cat2', name:'Biblioteca', color:'#3d1a4f', items:[] });
        window.__tsl.render();
      })()`);
      await js(`window.__tsl.engine.preload(window.__tsl.state.project.categories[0].items).then(() => window.__tsl.render())`); await wait(1500);

      // 1) Toggle de secuencia: al terminar sus pasos sigue «encendida»; el 2º toque lo apaga todo y las luces vuelven.
      hueLog.length = 0;
      await js(`void window.__tsl.trigger(window.__tsl.findItem('seqT'), 'toggle')`); await wait(1500);
      results.seqAfterSteps = await js(`({ run: window.__tsl.sequencer.isRunning('seqT'), active: window.__tsl.isActive(window.__tsl.findItem('seqT')), amb: window.__tsl.engine.isPlaying('amb') })`);
      hueLog.length = 0;
      await js(`void window.__tsl.trigger(window.__tsl.findItem('seqT'), 'toggle')`); await wait(1200);
      results.seqSecondPress = { amb: await js(`window.__tsl.engine.isPlaying('amb')`), active: await js(`window.__tsl.isActive(window.__tsl.findItem('seqT'))`), restored: lastPer() };
      // toggle con fundido (clic derecho)
      await js(`void window.__tsl.trigger(window.__tsl.findItem('seqT'), 'toggleFade')`); await wait(1200);
      await js(`void window.__tsl.trigger(window.__tsl.findItem('seqT'), 'toggleFade')`); await wait(300);
      results.seqToggleFade = await js(`({ stopping: [...window.__tsl.engine.players.values()].some(p => p.stopping), active: window.__tsl.isActive(window.__tsl.findItem('seqT')) })`);
      await wait(1500);
      // 2) Botón de luz fija: toggle enciende y al apagar vuelve como estaba
      hueLog.length = 0;
      await js(`void window.__tsl.trigger(window.__tsl.findItem('rojo'), 'toggle')`); await wait(800);
      const on = await js(`window.__tsl.lights.isRunning('rojo')`); hueLog.length = 0;
      await js(`void window.__tsl.trigger(window.__tsl.findItem('rojo'), 'toggle')`); await wait(800);
      results.lightToggle = { onAfterFirst: on, offAfterSecond: !(await js(`window.__tsl.lights.isRunning('rojo')`)), restored: lastPer() };
      // 3) Grupo con luz y volumen propio
      hueLog.length = 0;
      await js(`void window.__tsl.trigger(window.__tsl.findItem('g'), 'toggle')`); await wait(800);
      results.group = await js(`({ vol: [...window.__tsl.engine.players.values()].find(p => p.item.id === 'grito')?.item.volume, light: window.__tsl.lights.isRunning('g'), active: window.__tsl.isActive(window.__tsl.findItem('g')) })`);
      await js(`void window.__tsl.trigger(window.__tsl.findItem('g'), 'toggle')`); await wait(600);
      results.groupOff = await js(`({ light: window.__tsl.lights.isRunning('g'), sound: window.__tsl.engine.isPlaying('g') })`);
      // 4) Etiquetas de canales
      results.badges = await js(`Object.fromEntries(['amb','grito','s51','vid'].map(id => [id, [...document.querySelectorAll('.pad[data-id=' + id + '] .badge')].map(b => b.textContent).join(' ')]))`);
      // 5) Cursor en «Sonando»
      results.seek = await js(`(async () => { const t = window.__tsl; const [p] = await t.engine.play(t.findItem('est'), {}).then(x => [x]); await new Promise(r => setTimeout(r, 300)); t.engine.seek(p.id, 5); await new Promise(r => setTimeout(r, 200)); const pos = p.position(); t.engine.setPlayerRate(p.id, 1.5); const peaks = await t.engine.peaks(p.item.file, 50); return { pos: Number(pos.toFixed(2)), rate: p.rate, peaks: peaks?.length, wave: !!document.querySelector('.player .wave canvas') }; })()`);
      await wait(400); await shot('v06-principal.png');
      await js(`window.__tsl.engine.stopAll(0)`);
      // 6) Monitorizar: lo que ya sonaba queda bloqueado
      results.monitor = await js(`(async () => {
        const t = window.__tsl; const p = t.state.project;
        p.outputs.push({ id: 'pv', name: 'Auriculares', deviceId: 'default', volume: 100, role: 'preview' }); await t.engine.setOutputs(p.outputs);
        await t.trigger(t.findItem('amb'), 'toggle'); await new Promise(r => setTimeout(r, 300));
        t.toggleMonitor(true);
        await t.trigger(t.findItem('amb'), 'toggle'); await new Promise(r => setTimeout(r, 200));
        const stillAfterPress = t.engine.isPlaying('amb');
        t.stopEverything(0); await new Promise(r => setTimeout(r, 200));
        const stillAfterStopAll = t.engine.isPlaying('amb');
        await t.trigger(t.findItem('grito'), 'toggle'); await new Promise(r => setTimeout(r, 200));
        const grito = [...t.engine.players.values()].find(q => q.item.id === 'grito');
        return { stillAfterPress, stillAfterStopAll, gritoToPreview: grito?.out.cfg.id === 'pv', padLock: !!document.querySelector('.pad.mlocked[data-id=amb]'), rowLock: !!document.querySelector('.player.mlocked') };
      })()`);
      await wait(300); await shot('v06-monitor.png');
      await js(`window.__tsl.toggleMonitor(false); window.__tsl.engine.stopAll(0)`);
      // 7) Copiar, cortar, pegar, mover y colocación libre
      results.clip = await js(`(() => {
        const t = window.__tsl; const st = t.state; const c2 = st.project.categories[1];
        t.copyItems(['grito']); st.activeCat = 1; t.pasteItems();
        const copied = c2.items.map(x => x.name + (x.id === 'grito' ? '=' : '≠'));
        st.activeCat = 0; t.copyItems(['vid'], true); st.activeCat = 1; t.pasteItems();
        const moved = { inCat2: c2.items.some(x => x.id === 'vid'), inCat1: st.project.categories[0].items.some(x => x.id === 'vid') };
        st.activeCat = 0; t.setLayout('free'); const c = st.project.categories[0];
        t.placeItems(c, [t.findItem('grito')], { pos: 13 }); t.render();
        return { copied, moved, slots: document.querySelectorAll('.grid .slot').length, gritoPos: t.findItem('grito').pos, order: [...document.querySelectorAll('#grid > *')].slice(0, 16).map(x => x.dataset.id || '·').join(' ') };
      })()`);
      await js(`document.querySelector('#btnEdit').click()`); await wait(300); await shot('v06-libre.png');
      await js(`(() => { const p = document.querySelector('.pad[data-id=s51]'); const r = p.getBoundingClientRect(); window.__tsl.padMenu({ clientX: r.left + 40, clientY: r.top + 30 }, window.__tsl.findItem('s51')); document.querySelector('#ctxMenu .sub').classList.add('hov'); })()`);
      await js(`document.querySelector('#ctxMenu .sub .subm').style.display = 'block'`); await wait(200); await shot('v06-menu.png');
      await js(`document.querySelector('#ctxMenu').hidden = true; window.__tsl.setLayout('auto')`);
      await js(`window.__tsl.editGroup(window.__tsl.findItem('g'))`); await wait(400);
      await js(`document.querySelector('#dlgItem .body').scrollTop = 99999`); await wait(200); await shot('v06-grupo.png');
      await js(`document.querySelector('#dlgItem').close(); document.querySelector('.pad[data-id=est]').click()`); await wait(400); await shot('v06-imagen.png');
      await js(`document.querySelector('#dlgItem').close(); document.querySelector('#btnEdit').click()`);
      // 8) Biblioteca
      await js(`(() => { const st = window.__tsl.state; st.library.push({ id: 'l1', name: 'Mi relámpago', text: 'blanco 100%\\nespera 0,1 s\\napaga', steps: [] }, { id: 'l2', name: 'Vela de la abuela', text: 'naranja 40%', steps: [] }); document.querySelector('#dlgCategory').showModal(); window.__tsl.manageLibrary(() => {}); })()`); await wait(300); await shot('v06-biblioteca.png');
      await js(`document.querySelector('#dlgCategory').close()`);
      // 9) Guardar = copiar todo a la carpeta del proyecto
      fs.rmSync('/tmp/tslsave', { recursive: true, force: true }); fs.mkdirSync('/tmp/tslsave/Mi pasaje', { recursive: true });
      results.save = await js(`(async () => { const t = window.__tsl; t.state.filePath = '/tmp/tslsave/Mi pasaje/Mi pasaje.tsl'; t.state.project.name = 'Mi pasaje'; await t.save(); return t.state.project.categories.flatMap(c => c.items).filter(x => x.file).map(x => x.file.replace('/tmp/tslsave/Mi pasaje/', '')); })()`);
      results.saveFiles = fs.readdirSync('/tmp/tslsave/Mi pasaje', { recursive: true });
      results.saveRel = JSON.parse(fs.readFileSync('/tmp/tslsave/Mi pasaje/Mi pasaje.tsl', 'utf8')).categories[0].items.filter(x => x.file).map(x => x.file);
      // 10) Mando móvil: estado con la ventana minimizada, editar, directo, menú
      await js(`window.tsl.remoteStart({ port: 18090, key: '4321' })`);
      const ws = new WebSocket('ws://127.0.0.1:18090/ws'); const msgs = [];
      ws.on('message', (d) => msgs.push(JSON.parse(d)));
      await new Promise(r => ws.on('open', r)); ws.send(JSON.stringify({ type: 'auth', key: '4321' })); await wait(600);
      win.minimize(); await wait(300);
      ws.send(JSON.stringify({ type: 'cmd', cmd: 'trigger', id: 'grito', button: 'left' })); await wait(800);
      const st1 = msgs.filter(m => m.type === 'status').pop();
      results.remoteMinimized = { players: st1?.status.players.map(p => p.name), playing: st1?.status.playing.map(p => p.id) };
      const pid = st1?.status.players[0]?.pid;
      ws.send(JSON.stringify({ type: 'cmd', cmd: 'playerVol', pid, value: 40 }));
      ws.send(JSON.stringify({ type: 'cmd', cmd: 'peaks', pid })); await wait(800);
      results.remoteLive = { vol: await js(`window.__tsl.engine.players.get(${pid})?.volPct`), peaks: msgs.find(m => m.type === 'peaks')?.peaks.length };
      ws.send(JSON.stringify({ type: 'cmd', cmd: 'editItem', id: 'grito', patch: { name: 'Grito editado', volume: 80, color: '#16324f', left: 'start', file: '/etc/passwd' } })); await wait(300);
      results.remoteEdit = await js(`(({ name, volume, color, left, file }) => ({ name, volume, color, left, file }))(window.__tsl.findItem('grito'))`);
      win.restore();
      ws.close();
      const mob = new BrowserWindow({ width: 400, height: 820, show: true, webPreferences: { contextIsolation: true } });
      await mob.loadURL('http://127.0.0.1:18090/?k=4321'); await wait(1500);
      const mj = (c) => mob.webContents.executeJavaScript(c);
      await js(`void window.__tsl.trigger(window.__tsl.findItem('amb'), 'start')`); await wait(800);
      results.mobileGlow = await mj(`!!document.querySelector('.pad.playing')`);
      await mj(`document.querySelector('#more').click()`); await wait(200);
      const openA = await mj(`!document.querySelector('#sheet').classList.contains('hidden')`);
      await mj(`document.querySelector('#more').click()`); await wait(200);
      const closedByMenu = await mj(`document.querySelector('#sheet').classList.contains('hidden')`);
      await mj(`document.querySelector('#more').click()`); await wait(100); await mj(`document.querySelector('#sheet [data-close]').click()`); await wait(200);
      const closedByX = await mj(`document.querySelector('#sheet').classList.contains('hidden')`);
      results.mobileMenu = { openA, closedByMenu, closedByX };
      await mj(`[...document.querySelectorAll('.pl')].find(r => r.textContent.includes('Viento')).click()`); await wait(1200); await shot('v06-movil-directo.png', mob);
      results.mobileLive = await mj(`({ name: document.querySelector('#liveName').textContent, wave: document.querySelector('#liveWave').dataset.key ? true : false })`);
      await mj(`document.querySelector('#live [data-close]').click()`); await wait(200);
      await shot('v06-movil.png', mob);
      await mj(`document.querySelector('#edit').click()`); await wait(200);
      await mj(`(() => { const p = document.querySelector('.pad'); p.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true })); p.dispatchEvent(new PointerEvent('pointerup', { bubbles: true })); })()`); await wait(300);
      await shot('v06-movil-editar.png', mob);
      mob.close();
      await js(`window.__tsl.engine.stopAll(0); window.__tsl.remoteDialog()`); await wait(800); await shot('v06-mando.png');
      results.remoteNetworks = await js(`[...document.querySelectorAll('#rHost option')].map(o => o.textContent)`);
      await js(`document.querySelector('#dlgOutputs').close()`);
      results.mainOverflow = await js(`document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight`);
      console.log('SMOKE6', JSON.stringify(results, null, 1));
    } catch (e) { console.log('SMOKE-ERR', e.stack || e); }
    bridge.close(); app.exit(0);
  });
});
require('../src/main.js');
