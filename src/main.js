// Terror Sound Launcher — proceso principal
// © Sergio Moral. Todos los derechos reservados.
const { app, BrowserWindow, ipcMain, dialog, screen, session, powerSaveBlocker, protocol, net, shell, desktopCapturer, globalShortcut } = require('electron');
const { pathToFileURL } = require('url');
const path = require('path');
const fs = require('fs');
const { fitBounds } = require('./window-fit');
const { RemoteServer, lanAddresses } = require('./remote-server');
const { SustoServer, newToken } = require('./susto-server');
const QRCode = require('qrcode');
const { StreamDeckServer } = require('./streamdeck-server');
const { MediaConverter, needsConversion } = require('./media');
const { HueBridge, effectList } = require('./hue');
const winAudio = require('./win-audio');

// Protocolo propio para reproducir archivos largos sin cargarlos enteros en memoria
// (pistas de 20 minutos de un home cinema, por ejemplo).
protocol.registerSchemesAsPrivileged([{ scheme: 'tslmedia', privileges: { stream: true, supportFetchAPI: true, standard: true, secure: true, bypassCSP: true, corsEnabled: true } }]);

// Mando móvil: los comandos del móvil se pasan a la interfaz.
const remote = new RemoteServer({
  onCommand: (msg) => { if (win && !win.isDestroyed()) win.webContents.send('remote-cmd', msg); },
  onClients: (n) => { if (win && !win.isDestroyed()) win.webContents.send('remote-clients', n); },
  version: app.getVersion(),
});
let sleepBlock = null;

let win;
let closeOk = false, closeAsked = false, closeAskT = null;
ipcMain.on('close-answer', (_e, ok) => { closeAsked = false; clearTimeout(closeAskT); if (ok && win && !win.isDestroyed()) { closeOk = true; win.close(); } });
// Proyecto pasado al abrir (doble clic en un .tsl en el Explorador).
const tslArg = (argv) => argv.slice(1).find(a => /\.tsl$/i.test(a) && fs.existsSync(a)) || null;
let pendingOpen = tslArg(process.argv);
// Una sola copia del programa: si ya está abierto, el doble clic en un .tsl lo abre en esa ventana.
if (!process.env.TSL_TEST && !app.requestSingleInstanceLock()) app.quit();
// Órdenes por línea de comandos (Stream Deck › Sistema › Abrir): --boton=<id> [--derecho], --parar, --fundir, --go.
const cmdArg = (argv) => {
  const a = argv.slice(1); const b = a.find(x => /^--boton=/.test(x));
  if (b) return { cmd: 'trigger', id: b.slice(8).replace(/^"|"$/g, ''), button: a.includes('--derecho') ? 'right' : 'left', from: 'Stream Deck' };
  if (a.includes('--parar')) return { cmd: 'stopAll' };
  if (a.includes('--fundir')) return { cmd: 'fadeAll' };
  if (a.includes('--go')) return { cmd: 'go' };
  return null;
};
app.on('second-instance', (_e, argv) => {
  if (!win || win.isDestroyed()) return;
  const c = cmdArg(argv); if (c) { win.webContents.send('remote-cmd', c); return; } // sin traer la ventana al frente
  if (win.isMinimized()) win.restore();
  win.show(); win.focus();
  const f = tslArg(argv); if (f) win.webContents.send('open-file', f);
});
ipcMain.handle('pending-open', () => { const f = pendingOpen; pendingOpen = null; return f; });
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
      backgroundThrottling: false, // el mando móvil y las secuencias siguen al día con la ventana minimizada
    },
  });
  win.setMenuBarVisibility(false);
  if (saved && saved.maximized) win.maximize();
  win.once('ready-to-show', () => { keepOnScreen(); win.show(); });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  // Ventanas nuevas: solo la hoja en blanco para imprimir las tarjetas QR (sin acceso al programa).
  win.webContents.setWindowOpenHandler(({ url }) => (url === 'about:blank' || url === ''
    ? { action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, title: 'Tarjetas QR', webPreferences: { preload: undefined, contextIsolation: true, nodeIntegration: false, sandbox: true } } }
    : (/^https?:/.test(url) && shell.openExternal(url), { action: 'deny' })));

  win.on('moved', keepOnScreen);
  win.on('resized', keepOnScreen);
  // Al cerrar: si hay cambios sin guardar, la ventana pregunta antes (guardar, cancelar o salir sin guardar).
  win.on('close', (e) => {
    saveWindowState();
    if (closeOk || process.env.TSL_TEST || win.webContents.isCrashed()) return;
    e.preventDefault();
    // Si la ventana no contesta (colgada), se deja cerrar al segundo intento.
    if (closeAsked) { closeOk = true; setImmediate(() => win.close()); return; }
    closeAsked = true; clearTimeout(closeAskT); closeAskT = setTimeout(() => { closeAsked = false; }, 15000);
    win.webContents.send('ask-close');
  });
  screen.on('display-metrics-changed', keepOnScreen);
  screen.on('display-removed', keepOnScreen);
  screen.on('display-added', keepOnScreen);
}

app.whenReady().then(() => {
  // Permite ver los nombres de las tarjetas de sonido y elegir salida por botón.
  session.defaultSession.setPermissionCheckHandler((_wc, permission) =>
    ['media', 'speaker-selection', 'audioCapture', 'midi', 'midiSysex'].includes(permission));
  session.defaultSession.setPermissionRequestHandler((_wc, permission, cb) =>
    cb(['media', 'speaker-selection', 'audioCapture', 'midi', 'midiSysex', 'display-capture'].includes(permission)));
  // «Grabar todo lo que suena en el PC»: captura interna de Windows (loopback). No depende del volumen de Windows.
  session.defaultSession.setDisplayMediaRequestHandler((_req, cb) => {
    desktopCapturer.getSources({ types: ['screen'] }).then((src) => cb(src[0] ? { video: src[0], audio: 'loopback' } : {})).catch(() => cb({}));
  });
  protocol.handle('tslmedia', (req) => {
    const u = new URL(req.url);
    const file = u.searchParams.get('p') || '';
    let st; try { st = fs.statSync(file); } catch { return new Response('no encontrado', { status: 404 }); }
    const ext = path.extname(file).slice(1).toLowerCase();
    const type = { flac: 'audio/flac', wav: 'audio/wav', mp3: 'audio/mpeg', ogg: 'audio/ogg', m4a: 'audio/mp4', opus: 'audio/ogg', webm: 'audio/webm', mp4: 'video/mp4', m4v: 'video/mp4', mov: 'video/quicktime', ogv: 'video/ogg', mkv: 'video/x-matroska' }[ext] || 'application/octet-stream';
    const headers = { 'Content-Type': type, 'Accept-Ranges': 'bytes', 'Access-Control-Allow-Origin': '*' };
    const m = /bytes=(\d*)-(\d*)/.exec(req.headers.get('range') || '');
    const { Readable } = require('stream');
    if (m) {
      const start = m[1] ? Number(m[1]) : 0; const end = m[2] ? Math.min(Number(m[2]), st.size - 1) : st.size - 1;
      return new Response(Readable.toWeb(fs.createReadStream(file, { start, end })), { status: 206, headers: { ...headers, 'Content-Range': `bytes ${start}-${end}/${st.size}`, 'Content-Length': String(end - start + 1) } });
    }
    return new Response(Readable.toWeb(fs.createReadStream(file)), { status: 200, headers: { ...headers, 'Content-Length': String(st.size) } });
  });
  converter = new MediaConverter(path.join(app.getPath('userData'), 'conversiones'));
  loadHue();
  createWindow();
});
app.on('window-all-closed', () => app.quit());

// ---------- IPC ----------
const AUDIO_EXT = ['wav', 'mp3', 'ogg', 'flac', 'm4a', 'aac', 'aif', 'aiff', 'opus', 'webm', 'ac3', 'eac3', 'vob', 'dts', 'mkv', 'mka', 'mp4', 'mpg', 'mpeg', 'm2ts', 'ts', 'wma'];
const IMG_EXT = ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp'];

// Cada ventana de «abrir» recuerda la última carpeta usada para su tipo (sonidos, imágenes, carpetas, proyectos…)
// y vuelve a abrirse allí. Se guarda en ultimas-carpetas.json.
const lastDirsPath = () => path.join(app.getPath('userData'), 'ultimas-carpetas.json');
let lastDirs = null;
const dialogKind = (o = {}) => {
  const ext = (o.filters || []).flatMap(f => f.extensions || []);
  if ((o.properties || []).includes('openDirectory')) return 'dir';
  if (ext.includes('wav')) return 'audio';
  if (ext.includes('png')) return 'img';
  if (ext.includes('tsl')) return 'tsl';
  if (ext.includes('mp4')) return 'video';
  return 'other';
};
const origOpen = dialog.showOpenDialog.bind(dialog);
dialog.showOpenDialog = async (w, o) => {
  if (!o && w && !w.webContents) { o = w; w = undefined; }
  o = { ...(o || {}) }; const kind = dialogKind(o);
  if (!lastDirs) { try { lastDirs = JSON.parse(fs.readFileSync(lastDirsPath(), 'utf8')); } catch { lastDirs = {}; } }
  const last = lastDirs[kind] || lastDirs.audio;
  if (last && fs.existsSync(last) && !o.defaultPath) o.defaultPath = last;
  const r = w ? await origOpen(w, o) : await origOpen(o);
  if (!r.canceled && r.filePaths?.[0]) {
    const p0 = r.filePaths[0]; lastDirs[kind] = kind === 'dir' ? p0 : path.dirname(p0);
    try { fs.writeFileSync(lastDirsPath(), JSON.stringify(lastDirs, null, 1)); } catch {}
  }
  return r;
};

ipcMain.handle('pick-audio', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Añadir sonidos', properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Audio', extensions: AUDIO_EXT }],
  });
  return r.canceled ? [] : r.filePaths;
});

