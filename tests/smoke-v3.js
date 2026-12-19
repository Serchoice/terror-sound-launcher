// Prueba de humo v0.3/v0.4: AC-3/VOB 5.1, archivos largos en streaming, Philips Hue (puente simulado),
// show con línea de tiempo, pasos «a la vez», iconos y fondo.
// Uso: electron tests/smoke-v3.js <carpeta-con-muestras>
const { app } = require('electron');
const fs = require('fs');
const path = require('path');
const http = require('http');
const dir = process.argv[process.argv.length - 1];
const S = (f) => JSON.stringify(path.join(dir, f));
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const results = {};
// Puente Hue falso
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
}).listen(18765);

app.on('browser-window-created', (_e, win) => {
  win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 3) console.log('CONSOLE', e.message); });
  win.webContents.once('did-finish-load', async () => {
    let n = 0; const js = (code) => { const k = ++n; return win.webContents.executeJavaScript(code).catch(e => { throw new Error('paso ' + k + ': ' + e.message); }); };
    const shot = async (name) => fs.writeFileSync(path.join(dir, name), (await win.webContents.capturePage()).toPNG());
    try {
      for (let i = 0; i < 50 && !(await win.webContents.executeJavaScript('!!window.__tsl')); i++) await wait(200);
      // Hue: vincular y listar
      results.pair = await js(`window.tsl.hue.pair('http://127.0.0.1:18765')`);
      await js(`window.__tsl.lights.refresh()`);
      results.lights = await js(`window.__tsl.lights.list.map(l => l.name)`);
      // Formatos
      const t0 = Date.now();
      results.ac3 = await js(`(async () => { const e = window.__tsl.engine; const out = e.output(); return await e.probe(${S('corto.ac3')}, out.cfg.id); })()`);
      results.vob = await js(`(async () => { const e = window.__tsl.engine; return await e.probe(${S('muestra.vob')}); })()`);
      results.largo = await js(`(async () => { const e = window.__tsl.engine; return await e.probe(${S('largo.ac3')}); })()`);
      results.convSeconds = (Date.now() - t0) / 1000;
      // Proyecto de prueba
      await js(`(() => {
        const { state, newShow, newLight } = window.__tsl;
        const out = state.project.outputs[0].id;
        const base = { volume:100, output: out, route:[], left:'toggle', right:'toggleFade', key:'', fadeIn:0, fadeOut:1, start:0, end:0, speed:1, pan:0, motion:'none', motionTime:6, varyPitch:0, varyVol:0, type:'sound', color:'#891200', icon:'' };
        const c = state.project.categories[0]; c.name = 'Pasaje';
        c.items.push({ ...base, id:'ac3', name:'Home cinema AC-3', file:${S('corto.ac3')}, icon:'🎬' });
        c.items.push({ ...base, id:'largo', name:'Pista larga 21 min', file:${S('largo.ac3')}, icon:'📻' });
        c.items.push({ ...base, id:'vob', name:'DVD (VOB)', file:${S('muestra.vob')}, icon:'💿' });
        c.items.push({ ...base, id:'trueno', name:'Trueno + relámpago', file:${S('estereo.wav')}, icon:'🌩️', hue:{ effect:'flashLong', lights:['all'], speed:1 } });
        c.items.push({ ...newLight(), id:'fluo', name:'Fluorescente roto', icon:'💡', hue:{ effect:'fluoro', lights:['1'], speed:1 } });
        c.items.push({ ...newLight(), id:'rojo', name:'Rojo sangre', icon:'🩸', hue:{ effect:'blood', lights:['all'] } });
        c.items.push({ ...newShow(), id:'show', name:'Show tormenta', master:'ac3', duration:3, events:[
          { t:0.5, action:'light', effect:'flashShort', lights:['all'] }, { t:1.0, action:'play', target:'trueno' }, { t:2.0, action:'lightStop' } ] });
        c.items.push({ ...base, type:'sequence', id:'seq', name:'Trueno y luz a la vez', color:'#1d4d2b', icon:'⚡', repeat:0, steps:[
          { action:'play', target:'vob', delayMin:0, delayMax:0 }, { action:'light', effect:'blood', lights:['2'], with:true, delayMin:0.2, delayMax:0.2 } ] });
        for (let i = 0; i < 4; i++) c.items.push({ ...base, id:'x' + i, name:'Grito ' + (i + 1), file:${S('estereo.wav')}, icon:['💀','👻','🔪','🕷️'][i] });
        state.project.settings.background = ${JSON.stringify(path.resolve(__dirname, '../build/icon.png'))}; state.project.settings.bgDim = 60;
        window.__tsl.render();
      })()`);
      await js(`(async () => { const t = window.__tsl; await t.engine.preload(t.state.project.categories[0].items); document.querySelector('#btnEdit').click(); document.querySelector('#btnEdit').click(); })()`);
      // Canales reales que salen del sonido (AC-3 en memoria y pista larga en streaming)
      const chanCheck = (id) => `(async () => {
        const t = window.__tsl; const it = t.findItem('${id}'); const ps = await t.engine.play(it, {});
        const ctx = ps.out.ctx; const sp = ctx.createChannelSplitter(6); ps.gain.connect(sp);
        const an = [...Array(6)].map((_, i) => { const a = ctx.createAnalyser(); a.fftSize = 2048; sp.connect(a, i); return a; });
        let acc = Array(6).fill(0);
        for (let k = 0; k < 20; k++) { await new Promise(r => setTimeout(r, 100)); an.forEach((a, i) => { const d = new Float32Array(2048); a.getFloatTimeDomainData(d); acc[i] = Math.max(acc[i], Math.max(...d.map(Math.abs))); }); }
        const pos = ps.position(); t.engine.stopPlayer(ps.id, 0);
        return { stream: !!ps.stream, pos: Number(pos.toFixed(2)), peakPerChannel: acc.map(v => Number(v.toFixed(3))) };
      })()`;
      results.ac3Channels = await js(chanCheck('ac3'));
      results.largoChannels = await js(chanCheck('largo'));
      // Botón de sonido con luz
      hueLog.length = 0;
      await js(`void window.__tsl.trigger(window.__tsl.findItem('trueno'), 'toggle')`); await wait(1500);
      results.thunderHue = hueLog.map(h => h.url.split('/')[4] + ':' + (h.body.on === false ? 'off' : 'on' + (h.body.bri ?? ''))).slice(0, 8);
      // Luz en bucle (fluorescente) y parada con restauración
      hueLog.length = 0;
      await js(`void window.__tsl.trigger(window.__tsl.findItem('fluo'), 'toggle')`); await wait(1500);
      results.fluoActive = await js(`window.__tsl.lights.isRunning('fluo')`);
      await js(`void window.__tsl.trigger(window.__tsl.findItem('fluo'), 'toggle')`); await wait(500);
      results.fluo = { cmds: hueLog.length, perSecond: Number((hueLog.length / 2).toFixed(1)), last: hueLog[hueLog.length - 1]?.body, stillRunning: await js(`window.__tsl.lights.isRunning('fluo')`) };
      // Show con línea de tiempo
      hueLog.length = 0;
      const tShow = Date.now();
      await js(`void window.__tsl.trigger(window.__tsl.findItem('show'), 'toggle')`); await wait(1300);
      results.showMid = await js(`({ t: window.__tsl.sequencer.showTime('show'), players: [...window.__tsl.engine.players.values()].map(p => p.item.name) })`);
      await wait(2500);
      results.show = { firstHueMs: hueLog[0] ? hueLog[0].t - tShow : null, running: await js(`window.__tsl.sequencer.isRunning('show')`) };
      await js(`window.__tsl.engine.stopAll(0)`);
      // Secuencia con paso «a la vez»
      hueLog.length = 0; const tSeq = Date.now();
      await js(`void window.__tsl.trigger(window.__tsl.findItem('seq'), 'toggle')`); await wait(1500);
      results.seqWith = { players: await js(`[...window.__tsl.engine.players.values()].map(p => p.item.name + ' ←' + p.parent)`), hue: hueLog.map(h => ({ ms: h.t - tSeq, url: h.url.split('/')[4], bri: h.body.bri })) };
      await js(`window.__tsl.engine.stopAll(0); window.__tsl.sequencer.stopAllRuns(0)`);
      // v0.4: intensidad, efecto propio, control directo, opciones de paso, paso a paso, volumen general
      hueLog.length = 0;
      await js(`void window.__tsl.lights.start('t', { effect: 'blood', lights: ['1'], intensity: 50 })`); await wait(400);
      results.intensity50 = hueLog.map(h => h.body.bri);
      await js(`(() => { const p = window.__tsl.state.project; p.hueEffects.push({ id: 'fx1', name: 'Sirena', steps: [{ on: true, color: '#ff0000', bri: 100, wait: 0.2 }, { on: false, wait: 0.2 }], loop: true }); })()`);
      hueLog.length = 0;
      await js(`void window.__tsl.lights.start('c', { effect: 'custom:fx1', lights: ['2'] })`); await wait(1000);
      results.customRunning = await js(`window.__tsl.lights.isRunning('c')`);
      await js(`window.__tsl.lights.stop('c', true)`); await wait(300);
      results.custom = hueLog.map(h => h.body.on === false ? 'off' : 'on' + h.body.bri).slice(0, 6);
      hueLog.length = 0;
      await js(`window.__tsl.lights.set('1', { on: true, briPct: 40, color: '#00ff00' })`); await wait(300);
      results.direct = hueLog[0]?.body;
      results.stepOpts = await js(`(async () => {
        const t = window.__tsl; const c = t.state.project.categories[0];
        const sq = { ...t.findItem('seq'), id: 'sq2', name: 'Paso a paso', pressMode: 'step', steps: [
          { action: 'play', target: 'x0', vol: 30 }, { action: 'play', target: 'x1', chance: 0 }, { action: 'master', value: 40 } ] };
        c.items.push(sq);
        await t.trigger(sq, 'toggle'); await new Promise(r => setTimeout(r, 300));
        const v = [...t.engine.players.values()].find(p => p.item.id === 'x0')?.item.volume;
        await t.trigger(sq, 'toggle'); await new Promise(r => setTimeout(r, 300));
        const x1 = t.engine.isPlaying('x1');
        await t.trigger(sq, 'toggle'); await new Promise(r => setTimeout(r, 300));
        const master = t.state.project.settings.masterVolume;
        t.engine.stopAll(0); t.render();
        return { vol30: v, chance0Played: x1, master, info: t.sequencer.stepInfo(sq) };
      })()`);
      await js(`document.querySelector('#btnHuePanel').click()`); await wait(800); await shot('v04-panel.png');
      await js(`document.querySelector('#btnHuePanel').click()`);
      await wait(300); await shot('v03-principal.png');
      // Diálogos
      await js(`document.querySelector('#btnEdit').click()`); await wait(200);
      await js(`document.querySelector('.pad[data-id=show]').click()`); await wait(1500);
      await js(`document.querySelector('#tlWrap').scrollIntoView()`); await wait(300); await shot('v03-show.png');
      results.showDlgOverflow = await js(`(() => { const d = document.querySelector('#dlgItem'); const r = d.getBoundingClientRect(); return r.right > innerWidth || r.bottom > innerHeight; })()`);
      await js(`document.querySelector('#dlgItem').close(); document.querySelector('.pad[data-id=fluo]').click()`); await wait(500); await shot('v03-luz.png');
      await js(`document.querySelector('#dlgItem').close(); document.querySelector('.pad[data-id=seq]').click()`); await wait(500); await shot('v03-secuencia.png');
      await js(`document.querySelector('#dlgItem').close(); document.querySelector('.pad[data-id=trueno]').click()`); await wait(500);
      await js(`document.querySelector('#dlgItem .body').scrollTop = 99999`); await wait(200); await shot('v03-sonido-luz.png');
      await js(`document.querySelector('#dlgItem').close(); document.querySelector('#btnEdit').click(); document.querySelector('#btnLightsHub').click(); document.querySelector('[data-lh=hue]').click()`); await wait(700); await shot('v03-hue.png');
      await js(`document.querySelector('#dlgOutputs').close(); document.querySelector('#btnCard').click()`); await wait(700); await shot('v03-tarjeta.png');
      await js(`document.querySelector('#dlgOutputs').close()`);
      await js(`document.querySelector('#btnLightsHub').click(); document.querySelector('[data-lh=hue]').click()`); await wait(600); await js(`document.querySelector('[data-a=fxed]').click()`); await wait(600); await shot('v04-efectos.png');
      await js(`document.querySelector('#dlgCategory').close()`);
      await js(`document.querySelector('#btnEdit').click()`); await wait(200); await js(`document.querySelector('.pad[data-id=seq]').click()`); await wait(400);
      await js(`document.querySelector('#steps [data-a=more]').click()`); await wait(200); await js(`document.querySelector('#steps').scrollIntoView()`); await wait(200); await shot('v04-paso.png');
      await js(`document.querySelector('#dlgItem').close(); document.querySelector('.pad[data-id=fluo]').click()`); await wait(400); await shot('v04-luz.png');
      await js(`document.querySelector('#dlgItem').close(); document.querySelector('#btnEdit').click()`);
      await js(`window.__tsl.appearanceDialog()`); await wait(500); await shot('v03-aspecto.png');
      await js(`document.querySelector('#dlgOutputs').close()`);
      // v0.5: monitorizar, compilar, copia local, editor con sugerencias, manual, configuración
      results.monitor = await js(`(async () => {
        const t = window.__tsl; const p = t.state.project;
        p.outputs.push({ id: 'pv', name: 'Auriculares', deviceId: 'default', volume: 100, role: 'preview' });
        await t.engine.setOutputs(p.outputs);
        document.querySelector('#btnMonitor').click();
        await t.trigger(t.findItem('x0'), 'toggle'); await new Promise(r => setTimeout(r, 300));
        const pl = [...t.engine.players.values()].find(q => q.item.id === 'x0');
        const r = { monitor: t.state.monitor, toPreview: pl?.out.cfg.id === 'pv', lightBlocked: await t.trigger(t.findItem('rojo'), 'toggle') === undefined && !t.lights.isRunning('rojo') };
        document.querySelector('#btnMonitor').click(); t.engine.stopAll(0); return { ...r, off: !t.state.monitor };
      })()`);
      await shot('v05-principal.png');
      results.pack = await js(`(async () => {
        const t = window.__tsl; const r = await window.tsl.packProject({ name: 'Prueba', files: [{ path: ${S('estereo.wav')}, kind: 'sonidos' }, { path: ${S('estereo.wav')}, kind: 'sonidos' }, { path: '/no/existe.wav', kind: 'sonidos' }], dir: '/tmp/tsltest/pack' });
        return { map: r.map, copied: r.copied, missing: r.missing };
      })()`);
      results.localPlan = await js(`window.tsl.localCopyPlan({ name: 'Prueba', files: [${S('estereo.wav')}], mode: 'always' })`);
      results.localPlanExt = await js(`window.tsl.localCopyPlan({ name: 'Prueba', files: [${S('estereo.wav')}], mode: 'external' })`);
      await js(`(() => { const p = window.__tsl.state.project; p.hueEffects.push({ id: 'fx2', name: 'Mi tormenta', text: 'luz roja al 50 por ciento fundido de 2 segundos\\nrjo 100%\\nesperar medio segundo\\napgaa\\nbucle' }); })()`);
      await js(`document.querySelector('#btnLightsHub').click(); document.querySelector('[data-lh=hue]').click()`); await wait(500); await js(`document.querySelector('[data-a=fxed]').click()`); await wait(400);
      await js(`(() => { const s = document.querySelector('#fxSel'); s.value = 'custom:fx2'; s.onchange({ target: s }); })()`); await wait(400);
      results.fxLines = await js(`[...document.querySelectorAll('#fxLines div')].map(d => d.textContent)`);
      await shot('v05-efectos.png'); await js(`document.querySelector('#dlgCategory').close()`);
      await js(`document.querySelector('#btnConfig').click()`); await wait(500); await shot('v05-config.png'); await js(`document.querySelector('#dlgOutputs').close()`);
      await js(`document.querySelector('#btnManual').click()`); await wait(800); await shot('v05-manual.png');
      await js(`(() => { const q = document.querySelector('#manQ'); q.value = 'relámpago'; q.oninput(); })()`); await wait(300);
      results.manualSearch = await js(`({ sections: document.querySelectorAll('#manArt section').length, marks: document.querySelectorAll('#manArt mark').length })`);
      await shot('v05-manual-buscar.png'); await js(`document.querySelector('#manual [data-a=close]').click()`);
      results.mainOverflow = await js(`document.documentElement.scrollWidth > innerWidth || document.documentElement.scrollHeight > innerHeight`);
      console.log('SMOKE3', JSON.stringify(results, null, 1));
    } catch (e) { console.log('SMOKE-ERR', e.stack || e); }
    bridge.close(); app.exit(0);
  });
});
require('../src/main.js');
