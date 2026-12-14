// Prueba de humo v0.10: show con varias pistas maestras fundidas, pausar/parar, duración fija, bucle con fundido,
// limitador, editor (arrastrar/duplicar), tiempo del show, marca «desde show», pestaña del show, «Sonando» en el
// escritorio, «Más» desplegable, vídeo de fondo, proyecto estéreo y modo Show.
// Uso: TSL_TEST=1 xvfb-run -a electron --no-sandbox tests/smoke-v10.js <carpeta-con-muestras>
const { app, BrowserWindow, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const dir = process.argv[process.argv.length - 1];
const S = (f) => JSON.stringify(path.join(dir, f));
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const results = {};
const desk = '/tmp/v10-escritorio';
fs.rmSync(desk, { recursive: true, force: true }); fs.mkdirSync(desk, { recursive: true });
const capt = '/mnt/project-files/capturas';
let started = false;
app.on('browser-window-created', (_e, win) => {
  if (started) return; started = true;
  ipcMain.removeHandler('confirm'); ipcMain.handle('confirm', () => 0);
  win.setSize(1400, 860);
  win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 3) console.log('CONSOLE', e.message); });
  win.webContents.once('did-finish-load', async () => {
    const js = (c) => win.webContents.executeJavaScript(c);
    const T = 'window.__tsl';
    const shot = async (name) => { const png = (await win.webContents.capturePage()).toPNG(); fs.writeFileSync(path.join(dir, name), png); try { fs.mkdirSync(capt, { recursive: true }); fs.writeFileSync(path.join(capt, name), png); } catch {} };
    try {
      for (let i = 0; i < 50 && !(await js('!!window.__tsl')); i++) await wait(200);
      await js(`localStorage.removeItem('tsl.draft'); localStorage.setItem('tsl.sideTab', 'playing')`);
      const c = await js(`window.tsl.createProject({ name: 'Show', base: ${JSON.stringify(desk)} })`);
      await js(`(async () => { const { state } = ${T}; state.project = ${T}.normalize({ name: 'Pasaje del miedo', categories: [{ name: 'Sonidos', items: [] }, { name: 'Shows', items: [] }] }); state.filePath = ${JSON.stringify(c.filePath)};
        const out = state.project.outputs[0].id;
        const base = { type:'sound', volume:100, output: out, left:'toggle', right:'toggleFade', color:'#891200', fadeIn:0, fadeOut:1 };
        const s = state.project.categories[0].items;
        s.push({ ...base, id:'m1', name:'Ambiente A', file:${S('medio.wav')} });
        s.push({ ...base, id:'m2', name:'Ambiente B', file:${S('largo.wav')} });
        s.push({ ...base, id:'g', name:'Grito', file:${S('mono.wav')}, icon:'😱' });
        s.push({ ...base, id:'p', name:'Puerta', file:${S('estereo.wav')} });
        state.project.categories[1].items.push({ type:'show', id:'sh', name:'Show final', color:'#db0000', left:'toggle', right:'toggle', masters:[{ id:'m1', xfade:0 }, { id:'m2', xfade:3 }], events:[{ t:1, action:'play', target:'g', fade:0, vol:60 }], limit:'-1', repeat:0 });
        state.project = ${T}.normalize(state.project); ${T}.render(); await ${T}.save(); })()`);
      await wait(600);
      // 1) Tramos de las pistas maestras (m1 10 s, m2 20 s con fundido de 3 s → m2 entra en 7 s)
      await js(`void ${T}.engine.decode?.(${S('medio.wav')})`);
      // Lanzar el show (está en la pestaña «Shows»; vamos a la de Sonidos para comprobar la pestaña del show)
      await js(`void ${T}.trigger(${T}.findItem('sh'), 'toggle')`); await wait(1600);
      results.showRunning = await js(`${T}.sequencer.isRunning('sh')`);
      results.segs = await js(`${T}.sequencer.runs.get('sh').segs.map(s => [s.item.id, +s.start.toFixed(2), +s.dur.toFixed(2), s.xfade])`);
      results.limiter = await js(`!!${T}.engine.outputs?.values?.().next().value?.limiter || [...(${T}.engine.outputs?.values?.() || [])].some(o => o.limitDb != null || o.lim)`);
      results.fromShow = await js(`document.querySelector('.pad[data-id="g"]')?.classList.contains('from-show') + ' ' + document.querySelector('.pad[data-id="g"] .fromshow')?.textContent`);
      results.showTab = await js(`document.querySelector('.tab.showtab')?.textContent`);
      results.showTabLast = await js(`document.querySelector('.tabs').lastElementChild.classList.contains('showtabs')`);
      results.gVol = await js(`[...${T}.engine.players.values()].filter(p => p.item.id === 'g').map(p => p.volPct)`);
      await shot('v10-show-en-marcha.png');
      // Pausar
      await js(`${T}.sequencer.pauseShow('sh', true)`); const t1 = await js(`${T}.sequencer.showTime('sh').t`); await wait(800);
      const t2 = await js(`${T}.sequencer.showTime('sh').t`);
      results.pauseFrozen = Math.abs(t2 - t1) < 0.05;
      await js(`${T}.sequencer.pauseShow('sh', false)`); await wait(500);
      results.resumed = (await js(`${T}.sequencer.showTime('sh').t`)) > t2 + 0.2;
      // Ir a la pestaña del show
      await js(`document.querySelector('.tab.showtab').click()`); await wait(400);
      results.showPadTime = await js(`document.querySelector('.pad[data-id="sh"] .showtime')?.textContent`);
      await shot('v10-boton-show.png');
      // Saltar al cruce: arrancar desde 6 s y ver los dos sonando a los 8 s
      await js(`${T}.sequencer.stop('sh', true, 0)`); await wait(200);
      await js(`void ${T}.sequencer.startShow(${T}.findItem('sh'), { from: 6 })`); await wait(2200);
      results.crossfade = await js(`[...${T}.engine.players.values()].filter(p => p.parent === 'sh').map(p => p.item.id + (p.stopping ? '(fundiendo)' : ''))`);
      await shot('v10-sonando.png');
      await js(`${T}.sequencer.stop('sh', true, 0)`); await wait(300);
      results.limiterOff = await js(`[...(${T}.engine.outputs?.values?.() || [])].every(o => o.limitDb == null)`);
      // 2) Duración fija
      await js(`Object.assign(${T}.findItem('sh'), { maxDur: 4, endFade: 1 })`);
      await js(`void ${T}.sequencer.startShow(${T}.findItem('sh'))`); await wait(300);
      results.maxDurDuration = await js(`${T}.sequencer.showTime('sh').duration`);
      await wait(4600);
      results.maxDurEnded = !(await js(`${T}.sequencer.isRunning('sh')`));
      // 3) Bucle con fundido consigo mismo
      await js(`Object.assign(${T}.findItem('sh'), { maxDur: 3, endFade: 0, repeat: -1, loopFade: 1 })`);
      await js(`void ${T}.sequencer.startShow(${T}.findItem('sh'))`); await wait(2500);
      results.loopOverlap = await js(`[...${T}.engine.players.values()].filter(p => p.parent === 'sh').map(p => p.item.id + (p.stopping ? '(fundiendo)' : ''))`);
      await wait(1000);
      results.loopRestarted = await js(`${T}.sequencer.isRunning('sh') && ${T}.sequencer.showTime('sh').t < 2`);
      await js(`${T}.sequencer.stop('sh', true, 0)`); await js(`Object.assign(${T}.findItem('sh'), { maxDur: 0, repeat: 0, loopFade: 0 })`); await wait(300);
      // 4) Editor del show: pistas, arrastrar marca, duplicar
      await js(`${T}.editAny(${T}.findItem('sh'))`); await wait(800);
      results.editorMasters = await js(`document.querySelectorAll('#masters .mrow').length`);
      results.editorButtons = await js(`[...document.querySelectorAll('.tl-tools button')].map(b => b.textContent.trim())`);
      const dr = await js(`(() => { const c = document.querySelector('#tl'); c.scrollIntoView({ block: 'center' }); const r = c.getBoundingClientRect(); const ed = document.querySelector('#dlgItem').__show; const d = ed.segments().reduce((a, s) => Math.max(a, s.start + s.dur), 0); const x = r.left + (1 / Math.max(d, 10)) * r.width; return { x, y: r.top + 40, x2: r.left + (5 / Math.max(d, 10)) * r.width, hit: document.elementFromPoint(x, r.top + 40)?.id }; })()`); results.dragHit = dr.hit;
      const send = (type, x, y) => win.webContents.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1 });
      send('mouseDown', dr.x, dr.y); await wait(60); for (let k = 1; k <= 6; k++) { send('mouseMove', dr.x + (dr.x2 - dr.x) * k / 6, dr.y); await wait(30); } send('mouseUp', dr.x2, dr.y); await wait(300);
      results.dragged = await js(`document.querySelector('#dlgItem').__show.events().map(e => e.t)`);
      await js(`(() => { const ed = document.querySelector('#dlgItem').__show; ed.sel.clear(); ed.sel.add(0); ed.setHead(9); ed.dupSel(); })()`); await wait(200);
      results.duplicated = await js(`document.querySelector('#dlgItem').__show.events().map(e => [e.t, e.target, e.vol])`);
      results.limitSel = await js(`document.querySelector('#dlgItem [name=limit]').value`);
      await shot('v10-editor-show.png');
      await js(`document.querySelector('#dlgItem').close('')`); await wait(200);
      // 5) «Más» en la barra superior
      await js(`document.querySelector('#btnMore').click()`); await wait(500);
      results.moreOpen = await js(`!document.querySelector('#moreDrop').hidden && document.querySelector('#morePanel').children.length > 0`);
      await shot('v10-mas.png');
      await js(`document.querySelector('#moreClose').click()`);
      // 6) «Sonando» en el escritorio
      await js(`${T}.state.project.settings.playingMain = 'always'; ${T}.layoutPlaying(); void ${T}.trigger(${T}.findItem('m2'), 'toggle'); void ${T}.trigger(${T}.findItem('p'), 'toggle')`); await wait(900);
      results.mainPlaying = await js(`document.body.classList.contains('playing-main') && !!document.querySelector('#mainPlaying #players') && document.querySelectorAll('#mainPlaying .player').length`);
      await shot('v10-sonando-escritorio.png');
      await js(`void ${T}.stopEverything(0.6)`); await wait(150);
      results.leaving = await js(`document.querySelectorAll('.player.leaving').length`);
      await wait(900);
      await js(`${T}.state.project.settings.playingMain = 'never'; ${T}.layoutPlaying()`);
      // 7) Vídeo de fondo
      await js(`${T}.state.project.settings.background = ${S('video.mp4')}; ${T}.applyBackground()`); await wait(1200);
      results.videoBg = await js(`(() => { const v = document.querySelector('#bgVideo'); return !v.hidden && v.src.length > 0 && document.body.classList.contains('video-bg'); })()`);
      await shot('v10-fondo-video.png');
      // 8) Proyecto estéreo
      await js(`${T}.state.project.settings.format = 'stereo'; ${T}.applyFormat()`); await wait(800);
      results.stereo = await js(`({ body: document.body.classList.contains('fmt-stereo'), ch: [...${T}.engine.outputs.values()].map(o => o.channels) })`);
      await js(`${T}.state.project.settings.format = '51'; ${T}.applyFormat()`); await wait(500);
      // 9) Modo Show
      await js(`void ${T}.trigger(${T}.findItem('sh'), 'toggle')`); await wait(800);
      await js(`${T}.showMode(true)`); await wait(800);
      results.showMode = await js(`({ open: !document.querySelector('#showMode').hidden, cards: document.querySelectorAll('#showMode .sm-card').length, st: document.querySelector('#smShow').textContent })`);
      await shot('v10-modo-show.png');
      await js(`document.querySelector('#smPause').click()`); await wait(300);
      results.smPaused = await js(`${T}.sequencer.isPaused('sh')`);
      await js(`(() => { const r = document.querySelector('#smVol'); r.value = 40; r.dispatchEvent(new Event('input')); })()`);
      results.smVol = await js(`${T}.state.project.settings.masterVolume`);
      await js(`document.querySelector('#smStop').click()`); await wait(1500);
      results.smStopped = !(await js(`${T}.sequencer.isRunning('sh')`));
      win.webContents.sendInputEvent({ type: 'keyDown', keyCode: 'Escape' }); await wait(400);
      results.escClosed = await js(`document.querySelector('#showMode').hidden`);
    } catch (e) { console.log('SMOKE-ERR', e.stack || e); }
    console.log('RESULTS', JSON.stringify(results, null, 1));
    app.exit(0);
  });
});
require('../src/main.js');