// ---------- Buscador de sonidos (v0.12.1) ----------
// Índice de los archivos de audio de las carpetas elegidas en ⚙ Configuración. Se guarda en disco
// (buscador-indice.json): tras la primera lectura, abrir el buscador es instantáneo aunque los sonidos
// estén en un disco externo lento. La lectura va en segundo plano y por partes: la ventana recibe los
// archivos según aparecen ('sound-index-progress') y puede buscar desde el primer momento.
const indexPath = () => path.join(app.getPath('userData'), 'buscador-indice.json');
let soundIndex = null; // carpeta -> { at, files }
function loadIndex() {
  if (soundIndex) return soundIndex;
  soundIndex = new Map();
  try { for (const [k, v] of Object.entries(JSON.parse(fs.readFileSync(indexPath(), 'utf8')))) soundIndex.set(k, v); } catch {}
  return soundIndex;
}
let saveT = null;
const saveIndex = () => { clearTimeout(saveT); saveT = setTimeout(() => { try { fs.writeFileSync(indexPath(), JSON.stringify(Object.fromEntries(soundIndex))); } catch {} }, 500); };
const SKIP_DIRS = new Set(['$RECYCLE.BIN', 'System Volume Information', 'node_modules', '.git', 'Windows', 'ProgramData']);
// Lectura con muchas carpetas a la vez (en discos lentos va bastante más rápido que una a una).
async function scanAudio(root, onBatch, limit = 600000) {
  const out = []; const queue = [root]; let active = 0; let batch = [];
  const flush = () => { if (batch.length) { onBatch?.(batch); batch = []; } };
  const flushT = setInterval(flush, 250);
  await new Promise((resolve) => {
    const next = () => {
      if (!queue.length && !active) return resolve();
      while (queue.length && active < 24 && out.length < limit) {
        const dir = queue.shift(); active++;
        fs.promises.readdir(dir, { withFileTypes: true }).then((ents) => {
          for (const e of ents) {
            if (e.name.startsWith('.') || SKIP_DIRS.has(e.name)) continue;
            const full = path.join(dir, e.name);
            if (e.isDirectory()) queue.push(full);
            else if (AUDIO_EXT.includes(path.extname(e.name).slice(1).toLowerCase())) { out.push(full); batch.push(full); }
          }
        }).catch(() => {}).finally(() => { active--; next(); });
      }
      if (!queue.length && !active) resolve();
      if (out.length >= limit && !active) resolve();
    };
    next();
  });
  clearInterval(flushT); flush();
  return out;
}
const scanning = new Map(); // carpeta -> promesa
function rescan(folder) {
  if (scanning.has(folder)) return scanning.get(folder);
  const send = (msg) => { if (win && !win.isDestroyed()) win.webContents.send('sound-index-progress', msg); };
  send({ folder, start: true });
  const job = scanAudio(folder, (files) => send({ folder, files })).then((files) => {
    loadIndex().set(folder, { at: Date.now(), files }); saveIndex();
    send({ folder, done: true, count: files.length });
    scanning.delete(folder); return files;
  });
  scanning.set(folder, job); return job;
}
// ---------- Everything (voidtools) ----------
// Si Everything está instalado, el buscador le pregunta a él (con es.exe, su programa de línea de
// comandos, licencia MIT, que va dentro del instalador): busca en su índice del disco y responde al instante.
const { execFile } = require('child_process');
const PF = [process.env.ProgramFiles, process.env['ProgramFiles(x86)'], 'C:\\Program Files', 'C:\\Program Files (x86)'].filter(Boolean);
const everythingExe = () => PF.map(d => path.join(d, 'Everything', 'Everything.exe')).concat(PF.map(d => path.join(d, 'Everything 1.5a', 'Everything64.exe'))).find(f => { try { return fs.existsSync(f); } catch { return false; } }) || null;
const esExe = () => [path.join(process.resourcesPath || '', 'es', 'es.exe'), path.join(__dirname, '..', 'vendor', 'es', 'es.exe'), ...PF.map(d => path.join(d, 'Everything', 'es.exe'))]
  .find(f => { try { return fs.existsSync(f); } catch { return false; } }) || (process.platform === 'win32' ? 'es.exe' : null);
const runEs = (args, timeout = 8000) => new Promise((resolve) => {
  const exe = esExe(); if (!exe) return resolve({ code: -1, out: '' });
  // Everything 1.5 (alfa) usa su propia «instancia».
  const ev = everythingExe(); if (ev && /1\.5a/.test(ev)) args = ['-instance', '1.5a', ...args];
  execFile(exe, args, { windowsHide: true, timeout, maxBuffer: 64 * 1024 * 1024 }, (err, stdout) => resolve({ code: err ? (typeof err.code === 'number' ? err.code : -1) : 0, out: stdout || '', err: err && err.message }));
});
let evStartTried = false;
ipcMain.handle('everything-status', async () => {
  if (process.platform !== 'win32') return { ok: false, installed: false, reason: 'solo Windows' };
  const exe = everythingExe();
  let r = await runEs(['-n', '1', 'ext:wav']);
  // Instalado pero cerrado: se abre en segundo plano (icono junto al reloj) y se vuelve a probar.
  if (r.code === 8 && exe && !evStartTried) {
    evStartTried = true;
    try { require('child_process').spawn(exe, ['-startup'], { detached: true, stdio: 'ignore', windowsHide: true }).unref(); } catch {}
    for (let i = 0; i < 12 && r.code === 8; i++) { await new Promise(res => setTimeout(res, 500)); r = await runEs(['-n', '1', 'ext:wav']); }
  }
  return { ok: r.code === 0 || r.code === 9, installed: !!exe || r.code !== 8, code: r.code, es: !!esExe() && r.code !== -1 };
});
// Busca con Everything: las palabras, solo archivos de audio y (si las hay) dentro de las carpetas del buscador.
ipcMain.handle('everything-search', async (_e, { words = [], folders = [], max = 400 } = {}) => {
  const base = [...words.filter(Boolean), 'ext:' + AUDIO_EXT.join(';'), '-n', String(max), '-sort', 'name'];
  const run = async (folder) => {
    const tmp = path.join(os.tmpdir(), `tsl-es-${process.pid}-${Math.random().toString(36).slice(2)}.txt`);
    const r = await runEs([...base, ...(folder ? ['-path', folder] : []), '-export-txt', tmp, '-utf8-bom']);
    let files = [];
    try { files = fs.readFileSync(tmp, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/).map(x => x.trim()).filter(Boolean); fs.unlinkSync(tmp); } catch {}
    return { code: r.code, files };
  };
  const list = folders?.length ? await Promise.all(folders.map(run)) : [await run(null)];
  const bad = list.find(x => x.code !== 0 && x.code !== 9);
  return { ok: !bad, code: bad?.code ?? 0, files: [...new Set(list.flatMap(x => x.files))] };
});
// Instalar Everything (gratis) con winget, el instalador de programas de Windows. Si no hay winget, se abre su web.
const winget = (id) => new Promise((resolve) => execFile('winget', ['install', '--id', id, '-e', '--silent', '--accept-source-agreements', '--accept-package-agreements'], { windowsHide: true, timeout: 15 * 60 * 1000 }, (err, out) => resolve(!err || /already installed|ya está instalado/i.test(String(out || '')))));
async function installEverything() {
  const ok = await winget('voidtools.Everything');
  if (!ok) { shell.openExternal('https://www.voidtools.com/downloads/'); return { ok: false, web: true }; }
  evStartTried = false; const exe = everythingExe();
  if (exe) try { require('child_process').spawn(exe, ['-startup'], { detached: true, stdio: 'ignore', windowsHide: true }).unref(); } catch {}
  return { ok: true };
}
ipcMain.handle('everything-install', () => installEverything());

// Devuelve al instante lo que ya se conoce; las carpetas sin leer (o si se pide «volver a leer») se leen en segundo plano.
ipcMain.handle('sound-index', async (_e, folders = [], force = false) => {
  const idx = loadIndex(); const files = []; const missing = []; const pending = [];
  for (const f of folders || []) {
    if (!f) continue;
    if (!fs.existsSync(f)) { missing.push(f); continue; }
    const c = idx.get(f);
    if (c) files.push(...c.files);
    if (!c || force) { pending.push(f); rescan(f); }
    else if (scanning.has(f)) pending.push(f);
  }
  return { files: [...new Set(files)], missing, pending };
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
ipcMain.handle('file-size', (_e, p) => { try { return fs.statSync(p).size; } catch { return 0; } });
ipcMain.handle('pick-background', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Fondo de pantalla: imagen o vídeo', properties: ['openFile'], filters: [{ name: 'Imágenes y vídeos', extensions: [...IMG_EXT, 'mp4', 'webm', 'mov', 'm4v', 'mkv', 'ogv'] }, { name: 'Imágenes', extensions: IMG_EXT }, { name: 'Vídeos', extensions: ['mp4', 'webm', 'mov', 'm4v', 'mkv', 'ogv'] }] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('pick-image', async (_e, title) => {
  const r = await dialog.showOpenDialog(win, { title: title || 'Elegir imagen', properties: ['openFile'], filters: [{ name: 'Imágenes', extensions: IMG_EXT }] });
  return r.canceled ? null : r.filePaths[0];
});

// ---------- Formatos 5.1 de cine / DVD (AC-3, VOB, DTS…) ----------
let converter;
ipcMain.handle('media-prepare', async (e, p) => {
  if (!needsConversion(p)) return { path: p, converted: false };
  try {
    return await converter.convert(p, (k) => { if (!e.sender.isDestroyed()) e.sender.send('media-progress', { file: p, progress: k }); });
  } catch (err) { return { error: err.message }; }
});
ipcMain.handle('read-head', async (_e, p, n = 65536) => {
  const fd = await fs.promises.open(p, 'r'); try { const b = Buffer.alloc(n); const { bytesRead } = await fd.read(b, 0, n, 0); return b.buffer.slice(b.byteOffset, b.byteOffset + bytesRead); } finally { await fd.close(); }
});
// Forma de onda para el editor de la línea de tiempo (sirve con cualquier formato y duración).
ipcMain.handle('media-peaks', async (_e, p, points = 2000) => {
  const { ffmpegPath } = require('./media'); const bin = ffmpegPath();
  if (!bin) return { error: 'Sin conversor' };
  return await new Promise((resolve) => {
    const proc = require('child_process').spawn(bin, ['-hide_banner', '-nostdin', '-i', p, '-map', '0:a:0', '-ac', '1', '-ar', '2000', '-f', 's16le', '-'], { windowsHide: true });
    const chunks = []; let err = '';
    proc.stdout.on('data', d => chunks.push(d)); proc.stderr.on('data', d => { err = (err + d).slice(-2000); });
    proc.on('close', () => {
      const b = Buffer.concat(chunks); const n = Math.floor(b.length / 2); if (!n) return resolve({ error: err.split('\n').filter(Boolean).pop() });
      const per = Math.max(1, Math.floor(n / points)); const peaks = [];
      for (let i = 0; i < n; i += per) { let mx = 0; for (let j = i; j < Math.min(n, i + per); j++) { const v = Math.abs(b.readInt16LE(j * 2)); if (v > mx) mx = v; } peaks.push(mx / 32768); }
      resolve({ peaks, duration: n / 2000 });
    });
  });
});
// Duración de un archivo leyendo solo su cabecera (al momento, aunque dure una hora): la línea de tiempo
// del show ya tiene su largo antes de que termine de leerse la forma de onda.
ipcMain.handle('media-duration', async (_e, p) => {
  const { ffmpegPath } = require('./media'); const bin = ffmpegPath(); if (!bin || !p) return 0;
  return await new Promise((resolve) => {
    const proc = require('child_process').spawn(bin, ['-hide_banner', '-nostdin', '-i', p], { windowsHide: true });
    let err = ''; proc.stderr.on('data', d => { err += d; }); proc.on('error', () => resolve(0));
    proc.on('close', () => { const m = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(err); resolve(m ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) : 0); });
  });
});
ipcMain.handle('media-cache', (_e, op) => { if (op === 'clear') converter.clear(); return { bytes: converter.size(), dir: converter.cacheDir }; });

