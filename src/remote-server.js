// Servidor del mando móvil (Android e iPhone, desde el navegador).
// © Sergio Moral. Todos los derechos reservados.
//
// Sirve una página web en la red local y un WebSocket. El móvil se conecta
// escaneando un código QR que lleva la clave de acceso.
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { WebSocketServer } = require('ws');
const QRCode = require('qrcode');

const STATIC = path.join(__dirname, 'remote');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.json': 'application/manifest+json', '.woff2': 'font/woff2' };

function lanAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family === 'IPv4' && !a.internal) out.push({ name, address: a.address });
    }
  }
  // Prioriza redes domésticas típicas (192.168.x.x) frente a adaptadores virtuales.
  out.sort((a, b) => (/^(192\.168\.|172\.20\.10\.)/.test(b.address) - /^(192\.168\.|172\.20\.10\.)/.test(a.address)) || (/virtual|vmware|vbox|hyper-v|wsl/i.test(a.name) - /virtual|vmware|vbox|hyper-v|wsl/i.test(b.name)));
  return out;
}

// Nombre amable de cada red. La zona wifi del iPhone usa 172.20.10.x; la de Android suele ser 192.168.43.x u otra privada.
// Tailscale (red privada entre tus dispositivos) usa direcciones 100.64.0.0–100.127.255.255:
// con ella el mando funciona también con datos móviles, sin abrir nada a Internet.
const isTailscale = (a) => /tailscale/i.test(a.name) || /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(a.address);
function netLabel(a) {
  if (isTailscale(a)) return `Tailscale · funciona con datos móviles (${a.name})`;
  if (a.address.startsWith('172.20.10.')) return `Zona wifi de un iPhone (${a.name})`;
  if (a.address.startsWith('192.168.43.') || a.address.startsWith('192.168.137.')) return `Zona wifi de un móvil Android o del PC (${a.name})`;
  if (/^(169\.254\.)/.test(a.address)) return `Sin red (${a.name})`;
  return a.name;
}
function safeEqual(a, b) {
  const x = Buffer.from(String(a)); const y = Buffer.from(String(b));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

class RemoteServer {
  constructor({ onCommand, onClients, version }) {
    this.version = version || '';
    this.images = new Map(); // id del botón → ruta de su imagen (solo se sirven estas)
    this.onCommand = onCommand;
    this.onClients = onClients || (() => {});
    this.server = null; this.wss = null;
    this.port = 8090; this.key = '';
    this.state = null; this.status = null;
    this.failures = new Map();
  }
  get running() { return !!this.server; }

  async start({ port, key }) {
    await this.stop();
    this.port = Number(port) || 8090;
    this.key = String(key || '');
    if (this.key.length < 4) throw new Error('La clave debe tener al menos 4 caracteres.');
    const server = http.createServer((req, res) => this.serve(req, res));
    const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
    server.on('upgrade', (req, socket, head) => {
      if (!req.url.startsWith('/ws')) return socket.destroy();
      wss.handleUpgrade(req, socket, head, (ws) => this.connection(ws, req));
    });
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(this.port, '0.0.0.0', resolve);
    });
    this.server = server; this.wss = wss;
    return this.info();
  }

  async stop() {
    if (this.wss) { for (const c of this.wss.clients) c.terminate(); this.wss.close(); }
    if (this.server) await new Promise(r => this.server.close(() => r()));
    this.server = null; this.wss = null; this.onClients(0);
  }

  // host: la red elegida para el QR (wifi del local, zona wifi del móvil, cable…).
  async info(host) {
    const addrs = lanAddresses();
    if (!host || !addrs.some(a => a.address === host)) host = addrs[0]?.address || '127.0.0.1';
    const url = `http://${host}:${this.port}/?k=${encodeURIComponent(this.key)}`;
    const qr = await QRCode.toDataURL(url, { margin: 1, width: 360, color: { dark: '#000000', light: '#ffffff' } });
    return { running: this.running, port: this.port, url, qr, host, networks: addrs.map(a => ({ address: a.address, name: a.name, label: netLabel(a) })),
      addresses: addrs.map(a => `http://${a.address}:${this.port}/`), clients: this.clientCount() };
  }
  clientCount() { return this.wss ? [...this.wss.clients].filter(c => c.authed).length : 0; }

  setImages(map) { this.images = new Map(Object.entries(map || {})); }
  serve(req, res) {
    const u = new URL(req.url, 'http://x');
    let p = decodeURIComponent(u.pathname);
    // Imágenes de los botones: solo con la clave y solo las del proyecto abierto.
    if (p.startsWith('/img/')) {
      const f = this.images.get(p.slice(5));
      if (!safeEqual(u.searchParams.get('k') || '', this.key) || !f || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
      const ext = path.extname(f).toLowerCase();
      const type = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.bmp': 'image/bmp', '.svg': 'image/svg+xml' }[ext] || 'application/octet-stream';
      res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'private, max-age=86400', 'X-Content-Type-Options': 'nosniff' });
      return fs.createReadStream(f).pipe(res);
    }
    // API sencilla para Stream Deck (plugins «Web Requests», «API Ninja»…): GET o POST con la clave.
    //   /api/boton/<id>[?b=derecho]  /api/parar  /api/fundir  /api/go
    if (p.startsWith('/api/')) {
      const ip = req.socket.remoteAddress; const f = this.failures.get(ip) || { n: 0, until: 0 };
      const json = (code, o) => { res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(o)); };
      if (Date.now() < f.until) return json(429, { ok: false, error: 'espera' });
      if (!safeEqual(u.searchParams.get('k') || req.headers['x-tsl-key'] || '', this.key)) { f.n++; if (f.n >= 5) { f.until = Date.now() + 30000; f.n = 0; } this.failures.set(ip, f); return json(403, { ok: false, error: 'clave' }); }
      const parts = p.split('/').filter(Boolean); let msg = null;
      if (parts[1] === 'boton' && parts[2]) msg = { cmd: 'trigger', id: parts[2], button: /^(derecho|right)$/i.test(u.searchParams.get('b') || '') ? 'right' : 'left', from: 'Stream Deck' };
      else if (parts[1] === 'parar') msg = { cmd: 'stopAll' };
      else if (parts[1] === 'fundir') msg = { cmd: 'fadeAll' };
      else if (parts[1] === 'go') msg = { cmd: 'go' };
      if (!msg) return json(404, { ok: false, error: 'orden desconocida' });
      this.onCommand(msg); return json(200, { ok: true });
    }
    if (p === '/' || p === '') p = '/index.html';
    if (p === '/index.html') {
      // La página lleva la versión del programa: si el móvil tenía una antigua guardada, se recarga sola.
      const html = fs.readFileSync(path.join(STATIC, 'index.html'), 'utf8').replace(/__V__/g, this.version);
      res.writeHead(200, { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
      return res.end(html);
    }
    const file = path.normalize(path.join(STATIC, p));
    if (!file.startsWith(STATIC) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); return res.end('No encontrado'); }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'X-Content-Type-Options': 'nosniff' });
    fs.createReadStream(file).pipe(res);
  }

  connection(ws, req) {
    const ip = req.socket.remoteAddress;
    ws.authed = false;
    const timer = setTimeout(() => { if (!ws.authed) ws.close(4001, 'auth'); }, 8000);
    ws.on('message', (raw) => {
      let msg; try { msg = JSON.parse(raw); } catch { return; }
      if (!ws.authed) {
        const f = this.failures.get(ip) || { n: 0, until: 0 };
        if (Date.now() < f.until) return ws.close(4003, 'espera');
        if (msg.type === 'auth' && safeEqual(msg.key, this.key)) {
          ws.authed = true; clearTimeout(timer); this.failures.delete(ip);
          ws.send(JSON.stringify({ type: 'hello', app: 'Terror Sound Launcher', owner: 'Sergio Moral', version: this.version }));
          if (this.state) ws.send(JSON.stringify({ type: 'state', state: this.state }));
          if (this.status) ws.send(JSON.stringify({ type: 'status', status: this.status }));
          this.onClients(this.clientCount());
        } else {
          f.n++; if (f.n >= 5) { f.until = Date.now() + 30000; f.n = 0; }
          this.failures.set(ip, f);
          ws.send(JSON.stringify({ type: 'denied' })); ws.close(4001, 'auth');
        }
        return;
      }
      // ping del móvil cada segundo: se contesta con el estado actual (si el navegador del iPhone
      // se perdió algún mensaje, en un segundo vuelve a estar al día).
      if (msg.type === 'ping') { ws.send(JSON.stringify({ type: 'status', status: this.status || { players: [], waiting: [], playing: [] }, t: Date.now() })); return; }
      if (msg.type === 'log') { this.onCommand({ cmd: 'log', text: String(msg.text || '').slice(0, 300) }); return; }
      if (msg.type === 'cmd') this.onCommand(msg);
    });
    ws.on('close', () => { clearTimeout(timer); this.onClients(this.clientCount()); });
  }

  broadcast(obj) {
    if (!this.wss) return;
    const s = JSON.stringify(obj);
    for (const c of this.wss.clients) if (c.authed && c.readyState === 1) c.send(s);
  }
  setState(state) { this.state = state; this.broadcast({ type: 'state', state }); }
  setStatus(status) { this.status = status; this.broadcast({ type: 'status', status }); }
}

module.exports = { RemoteServer, lanAddresses };
