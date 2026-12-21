// v0.21: WhatsApp «Los dos» y aviso de copiar el enlace, UKing 50 W con su tabla buena, asistente
// «▶ Poner en marcha» y «＋ Luz nueva» (biblioteca local, enlace de Amazon y biblioteca de Internet falsa).
// Clics de ratón reales. Lanzar con TSL_TEST=1 TSL_FAKE_WA=1 TSL_OFL_DIR=<carpeta con tree.json> (ver abajo).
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
    const T = 'window.__tsl'; const D = `[...document.querySelectorAll('dialog[open]')].pop()`;
    const shot = async (name) => { const png = (await win.webContents.capturePage()).toPNG(); fs.writeFileSync(path.join(dir, name), png); if (process.env.CAPT) { try { fs.mkdirSync(capt, { recursive: true }); fs.writeFileSync(path.join(capt, name), png); } catch {} } };
    const pos = (sel) => js(`(() => { const e = ${sel}; if (!e) return null; e.scrollIntoView({ block: 'center' }); const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })()`);
    const mouse = (type, x, y) => win.webContents.sendInputEvent({ type, x: Math.round(x), y: Math.round(y), button: 'left', clickCount: 1 });
    const click = async (sel) => { const r = await pos(sel); if (!r) throw new Error('No encuentro ' + sel); mouse('mouseDown', r.x + r.w / 2, r.y + r.h / 2); mouse('mouseUp', r.x + r.w / 2, r.y + r.h / 2); await wait(300); };
    // Escribir como con el teclado: clic en el campo, borrar y escribir.
    const type = async (sel, text) => { await click(sel); await js(`(${sel}).select()`); win.webContents.insertText(text); await wait(600); };
    const btn = (txt) => `[...${D}.querySelectorAll('button')].find(b => b.textContent.includes(${JSON.stringify(txt)}))`;
    try {
      for (let i = 0; i < 50 && !(await js('!!window.__tsl')); i++) await wait(200);
      await js(`localStorage.removeItem('tsl.draft')`);
      await js(`(async () => { const { state } = ${T}; state.project = ${T}.normalize({ name: 'v21', categories: [{ name: 'A', items: [] }] });
        const out = state.project.outputs[0].id; const c = state.project.categories[0].items;
        c.push({ type:'sound', id:'a', name:'Grito', file:${S('medio.wav')}, volume:100, output: out, left:'toggle', right:'toggle' });
        state.project.dmx = { fixtures: [{ id: 'p', name: 'PAR', profile: 'led36par-7', addr: 1, color: '#db0000' }, { id: 'u', name: 'UKing', profile: 'uking50-11', addr: 15, color: '#ff9900' }], custom: {}, positions: [], base: {}, cal: {}, tracks: [] };
        state.project = ${T}.normalize(state.project); await ${T}.afterProjectChange(); ${T}.render(); })()`);
      await wait(800);

      // 1) WhatsApp: «Los dos» con móvil guardado → la app de WhatsApp (falsa) recibe el saludo y el enlace.
      await js(`(async () => { window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; const l = await ${T}.phoneLinks.add('a', 'Ana'); l.phone = '+34 600 11 22 33'; await ${T}.phoneLinks.add('a', 'Luis'); await ${T}.phoneLinks.sync(); void ${T}.phoneLinks.dialog(); })()`); await wait(900);
      await click(`document.querySelectorAll('.sl-row[data-i]')[0].querySelector('[data-a=wa12]')`); await wait(600);
      results.waLog = (global.__tslWaLog || []).map(decodeURIComponent);
      results.waStatus = await js(`document.querySelector('#status')?.textContent || ''`);
      // Sin móvil guardado → un solo mensaje con el saludo, el enlace en su línea y el aviso de copiar.
      await click(`document.querySelectorAll('.sl-row[data-i]')[1].querySelector('[data-a=wa12]')`); await wait(400);
      await click(`document.querySelectorAll('.sl-row[data-i]')[1].querySelector('[data-a=wa]')`);
      results.opened = await js(`window.__opened.map(decodeURIComponent)`);
      await shot('v21-whatsapp.png');
      await js(`document.querySelector('#dlgOutputs').close()`); await wait(200);
      // Página «Enviar desde mi móvil»: también tiene «Los dos» y el aviso.
      const info = await js(`window.tsl.sustoInfo()`); const adm = await js(`${T}.state.project.phoneLinksAdmin`);
      results.admin = await (await fetch(`http://127.0.0.1:${info.port}/r/${adm}`)).text().then(t => ({ both: t.includes("'Los dos'"), tip: t.includes('cópialo y pégalo') })).catch(e => ({ error: e.message }));

      // 2) UKing: «▶ Poner en marcha» desde la lista de aparatos.
      await js(`void ${T}.dmx.dialog()`); await wait(700);
      await click(`[...${D}.querySelectorAll('[data-t]')].find(b => b.dataset.t === 'setup')`); await wait(300);
      await click(`[...${D}.querySelectorAll('.dxrow')][1].querySelector('[data-a=setup]')`); await wait(400);
      results.wzText = await js(`${D}.querySelector('ol.wz').textContent`);
      await click(btn('Encender en blanco')); await wait(300);
      results.uOn = (await js(`window.tsl.dmx.current()`)).u;
      await click(`${D}.querySelector('[data-yes=light]')`);
      await click(btn('Mover de lado a lado')); await wait(1200);
      results.uPan = (await js(`window.tsl.dmx.current()`)).u?.pan;
      await click(`${D}.querySelector('[data-no=move]')`);
      results.moveTip = await js(`${D}.querySelector('.wztip')?.textContent || ''`);
      await shot('v21-poner-en-marcha-fallo.png');
      await click(btn('Probar la otra versión'));
      results.altProfile = await js(`${T}.dmx.cfg().fixtures[1].profile`);
      await click(`${D}.querySelector('[data-no=move]')`); await click(btn('Probar la otra versión'));
      results.backProfile = await js(`${T}.dmx.cfg().fixtures[1].profile`);
      for (const k of ['light', 'move', 'tilt', 'color', 'gobo', 'strobe']) await click(`${D}.querySelector('[data-yes=${k}]')`);
      results.done = await js(`!!${D}.querySelector('.wzdone')`);
      results.ready = await js(`${T}.dmx.cfg().fixtures[1].ready`);
      await shot('v21-poner-en-marcha.png');
      await click(`${D}.querySelector('button[value=ok]')`); await wait(300);
      results.uAfter = (await js(`window.tsl.dmx.current()`)).u?.dim;

      // 3) «＋ Luz nueva» con la biblioteca: escribir «uking 50», elegir 11 canales → asistente con dirección libre.
      await click(btn('Luz nueva')); await wait(400);
      await type(`${D}.querySelector('#libQ')`, 'uking 50');
      results.libFirst = await js(`${D}.querySelector('#libRes .li')?.textContent || ''`);
      await click(`${D}.querySelector('#libRes .li')`); await wait(400);
      await click(`[...${D}.querySelectorAll('[data-m]')].pop()`); await wait(500);
      results.newFx = await js(`${T}.dmx.cfg().fixtures.slice(-1)[0]`);
      results.wizardOpen = await js(`${D}?.id === 'dmxWizard' && ${D}.querySelector('ol.wz').textContent`);
      await click(`${D}.querySelector('button[value=ok]')`); await wait(300);
      // Enlace de Amazon pegado: encuentra las UKing.
      await click(btn('Luz nueva')); await wait(400);
      await type(`${D}.querySelector('#libQ')`, 'https://us.amazon.com/U%60King-Portable-Pattern-Spotlight-Control/dp/B07LFBKJ91');
      results.amazon = await js(`[...${D}.querySelectorAll('#libRes .li')].map(x => x.textContent).slice(0, 3)`);
      // 4) No está en la biblioteca local → busca sola en Internet (biblioteca falsa) y lo añade.
      await type(`${D}.querySelector('#libQ')`, 'acme spot');
      for (let i = 0; i < 20 && !(await js(`!!${D}.querySelector('#libWebRes .li')`)); i++) await wait(200);
      results.web = await js(`({ msg: ${D}.querySelector('#libWeb').textContent, list: [...${D}.querySelectorAll('#libWebRes .li')].map(x => x.textContent) })`);
      await shot('v21-luz-nueva.png');
      await click(`${D}.querySelector('#libWebRes .li')`); await wait(500);
      await click(`[...${D}.querySelectorAll('[data-m]')].pop()`); await wait(500);
      results.webFx = await js(`(() => { const f = ${T}.dmx.cfg().fixtures.slice(-1)[0]; return { name: f.name, profile: f.profile, addr: f.addr, ch: ${T}.dmx.profile(f.profile)?.channels.map(c => c.role) }; })()`);
      results.webWizard = await js(`${D}?.id === 'dmxWizard'`);
      await click(`${D}.querySelector('button[value=ok]')`); await wait(300);

      const opened = results.opened || [];
      const ok = /Saludo y enlace enviados/.test(results.waStatus) && results.waLog.length === 2 && /^whatsapp:\/\/send\?phone=34600112233&text=Hola Ana!.*cópialo y pégalo/.test(results.waLog[0]) && /text=http:\/\/[^ ]+\/s\/\S+$/.test(results.waLog[1])
        && opened.length === 2 && /cópialo y pégalo/.test(opened[0]) && /\/s\/[^\s]+\n\nSi no puedes pulsar/.test(opened[0]) && /cópialo y pégalo/.test(opened[1])
        && results.admin.both && results.admin.tip
        && /A015/.test(results.wzText) && /CH11/.test(results.wzText) && results.uOn?.dim === 1
        && Math.abs(results.uPan - 0.5) > 0.1 && /otra versión/.test(results.moveTip)
        && results.altProfile === 'uking50-11b' && results.backProfile === 'uking50-11' && results.done && results.ready === true && !(results.uAfter > 0)
        && /UKing/.test(results.libFirst) && results.newFx.profile === 'uking50-11' && results.newFx.addr === 26 && /A026/.test(results.wizardOpen)
        && results.amazon.some(x => /UKing|U`King/.test(x))
        && results.web.list.some(x => /Acme Luces/.test(x) && /spot x/i.test(x)) && results.webFx.ch?.join() === 'pan,tilt,dimmer' && results.webFx.addr === 37 && results.webFx.name === 'Spot X 60W' && results.webWizard;
      console.log(JSON.stringify(results, null, 1));
      console.log(ok ? 'SMOKE v0.21 OK' : 'SMOKE v0.21 FALLO');
      app.exit(ok ? 0 : 1);
    } catch (e) { console.log('ERROR', e.stack || e); console.log(JSON.stringify(results, null, 1)); app.exit(1); }
  });
});
require('../src/main.js');