// ---------- DMX directo (v0.17) ----------
const { Dmx, effectList: dmxEffectList, PROFILES: DMX_PROFILES, ROLES: DMX_ROLES } = require('./dmx');
const dmx = new Dmx({
  onLog: (m) => { if (win && !win.isDestroyed()) win.webContents.send('hue-log', m); },
  onEnded: (id) => { if (win && !win.isDestroyed()) win.webContents.send('dmx-ended', id); },
  onStatus: (st) => { if (win && !win.isDestroyed()) win.webContents.send('dmx-status', { ...st, universe: undefined }); },
});
// La interfaz (tipo y puerto) es de este PC; los aparatos van en cada proyecto.
const dmxPath = () => path.join(app.getPath('userData'), 'dmx.json');
const dmxLoad = () => { try { return JSON.parse(fs.readFileSync(dmxPath(), 'utf8')); } catch { return { driver: 'opendmx', port: 'auto', artnetIp: '255.255.255.255', autoConnect: true }; } };
app.whenReady().then(() => { const c = dmxLoad(); dmx.configure({ cfg: c }); if (c.autoConnect !== false && c.used && !process.env.TSL_NO_DMX) dmx.connect().catch(() => {}); });
app.on('will-quit', () => { dmx.disconnect(true).catch(() => {}); });
ipcMain.handle('dmx-info', () => ({ effects: dmxEffectList(), profiles: Object.entries(DMX_PROFILES).map(([id, p]) => ({ id, ...p })), roles: DMX_ROLES, cfg: dmxLoad() }));
ipcMain.handle('dmx-ports', () => dmx.listPorts());
ipcMain.handle('dmx-set-cfg', (_e, c) => { const cur = { ...dmxLoad(), ...c, used: true }; try { fs.writeFileSync(dmxPath(), JSON.stringify(cur)); } catch {} dmx.configure({ cfg: cur }); return cur; });
ipcMain.handle('dmx-connect', async () => { const c = { ...dmxLoad(), used: true }; try { fs.writeFileSync(dmxPath(), JSON.stringify(c)); } catch {} dmx.configure({ cfg: c }); return dmx.connect(); });
ipcMain.handle('dmx-disconnect', async () => { await dmx.disconnect(); return dmx.status(); });
ipcMain.handle('dmx-status', () => dmx.status());
ipcMain.handle('dmx-fixtures', (_e, o) => { dmx.configure({ fixtures: o?.fixtures || [], custom: o?.custom || {} }); if (o?.base) dmx.setBase(o.base); return true; });
ipcMain.handle('dmx-start', (_e, o) => dmx.start(o));
ipcMain.handle('dmx-stop', (_e, id, fade) => { dmx.stop(id, fade); return true; });
ipcMain.handle('dmx-stop-all', () => { dmx.stopAll(); return true; });
ipcMain.handle('dmx-set', (_e, id, st) => dmx.set(id, st));
ipcMain.on('dmx-live', (_e, id, v) => dmx.live(id, v));
ipcMain.handle('dmx-cap', (_e, pct) => dmx.setCap(pct));
ipcMain.handle('dmx-identify', (_e, id) => dmx.identify(id));
// Biblioteca de aparatos (v0.18): modelos incluidos + Open Fixture Library + los .qxf de QLC+ instalados en este PC.
const fixtureLib = require('./fixture-lib');
let oflCache = null; let qlcCache = null;
const QLC_DIRS = () => ['C:\\Program Files\\QLC+\\Fixtures', 'C:\\Program Files (x86)\\QLC+\\Fixtures', 'C:\\QLC+\\Fixtures', path.join(os.homedir(), 'QLC+', 'Fixtures'), ...(process.env.TSL_QLC_DIR ? [process.env.TSL_QLC_DIR] : [])];
function libAll() {
  if (!oflCache) { try { oflCache = require('./fixtures/ofl.json').fixtures; } catch { oflCache = []; } }
  if (!qlcCache) {
    qlcCache = [];
    for (const d of QLC_DIRS()) {
      let makers = []; try { makers = fs.readdirSync(d, { withFileTypes: true }); } catch { continue; }
      for (const m of makers) {
        const files = m.isDirectory() ? (() => { try { return fs.readdirSync(path.join(d, m.name)).map(f => path.join(d, m.name, f)); } catch { return []; } })() : [path.join(d, m.name)];
        for (const f of files) if (f.toLowerCase().endsWith('.qxf')) { const base = path.basename(f, '.qxf'); const maker = m.isDirectory() ? m.name : base.split('-')[0]; qlcCache.push({ id: 'qlc:' + f, maker, model: base.startsWith(maker + '-') ? base.slice(maker.length + 1).replace(/-/g, ' ') : base.replace(/-/g, ' '), cats: ['QLC+'], file: f }); }
      }
    }
  }
  // Modelos incluidos. Los de una misma familia (UKing 50 W en 9 y 11 canales) salen como un aparato con varios modos.
  const own = []; const fam = new Map();
  for (const [id, p] of Object.entries(DMX_PROFILES)) {
    if (p.hideLib) continue;
    const mode = { name: p.mode || p.channels.length + 'ch', pid: id, channels: p.channels.map(c => typeof c === 'string' ? { role: c } : c) };
    if (p.family && fam.has(p.family)) { fam.get(p.family).modes.push(mode); continue; }
    const model = p.family ? (p.family.startsWith(p.maker + ' ') ? p.family.slice(p.maker.length + 1) : p.family) : (p.maker && p.name.startsWith(p.maker + ' ') ? p.name.slice(p.maker.length + 1) : p.name);
    const f = { id: 'tsl:' + id, maker: p.maker || 'Incluido', model, cats: p.family ? ['Moving Head'] : [], featured: !!p.maker, modes: [mode] };
    if (p.family) fam.set(p.family, f); own.push(f);
  }
  for (const f of fam.values()) f.modes.sort((a, b) => a.channels.length - b.channels.length);
  return [...own, ...oflCache, ...qlcCache];
}
const libRow = (f) => ({ id: f.id, maker: f.maker, model: f.model, cats: f.cats, qlc: !!f.file, web: f.id.startsWith('oflweb:'), modes: (f.modes || []).map(m => ({ name: m.name, n: m.channels.length })) });
// Búsqueda: primero exacta (todas las palabras); si no sale nada, flexible (títulos de Amazon, enlaces…).
ipcMain.handle('dmx-lib-search', (_e, q) => {
  q = fixtureLib.queryFromUrl(q || '');
  let list = fixtureLib.search(libAll(), q, 80);
  if (!list.length && q.trim()) list = fixtureLib.searchLoose(libAll(), q, 40);
  return list.map(libRow);
});
// v0.21: biblioteca COMPLETA de Open Fixture Library en Internet (más de mil aparatos). La lista se guarda 7 días.
const OFL_API = 'https://api.github.com/repos/OpenLightingProject/open-fixture-library/git/trees/master?recursive=1';
const OFL_RAW = 'https://raw.githubusercontent.com/OpenLightingProject/open-fixture-library/master/';
let oflWeb = null; const oflWebFx = new Map();
const oflGet = async (rel, json = true) => {
  if (process.env.TSL_OFL_DIR) { const t = fs.readFileSync(path.join(process.env.TSL_OFL_DIR, rel), 'utf8'); return json ? JSON.parse(t) : t; }
  const r = await net.fetch(rel.startsWith('https:') ? rel : OFL_RAW + rel, { headers: { 'User-Agent': 'TerrorSoundLauncher', Accept: 'application/json' } });
  if (!r.ok) throw new Error('HTTP ' + r.status); return json ? r.json() : r.text();
};
async function oflWebIndex() {
  if (oflWeb) return oflWeb;
  const file = path.join(app.getPath('userData'), 'ofl-web.json');
  try { const j = JSON.parse(fs.readFileSync(file, 'utf8')); if (!process.env.TSL_OFL_DIR && Date.now() - j.t < 7 * 864e5 && j.list?.length) return (oflWeb = j.list); } catch {}
  const tree = process.env.TSL_OFL_DIR ? await oflGet('tree.json') : await oflGet(OFL_API);
  let makers = {}; try { makers = await oflGet('fixtures/manufacturers.json'); } catch {}
  const list = [];
  for (const x of tree.tree || []) {
    const m = /^fixtures\/([^/]+)\/([^/]+)\.json$/.exec(x.path || ''); if (!m) continue;
    list.push({ id: 'oflweb:' + m[1] + '/' + m[2], maker: makers[m[1]]?.name || m[1].replace(/-/g, ' '), model: m[2].replace(/-/g, ' '), cats: [] });
  }
  if (!list.length) throw new Error('La biblioteca de Internet no ha devuelto aparatos');
  try { fs.writeFileSync(file, JSON.stringify({ t: Date.now(), list })); } catch {}
  return (oflWeb = list);
}
ipcMain.handle('dmx-lib-web', async (_e, q) => {
  try {
    q = fixtureLib.queryFromUrl(q || ''); const idx = await oflWebIndex();
    const have = new Set(libAll().map(f => f.id.replace(/^ofl:/, 'oflweb:')));
    const pool = idx.filter(f => !have.has(f.id));
    let list = fixtureLib.search(pool, q, 40); if (!list.length) list = fixtureLib.searchLoose(pool, q, 30);
    return { ok: true, total: idx.length, list: list.map(libRow) };
  } catch (e) { return { ok: false, error: e.message }; }
});
async function oflWebGet(id) {
  if (oflWebFx.has(id)) return oflWebFx.get(id);
  let key = id.slice(7); let fx = await oflGet(`fixtures/${key}.json`);
  for (let i = 0; i < 3 && fx?.redirectTo; i++) { key = fx.redirectTo; fx = await oflGet(`fixtures/${key}.json`); }
  const idx = await oflWebIndex().catch(() => []);
  const maker = idx.find(f => f.id === 'oflweb:' + key)?.maker || key.split('/')[0].replace(/-/g, ' ');
  const c = fixtureLib.convertOfl(fx, maker); if (!c) throw new Error('Ese aparato no se puede usar (ficha incompleta)');
  const out = { id, ...c }; oflWebFx.set(id, out); return out;
}
ipcMain.handle('dmx-lib-get', async (_e, id) => {
  if (String(id).startsWith('oflweb:')) { try { return await oflWebGet(id); } catch (e) { return { error: e.message }; } }
  const f = libAll().find(x => x.id === id); if (!f) return null;
  if (f.file) { try { return { ...f, qxf: fs.readFileSync(f.file, 'utf8') }; } catch (e) { return { error: e.message }; } }
  return f;
});
ipcMain.handle('dmx-lib-table', (_e, text) => fixtureLib.parseChannelTable(text));
ipcMain.handle('dmx-current', () => dmx.current());
ipcMain.handle('dmx-release', (_e, ids) => dmx.release(ids));
// Importar un aparato de la biblioteca de QLC+ (.qxf): se abre en su carpeta de aparatos.
ipcMain.handle('pick-qxf', async () => {
  const dirs = ['C:\\Program Files\\QLC+\\Fixtures', 'C:\\Program Files (x86)\\QLC+\\Fixtures', 'C:\\QLC+\\Fixtures', path.join(os.homedir(), 'QLC+', 'Fixtures')];
  const def = dirs.find(d => { try { return fs.statSync(d).isDirectory(); } catch { return false; } });
  const r = await dialog.showOpenDialog(win, { title: 'Aparato de QLC+ (.qxf)', defaultPath: def, filters: [{ name: 'Aparatos de QLC+', extensions: ['qxf'] }], properties: ['openFile'] });
  if (r.canceled || !r.filePaths[0]) return null;
  try { return { name: path.basename(r.filePaths[0]), text: fs.readFileSync(r.filePaths[0], 'utf8') }; } catch (e) { return { error: e.message }; }
});

