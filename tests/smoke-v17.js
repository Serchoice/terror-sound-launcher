// Prueba de humo v0.17: DMX directo (por Art-Net a 127.0.0.1 para poder leer lo que sale), botones DMX,
// mantener pulsado, salas con aparatos DMX, secuencias, relámpagos en los golpes por DMX, importar de QLC+
// y las ventanas de DMX. Uso: TSL_TEST=1 xvfb-run -a electron --no-sandbox tests/smoke-v17.js <carpeta-con-muestras>
const { app, ipcMain } = require('electron');
const fs = require('fs');
const path = require('path');
const dgram = require('dgram');
const dir = process.argv[process.argv.length - 1];
const S = (f) => JSON.stringify(path.join(dir, f));
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const results = {};
const capt = '/mnt/project-files/capturas';
let last = null; const log = [];
const udp = dgram.createSocket('udp4');
udp.on('message', (m) => { if (m.toString('latin1', 0, 7) !== 'Art-Net') return; last = m.subarray(18); log.push({ t: Date.now(), ch1: last[0], ch8: last[7], smoke: last[19] }); if (log.length > 5000) log.shift(); });
udp.bind(6454, '127.0.0.1');
const QXF = `<?xml version="1.0" encoding="UTF-8"?><FixtureDefinition xmlns="http://www.qlcplus.org/FixtureDefinition"><Manufacturer>Prueba</Manufacturer><Model>Spot 60</Model><Type>Moving Head</Type>
<Channel Name="Pan" Preset="PositionPan"/><Channel Name="Pan fine" Preset="PositionPanFine"/><Channel Name="Tilt" Preset="PositionTilt"/><Channel Name="Tilt fine" Preset="PositionTiltFine"/>
<Channel Name="Shutter"><Group Byte="0">Shutter</Group><Capability Min="0" Max="7" Preset="ShutterClose">Closed</Capability><Capability Min="8" Max="15" Preset="ShutterOpen">Open</Capability><Capability Min="16" Max="255" Preset="StrobeSlowToFast">Strobe</Capability></Channel>
<Channel Name="Dimmer" Preset="IntensityMasterDimmer"/><Channel Name="Color"><Group Byte="0">Colour</Group><Capability Min="0" Max="9">White</Capability></Channel>
<Mode Name="9 canales"><Channel Number="0">Pan</Channel><Channel Number="1">Pan fine</Channel><Channel Number="2">Tilt</Channel><Channel Number="3">Tilt fine</Channel><Channel Number="4">Shutter</Channel><Channel Number="5">Dimmer</Channel><Channel Number="6">Color</Channel></Mode></FixtureDefinition>`;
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
      await js(`localStorage.removeItem('tsl.draft')`);
      await js(`window.tsl.dmx.setCfg({ driver: 'artnet', artnetIp: '127.0.0.1' })`);
      results.connect = await js(`window.tsl.dmx.connect().then(s => s.connected)`);
      await js(`(async () => { const { state } = ${T}; state.project = ${T}.normalize({ name: 'DMX', categories: [{ name: 'Focos', items: [] }] });
        const out = state.project.outputs[0].id;
        state.project.dmx = { fixtures: [{ id: 'a', name: 'Foco izquierda', profile: 'led36par-7', addr: 1, color: '#db0000' }, { id: 'b', name: 'Foco derecha', profile: 'led36par-7', addr: 8, color: '#3a86ff' }, { id: 'h', name: 'Humo', profile: 'smoke1', addr: 20, color: '#888888' }, { id: 'm', name: 'Cabeza', profile: 'moving-16', addr: 30, color: '#ff9900' }], custom: {}, positions: [{ id: 'p1', name: 'Puerta', fixtures: { m: { pan: 0.2, tilt: 0.7 } } }], base: {} };
        state.project.rooms = [{ id: 'r1', name: 'Quirófano', color: '#3a86ff', output: out, route: [], lights: [], dmx: ['a'], volume: 100 }];
        const c = state.project.categories[0].items;
        c.push({ type:'dmx', id:'rojo', name:'Rojo', color:'#db0000', left:'toggle', right:'toggle', dmx: { effect:'color', fixtures:['all'], color:'#ff0000', intensity:100 } });
        c.push({ type:'dmx', id:'est', name:'Estrobo', color:'#ffffff', left:'toggle', right:'toggle', dmx: { effect:'strobe', fixtures:['a','b'], color:'#ffffff', rate: 10, hold: true } });
        c.push({ type:'dmx', id:'humo', name:'Humo 2 s', color:'#888', left:'toggle', right:'toggle', dmx: { effect:'smoke', fixtures:['h'], smoke: 80, duration: 2 } });
        c.push({ type:'dmx', id:'pos', name:'A la puerta', color:'#ff9900', left:'toggle', right:'toggle', dmx: { effect:'position', fixtures:['m'], posId: 'p1', light: true, color:'#00ff00', intensity: 100 } });
        c.push({ type:'dmx', id:'sala', name:'Azul quirófano', color:'#3a86ff', left:'toggle', right:'toggle', room: 'r1', dmx: { effect:'color', fixtures:['room:@'], color:'#0000ff' } });
        c.push({ type:'sound', id:'tr', name:'Trueno', file:${S('trueno.wav')}, volume:100, output: out, left:'toggle', right:'toggle', color:'#5c0d07', lightSync: { mode: 'marks', effect: 'flashShort', lights: ['none'], dmxFixtures: ['a','b'], sens: 50, gap: 0.35, lead: 150, times: [2, 5, 8] } });
        c.push({ type:'sequence', id:'sq', name:'Relámpago', color:'#555', left:'toggle', right:'toggle', steps: [{ action: 'dmx', effect: 'flashLong', fixtures: ['all'], wait: 0 }] });
        state.project = ${T}.normalize(state.project); await ${T}.afterProjectChange(); })()`);
      await wait(400);
      // 1) Color fijo rojo en los dos LED36PAR
      await js(`void ${T}.trigger(${T}.findItem('rojo'), 'toggle')`); await wait(300);
      results.red = [...last.slice(0, 14)];
      await js(`void ${T}.trigger(${T}.findItem('rojo'), 'toggle')`); await wait(300);
      results.redOff = [last[0], last[7]];
      // 2) Estrobo mientras se mantiene pulsado
      log.length = 0; await js(`${T}.holdStart(${T}.findItem('est'))`); await wait(1000);
      const on = log.filter(l => l.ch1 > 200).length, off = log.filter(l => l.ch1 === 0).length;
      results.strobe = { on, off };
      await js(`${T}.holdEnd(${T}.findItem('est'))`); await wait(300);
      results.strobeEnd = last[0];
      // 3) Humo 2 s al 80 %
      await js(`void ${T}.trigger(${T}.findItem('humo'), 'toggle')`); await wait(500);
      results.smokeOn = last[19]; await wait(2000); results.smokeOff = last[19];
      // 4) Posición guardada de la cabeza móvil con luz verde
      await js(`void ${T}.trigger(${T}.findItem('pos'), 'toggle')`); await wait(300);
      results.pos = [...last.slice(29, 39)];
      await js(`void ${T}.trigger(${T}.findItem('pos'), 'toggle')`);
      // 5) Sala: solo el foco de la sala
      await js(`void ${T}.trigger(${T}.findItem('sala'), 'toggle')`); await wait(300);
      results.room = { a: [...last.slice(0, 4)], b: [...last.slice(7, 11)] };
      await js(`${T}.stopRoom('r1', 0)`); await wait(300);
      results.roomStopped = last[0];
      // 6) Relámpagos DMX en los golpes del trueno (sin adelanto porque no hay Hue)
      log.length = 0; const t0 = Date.now();
      await js(`void ${T}.trigger(${T}.findItem('tr'), 'toggle')`); await wait(9300);
      const fl = log.filter(l => l.ch1 > 200).map(l => (l.t - t0) / 1000); const g = []; for (const t of fl) if (!g.length || t - g.at(-1) > 1) g.push(t);
      results.flashAt = g.map(t => Math.round(t * 10) / 10);
      await js(`${T}.stopEverything(0)`); await wait(300);
      // 7) Secuencia con relámpago largo
      log.length = 0; await js(`void ${T}.trigger(${T}.findItem('sq'), 'toggle')`); await wait(1500);
      results.seqFlash = log.some(l => l.ch1 > 150);
      // 8) Importar de QLC+
      results.qxf = await js(`(() => { const d = ${T}.parseQxf(${JSON.stringify(QXF)}); return { model: d.model, modes: d.modes.length, roles: d.modes[0].channels.map(c => c.role + (c.open != null ? '@' + c.open : '')) }; })()`);
      // 9) Ventanas
      await js(`${T}.dmx.dialog()`); await wait(800); await shot('v17-dmx-directo.png');
      await js(`document.querySelector('.dmxdlg [data-t=setup]').click()`); await wait(500); await shot('v17-dmx-configurar.png');
      results.setupRows = await js(`document.querySelectorAll('.dmxdlg .dxrow').length`);
      await js(`document.querySelector('.dmxdlg button[value=ok]').click()`); await wait(300);
      await js(`${T}.editAny(${T}.findItem('pos'))`); await wait(600); await shot('v17-boton-dmx.png');
      await js(`document.querySelector('#dlgItem button[value=cancel]').click()`); await wait(300);
      await js(`${T}.editSequence(${T}.findItem('sq'))`); await wait(600); await shot('v17-secuencia-dmx.png');
      await js(`document.querySelector('#dlgItem button[value=cancel]')?.click()`);
    } catch (e) { results.error = String(e.stack || e); }
    console.log('RESULTS ' + JSON.stringify(results));
    app.exit(0);
  });
});
require('../src/main.js');
