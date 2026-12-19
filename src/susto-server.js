// Botones de susto por persona (v0.19): cada persona abre SU enlace (o escanea su QR) en el navegador del
// móvil y ve un único botón grande que lanza un botón concreto del programa. No hace falta instalar nada.
// © Sergio Moral. Todos los derechos reservados.
//
// Va en un servidor aparte (puerto 8092) del mando completo (8090): así se puede abrir a Internet
// (Tailscale Funnel) sin dejar expuesto el mando entero. Cada enlace lleva una clave larga propia que
// solo sirve para su botón; si se cambia la clave, el enlace antiguo deja de funcionar.
const http = require('http');
const crypto = require('crypto');

const newToken = () => crypto.randomBytes(16).toString('base64url');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeColor = (c) => (/^#[0-9a-f]{6}$/i.test(c || '') ? c : '#bf190d');

function page(link) {
  const color = safeColor(link.color);
  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes">
<meta name="theme-color" content="#000000"><meta name="robots" content="noindex">
<title>${esc(link.label)}</title>
<style>
  html,body{margin:0;height:100%;background:#000;color:#eee;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none;overflow:hidden}
  main{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:env(safe-area-inset-top) 16px env(safe-area-inset-bottom);box-sizing:border-box}
  .who{font-size:15px;color:#999;letter-spacing:.06em;text-transform:uppercase;min-height:1em}
  button{width:min(80vw,80vh,420px);aspect-ratio:1;border-radius:50%;border:6px solid rgba(255,255,255,.18);background:radial-gradient(circle at 35% 30%,${color}ee,${color} 55%,#000 120%);
    color:#fff;font-size:clamp(28px,9vw,54px);font-weight:900;letter-spacing:.04em;text-shadow:0 2px 8px #000;box-shadow:0 0 60px ${color}88,inset 0 -10px 30px rgba(0,0,0,.45);touch-action:manipulation;cursor:pointer;-webkit-tap-highlight-color:transparent}
  button:active,button.hit{transform:scale(.94);filter:brightness(1.45)}
  button:disabled{filter:grayscale(1) brightness(.5)}
  .st{font-size:16px;min-height:1.4em;color:#bbb;text-align:center}
  .st.ok{color:#2ecc40}.st.err{color:#ff9900}
  footer{position:fixed;bottom:calc(6px + env(safe-area-inset-bottom));width:100%;text-align:center;font-size:11px;color:#555}
</style></head><body><main>
<div class="who">${esc(link.person || '')}</div>
<button id="b" type="button">${esc(link.label)}</button>
<div class="st" id="st">Pulsa el botón cuando toque</div>
</main><footer>Terror Sound Launcher · © Sergio Moral</footer>
<script>
const b=document.getElementById('b'),st=document.getElementById('st');let busy=0,lastT=0;
const show=(t,c)=>{st.textContent=t;st.className='st '+(c||'');};
async function press(){
  b.classList.add('hit');setTimeout(()=>b.classList.remove('hit'),180);
  if(navigator.vibrate)navigator.vibrate(60);
  busy++;show('Enviando…');
  try{const r=await fetch(location.pathname.replace(/\\/$/,'')+'/go',{method:'POST',cache:'no-store'});
    const j=await r.json().catch(()=>({}));
    if(r.ok&&j.ok)show('¡Hecho!','ok');else show(j.error||'No ha funcionado','err');
  }catch(e){show('Sin conexión con el ordenador','err');}
  finally{busy--;}
}
b.addEventListener('pointerdown',(e)=>{e.preventDefault();lastT=Date.now();press();});
b.addEventListener('click',()=>{if(Date.now()-lastT>800)press();});
// Comprueba de vez en cuando que el enlace sigue activo.
async function ping(){try{const r=await fetch(location.pathname.replace(/\\/$/,'')+'/estado',{cache:'no-store'});const j=await r.json();b.disabled=!j.on;if(!j.on)show('Este botón está desactivado ahora mismo','err');else if(st.classList.contains('err'))show('Pulsa el botón cuando toque');}catch(e){show('Sin conexión con el ordenador','err');}}
setInterval(ping,5000);
</script></body></html>`;
}

class SustoServer {
  constructor({ onTrigger }) {
    this.onTrigger = onTrigger;
    this.links = new Map(); // token -> { id, person, label, color, itemId, on }
    this.server = null; this.port = 8092; this.error = '';
    this.failures = new Map();
    this.presses = []; // últimas pulsaciones (para el diálogo)
  }
  get running() { return !!this.server; }
  setLinks(list) {
    this.links = new Map((Array.isArray(list) ? list : []).filter(l => l && typeof l.token === 'string' && l.token.length >= 16).map(l => [l.token, l]));
  }
  async start(port) {
    if (this.server && (!port || Number(port) === this.port)) return true;
    await this.stop();
    this.port = Number(port) || 8092;
    const server = http.createServer((req, res) => this.serve(req, res));
    try {
      await new Promise((resolve, reject) => { server.once('error', reject); server.listen(this.port, '0.0.0.0', resolve); });
      this.server = server; this.error = ''; return true;
    } catch (e) { this.error = e.code === 'EADDRINUSE' ? `El puerto ${this.port} está ocupado por otro programa.` : e.message; return false; }
  }
  async stop() { if (this.server) await new Promise(r => this.server.close(() => r())); this.server = null; }

  serve(req, res) {
    const head = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY' };
    const json = (code, o) => { res.writeHead(code, { ...head, 'Content-Type': 'application/json; charset=utf-8' }); res.end(JSON.stringify(o)); };
    let u; try { u = new URL(req.url, 'http://x'); } catch { res.writeHead(400); return res.end(); }
    const m = u.pathname.match(/^\/s\/([A-Za-z0-9_-]{16,64})(\/(go|estado))?\/?$/);
    if (u.pathname === '/' || u.pathname === '') { res.writeHead(200, { ...head, 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Terror Sound Launcher'); }
    if (!m) { res.writeHead(404, head); return res.end('No encontrado'); }
    const ip = req.headers['x-forwarded-for']?.split(',')[0].trim() || req.socket.remoteAddress;
    const f = this.failures.get(ip) || { n: 0, until: 0 };
    if (Date.now() < f.until) return json(429, { ok: false, error: 'Espera unos segundos' });
    const link = this.links.get(m[1]);
    if (!link) {
      f.n++; if (f.n >= 10) { f.until = Date.now() + 60000; f.n = 0; } this.failures.set(ip, f);
      if (m[3]) return json(404, { ok: false, error: 'Este enlace ya no existe' });
      res.writeHead(404, { ...head, 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('<!DOCTYPE html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="background:#000;color:#ccc;font-family:sans-serif;text-align:center;padding-top:30vh">Este enlace ya no existe.<br>Pide uno nuevo.</body>');
    }
    if (m[3] === 'estado') return json(200, { ok: true, on: link.on !== false });
    if (m[3] === 'go') {
      if (req.method !== 'POST') return json(405, { ok: false, error: 'Usa el botón' });
      if (link.on === false) return json(200, { ok: false, error: 'Este botón está desactivado ahora mismo' });
      this.presses.unshift({ id: link.id, t: Date.now() }); this.presses.length = Math.min(this.presses.length, 50);
      this.onTrigger(link);
      return json(200, { ok: true });
    }
    res.writeHead(200, { ...head, 'Content-Type': 'text/html; charset=utf-8', 'Content-Security-Policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'" });
    res.end(page(link));
  }
}

module.exports = { SustoServer, newToken };