// ---------- Philips Hue ----------
const hue = new HueBridge();
hue.onLog = (m) => { if (win && !win.isDestroyed()) win.webContents.send('hue-log', m); };
hue.onEnded = (id) => { if (win && !win.isDestroyed()) win.webContents.send('hue-ended', id); };
const huePath = () => path.join(app.getPath('userData'), 'hue.json');
function loadHue() { try { hue.configure(JSON.parse(fs.readFileSync(huePath(), 'utf8'))); } catch {} }
function saveHue() { try { fs.writeFileSync(huePath(), JSON.stringify({ ip: hue.cfg.ip, username: hue.cfg.username, rate: hue.cfg.rate })); } catch {} }
const hueCall = (fn) => async (_e, ...a) => { try { return await fn(...a); } catch (err) { return { error: err.message }; } };
ipcMain.handle('hue-effects', () => effectList());
ipcMain.handle('hue-status', () => hue.status());
ipcMain.handle('hue-discover', hueCall(() => hue.discover()));
ipcMain.handle('hue-pair', hueCall(async (ip) => { const r = await hue.pair(ip); if (r.ok) saveHue(); return r; }));
ipcMain.handle('hue-forget', () => { hue.stopAll(false); hue.configure({ ip: '', username: '' }); saveHue(); return hue.status(); });
ipcMain.handle('hue-lights', hueCall(async () => ({ lights: await hue.lights(true), groups: await hue.groups() })));
ipcMain.handle('hue-start', hueCall((opts) => hue.start(opts)));
ipcMain.handle('hue-stop', (_e, id, restore) => { hue.stop(id, restore !== false); return true; });
ipcMain.on('hue-live', (_e, id, v) => hue.live(id, v));
ipcMain.handle('hue-set', (_e, id, st) => { hue.setLight(id, st); return true; });
ipcMain.handle('hue-cap', (_e, pct) => hue.setCap(pct));
ipcMain.handle('hue-stop-all', (_e, restore) => { hue.stopAll(restore !== false); return true; });

// ---------- Tarjeta de sonido (Windows) ----------
let audioRestore = null; // salida predeterminada que había antes de abrir el programa
ipcMain.handle('audio-devices', hueCall(() => winAudio.listOutputs()));
ipcMain.handle('audio-profiles', () => winAudio.PROFILES);
ipcMain.handle('audio-apply-profile', hueCall(async (profile) => {
  const list = await winAudio.listOutputs();
  const cur = list.find(d => d.default);
  const dev = winAudio.pickDevice(list, profile);
  if (!dev) return { ok: false, devices: list, error: profile === 'none' ? null : 'No encuentro la salida para este perfil. ¿Está conectada la Sound Blaster X4?' };
  if (!audioRestore && cur) audioRestore = cur;
  if (!dev.default) await winAudio.setDefault(dev.id);
  const after = (await winAudio.listOutputs()).find(d => d.id === dev.id) || dev;
  return { ok: true, device: after, previous: cur, changed: !dev.default };
}));
ipcMain.handle('audio-restore', hueCall(async () => {
  if (!audioRestore) return { ok: true, changed: false };
  await winAudio.setDefault(audioRestore.id); const r = audioRestore; audioRestore = null; return { ok: true, changed: true, device: r };
}));
ipcMain.handle('open-external-app', async (_e, what, custom) => {
  if (what === 'mmsys') { require('child_process').spawn('control', ['mmsys.cpl'], { detached: true, windowsHide: false }).unref(); return true; }
  if (what === 'creative') {
    // Acceso directo elegido por el usuario o la app de Creative de la Microsoft Store.
    const def = path.join(process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)', 'Creative', 'Creative App', 'Creative.App.exe');
    for (const p of [custom, def]) if (p && fs.existsSync(p)) { const err = await shell.openPath(p); if (!err) return true; }
    return false;
  }
  return false;
});
ipcMain.handle('pick-shortcut', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Acceso directo de Creative App', properties: ['openFile'], filters: [{ name: 'Programas y accesos directos', extensions: ['lnk', 'exe', 'url'] }] });
  return r.canceled ? null : r.filePaths[0];
});

