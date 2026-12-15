// Prueba de humo v0.12: show (lista «Sonando» estable, probar desde el cabezal con sonidos de eventos),
// copiar/pegar atributos, buscador de sonidos, editor de onda con pausa, bucle con fundido, luz fija y arrastrar entre botones.
// Uso: TSL_TEST=1 xvfb-run -a electron --no-sandbox tests/smoke-v12.js <carpeta-con-muestras (medio.wav 10 s, largo.wav 30 s)>
// Muestras: medio.wav (10 s), largo.wav (30 s) y, opcional, stream.wav (más de 4 min, para el bucle con fundido desde el disco).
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
  win.setSize(1400, 860);
  win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 'warning' || e.level >= 2) console.log('CONSOLE', e.message); });
  win.webContents.once('did-finish-load', async () => {
    const js = (c) => win.webContents.executeJavaScript(c);
    const T = 'window.__tsl';
    const shot = async (name) => { const png = (await win.webContents.capturePage()).toPNG(); fs.writeFileSync(path.join(dir, name), png); if (process.env.CAPT) { try { fs.mkdirSync(capt, { recursive: true }); fs.writeFileSync(path.join(capt, name), png); } catch {} } };
    try {
      for (let i = 0; i < 50 && !(await js('!!window.__tsl')); i++) await wait(200);
      await js(`localStorage.removeItem('tsl.draft')`);
      await js(`(async () => { const { state } = ${T}; state.project = ${T}.normalize({ name: 'v12', categories: [{ name: 'Sonidos', items: [] }, { name: 'Otra', items: [] }] });
        const out = state.project.outputs[0].id;
        const c = state.project.categories[0].items;
        c.push({ type:'sound', id:'s1', name:'Viento', file:${S('medio.wav')}, volume:100, output: out, left:'toggle', right:'toggle', color:'#891200' });
        c.push({ type:'sound', id:'s2', name:'Ambiente', file:${S('largo.wav')}, volume:80, output: out, left:'toggle', right:'toggle', color:'#335500', fadeIn: 2, loop: true, loopXfade: 1.5, icon:'🦇', hue:{ effect:'candle', lights:['all'], intensity: 60 } });
        c.push({ type:'sound', id:'s3', name:'Golpe', file:${S('medio.wav')}, volume:100, output: out, left:'toggle', right:'toggle', color:'#16324f' });
        c.push({ type:'show', id:'sh', name:'Show', color:'#db0000', left:'toggle', right:'toggle', masters:[], events:[{ t: 1, action:'play', target:'s2' }, { t: 2, action:'play', target:'s3' }] });
        state.project = ${T}.normalize(state.project); ${T}.render(); })()`);
      await wait(600);
      // 1) Probar desde el cabezal en un show sin pista maestra: el ambiente lanzado en 0:01 suena desde su sitio
      await js(`${T}.editAny(${T}.findItem('sh'))`); await wait(1500);
      await js(`(async () => { const dlg = document.querySelector('#dlgItem'); dlg.__show.setHead(5); dlg.querySelector('[data-a=play]').click(); })()`);
      await wait(1500);
      results.fromHead = await js(`(() => { const { engine, sequencer } = ${T}; const r = sequencer.runs.get('showedit'); return { running: !!r, dur: r && Math.round(r.duration), players: [...engine.players.values()].map(p => [p.item.name, +p.position().toFixed(1)]) }; })()`);
      results.tlClips = await js(`document.querySelector('#tl').height`);
      await js(`document.querySelector('#tlWrap').scrollIntoView({ block: 'center' })`); await wait(200);
      await shot('v12-show-cabezal.png');
      await js(`document.querySelector('#dlgItem [data-a=stopplay]').click(); document.querySelector('#dlgItem').close('cancel')`); await wait(800);
      // 2) Lanzar el show desde su botón: las filas de «Sonando» se crean una vez y no se rehacen (no saltan)
      await js(`(() => { const sh = ${T}.findItem('sh'); sh.events = [{ t: 0, action:'play', target:'s1' }, { t: 0.6, action:'play', target:'s3' }]; void ${T}.trigger(sh, 'toggle'); })()`);
      await wait(350);
      await js(`window.__row1 = document.querySelector('#players .player[data-pid]')`);
      await wait(1000);
      results.rowsStable = await js(`(() => ({ sameRow: !!window.__row1 && window.__row1.isConnected, rows: document.querySelectorAll('#players .player[data-pid]').length }))()`);
      await shot('v12-show-sonando.png');
      await js(`${T}.stopEverything(0)`); await wait(900);
      // 3) Copiar y pegar atributos (todo menos el sonido)
      await js(`(() => { const { state } = ${T}; state.editing = true; ${T}.render(); })()`); await wait(200);
      await js(`(() => { ${T}.copyAttrs(${T}.findItem('s2')); const pad = document.querySelector('.pad[data-id=s1]'); const r = pad.getBoundingClientRect(); ${T}.padMenu({ clientX: r.left + 30, clientY: r.top + 30 }, ${T}.findItem('s1')); })()`);
      await wait(200); await shot('v12-atributos.png');
      results.menuHasAttrs = await js(`[...document.querySelectorAll('#ctxMenu button')].map(b => b.textContent).filter(t => /atributos/.test(t))`);
      await js(`(() => { const b = [...document.querySelectorAll('#ctxMenu button')].find(b => /Pegar atributos/.test(b.textContent)); b.click(); })()`);
      results.pasted = await js(`(() => { const a = ${T}.findItem('s1'); return { name: a.name, file: a.file.split('/').pop(), volume: a.volume, loop: a.loop, loopXfade: a.loopXfade, icon: a.icon, hue: a.hue?.effect, fadeIn: a.fadeIn, color: a.color }; })()`);
      // 4) Arrastrar un botón entre dos (mitad derecha del primero = detrás de él)
      await js(`(() => { const dt = new DataTransfer(); const src = document.querySelector('.pad[data-id=s3]'); src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
        const t = document.querySelector('.pad[data-id=s1]'); const r = t.getBoundingClientRect(); const o = { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.right - 8, clientY: r.top + 20 };
        t.dispatchEvent(new DragEvent('dragover', o)); window.__dropCls = t.className; t.dispatchEvent(new DragEvent('drop', o)); src.dispatchEvent(new DragEvent('dragend', { bubbles: true })); })()`);
      results.dragBetween = await js(`({ cls: /drop-after/.test(window.__dropCls), order: ${T}.state.project.categories[0].items.map(x => x.id) })`);
      // en colocación libre: insertar corre a los siguientes
      await js(`${T}.setLayout('free')`);
      await js(`(() => { const dt = new DataTransfer(); const src = document.querySelector('.pad[data-id=sh]'); src.dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer: dt }));
        const t = document.querySelector('.pad[data-id=s1]'); const r = t.getBoundingClientRect(); const o = { bubbles: true, cancelable: true, dataTransfer: dt, clientX: r.left + 6, clientY: r.top + 20 };
        t.dispatchEvent(new DragEvent('dragover', o)); t.dispatchEvent(new DragEvent('drop', o)); })()`);
      results.dragFree = await js(`${T}.state.project.categories[0].items.map(x => x.id + '@' + x.pos).join(' ')`);
      await js(`${T}.setLayout('auto'); ${T}.state.editing = false; ${T}.render()`);
      // 5) Buscador de sonidos tecleando, con escucha al pasar
      await js(`${T}.setSearchFolders([${JSON.stringify(dir)}])`);
      await js(`void ${T}.soundSearch()`); await wait(800);
      await js(`(() => { const d = [...document.querySelectorAll('dialog')].find(x => x.__search); const i = d.querySelector('#sq'); i.value = 'larg'; i.dispatchEvent(new Event('input')); })()`); await wait(200);
      results.search = await js(`(() => { const d = [...document.querySelectorAll('dialog')].find(x => x.__search); return d.__search.shown.map(f => f.split('/').pop()); })()`);
      await js(`(() => { const d = [...document.querySelectorAll('dialog')].find(x => x.__search); d.querySelector('.sr').dispatchEvent(new MouseEvent('mouseenter')); })()`); await wait(700);
      results.searchPreview = await js(`[...${T}.engine.players.values()].some(p => p.item.id === 'searchprev')`);
      await shot('v12-buscador.png');
      await js(`(() => { const d = [...document.querySelectorAll('dialog')].find(x => x.__search); d.__search.finish(); })()`); await wait(800);
      results.searchAdded = await js(`${T}.state.project.categories[0].items.map(x => x.name)`);
      // 6) Editor de forma de onda: reproducir, pausa, mover la línea y seguir
      await js(`${T}.editAny(${T}.findItem('s3'))`); await wait(500);
      await js(`document.querySelector('#dlgItem [data-a=wedit]').click()`); await wait(900);
      await js(`(() => { const d = [...document.querySelectorAll('dialog')].find(x => x.__wave); d.__wave.togglePlay(); })()`); await wait(800);
      await js(`(() => { const d = [...document.querySelectorAll('dialog')].find(x => x.__wave); d.__wave.togglePlay(); })()`); await wait(300);
      results.wavePause = await js(`(() => { const d = [...document.querySelectorAll('dialog')].find(x => x.__wave); const p = d.__wave.prev; return { paused: !!p && p.pausedAt != null, btn: d.querySelector('#wPlay').textContent, cursor: +d.__wave.cursor.toFixed(1) }; })()`);
      await js(`(() => { const d = [...document.querySelectorAll('dialog')].find(x => x.__wave); d.__wave.playFrom(6); })()`); await wait(700);
      results.waveMoved = await js(`(() => { const d = [...document.querySelectorAll('dialog')].find(x => x.__wave); return { cursor: +d.__wave.cursor.toFixed(1), btn: d.querySelector('#wPlay').textContent }; })()`);
      await shot('v12-onda-pausa.png');
      await js(`(() => { const d = [...document.querySelectorAll('dialog')].find(x => x.__wave); d.querySelector('[data-a=cancel]').click(); })()`); await wait(200);
      // 7) Bucle con fundido: opción en el editor del sonido y bucle sin corte
      await js(`(() => { const f = document.querySelector('#dlgItem form'); f.loop.checked = true; f.loop.dispatchEvent(new Event('change')); f.loopX.checked = true; f.loopX.dispatchEvent(new Event('change')); f.loopXfade.value = 1; })()`);
      await wait(150); await js(`(() => { const el = document.querySelector('#dlgItem [name=loopX]'); const sc = el.closest('.body'); if (sc) sc.scrollTop = el.getBoundingClientRect().top - sc.getBoundingClientRect().top + sc.scrollTop - 200; })()`); await wait(250); await shot('v12-bucle-fundido.png');
      await js(`(() => { const d = document.querySelector('#dlgItem'); d.close('ok'); })()`); await wait(300);
      results.loopSaved = await js(`(() => { const a = ${T}.findItem('s3'); return { loop: a.loop, loopXfade: a.loopXfade }; })()`);
      results.loopPlay = await js(`(async () => { const { engine } = ${T}; const it = { ...${T}.findItem('s3'), id: 'lx', end: 3 }; const p = await engine.play(it); await new Promise(r => setTimeout(r, 4200)); const pos = p.position(); const alive = engine.players.has(p.id);
        const b = p.xfl?.buffer; let jump = 0; if (b) { const d = b.getChannelData(0); const a = Math.floor(p.xfl.loopStart * b.sampleRate); jump = Math.abs(d[d.length - 1] - d[a]); }
        engine.stopPlayer(p.id, 0); return { xfl: !!p.xfl, alive, pos: +pos.toFixed(2), period: p.xfl && +p.xfl.period.toFixed(2), seamJump: +jump.toFixed(3) }; })().catch(e => 'ERR ' + e.message + ' ' + e.stack)`);
      // 8) Luz Hue: pestañas «Efecto de luz» y «Luz fija»
      await js(`(() => { const { state } = ${T}; state.project.categories[0].items.push({ type:'light', id:'lf', name:'Luz fija', color:'#ffcc00', left:'toggle', right:'toggle', hue:{ effect:'flashShort', lights:['all'], intensity: 100 } }); ${T}.render(); ${T}.editAny(${T}.findItem('lf')); })()`); await wait(400);
      results.hueTabsFx = await js(`(() => { const d = document.querySelector('#dlgItem'); return { fxVisible: d.querySelector('select[name=hueEffect]').style.display !== 'none', fixedHidden: d.querySelector('[name=hueFixColor]').parentElement.style.display === 'none' }; })()`);
      await js(`(() => { const d = document.querySelector('#dlgItem'); d.querySelector('[data-hm=fixed]').click(); d.querySelector('[name=hueFixColor]').value = '#00b4ff'; const r = d.querySelector('[name=hueInt]'); r.value = 40; r.dispatchEvent(new Event('input')); d.querySelector('.huetabs').scrollIntoView({ block: 'center' }); })()`);
      await wait(150); await shot('v12-luz-fija.png');
      await js(`document.querySelector('#dlgItem').close('ok')`); await wait(300);
      results.hueFixed = await js(`${T}.findItem('lf').hue`);
      // 9) Bucle con fundido en una pista larga (se reproduce desde el disco: dos reproductores que se relevan)
      if (fs.existsSync(path.join(dir, 'stream.wav'))) results.loopStream = await js(`(async () => { const { engine, state } = ${T}; const it = { type:'sound', id:'lxs', name:'Larga', file:${S('stream.wav')}, volume: 50, output: state.project.outputs[0].id, loop: true, loopXfade: 1, start: 0, end: 4 };
        const p = await engine.play(it); await new Promise(r => setTimeout(r, 5500)); const r = { stream: !!p.stream, alive: engine.players.has(p.id), pos: +p.position().toFixed(2) }; engine.stopPlayer(p.id, 0); return r; })().catch(e => 'ERR ' + e.message)`);
      await shot('v12-final.png');
    } catch (e) { results.error = String(e && e.stack || e); }
    console.log('RESULTS', JSON.stringify(results, null, 1));
    app.exit(0);
  });
});
require('../src/main.js');
