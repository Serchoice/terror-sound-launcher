// Prueba de humo v0.19: botones de susto por persona (enlaces y servidor 8092), acceso por Internet con un
// Tailscale falso, editor de show (Espacio, pausa y mover la línea, sin reinicios), zoom con la rueda,
// intensidad DMX en «También en DMX» y frecuencias de la tormenta.
// Uso: TSL_TEST=1 TSL_FAKE_TS=1 TSL_SUSTO_PORT=18092 xvfb-run -a electron --no-sandbox tests/smoke-v19.js <carpeta (medio.wav, stream.wav, trueno.wav)>
const { app, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const http = require('http');
const dir = process.argv[process.argv.length - 1];
const S = (f) => JSON.stringify(path.join(dir, f));
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const PORT = Number(process.env.TSL_SUSTO_PORT) || 18092;
const req = (method, p) => new Promise((res) => { const r = http.request({ host: '127.0.0.1', port: PORT, path: p, method }, (x) => { let b = ''; x.on('data', d => b += d); x.on('end', () => res({ code: x.statusCode, body: b })); }); r.on('error', e => res({ code: 0, body: e.message })); r.end(); });
const results = {}; const capt = '/mnt/project-files/capturas';
let started = false;
app.on('browser-window-created', (_e, win) => {
  if (started) return; started = true;
  ipcMain.removeHandler('confirm'); ipcMain.handle('confirm', () => 0);
  win.setSize(1400, 900);
  win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level >= 3) console.log('CONSOLE', e.message); });
  win.webContents.once('did-finish-load', async () => {
    const js = (c) => win.webContents.executeJavaScript(c);
    const T = 'window.__tsl';
    const shot = async (name) => { const png = (await win.webContents.capturePage()).toPNG(); fs.writeFileSync(path.join(dir, name), png); if (process.env.CAPT) { try { fs.mkdirSync(capt, { recursive: true }); fs.writeFileSync(path.join(capt, name), png); } catch {} } };
    try {
      for (let i = 0; i < 50 && !(await js('!!window.__tsl')); i++) await wait(200);
      await js(`localStorage.removeItem('tsl.draft'); localStorage.removeItem('tsl.sustoWhere')`);
      await js(`(async () => { const { state } = ${T}; state.project = ${T}.normalize({ name: 'v19', categories: [{ name: 'Sustos', items: [] }] });
        const out = state.project.outputs[0].id; const c = state.project.categories[0].items;
        c.push({ type:'sound', id:'a', name:'Grito', file:${S('medio.wav')}, volume:100, output: out, left:'toggle', right:'toggle', color:'#891200' });
        c.push({ type:'sound', id:'t', name:'Truenos', file:${S('trueno.wav')}, volume:100, output: out, left:'toggle', right:'toggle', color:'#16324f' });
        c.push({ type:'sound', id:'L', name:'Pista larga', file:${S('stream.wav')}, volume:100, output: out, left:'toggle', right:'toggle', color:'#335500' });
        c.push({ type:'show', id:'sh', name:'Show', color:'#5a2a7a', left:'toggle', right:'toggle', masters:[{ id:'L', xfade:0 }], master:'L', events:[{ t: 3, action:'play', target:'a', fade: 0 }] });
        c.push({ type:'light', id:'st', name:'Tormenta', color:'#16324f', left:'toggle', right:'toggle', hue:{ effect:'storm', lights:['all'], intensity: 80, storm:{ freq:'sound', sound:'t' } } });
        state.project.dmx = { fixtures: [{ id: 'p', name: 'PAR', profile: 'led36par-7', addr: 1, color: '#db0000' }], custom: {}, positions: [], base: {}, cal: {}, tracks: [] };
        state.project = ${T}.normalize(state.project); await ${T}.afterProjectChange(); ${T}.render(); })()`);
      await wait(800);

      // 1) Enlaces por persona
      const tok = await js(`(async () => { const P = ${T}.phoneLinks; const l = await P.add('a', 'Ana'); await P.add('t', 'Luis'); await P.sync(); return l.token; })()`);
      results.tokenLen = tok.length;
      const pg = await req('GET', '/s/' + tok); results.page = { code: pg.code, hasLabel: pg.body.includes('SUSTO 1'), hasPerson: pg.body.includes('Ana') };
      results.bad = (await req('GET', '/s/AAAAAAAAAAAAAAAAAAAAAA')).code;
      results.getGo = (await req('GET', '/s/' + tok + '/go')).code;
      const go = await req('POST', '/s/' + tok + '/go'); results.go = go.body; await wait(700);
      results.playing = await js(`[...${T}.engine.players.values()].map(p => p.item.id)`);
      // Varias pulsaciones seguidas: cada una vuelve a lanzar el sonido (aunque siga sonando)
      await req('POST', '/s/' + tok + '/go'); await req('POST', '/s/' + tok + '/go'); await wait(700);
      results.repeat = await js(`[...${T}.engine.players.values()].filter(p => !p.stopping && p.item.id === 'a').length`);
      results.awake = pg.body.includes('id="aw" checked') && pg.body.includes('wakeLock');
      results.nosleep = (await req('GET', '/nosleep.mp4')).code;
      const adm = await js(`${T}.state.project.phoneLinksAdmin`);
      const sp = await req('GET', '/r/' + adm); results.share = { code: sp.code, wa: sp.body.includes('wa.me'), ana: sp.body.includes('Ana') };
      results.shareBad = (await req('GET', '/r/AAAAAAAAAAAAAAAAAAAAAA')).code;
      results.wa = await js(`${T}.phoneLinks.waUrl({ person: 'Ana', label: 'SUSTO 1', phone: '+34 600 11 22 33' }, 'https://x/s/abc')`);
      await js(`${T}.stopEverything(0)`); await wait(300);
      await js(`(async () => { ${T}.state.project.phoneLinks[0].on = false; await ${T}.phoneLinks.sync(); })()`);
      results.off = (await req('POST', '/s/' + tok + '/go')).body;
      results.estado = (await req('GET', '/s/' + tok + '/estado')).body;
      await js(`(async () => { ${T}.state.project.phoneLinks[0].on = true; await ${T}.phoneLinks.sync(); })()`);
      // Diálogo y acceso por Internet (Tailscale falso)
      await js(`void ${T}.phoneLinks.dialog()`); await wait(900);
      results.dlgRows = await js(`document.querySelectorAll('#dlgOutputs .sl-row[data-i]').length`);
      await js(`document.querySelector('#dlgOutputs [data-a=tson]')?.click()`); await wait(1500);
      results.admQr = await js(`document.querySelectorAll('#dlgOutputs .sl-qr img').length`);
      results.net = await js(`({ sel: document.querySelector('#slWhere').value, url: document.querySelector('#dlgOutputs .sl-url input').value, qr: !!document.querySelector('#dlgOutputs .sl-qr img') })`);
      await shot('v19-sustos.png');
      await js(`document.querySelector('#dlgOutputs').close()`); await wait(200);

      // 2) Editor de show con pista larga (se lee en streaming): Espacio, pausa, mover la línea
      await js(`void ${T}.editAny(${T}.findItem('sh'))`); await wait(1200);
      const S2 = `document.querySelector('#dlgItem').__show`;
      await js(`${S2}.setHead(60)`);
      await js(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }))`);
      const heads = []; for (let i = 0; i < 12; i++) { await wait(150); heads.push(await js(`${S2}.head()`)); }
      results.headsFrom60 = heads.map(h => Math.round(h * 10) / 10);
      results.minHead = Math.min(...heads);
      // Pausa con Espacio
      await js(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }))`); await wait(300);
      results.paused = await js(`${T}.sequencer.isPaused('showedit')`);
      const pAt = await js(`${S2}.head()`);
      // Mover la línea en pausa: se queda donde la pones
      await js(`${S2}.seekTo(120)`); await wait(400);
      results.headAfterMove = await js(`${S2}.head()`);
      await js(`window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space', key: ' ', bubbles: true }))`); await wait(1500);
      results.resumedAt = await js(`${T}.sequencer.showTime('showedit')?.t`);
      results.pausedAt = pAt;
      // Dos «Probar» seguidos: solo queda un show y una pista maestra
      await js(`${S2}.playFrom(10); ${S2}.playFrom(40)`); await wait(1500);
      results.racePlayers = await js(`[...${T}.engine.players.values()].filter(p => !p.stopping && p.item.id === 'L').length`);
      results.raceTime = await js(`${T}.sequencer.showTime('showedit')?.t`);
      // Zoom con la rueda
      await js(`(() => { const w = document.querySelector('#tlWrap'); const r = w.getBoundingClientRect(); w.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, clientX: r.left + 200, clientY: r.top + 30, bubbles: true, cancelable: true })); w.dispatchEvent(new WheelEvent('wheel', { deltaY: -100, clientX: r.left + 200, clientY: r.top + 30, bubbles: true, cancelable: true })); })()`); await wait(200);
      results.zoom = await js(`${S2}.zoom()`);
      await shot('v19-show-zoom.png');
      await js(`document.querySelector('#dlgItem [data-a=stopplay]').click(); document.querySelector('#dlgItem').close()`); await wait(500);

      // 3) DMX: intensidad propia y tormenta
      results.fromHue = await js(`({ same: ${T}.dmx.fromHue({ effect: 'flashShort', intensity: 80 }).intensity, own: ${T}.dmx.fromHue({ effect: 'flashShort', intensity: 80, dmxIntensity: 30 }).intensity,
        rare: ${T}.dmx.fromHue({ effect: 'storm', speed: 1, storm: { freq: 'rare' } }).speed, sound: ${T}.dmx.fromHue({ effect: 'storm', storm: { freq: 'sound' } }) })`);
      await js(`void ${T}.editAny(${T}.findItem('st'))`); await wait(700);
      results.hueDlg = await js(`(() => { const d = document.querySelector('#dlgItem'); const f = d.querySelector('form'); f.hueDmx.value = f.hueDmx.options[1].value; f.hueDmx.dispatchEvent(new Event('change'));
        f.hueDmxSame.checked = false; f.hueDmxSame.dispatchEvent(new Event('change')); f.hueDmxInt.value = 35; f.hueDmxInt.dispatchEvent(new Event('input'));
        d.querySelector('.only-storm').scrollIntoView({ block: 'start' }); return { intVisible: getComputedStyle(d.querySelector('.hue-dmxint')).display !== 'none', stormVisible: getComputedStyle(d.querySelector('.only-storm')).display !== 'none', snd: f.stormSound.value }; })()`);
      await shot('v19-tormenta-dmx.png');
      await js(`(() => { const d = document.querySelector('#dlgItem'); d.querySelector('button[value=ok]').click(); })()`); await wait(300);
      results.saved = await js(`(({ dmxIntensity, storm, dmxAlso }) => ({ dmxIntensity, storm, dmxAlso }))(${T}.findItem('st').hue)`);
      // Tormenta siguiendo los truenos: suena el sonido con relámpagos en los golpes
      await js(`void ${T}.trigger(${T}.findItem('st'), 'toggle')`); await wait(1000);
      results.storm = await js(`[...${T}.engine.players.values()].filter(p => !p.stopping).map(p => ({ id: p.item.id, parent: p.parent, ls: p.item.lightSync?.mode, dmx: p.item.lightSync?.dmxFixtures }))`);
      await js(`${T}.lights.stop('st')`); await wait(300);
      results.stormStopped = await js(`[...${T}.engine.players.values()].filter(p => !p.stopping && p.item.id === 't').length`);

      // 4) Barra superior: pestaña Luces, Editar destacado, Aspecto y Luces normales en Configuración
      results.bar = await js(`({ hub: !!document.querySelector('#btnLightsHub'), old: ['#btnHue', '#btnDmx', '#btnMovers', '#btnLook'].filter(x => document.querySelector(x)).length, edit: document.querySelector('#btnEdit').textContent, editBg: getComputedStyle(document.querySelector('#btnEdit')).backgroundImage.includes('gradient') })`);
      await js(`document.querySelector('#btnLightsHub').click()`); await wait(500);
      results.hubCards = await js(`document.querySelectorAll('#dlgOutputs [data-lh]').length`);
      await shot('v191-luces.png');
      await js(`document.querySelector('#dlgOutputs').close()`); await wait(200);
      await js(`document.querySelector('#btnConfig').click()`); await wait(700);
      results.cfg = await js(`({ look: !!document.querySelector('#dlgOutputs [data-a=look]'), normal: !!document.querySelector('#dlgOutputs [data-a=normalcfg]') })`);
      await shot('v191-configuracion.png');
      await js(`document.querySelector('#dlgOutputs').close()`); await wait(200);
      await js(`(() => { ${T}.state.project.settings.normalLights = { mode: 'custom', targets: 'dmx', effect: 'color', color: '#ffb46b', intensity: 60, lights: ['all'] }; ${T}.normalLights(); })()`); await wait(400);
      results.normalDmx = await js(`${T}.dmx.isRunning('__normal')`);
      // «Poner esta luz» configurado desde la ventana (pestaña Luz fija): debe guardarse como «custom» y encender
      await js(`(() => { ${T}.dmx.stopAll(); ${T}.state.project.settings.normalLights = { mode: 'restore' }; ${T}.normalLightsDialog(); const d = [...document.querySelectorAll('dialog')].pop(); const f = d.querySelector('form');
        d.querySelector('#nlMode').value = 'custom'; d.querySelector('#nlMode').dispatchEvent(new Event('change')); d.querySelector('#nlTargets').value = 'both';
        d.querySelector('[data-hm=fixed]').click(); f.hueFixColor.value = '#ff0000'; d.querySelector('button[value=ok]').click(); })()`); await wait(300);
      results.nlSaved = await js(`(({ mode, hueMode, effect, color }) => ({ mode, hueMode, effect, color }))(${T}.state.project.settings.normalLights)`);
      await js(`${T}.normalLights()`); await wait(400);
      results.nlOn = await js(`${T}.dmx.isRunning('__normal')`);
      // Proyecto guardado con la versión anterior (modo pisado por la pestaña): también funciona
      await js(`(() => { ${T}.dmx.stopAll(); ${T}.state.project.settings.normalLights = { mode: 'fixed', effect: 'color', color: '#00ff00', intensity: 50, lights: ['all'] }; ${T}.normalLights(); })()`); await wait(400);
      results.nlOld = await js(`${T}.dmx.isRunning('__normal')`);
      const ok = results.bar.hub && results.bar.old === 0 && /Editar/.test(results.bar.edit) && results.bar.editBg && results.hubCards === 6 && results.cfg.look && results.cfg.normal && results.normalDmx && results.nlSaved.mode === 'custom' && results.nlSaved.hueMode === 'fixed' && results.nlOn && results.nlOld
        && results.repeat >= 2 && results.awake && results.nosleep === 200 && results.share.code === 200 && results.share.wa && results.share.ana && results.shareBad === 404 && results.wa.startsWith('https://wa.me/34600112233?text=Hola%20Ana')
        && results.tokenLen >= 20 && results.page.code === 200 && results.page.hasLabel && results.bad === 404 && results.getGo === 405 && /"ok":true/.test(results.go)
        && results.playing.includes('a') && /desactivado/.test(results.off) && results.dlgRows === 2 && results.net.sel === 'net' && results.net.url.startsWith('https://mi-pc.ejemplo.ts.net/s/') && results.net.qr
        && results.minHead >= 59 && results.paused && Math.abs(results.headAfterMove - 120) < 0.01 && results.resumedAt >= 120 && results.resumedAt < 123
        && results.racePlayers === 1 && results.raceTime >= 40 && results.raceTime < 43 && results.zoom > 1
        && results.fromHue.same === 80 && results.fromHue.own === 30 && results.fromHue.rare < 0.5 && results.fromHue.sound === null
        && results.hueDlg.intVisible && results.hueDlg.stormVisible && results.saved.dmxIntensity === 35 && results.saved.storm?.freq === 'sound'
        && results.storm.some(p => p.id === 't' && p.parent === 'st' && p.ls) && results.stormStopped === 0;
      console.log(JSON.stringify(results, null, 1));
      console.log(ok ? 'SMOKE v0.19 OK' : 'SMOKE v0.19 FALLO');
      app.exit(ok ? 0 : 1);
    } catch (e) { console.log('ERROR', e.stack || e); console.log(JSON.stringify(results, null, 1)); app.exit(1); }
  });
});
require('../src/main.js');