// Cada proyecto vive en su propia carpeta: «proyecto _ Nombre» con el .tsl, «sonidos» e «imagenes» dentro.
const projFolderName = (name) => `proyecto _ ${safeName(name)}`;
function isGenericDir(d) {
  const abs = path.resolve(d).toLowerCase();
  const generic = ['desktop', 'documents', 'downloads', 'home', 'music', 'videos'].map(k => { try { return path.resolve(app.getPath(k)).toLowerCase(); } catch { return ''; } });
  return generic.includes(abs) || path.resolve(d) === path.parse(path.resolve(d)).root;
}
// Ruta del .tsl dentro de su carpeta propia (la crea si hace falta).
function projectTarget(chosen) {
  const dir = path.dirname(chosen); const base = path.basename(chosen).replace(/\.tsl$/i, '');
  const folder = path.basename(dir).toLowerCase();
  // Solo se reutiliza la carpeta elegida si ya es la de este proyecto (antes bastaba con que tuviera
  // una subcarpeta «sonidos», y al guardar dentro de una biblioteca de sonidos no se creaba la carpeta).
  const own = folder === projFolderName(base).toLowerCase() || folder === safeName(base).toLowerCase();
  const pdir = own ? dir : path.join(dir, projFolderName(base));
  fs.mkdirSync(pdir, { recursive: true });
  return path.join(pdir, safeName(base) + '.tsl');
}
ipcMain.handle('create-project', async (_e, { name, base }) => {
  try {
    const root = base || app.getPath('desktop');
    const target = path.join(root, projFolderName(name), safeName(name) + '.tsl');
    fs.mkdirSync(path.dirname(target), { recursive: true });
    return { filePath: target, exists: fs.existsSync(target) };
  } catch (e) { return { error: e.message }; }
});
ipcMain.handle('choose-dir', async (_e, title) => {
  const r = await dialog.showOpenDialog(win, { title: title || 'Elige una carpeta', defaultPath: app.getPath('desktop'), properties: ['openDirectory', 'createDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('save-project', async (_e, { filePath, data, saveAs, noRename }) => {
  try { return await saveProjectFile({ filePath, data, saveAs, noRename }); }
  catch (e) { return { error: e.message }; }
});
// Cambia el prefijo de las rutas del proyecto (al mover o renombrar su carpeta).
function remapPaths(data, from, to) {
  const fix = (p) => { if (!p || !path.isAbsolute(p)) return p; const rel = path.relative(from, p); return (!rel.startsWith('..') && !path.isAbsolute(rel)) ? path.join(to, rel) : p; };
  for (const cat of data.categories || []) for (const it of cat.items || []) {
    if (it.file) it.file = fix(it.file);
    if (it.icon?.startsWith('img:')) it.icon = 'img:' + fix(it.icon.slice(4));
    for (const t of it.tracks || []) if (t && typeof t === 'object' && t.file) t.file = fix(t.file);
  }
  if (data.settings?.background) data.settings.background = fix(data.settings.background);
}
// Copia una carpeta entera (cuando no se puede renombrar porque Windows tiene algún archivo abierto).
function copyDir(from, to) { fs.cpSync(from, to, { recursive: true, errorOnExist: false, force: false }); }
async function saveProjectFile({ filePath, data, saveAs, noRename }) {
  let target = filePath; let moved = null; let renamedTo = null;
  if (!target || saveAs) {
    const nm = safeName(data?.name && data.name !== 'Sin título' ? data.name : 'Mi espectáculo');
    const r = await dialog.showSaveDialog(win, {
      title: 'Guardar proyecto (se crea su carpeta con todos los archivos)', defaultPath: path.join(app.getPath('desktop'), nm + '.tsl'),
      filters: [{ name: 'Proyecto Terror Sound Launcher', extensions: ['tsl'] }],
    });
    if (r.canceled) return null;
    target = projectTarget(r.filePath);
    // El nombre que escribes al guardar es el nombre del proyecto (y de su carpeta).
    renamedTo = path.basename(target).replace(/\.tsl$/i, '');
    data.name = renamedTo;
  } else if (isGenericDir(path.dirname(target))) {
    // Proyecto antiguo guardado suelto (Escritorio, Documentos…): pasa a su propia carpeta.
    target = projectTarget(path.join(path.dirname(target), safeName(data?.name && data.name !== 'Sin título' ? data.name : path.basename(target).replace(/\.tsl$/i, '')) + '.tsl'));
    fs.mkdirSync(path.dirname(target), { recursive: true });
  } else if (!noRename && data?.name && data.name !== 'Sin título') {
    // Si le has cambiado el nombre al proyecto (⚙ Configuración), su carpeta y su archivo pasan a llamarse igual.
    const dir = path.dirname(target); const want = safeName(data.name);
    const curFolder = path.basename(dir); const curFile = path.basename(target).replace(/\.tsl$/i, '');
    const ourFolder = /^proyecto _ /i.test(curFolder) || curFolder.toLowerCase() === curFile.toLowerCase();
    const prefixed = /^proyecto _ /i.test(curFolder);
    if (ourFolder && curFolder.replace(/^proyecto _ /i, '').toLowerCase() !== want.toLowerCase()) {
      const newDir = path.join(path.dirname(dir), prefixed ? projFolderName(want) : want);
      if (fs.existsSync(newDir)) {
        const r = await dialog.showMessageBox(win, { type: 'question', message: `Ya existe la carpeta «${path.basename(newDir)}»`, detail: `${newDir}\n\n¿Guardar el proyecto «${data.name}» dentro de esa carpeta (sustituye el .tsl que haya con ese nombre) o seguir en la carpeta actual?`, buttons: ['Guardar en esa carpeta', 'Seguir en la carpeta actual'], defaultId: 1, cancelId: 1 });
        if (r.response === 0) { copyDir(dir, newDir); moved = { from: dir, to: newDir }; }
      } else {
        try { fs.renameSync(dir, newDir); } catch { copyDir(dir, newDir); }
        moved = { from: dir, to: newDir };
      }
      if (moved) {
        remapPaths(data, moved.from, moved.to);
        const oldInNew = path.join(newDir, path.basename(target));
        target = path.join(newDir, want + '.tsl');
        if (oldInNew !== target && fs.existsSync(oldInNew)) { try { fs.renameSync(oldInNew, target); } catch {} }
        for (const ext of ['-prev.tsl']) { const o = path.join(newDir, curFile + ext); if (fs.existsSync(o)) { try { fs.renameSync(o, path.join(newDir, want + ext)); } catch {} } }
      }
    } else if (ourFolder && curFile.toLowerCase() !== want.toLowerCase()) {
      // Misma carpeta, archivo con otro nombre: se renombra el .tsl.
      const nt = path.join(dir, want + '.tsl');
      if (!fs.existsSync(nt)) { try { fs.renameSync(target, nt); target = nt; } catch {} }
    }
  }
  fs.mkdirSync(path.dirname(target), { recursive: true });
  // Copia de seguridad del guardado anterior (como «-prev» de Sound Show).
  if (fs.existsSync(target)) {
    const prev = target.replace(/\.tsl$/i, '') + '-prev.tsl';
    try { fs.copyFileSync(target, prev); } catch {}
  }
  const dir = path.dirname(target);
  const out = JSON.parse(JSON.stringify(data));
  // Rutas relativas si el archivo está dentro de la carpeta del proyecto
  // (proyecto portátil: se puede copiar la carpeta entera a otro PC o USB).
  const relOf = (p) => { if (!p || !path.isAbsolute(p)) return p; const rel = path.relative(dir, p); return (!rel.startsWith('..') && !path.isAbsolute(rel)) ? rel.split(path.sep).join('/') : p; };
  for (const cat of out.categories || []) for (const it of cat.items || []) {
    if (it.file) it.file = relOf(it.file);
    if (it.icon?.startsWith('img:')) it.icon = 'img:' + relOf(it.icon.slice(4));
  }
  if (out.settings?.background) out.settings.background = relOf(out.settings.background);
  fs.writeFileSync(target, JSON.stringify(out, null, 2), 'utf8');
  return (moved || renamedTo || target !== filePath) ? { filePath: target, moved, name: data.name } : target;
}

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
  let data;
  try {
    data = JSON.parse(fs.readFileSync(target, 'utf8').replace(/^\uFEFF/, ''));
    if (!data || typeof data !== 'object' || !Array.isArray(data.categories)) throw new Error('no es un proyecto de Terror Sound Launcher');
  } catch (e) { return { error: e instanceof SyntaxError ? 'el archivo está dañado o incompleto (no se pudo leer)' : e.message, filePath: target }; }
  const dir = path.dirname(target);
  for (const cat of data.categories || []) for (const it of cat.items || []) {
    if (it.file && !path.isAbsolute(it.file)) it.file = path.resolve(dir, it.file);
    if (it.icon?.startsWith('img:') && !path.isAbsolute(it.icon.slice(4))) it.icon = 'img:' + path.resolve(dir, it.icon.slice(4));
  }
  if (data.settings?.background && !path.isAbsolute(data.settings.background)) data.settings.background = path.resolve(dir, data.settings.background);
  return { filePath: target, data };
});

ipcMain.handle('confirm', async (_e, { message, detail, buttons }) => {
  const r = await dialog.showMessageBox(win, { type: 'question', message, detail, buttons: buttons || ['Sí', 'No'], defaultId: 0, cancelId: 1 });
  return r.response;
});

// ---------- Datos del usuario comunes a todos los proyectos ----------
const STORES = { buscador: 'buscador-sonidos.json', efectos: 'biblioteca-efectos.json', plantillas: 'plantillas.json', predeterminado: 'proyecto-predeterminado.json' };
const storePath = (n) => path.join(app.getPath('userData'), STORES[n]);
ipcMain.handle('store-get', (_e, n) => { if (!STORES[n]) return null; try { return JSON.parse(fs.readFileSync(storePath(n), 'utf8')); } catch { return null; } });
ipcMain.handle('store-set', (_e, n, data) => { if (!STORES[n]) return false; fs.writeFileSync(storePath(n), JSON.stringify(data, null, 2)); return true; });
ipcMain.handle('export-json', async (_e, { title, name, ext, data }) => {
  const r = await dialog.showSaveDialog(win, { title, defaultPath: name, filters: [{ name: title, extensions: [ext] }] });
  if (r.canceled) return null; fs.writeFileSync(r.filePath, JSON.stringify(data, null, 2)); return r.filePath;
});
ipcMain.handle('import-json', async (_e, { title, ext }) => {
  const r = await dialog.showOpenDialog(win, { title, properties: ['openFile'], filters: [{ name: title, extensions: [ext, 'json'] }] });
  if (r.canceled) return null; try { return JSON.parse(fs.readFileSync(r.filePaths[0], 'utf8')); } catch (e) { return { error: 'Archivo no válido: ' + e.message }; }
});

// ---------- Compilar proyecto / copia local ----------
const os = require('os');
const driveOf = (p) => (process.platform === 'win32' ? path.parse(path.resolve(p)).root.toUpperCase() : (p.startsWith('/media/') || p.startsWith('/mnt/') || p.startsWith('/Volumes/') ? p.split('/').slice(0, 3).join('/') : '/'));
const safeName = (n) => String(n || 'Proyecto').replace(/[<>:"/\\|?*\x00-\x1f]/g, '').trim() || 'Proyecto';
ipcMain.handle('local-copy-plan', (_e, { name, files, mode }) => {
  const dir = path.join(app.getPath('desktop'), `proyecto _ ${safeName(name)}`);
  const home = driveOf(app.getPath('desktop'));
  const paths = [...new Set(files)].filter(f => f && fs.existsSync(f) && !path.resolve(f).startsWith(dir + path.sep) && (mode === 'always' || driveOf(f) !== home));
  return { needed: paths.length > 0, count: paths.length, dir, paths };
});
// Copia los archivos a <dir>/sonidos e <dir>/imagenes. Devuelve la nueva ruta de cada uno (map[i]).
ipcMain.handle('pack-project', async (_e, { name, files, dir, ask, onlyPaths }) => {
  try {
    if (!dir) {
      let base = app.getPath('desktop');
      if (ask) { const r = await dialog.showOpenDialog(win, { title: 'Dónde crear la carpeta del proyecto compilado', defaultPath: base, properties: ['openDirectory', 'createDirectory'] }); if (r.canceled) return null; base = r.filePaths[0]; }
      dir = path.join(base, `${safeName(name)} (compilado)`);
    }
    const r = await copyFilesInto(dir, files, onlyPaths ? new Set(onlyPaths) : null);
    return { dir, ...r, projectFile: path.join(dir, safeName(name) + '.tsl') };
  } catch (e) { return { error: e.message }; }
});
// Copia archivos a <dir>/sonidos e <dir>/imagenes (sin duplicar los que ya están). map[i] = nueva ruta.
async function copyFilesInto(dir, files, only = null) {
  const done = new Map(); const used = new Set(); const map = []; const missing = []; let copied = 0;
  for (const f of files) {
    if (only && !only.has(f.path)) { map.push(null); continue; }
    if (done.has(f.path)) { map.push(done.get(f.path)); continue; }
    if (!f.path || !fs.existsSync(f.path)) { missing.push(path.basename(String(f.path))); map.push(null); continue; }
    const sub = path.join(dir, f.kind === 'imagenes' ? 'imagenes' : 'sonidos'); fs.mkdirSync(sub, { recursive: true });
    const ext = path.extname(f.path); const stem = path.basename(f.path, ext);
    let target = path.join(sub, stem + ext); let k = 2;
    while (used.has(target.toLowerCase()) || (fs.existsSync(target) && fs.statSync(target).size !== fs.statSync(f.path).size)) target = path.join(sub, `${stem} (${k++})${ext}`);
    used.add(target.toLowerCase());
    if (!fs.existsSync(target)) { await fs.promises.copyFile(f.path, target); copied++; }
    done.set(f.path, target); map.push(target);
  }
  return { map, copied, missing };
}
// Al pulsar Guardar: copia a la carpeta del proyecto todo lo que esté fuera de ella (sonidos, iconos, fondos),
// esté donde esté (otra carpeta del Escritorio, un disco externo, un USB…). Lo ya copiado no se repite.
ipcMain.handle('sync-project-files', async (_e, { projectFile, files, mode }) => {
  try {
    const dir = path.dirname(projectFile);
    const inside = (f) => { const rel = path.relative(dir, path.resolve(f)); return !rel.startsWith('..') && !path.isAbsolute(rel); };
    if (isGenericDir(dir)) return { dir, map: files.map(() => null), copied: 0, missing: [], loose: true };
    const home = driveOf(app.getPath('desktop'));
    const outside = files.filter(f => f.path && fs.existsSync(f.path) && !inside(f.path) && (mode !== 'external' || driveOf(f.path) !== home)).map(f => f.path);
    const missing = files.filter(f => f.path && !fs.existsSync(f.path)).map(f => path.basename(f.path));
    if (!outside.length) return { dir, map: files.map(() => null), copied: 0, missing };
    const r = await copyFilesInto(dir, files, new Set(outside));
    return { dir, ...r, missing };
  } catch (e) { return { error: e.message }; }
});
// Busca archivos por nombre dentro de una carpeta (y sus subcarpetas).
ipcMain.handle('find-files', async (_e, names) => {
  const r = await dialog.showOpenDialog(win, { title: 'Carpeta donde están los sonidos', properties: ['openDirectory'] });
  if (r.canceled) return null;
  const want = new Set(names.map(n => n.toLowerCase())); const found = {};
  const walk = (d, depth) => { if (depth > 6) return; let list = []; try { list = fs.readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of list) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p, depth + 1); else if (want.has(e.name.toLowerCase())) { const orig = names.find(n => n.toLowerCase() === e.name.toLowerCase()); if (!found[orig]) found[orig] = p; } } };
  walk(r.filePaths[0], 0);
  return found;
});

ipcMain.handle('app-info', () => ({ version: app.getVersion() }));

// ---------- Integraciones (v0.8): OSC, HTTP, QLC+, programas, voz, pantalla de vídeo ----------
const integ = require('./integrations');
const toUI = (ch, data) => { if (win && !win.isDestroyed()) win.webContents.send(ch, data); };
const osc = new integ.Osc((m) => toUI('osc-in', m));
const qlc = new integ.Qlc((info) => toUI('qlc-info', info));
ipcMain.handle('osc-send', (_e, o) => osc.send(o.host, o.port, o.address, o.args));
ipcMain.handle('osc-listen', (_e, port) => osc.listen(port));
ipcMain.handle('http-request', (_e, o) => integ.httpRequest(o));
ipcMain.handle('qlc-connect', (_e, host) => qlc.connect(host));
ipcMain.handle('qlc-close', () => { qlc.close(); return qlc.info(); });
ipcMain.handle('qlc-info', () => qlc.info());
ipcMain.handle('qlc-run', (_e, o) => qlc.run(o));
ipcMain.handle('run-program', (_e, o) => integ.runProgram(o, shell));
ipcMain.handle('tts-voices', () => integ.ttsVoices());
ipcMain.handle('tts-file', (_e, o) => integ.ttsFile(o, path.join(app.getPath('userData'), 'voz')));
ipcMain.handle('pick-file', async (_e, { title, filters }) => {
  const r = await dialog.showOpenDialog(win, { title: title || 'Elegir archivo', properties: ['openFile'], filters: filters || [] });
  return r.canceled ? null : r.filePaths[0];
});
ipcMain.handle('pick-media', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Vídeo o imagen', properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Vídeo e imágenes', extensions: ['mp4', 'webm', 'mkv', 'mov', 'm4v', 'ogv', ...IMG_EXT] }, { name: 'Todos', extensions: ['*'] }] });
  return r.canceled ? [] : r.filePaths;
});
// Grabaciones: se guardan en la carpeta del proyecto (o en Documentos si aún no se ha guardado).
// Plugin de Stream Deck: servidor local en 127.0.0.1:8091 (se abre al arrancar).
const sdServer = new StreamDeckServer({
  onCommand: (msg) => { if (win && !win.isDestroyed()) win.webContents.send('remote-cmd', msg); },
  onClients: (n) => { if (win && !win.isDestroyed()) win.webContents.send('sd-clients', n); },
});
app.whenReady().then(() => { if (!process.env.TSL_NO_SD) sdServer.start(Number(process.env.TSL_SD_PORT) || 8091); });
app.on('will-quit', () => { sdServer.stop(); try { globalShortcut.unregisterAll(); } catch {} });

