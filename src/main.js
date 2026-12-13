// Terror Sound Launcher — proceso principal
// © Sergio Moral. Todos los derechos reservados.
const { app, BrowserWindow, ipcMain, dialog, screen, session, powerSaveBlocker } = require('electron');
const path = require('path');
const fs = require('fs');
const { fitBounds } = require('./window-fit');
const { RemoteServer } = require('./remote-server');

// Mando móvil: los comandos del móvil se pasan a la interfaz.
const remote = new RemoteServer({
  onCommand: (msg) => { if (win && !win.isDestroyed()) win.webContents.send('remote-cmd', msg); },
  onClients: (n) => { if (win && !win.isDestroyed()) win.webContents.send('remote-clients', n); },
});
let sleepBlock = null;

let win;
const statePath = () => path.join(app.getPath('userData'), 'window-state.json');

function loadWindowState() {
  try { return JSON.parse(fs.readFileSync(statePath(), 'utf8')); } catch { return null; }
}
function saveWindowState() {
  if (!win || win.isDestroyed()) return;
  const b = win.getNormalBounds();
  try { fs.writeFileSync(statePath(), JSON.stringify({ ...b, maximized: win.isMaximized() })); } catch {}
}

// Recoloca la ventana dentro del área de trabajo del monitor en el que está.
function keepOnScreen() {
  if (!win || win.isDestroyed() || win.isFullScreen() || win.isMaximized()) return;
  const b = win.getBounds();
  const display = screen.getDisplayMatching(b);
  const fitted = fitBounds(b, display.workArea);
  if (fitted.x !== b.x || fitted.y !== b.y || fitted.width !== b.width || fitted.height !== b.height) {
    win.setBounds(fitted);
  }
}

function createWindow() {
  const primary = screen.getPrimaryDisplay().workArea;
  const saved = loadWindowState();
  let bounds = saved
    ? fitBounds(saved, screen.getDisplayMatching(saved).workArea)
    : fitBounds({ width: Math.round(primary.width * 0.9), height: Math.round(primary.height * 0.9),
        x: primary.x + Math.round(primary.width * 0.05), y: primary.y + Math.round(primary.height * 0.05) }, primary);

  win = new BrowserWindow({
    ...bounds,
    minWidth: 640,
    minHeight: 420,
    backgroundColor: '#0b0b0b',
    title: 'Terror Sound Launcher — Sergio Moral',
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      autoplayPolicy: 'no-user-gesture-required',
    },
  });
  win.setMenuBarVisibility(false);
  if (saved && saved.maximized) win.maximize();
  win.once('ready-to-show', () => { keepOnScreen(); win.show(); });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  win.on('moved', keepOnScreen);
  win.on('resized', keepOnScreen);
  win.on('close', saveWindowState);
  screen.on('display-metrics-changed', keepOnScreen);
  screen.on('display-removed', keepOnScreen);
  screen.on('display-added', keepOnScreen);
}

app.whenReady().then(() => {
  // Permite ver los nombres de las tarjetas de sonido y elegir salida por botón.
  session.defaultSession.setPermissionCheckHandler((_wc, permission) =>
    ['media', 'speaker-selection', 'audioCapture'].includes(permission) || permission === 'media');
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) =>
    cb(['media', 'speaker-selection', 'audioCapture'].includes(permission)));
  createWindow();
});
app.on('window-all-closed', () => app.quit());

// ---------- IPC ----------
const AUDIO_EXT = ['wav', 'mp3', 'ogg', 'flac', 'm4a', 'aac', 'aif', 'aiff', 'opus', 'webm'];

ipcMain.handle('pick-audio', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Añadir sonidos', properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Audio', extensions: AUDIO_EXT }],
  });
  return r.canceled ? [] : r.filePaths;
});

ipcMain.handle('pick-folder', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Importar carpeta como categoría', properties: ['openDirectory'] });
  if (r.canceled) return null;
  const dir = r.filePaths[0];
  const files = fs.readdirSync(dir)
    .filter(f => AUDIO_EXT.includes(path.extname(f).slice(1).toLowerCase()))
    .sort((a, b) => a.localeCompare(b, 'es', { numeric: true }))
    .map(f => path.join(dir, f));
  return { name: path.basename(dir), files };
});

