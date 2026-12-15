// Servidor local para el plugin de Stream Deck (v0.14). Solo escucha en 127.0.0.1 y rechaza conexiones que
// vengan de una página web (cabecera Origin http/https): así ninguna web abierta en el navegador puede lanzar
// sonidos. El plugin recibe la lista de botones y lo que está sonando, y manda órdenes (pulsar, mantener, parar…).
const http = require('http');
const { WebSocketServer } = require('ws');

const PORT = 8091;
class StreamDeckServer {
  constructor({ onCommand, onClients }) {
    this.onCommand = onCommand; this.onClients = onClients || (() => {});
    this.state = null; this.active = '';
    this.server = null; this.wss = null; this.port = PORT; this.error = null;
  }
  async start(port = PORT) {
    this.port = port;
    const server = http.createServer((_req, res) => { res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('Terror Sound Launcher · Stream Deck'); });
    const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 });
    server.on('upgrade', (req, socket, head) => {
      const origin = String(req.headers.origin || '');
      if (/^https?:/i.test(origin) && !/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/i.test(origin)) return socket.destroy();
      wss.handleUpgrade(req, socket, head, (ws) => this.connection(ws));
    });
    try {
      await new Promise((resolve, reject) => { server.once('error', reject); server.listen(port, '127.0.0.1', resolve); });
      this.server = server; this.wss = wss; this.error = null;
    } catch (e) { this.error = e.message; }
    return !this.error;
  }
  stop() { try { this.wss?.clients.forEach(c => c.terminate()); this.server?.close(); } catch {} this.server = null; this.wss = null; }
  count() { return this.wss ? this.wss.clients.size : 0; }
  connection(ws) {
    ws.send(JSON.stringify({ type: 'hello', app: 'Terror Sound Launcher' }));
    if (this.state) ws.send(JSON.stringify({ type: 'buttons', buttons: this.buttons() }));
    ws.send(JSON.stringify({ type: 'active', ids: this.activeIds() }));
    if (this.state) ws.send(JSON.stringify(this.levels()));
    this.onClients(this.count());
    ws.on('close', () => this.onClients(this.count()));
    ws.on('message', (raw) => {
      let m; try { m = JSON.parse(raw); } catch { return; }
      if (m.type === 'list') return ws.send(JSON.stringify({ type: 'buttons', buttons: this.buttons() }));
      if (m.type !== 'cmd') return;
      const ok = ['trigger', 'hold', 'release', 'stopAll', 'fadeAll', 'go', 'lightsNormal', 'master', 'lightCap'];
      if (!ok.includes(m.cmd)) return;
      const msg = { cmd: m.cmd, from: 'Stream Deck' };
      if (m.id) msg.id = String(m.id);
      if (m.button === 'right') msg.button = 'right';
      if (m.value != null) msg.value = Math.max(0, Math.min(100, Number(m.value) || 0));
      this.onCommand(msg);
    });
  }
  // Lista plana de botones (por categorías) para el menú del plugin.
  buttons() {
    const out = [];
    for (const c of this.state?.categories || []) for (const it of c.items || []) out.push({ id: it.id, name: it.name, cat: c.name, color: it.color, icon: it.icon || '', tag: it.tag || '', hold: !!it.hold, type: it.type });
    return out;
  }
  levels() { return { type: 'levels', master: this.state?.master ?? 100, light: this.state?.lightCap ?? 100, hue: !!this.state?.huePaired }; }
  activeIds() { return this.active ? this.active.split(',') : []; }
  broadcast(o) { if (!this.wss) return; const s = JSON.stringify(o); for (const c of this.wss.clients) if (c.readyState === 1) c.send(s); }
  setState(st) {
    const prev = JSON.stringify(this.buttons()); this.state = st;
    if (JSON.stringify(this.buttons()) !== prev) this.broadcast({ type: 'buttons', buttons: this.buttons() });
    this.broadcast(this.levels());
  }
  setStatus(st) {
    const ids = [...new Set([...(st?.playing || []).map(p => p.id), ...(st?.waiting || []).map(w => w.id || w)])].filter(Boolean).sort().join(',');
    if (ids !== this.active) { this.active = ids; this.broadcast({ type: 'active', ids: this.activeIds() }); }
  }
}
module.exports = { StreamDeckServer, PORT };