// Teclas globales: funcionan aunque la ventana esté detrás o minimizada (teclados inalámbricos,
// punteros de presentaciones…). Cada entrada: { accel, cmd, id?, button? }. Devuelve las que Windows no deja usar.
ipcMain.handle('global-keys', (_e, list) => {
  try { globalShortcut.unregisterAll(); } catch {}
  const failed = [];
  for (const k of Array.isArray(list) ? list : []) {
    if (!k?.accel) continue;
    let ok = false;
    try { ok = globalShortcut.register(k.accel, () => { if (win && !win.isDestroyed()) win.webContents.send('remote-cmd', { cmd: k.cmd || 'trigger', id: k.id, button: k.button, from: 'Tecla global', global: true }); }); } catch { ok = false; }
    if (!ok) failed.push(k.accel);
  }
  return failed;
});
// El plugin va dentro del instalador (resources/streamdeck); abrirlo hace que Stream Deck lo instale.
const sdPluginFile = () => [path.join(process.resourcesPath || '', 'streamdeck', 'TerrorSoundLauncher.streamDeckPlugin'), path.join(__dirname, '..', 'vendor', 'streamdeck', 'TerrorSoundLauncher.streamDeckPlugin')].find(f => { try { return fs.existsSync(f); } catch { return false; } }) || null;
ipcMain.handle('sd-status', () => ({ running: !!sdServer.server, port: sdServer.port, error: sdServer.error, clients: sdServer.count(), plugin: !!sdPluginFile() }));
ipcMain.handle('sd-install', async () => { const f = sdPluginFile(); if (!f) return { ok: false }; const err = await shell.openPath(f); return { ok: !err, error: err }; });
// ---------- Asistente de programas complementarios (v0.15) ----------
// Comprueba qué tiene este PC y lo instala con un clic. IMPORTANTE: cuando la app empiece a usar otro
// programa externo, añádelo aquí (DEPS) para que el asistente de primera vez lo ofrezca.
const exists = (f) => { try { return !!f && fs.existsSync(f); } catch { return false; } };
const sdAppExe = () => PF.map(d => path.join(d, 'Elgato', 'StreamDeck', 'StreamDeck.exe')).find(exists) || null;
const sdPluginsDir = () => path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), 'Elgato', 'StreamDeck', 'Plugins');
const readVer = (f) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')).Version || ''; } catch { return ''; } };
const bundledSdVersion = () => readVer(path.join(__dirname, '..', 'streamdeck', 'com.sergiomoral.tsl.sdPlugin', 'manifest.json')) || (sdPluginFile() ? '?' : '');
const vbCableInstalled = () => { try { const d = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'drivers'); return fs.readdirSync(d).some(f => /^vbaudio_cable/i.test(f)); } catch { return false; } };
async function depsStatus() {
  const win32 = process.platform === 'win32' || !!process.env.TSL_FAKE_WIN;
  const evExe = everythingExe(); const sdApp = sdAppExe();
  const plugDir = path.join(sdPluginsDir(), 'com.sergiomoral.tsl.sdPlugin');
  const plugVer = readVer(path.join(plugDir, 'manifest.json')); const bundled = bundledSdVersion();
  return {
    win32,
    items: [
      { id: 'everything', name: 'Everything', why: 'Buscador de sonidos instantáneo (también en discos externos).', installed: !!evExe, recommended: true },
      { id: 'sdapp', name: 'Aplicación Stream Deck (Elgato)', why: 'Solo si tienes un Stream Deck: es el programa de Elgato para configurarlo.', installed: !!sdApp, recommended: false },
      { id: 'sdplugin', name: 'Plugin de Stream Deck', why: 'Lanzar botones, volumen y luces desde un Stream Deck.', installed: !!plugVer && (!bundled || bundled === '?' || plugVer === bundled), update: !!plugVer && bundled && bundled !== '?' && plugVer !== bundled, needs: sdApp ? '' : 'sdapp', available: !!sdPluginFile(), recommended: !!sdApp },
      { id: 'ftdi', name: 'Controlador de la interfaz DMX USB (FTDI)', why: 'Solo si usas focos DMX con un cable USB-DMX (DSD TECH, Enttec Open DMX…). Windows suele instalarlo solo al enchufar el cable.', installed: (await dmx.listPorts()).some(p => p.ftdi), recommended: false },
      { id: 'tailscale', name: 'Tailscale', why: 'Opcional: usar el mando del móvil sin la wifi del local (con datos) y abrir los botones de susto por persona a Internet.', installed: !!tailscaleExe(), recommended: false },
      { id: 'whatsapp', name: 'WhatsApp (aplicación del PC)', why: 'Opcional: con ella, «🟢 Los dos» de los botones de susto envía el saludo y el enlace solos a cada persona.', installed: await waDesktopInstalled(), recommended: false },
      { id: 'vbcable', name: 'Cable virtual (VB-Cable)', why: 'Opcional: una salida de audio virtual para mandar el sonido de la app a otro programa (OBS, grabación, videollamada).', installed: vbCableInstalled(), recommended: false, admin: true },
    ],
  };
}
const VBCABLE_ZIP = 'https://download.vb-audio.com/Download_CABLE/VBCABLE_Driver_Pack45.zip';
async function installVbCable() {
  try {
    const dir = path.join(os.tmpdir(), 'tsl-vbcable'); fs.mkdirSync(dir, { recursive: true });
    const zip = path.join(dir, 'vbcable.zip');
    const r = await net.fetch(VBCABLE_ZIP); if (!r.ok) throw new Error('HTTP ' + r.status);
    fs.writeFileSync(zip, Buffer.from(await r.arrayBuffer()));
    await new Promise((res, rej) => execFile('powershell', ['-NoProfile', '-Command', `Expand-Archive -LiteralPath '${zip}' -DestinationPath '${dir}' -Force`], { windowsHide: true }, (e) => e ? rej(e) : res()));
    const setup = path.join(dir, process.arch === 'x64' || process.arch === 'arm64' ? 'VBCABLE_Setup_x64.exe' : 'VBCABLE_Setup.exe');
    if (!exists(setup)) throw new Error('no está el instalador en el zip');
    // El instalador del controlador necesita permisos de administrador: Windows pedirá confirmación.
    await new Promise((res) => execFile('powershell', ['-NoProfile', '-Command', `Start-Process -FilePath '${setup}' -ArgumentList '-i','-h' -Verb RunAs -Wait`], { windowsHide: true, timeout: 10 * 60 * 1000 }, () => res()));
    return { ok: vbCableInstalled(), restart: true };
  } catch (e) { shell.openExternal('https://vb-audio.com/Cable/'); return { ok: false, web: true, error: e.message }; }
}
ipcMain.handle('deps-status', () => depsStatus());
ipcMain.handle('deps-install', async (_e, id) => {
  if (process.env.TSL_FAKE_WIN) return { ok: true, fake: true };
  if (id === 'everything') return installEverything();
  if (id === 'sdapp') { const ok = await winget('Elgato.StreamDeck'); if (!ok) shell.openExternal('https://www.elgato.com/downloads'); return { ok, web: !ok }; }
  if (id === 'sdplugin') {
    const f = sdPluginFile(); if (!f) return { ok: false, error: 'Esta copia no lleva el plugin' };
    if (!sdAppExe()) return { ok: false, error: 'Primero hace falta la aplicación Stream Deck' };
    const err = await shell.openPath(f); return { ok: !err, error: err, confirm: true };
  }
  if (id === 'vbcable') return installVbCable();
  if (id === 'tailscale') { const ok = await winget('Tailscale.Tailscale'); if (!ok) shell.openExternal('https://tailscale.com/download/windows'); return { ok, web: !ok }; }
  if (id === 'ftdi') { shell.openExternal('https://ftdichip.com/drivers/vcp-drivers/'); return { ok: false, web: true }; }
  if (id === 'whatsapp') { const ok = await new Promise((resolve) => execFile('winget', ['install', '--id', '9NKSQGP7F2NH', '-s', 'msstore', '--silent', '--accept-source-agreements', '--accept-package-agreements'], { windowsHide: true, timeout: 15 * 60 * 1000 }, (err, out) => resolve(!err || /already installed|ya está instalado/i.test(String(out || ''))))); if (!ok) shell.openExternal('https://www.whatsapp.com/download'); return { ok, web: !ok }; }
  return { ok: false, error: 'desconocido' };
});
// Recordar si el asistente ya se mostró (y con qué versión de la lista).
const assistantPath = () => path.join(app.getPath('userData'), 'asistente.json');
ipcMain.handle('assistant-get', () => { try { return JSON.parse(fs.readFileSync(assistantPath(), 'utf8')); } catch { return {}; } });
ipcMain.handle('assistant-set', (_e, o) => { try { fs.writeFileSync(assistantPath(), JSON.stringify(o || {})); } catch {} return true; });
// Stream Deck: la orden para la acción «Abrir» y los iconos de los botones (PNG 288×288).
ipcMain.handle('streamdeck-info', () => ({ exe: process.execPath, packaged: app.isPackaged, app: app.isPackaged ? '' : path.join(__dirname, '..') }));
ipcMain.handle('save-sd-icon', async (_e, { projectFile, name, data }) => {
  try {
    const base = projectFile ? path.dirname(projectFile) : path.join(app.getPath('documents'), 'Terror Sound Launcher');
    const dir = path.join(base, 'iconos Stream Deck'); fs.mkdirSync(dir, { recursive: true });
    const f = path.join(dir, safeName(name || 'boton') + '.png');
    fs.writeFileSync(f, Buffer.from(String(data).replace(/^data:image\/png;base64,/, ''), 'base64'));
    shell.showItemInFolder(f); return { path: f };
  } catch (e) { return { error: e.message }; }
});
ipcMain.handle('save-recording', async (_e, { projectFile, name, data }) => {
  try {
    const base = projectFile ? path.dirname(projectFile) : path.join(app.getPath('documents'), 'Terror Sound Launcher');
    const dir = path.join(base, 'grabaciones'); fs.mkdirSync(dir, { recursive: true });
    let f = path.join(dir, safeName(name || 'grabación') + '.webm'); let k = 2;
    while (fs.existsSync(f)) f = path.join(dir, `${safeName(name || 'grabación')} (${k++}).webm`);
    fs.writeFileSync(f, Buffer.from(data));
    return { path: f };
  } catch (e) { return { error: e.message }; }
});
// Pantalla de vídeo e imágenes: una ventana sin bordes a pantalla completa en el monitor o proyector elegido.
let screenWin = null; let screenDisplay = -1;
const displays = () => screen.getAllDisplays().map((d, i) => ({ index: i, id: d.id, label: `Pantalla ${i + 1}${d.id === screen.getPrimaryDisplay().id ? ' (principal)' : ''} · ${d.size.width}×${d.size.height}`, primary: d.id === screen.getPrimaryDisplay().id }));
function openScreen(index) {
  const all = screen.getAllDisplays();
  const d = all[index] || all.find(x => x.id !== screen.getPrimaryDisplay().id) || all[0];
  if (screenWin && !screenWin.isDestroyed() && screenDisplay === all.indexOf(d)) { if (screenWin.isMinimized()) screenWin.restore(); screenWin.showInactive(); screenWin.moveTop(); return Promise.resolve(screenWin); }
  if (screenWin && !screenWin.isDestroyed()) screenWin.destroy();
  screenDisplay = all.indexOf(d);
  // En la misma pantalla que el programa: ventana (no tapa los botones); en otra: pantalla completa.
  const same = win && screen.getDisplayMatching(win.getBounds()).id === d.id;
  const b = same ? { x: d.workArea.x + Math.round(d.workArea.width * 0.55), y: d.workArea.y + 20, width: Math.round(d.workArea.width * 0.42), height: Math.round(d.workArea.width * 0.42 * 9 / 16) } : d.bounds;
  screenWin = new BrowserWindow({ ...b, frame: same, fullscreen: !same, backgroundColor: '#000000', title: 'Pantalla — Terror Sound Launcher', autoHideMenuBar: true, show: false, skipTaskbar: !same,
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'screen-preload.js'), contextIsolation: true, nodeIntegration: false, autoplayPolicy: 'no-user-gesture-required', backgroundThrottling: false } });
  // En la misma pantalla el vídeo se queda SIEMPRE delante del programa (aunque sigas pulsando botones).
  if (same) screenWin.setAlwaysOnTop(true, 'floating');
  screenWin.on('closed', () => { screenWin = null; screenDisplay = -1; toUI('screen-state', []); });
  return screenWin.loadFile(path.join(__dirname, 'screen', 'index.html')).then(() => { screenWin.showInactive(); screenWin.moveTop(); if (win) win.focus(); if (same) screenWin.moveTop(); return screenWin; });
}
ipcMain.handle('screen-displays', () => displays());
ipcMain.handle('screen-cmd', async (_e, c) => {
  try {
    if (c.op === 'close') { if (screenWin && !screenWin.isDestroyed()) screenWin.destroy(); return { ok: true }; }
    if (c.op === 'black' || c.op === 'stop' || c.op === 'pause') { if (screenWin && !screenWin.isDestroyed()) screenWin.webContents.send('screen-cmd', c); return { ok: true }; }
    const w = await openScreen(Number(c.display ?? -1));
    w.webContents.send('screen-cmd', c); return { ok: true };
  } catch (e) { return { error: e.message }; }
});
ipcMain.on('screen-ended', (_e, id) => toUI('screen-ended', id));
ipcMain.on('screen-state', (_e, ids) => toUI('screen-state', ids));

