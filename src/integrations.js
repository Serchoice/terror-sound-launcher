// Integraciones con otros aparatos y programas: OSC, HTTP, QLC+, ejecutar programas, voz (texto a voz)
// y la pantalla de vídeo/imágenes. Todo lo que sale a la red pasa por aquí (proceso principal).
// © Sergio Moral. Todos los derechos reservados.
const dgram = require('dgram');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');
const WebSocket = require('ws');

// ---------------- OSC (UDP) ----------------
const pad4 = (b) => Buffer.concat([b, Buffer.alloc((4 - (b.length % 4)) % 4 || 0)]);
const oscStr = (s) => { const b = Buffer.from(String(s) + '\0', 'utf8'); return pad4(b); };
// Argumentos escritos como texto: 1 → entero, 0.5 → decimal, «hola» → texto, true/false.
function parseArgs(text) {
  const out = []; const re = /"([^"]*)"|(\S+)/g; let m;
  while ((m = re.exec(String(text || '')))) {
    if (m[1] != null) { out.push({ t: 's', v: m[1] }); continue; }
    const v = m[2];
    if (/^-?\d+$/.test(v)) out.push({ t: 'i', v: Number(v) });
    else if (/^-?\d*\.\d+$/.test(v)) out.push({ t: 'f', v: Number(v) });
    else if (v === 'true' || v === 'false') out.push({ t: v === 'true' ? 'T' : 'F' });
    else out.push({ t: 's', v });
  }
  return out;
}
function oscEncode(address, args) {
  const parts = [oscStr(address), oscStr(',' + args.map(a => a.t).join(''))];
  for (const a of args) {
    if (a.t === 'i') { const b = Buffer.alloc(4); b.writeInt32BE(a.v | 0); parts.push(b); }
    else if (a.t === 'f') { const b = Buffer.alloc(4); b.writeFloatBE(a.v); parts.push(b); }
    else if (a.t === 's') parts.push(oscStr(a.v));
  }
  return Buffer.concat(parts);
}
function oscDecode(buf) {
  const readStr = (o) => { let e = o; while (e < buf.length && buf[e] !== 0) e++; const s = buf.toString('utf8', o, e); return [s, (e + 4) & ~3]; };
  if (buf.toString('utf8', 0, 7) === '#bundle') {
    const msgs = []; let o = 16;
    while (o + 4 <= buf.length) { const n = buf.readInt32BE(o); o += 4; msgs.push(...oscDecode(buf.subarray(o, o + n))); o += n; }
    return msgs;
  }
  let [address, o] = readStr(0); let tags = ',';
  if (o < buf.length) [tags, o] = readStr(o);
  const args = [];
  for (const t of tags.slice(1)) {
    if (t === 'i') { args.push(buf.readInt32BE(o)); o += 4; }
    else if (t === 'f') { args.push(buf.readFloatBE(o)); o += 4; }
    else if (t === 's') { let s; [s, o] = readStr(o); args.push(s); }
    else if (t === 'T') args.push(true); else if (t === 'F') args.push(false);
  }
  return [{ address, args }];
}
class Osc {
  constructor(onMessage) { this.onMessage = onMessage; this.sock = null; this.port = 0; this.tx = dgram.createSocket('udp4'); }
  send(host, port, address, argText) {
    return new Promise((res) => {
      if (!address || !address.startsWith('/')) return res({ error: 'La dirección OSC empieza por «/», por ejemplo /luces/1' });
      const msg = oscEncode(address, parseArgs(argText));
      this.tx.send(msg, Number(port) || 8000, host || '127.0.0.1', (e) => res(e ? { error: e.message } : { ok: true }));
    });
  }
  listen(port) {
    this.close();
    if (!port) return { ok: true, port: 0 };
    return new Promise((res) => {
      const s = dgram.createSocket('udp4');
      s.on('message', (m, r) => { try { for (const x of oscDecode(m)) this.onMessage({ ...x, from: r.address }); } catch {} });
      s.once('error', (e) => { this.sock = null; res({ error: e.message }); });
      s.bind(Number(port), () => { this.sock = s; this.port = Number(port); res({ ok: true, port: this.port }); });
    });
  }
  close() { if (this.sock) { try { this.sock.close(); } catch {} } this.sock = null; this.port = 0; }
}

