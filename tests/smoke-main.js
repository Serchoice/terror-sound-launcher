// Prueba de humo con Electron real: abre la app, añade un WAV 5.1, lo decodifica,
// lo lanza y hace una captura. Uso: electron tests/smoke-main.js <wav51> <wavStereo> <salida.png>
const { app, BrowserWindow } = require('electron');
const fs = require('fs');
const [wav51, wav2, shot] = process.argv.slice(-3);
app.on('browser-window-created', (_e, win) => {
  win.webContents.on('console-message', (e) => { if (e.level === 'error' || e.level === 3) console.log('CONSOLE', e.message); });
  win.webContents.on('did-finish-load', async () => {
    try {
      await new Promise(r => setTimeout(r, 1500));
      const res = await win.webContents.executeJavaScript(`(async () => {
        const { engine, state, trigger } = window.__tsl;
        const out = [...engine.outputs.values()][0];
        const c = state.project.categories[0];
        c.items.push({ id:'a', name:'Susto 5.1', file:${JSON.stringify(wav51)}, color:'#891200', volume:100, output:out.cfg.id, route:[], left:'toggle', right:'toggleFade', key:'1', fadeIn:0, fadeOut:2 });
        c.items.push({ id:'b', name:'Ambiente estéreo trasero', file:${JSON.stringify(wav2)}, color:'#3a2410', volume:80, output:out.cfg.id, route:[4,5], loop:true, left:'toggle', right:'toggleFade', key:'2', fadeIn:0, fadeOut:2 });
        for (let i=0;i<14;i++) c.items.push({ id:'x'+i, name:'Grito '+(i+1), file:${JSON.stringify(wav2)}, color:'#bf190d', volume:100, output:out.cfg.id, route:[], left:'toggle', right:'toggleFade', key:'', fadeIn:0, fadeOut:2 });
        const i51 = await engine.probe(${JSON.stringify(wav51)}, out.cfg.id);
        const i2 = await engine.probe(${JSON.stringify(wav2)}, out.cfg.id);
        await trigger(c.items[0], 'toggle');
        await trigger(c.items[1], 'toggle');
        document.querySelector('#grid').innerHTML=''; 
        return { outChannels: out.channels, ctxState: out.ctx.state, maxCh: out.ctx.destination.maxChannelCount, file51: i51, file2: i2, players: engine.players.size, overflowX: document.documentElement.scrollWidth > innerWidth, overflowY: document.documentElement.scrollHeight > innerHeight };
      })()`);
      // fuerza un render con los botones nuevos
      await win.webContents.executeJavaScript(`document.querySelector('.tab').click()`);
      await new Promise(r => setTimeout(r, 600));
      const img = await win.webContents.capturePage();
      fs.writeFileSync(shot, img.toPNG());
      console.log('SMOKE', JSON.stringify({ ...res, bounds: win.getBounds() }));
      await win.webContents.executeJavaScript(`document.querySelector('#btnEdit').click(); setTimeout(()=>document.querySelector('.pad[data-id=b]').click(),200)`);
      await new Promise(r => setTimeout(r, 900));
      fs.writeFileSync(shot.replace('.png', '-item.png'), (await win.webContents.capturePage()).toPNG());
      await win.webContents.executeJavaScript(`document.querySelector('#dlgItem').close(); document.querySelector('#btnOutputs').click()`);
      await new Promise(r => setTimeout(r, 900));
      fs.writeFileSync(shot.replace('.png', '-outputs.png'), (await win.webContents.capturePage()).toPNG());
    } catch (e) { console.log('SMOKE-ERR', e.stack || e); }
    app.exit(0);
  });
});
require('../src/main.js');