ipcMain.handle('read-file', async (_e, p) => {
  const buf = await fs.promises.readFile(p);
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
});

ipcMain.handle('file-exists', (_e, p) => fs.existsSync(p));

ipcMain.handle('save-project', async (_e, { filePath, data, saveAs }) => {
  let target = filePath;
  if (!target || saveAs) {
    const r = await dialog.showSaveDialog(win, {
      title: 'Guardar proyecto', defaultPath: target || 'Mi espectáculo.tsl',
      filters: [{ name: 'Proyecto Terror Sound Launcher', extensions: ['tsl'] }],
    });
    if (r.canceled) return null;
    target = r.filePath;
  }
  // Copia de seguridad del guardado anterior (como «-prev» de Sound Show).
  if (fs.existsSync(target)) {
    const prev = target.replace(/\.tsl$/i, '') + '-prev.tsl';
    try { fs.copyFileSync(target, prev); } catch {}
  }
  const dir = path.dirname(target);
  const out = JSON.parse(JSON.stringify(data));
  for (const cat of out.categories || []) for (const it of cat.items || []) {
    if (it.file && path.isAbsolute(it.file)) {
      // Rutas relativas si el sonido está dentro de la carpeta del proyecto
      // (proyecto portátil: se puede copiar la carpeta entera a otro PC o USB).
      const rel = path.relative(dir, it.file);
      if (!rel.startsWith('..') && !path.isAbsolute(rel)) it.file = rel.split(path.sep).join('/');
    }
  }
  fs.writeFileSync(target, JSON.stringify(out, null, 2), 'utf8');
  return target;
});

ipcMain.handle('open-project', async (_e, givenPath) => {
  let target = givenPath;
  if (!target) {
    const r = await dialog.showOpenDialog(win, {
      title: 'Abrir proyecto', properties: ['openFile'],
      filters: [{ name: 'Proyecto Terror Sound Launcher', extensions: ['tsl'] }],
    });
    if (r.canceled) return null;
    target = r.filePaths[0];
  }
  const data = JSON.parse(fs.readFileSync(target, 'utf8'));
  const dir = path.dirname(target);
  for (const cat of data.categories || []) for (const it of cat.items || []) {
    if (it.file && !path.isAbsolute(it.file)) it.file = path.resolve(dir, it.file);
  }
  return { filePath: target, data };
});

ipcMain.handle('confirm', async (_e, { message, detail, buttons }) => {
  const r = await dialog.showMessageBox(win, { type: 'question', message, detail, buttons: buttons || ['Sí', 'No'], defaultId: 0, cancelId: 1 });
  return r.response;
});

ipcMain.handle('app-info', () => ({ version: app.getVersion() }));

// ---------- Mando móvil ----------
ipcMain.handle('remote-start', async (_e, opts) => {
  try { return await remote.start(opts); }
  catch (e) {
    const msg = e.code === 'EADDRINUSE' ? `El puerto ${opts.port} está ocupado por otro programa. Elige otro.` : e.message;
    return { error: msg };
  }
});
ipcMain.handle('remote-stop', async () => { await remote.stop(); return { running: false }; });
ipcMain.handle('remote-info', async () => (remote.running ? remote.info() : { running: false }));
ipcMain.on('remote-state', (_e, st) => remote.setState(st));
ipcMain.on('remote-status', (_e, st) => remote.setStatus(st));

// Evita que el PC apague la pantalla o se suspenda durante el espectáculo.
ipcMain.handle('keep-awake', (_e, on) => {
  if (on && sleepBlock === null) sleepBlock = powerSaveBlocker.start('prevent-display-sleep');
  if (!on && sleepBlock !== null) { powerSaveBlocker.stop(sleepBlock); sleepBlock = null; }
  return sleepBlock !== null;
});
app.on('before-quit', () => { remote.stop(); });