// ---------------- HTTP ----------------
async function httpRequest({ url, method = 'GET', body = '', headers = '' }) {
  try {
    if (!/^https?:\/\//i.test(url || '')) return { error: 'La dirección debe empezar por http:// o https://' };
    const h = {}; for (const line of String(headers || '').split('\n')) { const i = line.indexOf(':'); if (i > 0) h[line.slice(0, i).trim()] = line.slice(i + 1).trim(); }
    const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 6000);
    const r = await fetch(url, { method, headers: h, body: ['GET', 'HEAD'].includes(method) ? undefined : body, signal: ctl.signal });
    clearTimeout(t);
    return { ok: r.ok, status: r.status, text: (await r.text()).slice(0, 300) };
  } catch (e) { return { error: e.name === 'AbortError' ? 'sin respuesta en 6 s' : e.message }; }
}

// ---------------- QLC+ (acceso web por WebSocket) ----------------
class Qlc {
  constructor(onChange) { this.onChange = onChange; this.ws = null; this.url = ''; this.functions = []; this.widgets = []; this.pending = []; this.connected = false; }
  connect(host) {
    this.close();
    host = String(host || '127.0.0.1').trim().replace(/^wss?:\/\//, '').replace(/\/.*$/, '');
    if (!/:\d+$/.test(host)) host += ':9999';
    this.url = `ws://${host}/qlcplusWS`;
    return new Promise((res) => {
      let done = false; const fin = (v) => { if (!done) { done = true; res(v); } };
      const ws = new WebSocket(this.url, { handshakeTimeout: 4000 });
      this.ws = ws;
      ws.on('open', () => { this.connected = true; this.send('QLC+API|getFunctionsList'); this.send('QLC+API|getWidgetsList'); this.onChange(this.info()); fin({ ok: true }); });
      ws.on('message', (d) => this.handle(String(d)));
      ws.on('error', (e) => fin({ error: `No se puede conectar con QLC+ en ${host}. Ábrelo con la opción «-w» (acceso web) o actívalo en sus ajustes. (${e.message})` }));
      ws.on('close', () => { if (this.ws === ws) { this.connected = false; this.onChange(this.info()); } });
    });
  }
  handle(msg) {
    const p = msg.split('|');
    if (p[0] === 'QLC+API' && p[1] === 'getFunctionsList') { this.functions = []; for (let i = 2; i + 1 < p.length; i += 2) this.functions.push({ id: p[i], name: p[i + 1] }); this.onChange(this.info()); }
    else if (p[0] === 'QLC+API' && p[1] === 'getWidgetsList') { this.widgets = []; for (let i = 2; i + 1 < p.length; i += 2) this.widgets.push({ id: p[i], name: p[i + 1] }); this.onChange(this.info()); }
  }
  send(text) { if (this.ws && this.ws.readyState === 1) { this.ws.send(text); return true; } return false; }
  // acción: start | stop | toggle (funciones), o valor 0–255 de un widget de la consola virtual.
  run({ mode, id, action, value }) {
    if (!this.connected) return { error: 'QLC+ no está conectado (Más › QLC+)' };
    if (mode === 'widget') return this.send(`${id}|${Math.max(0, Math.min(255, Number(value) || 0))}`) ? { ok: true } : { error: 'sin conexión' };
    const on = action === 'stop' ? 0 : 1;
    if (action === 'toggle') { this.send(`QLC+API|getFunctionStatus|${id}`); }
    return this.send(`QLC+API|setFunctionStatus|${id}|${on}`) ? { ok: true } : { error: 'sin conexión' };
  }
  info() { return { connected: this.connected, url: this.url, functions: this.functions, widgets: this.widgets }; }
  close() { if (this.ws) { try { this.ws.terminate(); } catch {} } this.ws = null; this.connected = false; }
}

// ---------------- Ejecutar un programa ----------------
function splitArgs(s) { const out = []; const re = /"([^"]*)"|(\S+)/g; let m; while ((m = re.exec(String(s || '')))) out.push(m[1] ?? m[2]); return out; }
async function runProgram({ file, args }, shell) {
  try {
    if (!file || !fs.existsSync(file)) return { error: 'No se encuentra: ' + (file || '(vacío)') };
    if (/\.(exe|com)$/i.test(file)) { const c = spawn(file, splitArgs(args), { detached: true, stdio: 'ignore', cwd: path.dirname(file) }); c.on('error', () => {}); c.unref(); return { ok: true }; }
    if (/\.(bat|cmd)$/i.test(file)) { const c = spawn('cmd.exe', ['/c', file, ...splitArgs(args)], { detached: true, stdio: 'ignore', cwd: path.dirname(file), windowsHide: true }); c.on('error', () => {}); c.unref(); return { ok: true }; }
    const err = await shell.openPath(file); // accesos directos, vídeos (VLC), documentos…
    return err ? { error: err } : { ok: true };
  } catch (e) { return { error: e.message }; }
}