// ---------- Mando móvil ----------
ipcMain.handle('remote-start', async (_e, opts) => {
  try { return await remote.start(opts); }
  catch (e) {
    const msg = e.code === 'EADDRINUSE' ? `El puerto ${opts.port} está ocupado por otro programa. Elige otro.` : e.message;
    return { error: msg };
  }
});
ipcMain.handle('remote-stop', async () => { await remote.stop(); return { running: false }; });
ipcMain.handle('remote-info', async (_e, host) => (remote.running ? remote.info(host) : { running: false }));
ipcMain.on('remote-state', (_e, st) => { remote.setState(st); sdServer.setState(st); });
ipcMain.on('remote-status', (_e, st) => { remote.setStatus(st); sdServer.setStatus(st); });
ipcMain.on('remote-send', (_e, msg) => remote.broadcast(msg));
ipcMain.on('remote-images', (_e, map) => remote.setImages(map));

// ---------- Botones de susto por persona (v0.19) ----------
// Servidor aparte (8092) con una página de un solo botón por enlace. Ver src/susto-server.js.
const susto = new SustoServer({ onTrigger: (l) => { if (win && !win.isDestroyed()) win.webContents.send('remote-cmd', { cmd: 'susto', id: l.itemId, mode: l.mode, from: '📲 ' + (l.person || l.label || 'Enlace') }); } });
const SUSTO_PORT = Number(process.env.TSL_SUSTO_PORT) || 8092;
ipcMain.handle('susto-token', () => newToken());
ipcMain.handle('susto-set', async (_e, list, admin) => {
  susto.setLinks(list); susto.setAdmin(admin);
  const want = (list || []).some(l => l && l.on !== false);
  if (want) await susto.start(SUSTO_PORT); else await susto.stop();
  return { running: susto.running, port: susto.port, error: susto.error };
});
// WhatsApp «Los dos» (v0.21): abre la app de WhatsApp del PC en el chat de esa persona con cada mensaje escrito
// y pulsa Intro por ti (primero el saludo y después el enlace). Si la app no está, el renderer abre un solo mensaje.
const waLog = [];
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const psRun = (script) => new Promise((resolve) => execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, timeout: 15000 }, (err, out) => resolve(err ? '' : String(out || '').trim())));
async function waDesktopInstalled() {
  if (process.env.TSL_FAKE_WA) return process.env.TSL_FAKE_WA === '1';
  if (process.platform !== 'win32') return false;
  return /whatsapp/i.test(await new Promise((resolve) => execFile('reg', ['query', 'HKCR\\whatsapp', '/ve'], { windowsHide: true, timeout: 5000 }, (err, out) => resolve(err ? '' : String(out || '')))));
}
// Pone delante la ventana de WhatsApp (por su proceso, no por el título) y pulsa Intro.
const WA_ENTER = "$w=New-Object -ComObject WScript.Shell; $p=Get-Process | Where-Object { $_.ProcessName -like 'WhatsApp*' -and $_.MainWindowHandle -ne 0 } | Select-Object -First 1; if($p -and $w.AppActivate($p.Id)){ Start-Sleep -Milliseconds 400; $w.SendKeys('~'); 'ok' } else { 'no' }";
ipcMain.handle('wa-send-both', async (_e, phone, msgs) => {
  phone = String(phone || '').replace(/[^0-9]/g, ''); msgs = (Array.isArray(msgs) ? msgs : []).map(String).filter(Boolean).slice(0, 4);
  if (!phone || !msgs.length || !(await waDesktopInstalled())) return { ok: false, reason: 'noapp' };
  let sent = 0;
  for (const [i, text] of msgs.entries()) {
    const url = `whatsapp://send?phone=${phone}&text=${encodeURIComponent(text)}`;
    if (process.env.TSL_FAKE_WA) { waLog.push(url); sent++; continue; }
    try { await shell.openExternal(url); } catch (e) { return { ok: false, sent, error: e.message }; }
    await sleep(i === 0 ? 3500 : 2000); // la primera vez WhatsApp puede tardar en abrirse
    if ((await psRun(WA_ENTER)) !== 'ok') return { ok: false, sent, error: 'No se encontró la ventana de WhatsApp' };
    sent++; await sleep(1200);
  }
  if (win && !win.isDestroyed() && !process.env.TSL_FAKE_WA) win.focus();
  return { ok: true, sent };
});
if (process.env.TSL_TEST) global.__tslWaLog = waLog;
ipcMain.handle('susto-info', async () => ({ running: susto.running, port: susto.port, error: susto.error,
  networks: lanAddresses().map(a => ({ address: a.address, name: a.name })), presses: susto.presses.slice(0, 10) }));
