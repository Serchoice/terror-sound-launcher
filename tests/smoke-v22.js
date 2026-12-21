// v0.22: efectos propios de las cabezas móviles, «Todos» no mueve las cabezas, panel en directo con DMX y
// calibración del estrobo propio. Clics de ratón reales. TSL_TEST=1.
const { app, ipcMain } = require('electron');
const fs = require('fs'); const path = require('path');
const dir = process.argv[process.argv.length - 1];
const wait = (ms) => new Promise(r => setTimeout(r, ms));
const results = {}; const capt = '/mnt/project-files/capturas';
let started = false;
app.on('browser-window-created', (_e, win) => {
  if (started) return; started = true;
  ipcMain.removeHandler('confirm'); ipcMain.handle('confirm', () => 0);
  win.setSize(1400, 900);
  win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level >= 3) console.log('CONSOLE', e.message); });
  win.webContents.once('did-finish-load', async () => {
    const js = (c) => win.webContents.executeJavaScript(c);
    const T = 'window.__tsl'; const D = `[...document.querySelectorAll('dialog[open]')].pop()`;
    const shot = async (name) => { const png = (await win.webContents.capturePage()).toPNG(); fs.writeFileSync(path.join(dir, name), png); if (process.env.CAPT) { try { fs.mkdirSync(capt, { recursive: true }); fs.writeFileSync(path.join(capt, name), png); } catch {} } };
    const pos = (sel) => js(`(() => { const e = ${sel}; if (!e) return null; e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
    const mouse = (type, x, y) => win.webContents.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1 });
    const click = async (sel) => { const r = await pos(sel); if (!r) throw new Error('No encuentro ' + sel); mouse('mouseDown', r.x + r.w / 2, r.y + r.h / 2); mouse('mouseUp', r.x + r.w / 2, r.y + r.h / 2); await wait(300); };
    const choose = (sel, v) => js(`(() => { const e = ${sel}; e.value = ${JSON.stringify(v)}; e.dispatchEvent(new Event('change', { bubbles: true })); })()`);
    const btn = (txt) => `[...${D}.querySelectorAll('button')].find(b => b.textContent.includes(${JSON.stringify(txt)}))`;
    const cur = () => js(`window.tsl.dmx.current()`);
    try {
      for (let i = 0; i < 50 && !(await js('!!window.__tsl')); i++) await wait(200);
      await js(`localStorage.removeItem('tsl.draft')`);
      await js(`(async () => { const { state } = ${T}; state.project = ${T}.normalize({ name: 'v22', categories: [{ name: 'A', items: [] }] });
        const c = state.project.categories[0].items;
        c.push({ type:'dmx', id:'mv', name:'Cabeza', left:'toggle', right:'toggle', dmx:{ effect:'mvFixed', fixtures:['u'], color:'#ff0000', intensity: 100 } });
        c.push({ type:'dmx', id:'tr', name:'Trueno', left:'toggle', right:'toggle', dmx:{ effect:'flashLong', fixtures:['all'], intensity: 100 } });
        state.project.dmx = { fixtures: [{ id: 'p', name: 'PAR', profile: 'led36par-7', addr: 1, color: '#db0000' }, { id: 'u', name: 'UKing', profile: 'uking50-11', addr: 15, color: '#ff9900' }], custom: {}, positions: [{ id: 'sc', name: 'Puerta', fixtures: { u: { pan: 0.2, tilt: 0.8, dim: 1, color: '#ffffff' } } }], base: {}, cal: {}, tracks: [] };
        state.project = ${T}.normalize(state.project); await ${T}.afterProjectChange(); ${T}.render(); })()`);
      await wait(800);

      // 1) Botón Luz DMX con la cabeza: solo sus efectos. Con el PAR: los de focos.
      await js(`void ${T}.editDmx(${T}.findItem('mv'))`); await wait(500);
      const opts = () => js(`[...${D}.querySelector('[name=dxEffect]').options].map(o => o.value)`);
      let o = await opts(); results.moverOpts = { mvDance: o.includes('mvDance'), storm: o.includes('storm'), n: o.filter(x => /^mv/.test(x)).length };
      await choose(`${D}.querySelector('[name=dxFix]')`, 'p'); await wait(200);
      o = await opts(); results.parOpts = { mvDance: o.includes('mvDance'), storm: o.includes('storm') };
      await choose(`${D}.querySelector('[name=dxFix]')`, 'u'); await wait(200);
      await choose(`${D}.querySelector('[name=dxEffect]')`, 'mvDanceGobo'); await wait(200);
      results.rows = await js(`(() => { const vis = (n) => { const e = ${D}.querySelector('[name=' + n + ']'); return !!e && e.closest('.dx').style.display !== 'none' && e.offsetParent !== null; }; return { size: vis('dxSize'), pos: vis('dxPos'), rate: vis('dxRate'), color: vis('dxColor'), shake: vis('dxShake'), desc: ${D}.querySelector('[data-v=dxDesc]').textContent }; })()`);
      await choose(`${D}.querySelector('[name=dxEffect]')`, 'mvFixed'); await wait(200);
      await choose(`${D}.querySelector('[name=dxGobo]')`, '2');
      await choose(`${D}.querySelector('[name=dxPos]')`, 'sc');
      await click(`${D}.querySelector('[name=dxStrobeOn]')`);
      await shot('v22-boton-cabeza.png');
      await click(`${D}.querySelector('button[value=ok]')`); await wait(300);
      results.saved = await js(`(({ effect, gobo, strobeOn, posId, rate }) => ({ effect, gobo, strobeOn, posId, rate }))(${T}.findItem('mv').dmx)`);
      await click(`document.querySelector('.pad[data-id="mv"]')`); await wait(500);
      results.mvState = (await cur()).u;
      await click(`document.querySelector('.pad[data-id="mv"]')`); await wait(300);
      // 2) Relámpago a «Todos»: el PAR sí, la cabeza no.
      await click(`document.querySelector('.pad[data-id="tr"]')`); await wait(120);
      let maxP = 0, maxU = 0; for (let k = 0; k < 15; k++) { const c = await cur(); maxP = Math.max(maxP, c.p?.dim || 0); maxU = Math.max(maxU, c.u?.dim || 0); await wait(40); }
      results.bolt = { maxP, maxU };

      // 3) Panel: salen los focos DMX y la cabeza con su gobo y «Mover…».
      await click(`document.querySelector('#btnHuePanel')`); await wait(500);
      results.panel = await js(`({ rows: document.querySelectorAll('#huePanel [data-dx]').length, gobo: !!document.querySelector('#huePanel [data-dx=u] [data-k=gobo]'), move: !!document.querySelector('#huePanel [data-dx=u] [data-k=move]') })`);
      await click(`document.querySelector('#huePanel [data-dx=p] [data-k=on]')`); await wait(300);
      results.panelOn = (await cur()).p?.dim;
      await shot('v22-panel.png');
      await click(`document.querySelector('#huePanel [data-dx=u] [data-k=move]')`); await wait(500);
      results.moversOpen = await js(`!!document.querySelector('.mv-stage') && document.querySelector('.mv-stage').offsetParent !== null`);
      await js(`document.querySelector('#huePanel').hidden = true`);

      // 4) Calibrar el estrobo propio desde «Poner en marcha».
      await js(`(() => { const x = document.querySelector('.mv-panel [data-a=close], .movers [data-a=close]'); x?.click(); })()`);
      await js(`void ${T}.dmx.dialog()`); await wait(700);
      await click(`[...${D}.querySelectorAll('[data-t]')].find(b => b.dataset.t === 'setup')`); await wait(300);
      await click(`[...${D}.querySelectorAll('.dxrow')][1].querySelector('[data-a=setup]')`); await wait(400);
      await click(btn('Estrobo seco')); await wait(400);
      results.strobeRun = (await cur()).u;
      await click(`${D}.querySelector('[data-no=strobe]')`);
      await click(`${D}.querySelector('[data-st=fast]')`);
      results.cal = await js(`(() => { const f = ${T}.dmx.cfg().fixtures[1]; const ch = ${T}.dmx.profile(f.profile).channels.find(c => c.role === 'shutter'); return { profile: f.profile, hz: ch.strobeHz }; })()`);
      await shot('v22-estrobo.png');
      await click(`${D}.querySelector('button[value=ok]')`); await wait(300);

      const ok = results.moverOpts.mvDance && !results.moverOpts.storm && results.moverOpts.n >= 15 && !results.parOpts.mvDance && results.parOpts.storm
        && results.rows.size && results.rows.pos && !results.rows.rate && results.rows.color && results.rows.shake && /gobo/.test(results.rows.desc)
        && results.saved.effect === 'mvFixed' && results.saved.gobo === 2 && results.saved.strobeOn === true && results.saved.posId === 'sc'
        && Math.abs(results.mvState?.pan - 0.2) < 0.01 && Math.abs(results.mvState?.tilt - 0.8) < 0.01 && results.mvState?.gobo === 2 && results.mvState?.dim === 1
        && results.bolt.maxP > 0.5 && !(results.bolt.maxU > 0)
        && results.panel.rows === 2 && results.panel.gobo && results.panel.move && results.panelOn > 0 && results.moversOpen
        && /^own:/.test(results.cal.profile) && results.cal.hz[1] === 27;
      console.log(JSON.stringify(results, null, 1));
      console.log(ok ? 'SMOKE v0.22 OK' : 'SMOKE v0.22 FALLO');
      app.exit(ok ? 0 : 1);
    } catch (e) { console.log('ERROR', e.stack || e); console.log(JSON.stringify(results, null, 1)); app.exit(1); }
  });
});
require('../src/main.js');