// ---------------- Voz (texto a voz) ----------------
// En Windows usa las voces instaladas (System.Speech) y guarda un WAV en caché, que se reproduce
// como cualquier sonido: así la voz sale por la salida y los altavoces que elijas.
const PS = (script) => ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-EncodedCommand', Buffer.from(script, 'utf16le').toString('base64')];
function ttsVoices() {
  return new Promise((res) => {
    if (process.platform !== 'win32') return res([]);
    execFile('powershell.exe', PS('Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.GetInstalledVoices() | Where-Object { $_.Enabled } | ForEach-Object { $_.VoiceInfo.Name + "|" + $_.VoiceInfo.Culture.Name }'), { windowsHide: true, timeout: 15000 }, (e, out) => {
      res(e ? [] : String(out).split(/\r?\n/).filter(Boolean).map(l => { const [name, lang] = l.split('|'); return { name, lang }; }));
    });
  });
}
function ttsFile({ text, voice = '', rate = 0 }, cacheDir) {
  return new Promise((res) => {
    text = String(text || '').slice(0, 2000);
    if (!text.trim()) return res({ error: 'Escribe el texto que debe decir' });
    fs.mkdirSync(cacheDir, { recursive: true });
    const out = path.join(cacheDir, crypto.createHash('sha1').update(`${voice}|${rate}|${text}`).digest('hex').slice(0, 16) + '.wav');
    if (fs.existsSync(out) && fs.statSync(out).size > 44) return res({ path: out });
    const env = { ...process.env, TSL_TEXT: text, TSL_VOICE: voice, TSL_RATE: String(Math.max(-10, Math.min(10, Math.round(Number(rate) || 0)))), TSL_OUT: out };
    if (process.platform === 'win32') {
      const script = 'Add-Type -AssemblyName System.Speech; $s = New-Object System.Speech.Synthesis.SpeechSynthesizer; if ($env:TSL_VOICE) { try { $s.SelectVoice($env:TSL_VOICE) } catch {} }; $s.Rate = [int]$env:TSL_RATE; $s.Volume = 100; $s.SetOutputToWaveFile($env:TSL_OUT); $s.Speak($env:TSL_TEXT); $s.Dispose()';
      execFile('powershell.exe', PS(script), { env, windowsHide: true, timeout: 60000 }, (e) => res(e || !fs.existsSync(out) ? { error: 'No se pudo generar la voz: ' + (e?.message || '') } : { path: out }));
    } else {
      // Linux / pruebas: espeak-ng si está instalado.
      execFile('espeak-ng', ['-v', 'es', '-w', out, text], { timeout: 30000 }, (e) => res(e ? { error: 'La voz necesita Windows (o espeak-ng en Linux).' } : { path: out }));
    }
  });
}

module.exports = { Osc, Qlc, httpRequest, runProgram, ttsVoices, ttsFile, parseArgs, oscEncode, oscDecode };