ipcMain.handle('qr', async (_e, text) => QRCode.toDataURL(String(text || ''), { margin: 1, width: 300, color: { dark: '#000000', light: '#ffffff' } }));

// Tailscale: «Funnel» publica el servidor de sustos en Internet con una dirección https fija
// (https://<nombre-del-pc>.<red>.ts.net). Solo se abre el 8092: el mando completo sigue en la red privada.
const tailscaleExe = () => (process.env.TSL_FAKE_TS ? 'fake' : null) || PF.map(d => path.join(d, 'Tailscale', 'tailscale.exe')).find(exists)
  || (process.platform !== 'win32' && ['/usr/bin/tailscale', '/usr/local/bin/tailscale', '/Applications/Tailscale.app/Contents/MacOS/Tailscale'].find(exists)) || null;
const tsRun = (args, timeout = 20000) => new Promise((resolve) => {
  const exe = tailscaleExe(); if (!exe) return resolve({ code: -1, out: '', err: 'Tailscale no está instalado' });
  if (exe === 'fake') return resolve(fakeTs(args));
  const child = execFile(exe, args, { windowsHide: true, timeout, maxBuffer: 8 * 1024 * 1024 }, (err, stdout, stderr) => resolve({ code: err ? (typeof err.code === 'number' ? err.code : -1) : 0, out: String(stdout || '') + String(stderr || ''), err: err && err.message }));
  // Si Tailscale pide activar Funnel en la web, devuelve ya el enlace (no hace falta esperar).
  let buf = ''; const look = (d) => { buf += d; const m = buf.match(/https:\/\/login\.tailscale\.com\/\S+/); if (m) { try { child.kill(); } catch {} resolve({ code: 1, out: buf, enableUrl: m[0] }); } };
  child.stdout?.on('data', look); child.stderr?.on('data', look);
});
// Para las pruebas automáticas (TSL_FAKE_TS=1): un Tailscale de mentira.
const fakeTsState = { funnel: false };
function fakeTs(args) {
  if (args[0] === 'status') return { code: 0, out: JSON.stringify({ BackendState: 'Running', Self: { DNSName: 'mi-pc.ejemplo.ts.net.', TailscaleIPs: ['100.100.1.2'] } }) };
  if (args[0] === 'funnel' && args.includes('off')) { fakeTsState.funnel = false; return { code: 0, out: '' }; }
  if (args[0] === 'funnel' && args[1] === 'status') return { code: 0, out: fakeTsState.funnel ? JSON.stringify({ AllowFunnel: { 'mi-pc.ejemplo.ts.net:443': true } }) : '{}' };
  if (args[0] === 'funnel') { fakeTsState.funnel = true; return { code: 0, out: 'Available on the internet: https://mi-pc.ejemplo.ts.net/' }; }
  return { code: 1, out: '' };
}
async function tailscaleStatus() {
  if (!tailscaleExe()) return { installed: false };
  const st = await tsRun(['status', '--json']); let j = {}; try { j = JSON.parse(st.out.slice(st.out.indexOf('{'))); } catch {}
  const dns = String(j.Self?.DNSName || '').replace(/\.$/, '');
  const fs2 = await tsRun(['funnel', 'status', '--json']); let funnel = false;
  try { const fj = JSON.parse(fs2.out.slice(fs2.out.indexOf('{'))); funnel = !!(fj.AllowFunnel && Object.values(fj.AllowFunnel).some(Boolean)); } catch {}
  return { installed: true, running: j.BackendState === 'Running', state: j.BackendState || '', dns, ip: j.Self?.TailscaleIPs?.[0] || '', funnel, publicBase: dns && funnel ? `https://${dns}` : '' };
}
ipcMain.handle('tailscale-status', () => tailscaleStatus());
ipcMain.handle('tailscale-funnel', async (_e, on) => {
  if (!tailscaleExe()) return { ok: false, error: 'Tailscale no está instalado en este PC.' };
  if (!on) { const r = await tsRun(['funnel', '--https=443', 'off']); return { ok: r.code === 0, out: r.out, ...(await tailscaleStatus()) }; }
  if (!susto.running) await susto.start(SUSTO_PORT);
  const r = await tsRun(['funnel', '--bg', String(susto.port)], 30000);
  if (r.enableUrl) { shell.openExternal(r.enableUrl); return { ok: false, needEnable: true, url: r.enableUrl }; }
  const st = await tailscaleStatus();
  return { ok: r.code === 0 && st.funnel, out: r.out.slice(0, 600), error: r.code ? (r.out || r.err || '').slice(0, 300) : '', ...st };
});

// Evita que el PC apague la pantalla o se suspenda durante el espectáculo.
ipcMain.handle('keep-awake', (_e, on) => {
  if (on && sleepBlock === null) sleepBlock = powerSaveBlocker.start('prevent-display-sleep');
  if (!on && sleepBlock !== null) { powerSaveBlocker.stop(sleepBlock); sleepBlock = null; }
  return sleepBlock !== null;
});
// Al cerrar: para las luces (las deja como estaban) y devuelve la tarjeta a su salida anterior.
let quitting = false;
app.on('before-quit', (e) => {
  remote.stop(); susto.stop();
  if (quitting) return;
  quitting = true;
  hue.stopAll(true);
  if (audioRestore && process.platform === 'win32') {
    e.preventDefault();
    winAudio.setDefault(audioRestore.id).catch(() => {}).finally(() => { audioRestore = null; setTimeout(() => app.quit(), 300); });
  } else if (hue.pending.size) { e.preventDefault(); setTimeout(() => app.quit(), 800); }
});
