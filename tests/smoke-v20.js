// v0.20: WhatsApp en dos mensajes, fundido DMX en «Toggle con fundido», barra FIN del show y Modo Show
// con la duración del show entero. Clics de ratón reales donde los da Sergio.
const { app, ipcMain } = require('electron');
const fs = require('fs'); const path = require('path');
const dir = process.argv[process.argv.length - 1];
const S = (f) => JSON.stringify(path.join(dir, f));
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
    const T = 'window.__tsl';
    const shot = async (name) => { const png = (await win.webContents.capturePage()).toPNG(); fs.writeFileSync(path.join(dir, name), png); if (process.env.CAPT) { try { fs.mkdirSync(capt, { recursive: true }); fs.writeFileSync(path.join(capt, name), png); } catch {} } };
    const pos = (sel) => js(`(() => { const e = ${sel}; if (!e) return null; e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
    const mouse = (type, x, y) => win.webContents.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1 });
    const click = async (sel) => { const r = await pos(sel); if (!r) throw new Error('No encuentro ' + sel); mouse('mouseDown', r.x + r.w / 2, r.y + r.h / 2); mouse('mouseUp', r.x + r.w / 2, r.y + r.h / 2); await wait(250); };
    try {
      for (let i = 0; i < 50 && !(await js('!!window.__tsl')); i++) await wait(200);
      await js(`localStorage.removeItem('tsl.draft')`);
      await js(`(async () => { const { state } = ${T}; state.project = ${T}.normalize({ name: 'v20', categories: [{ name: 'A', items: [] }] });
        state.project.settings.defaultFade = 2;
        const out = state.project.outputs[0].id; const c = state.project.categories[0].items;
        c.push({ type:'sound', id:'a', name:'Grito', file:${S('medio.wav')}, volume:100, output: out, left:'toggle', right:'toggle' });
        c.push({ type:'sound', id:'L', name:'Ambiente largo', file:${S('largo50.mp3')}, volume:100, output: out, left:'toggle', right:'toggle', loop: true });
        c.push({ type:'show', id:'sh', name:'Show', left:'toggle', right:'toggle', masters:[{ id:'a', xfade: 0 }], master:'a', events:[{ t: 2, action:'play', target:'L', fade: 0 }] });
        c.push({ type:'dmx', id:'dx', name:'Rojo', left:'toggleFade', right:'toggle', fadeIn: 2, fadeOut: 2, dmx:{ effect:'color', color:'#ff0000', intensity: 100, fixtures:['all'] } });
        state.project.dmx = { fixtures: [{ id: 'p', name: 'PAR', profile: 'led36par-7', addr: 1, color: '#db0000' }], custom: {}, positions: [], base: {}, cal: {}, tracks: [] };
        state.project = ${T}.normalize(state.project); await ${T}.afterProjectChange(); ${T}.render(); })()`);
      await wait(800);

      // 1) WhatsApp: «1 · Saludo» y «2 · Enlace» (se apuntan las direcciones que abriría)
      await js(`(async () => { window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; await ${T}.phoneLinks.add('a', 'Ana'); await ${T}.phoneLinks.sync(); void ${T}.phoneLinks.dialog(); })()`); await wait(900);
      await click(`document.querySelector('.sl-row[data-i] [data-a=wa]')`);
      await click(`document.querySelector('.sl-row[data-i] [data-a=wa2]')`);
      results.opened = await js(`window.__opened.map(decodeURIComponent)`);
      await js(`document.querySelector('#dlgOutputs').close()`); await wait(200);

      // 2) DMX «Toggle con fundido»: clic real en el botón; a mitad del fundido la luz está a medias
      await click(`document.querySelector('.pad[data-id="dx"]')`); await wait(700);
      results.dmxMid = (await js(`window.tsl.dmx.current()`)).p; await wait(2000);
      results.dmxFull = (await js(`window.tsl.dmx.current()`)).p;
      await click(`document.querySelector('.pad[data-id="dx"]')`); await wait(800);
      results.dmxOutMid = (await js(`window.tsl.dmx.current()`)).p; await wait(2000);
      results.dmxOff = (await js(`window.tsl.dmx.current()`)).p;
      results.dmxRunning = await js(`${T}.dmx.isRunning('dx')`);

      // 3) Editor del show: dura lo que el audio más largo (50 min, aunque esté en bucle)
      await js(`void ${T}.editAny(${T}.findItem('sh'))`);
      for (let i = 0; i < 30 && !/50:/.test(await js(`document.querySelector('#tlTime')?.textContent || ''`)); i++) await wait(200);
      results.tlTime = await js(`document.querySelector('#tlTime').textContent`);
      // Arrastrar la barra FIN con el ratón desde el final hasta la mitad
      const cv = await pos(`document.querySelector('#tl')`);
      await js(`document.querySelector('#tlWrap').scrollLeft = 0`);
      const cv2 = await pos(`document.querySelector('#tl')`);
      const xEnd = cv2.x + cv2.w - 1, y = cv2.y + 60;
      mouse('mouseMove', xEnd, y); mouse('mouseDown', xEnd, y);
      for (let k = 1; k <= 10; k++) { mouse('mouseMove', xEnd - (cv2.w / 2) * k / 10, y); await wait(30); }
      mouse('mouseUp', xEnd - cv2.w / 2, y); await wait(300);
      results.maxDurField = await js(`document.querySelector('#dlgItem form').maxDur.value`);
      await js(`(() => { const s = document.querySelector('#dlgItem form').endMode; s.value = 'loopFade'; s.dispatchEvent(new Event('change')); const n = document.querySelector('#dlgItem form').endSec; n.value = 4; n.dispatchEvent(new Event('change')); })()`);
      await shot('v20-show-fin.png');
      await click(`document.querySelector('#dlgItem button[value=ok]')`); await wait(400);
      results.saved = await js(`(({ maxDur, repeat, loopFade, endFade }) => ({ maxDur, repeat, loopFade, endFade }))(${T}.findItem('sh'))`);

      // 4) Modo Show: la barra mide el show entero (la duración del corte FIN)
      await js(`(() => { const sh = ${T}.findItem('sh'); sh.maxDur = 0; sh.repeat = 0; })()`);
      await js(`${T}.showMode(true)`); await wait(300);
      await click(`document.querySelector('.pad[data-id="sh"]')`).catch(async () => { await js(`void ${T}.trigger(${T}.findItem('sh'), 'toggle')`); });
      await js(`void ${T}.trigger(${T}.findItem('sh'), ${T}.sequencer.isRunning('sh') ? 'none' : 'toggle')`).catch(() => {});
      await wait(2500);
      results.smText = await js(`document.querySelector('#smShow')?.textContent || ''`);
      results.showDur = await js(`${T}.sequencer.showTime('sh')?.duration`);
      results.longPlaying = await js(`[...${T}.engine.players.values()].some(p => p.item.id === 'L' && !p.stopping)`);
      await shot('v20-modo-show.png');
      await js(`${T}.showMode(false); ${T}.stopEverything(0)`);

      const greet = results.opened[0] || '', link = results.opened[1] || '';
      const ok = /Este es un enlace para poder usar tu botón de trigger/.test(greet) && !/\/s\//.test(greet) && /text=http:\/\/[^ ]+\/s\/[A-Za-z0-9_-]+$/.test(link)
        && results.dmxMid?.rgb?.[0] > 20 && results.dmxMid.rgb[0] < 235 && results.dmxFull?.rgb?.[0] > 250
        && results.dmxOutMid?.rgb?.[0] > 10 && results.dmxOutMid.rgb[0] < 240 && (results.dmxOff?.rgb?.[0] || 0) < 5 && !results.dmxRunning
        && /\/ 50:0/.test(results.tlTime) && /^2[0-9]:/.test(results.maxDurField)
        && results.saved.repeat === -1 && results.saved.loopFade === 4 && results.saved.endFade === 0 && results.saved.maxDur > 1200 && results.saved.maxDur < 1800
        && results.showDur > 2990 && /-49:5\d/.test(results.smText) && results.longPlaying;
      console.log(JSON.stringify(results, null, 1));
      console.log(ok ? 'SMOKE v0.20 OK' : 'SMOKE v0.20 FALLO');
      app.exit(ok ? 0 : 1);
    } catch (e) { console.log('ERROR', e.stack || e); console.log(JSON.stringify(results, null, 1)); app.exit(1); }
  });
});
require('../src/main.js');
