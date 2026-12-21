// Botones de susto por persona (v0.19): un enlace o QR por persona, con un único botón grande que lanza
// un botón concreto del programa. Se abre en el navegador del móvil, sin instalar nada.
// Datos en el proyecto: project.phoneLinks = [{ id, person, phone, label, itemId, color, token, on, mode }]
// (mode: '' = vuelve a lanzar en cada pulsación aunque siga sonando; 'button' = como un clic en el botón) y
// project.phoneLinksAdmin = clave de la página «Enviar desde mi móvil».
// © Sergio Moral. Todos los derechos reservados.
const $ = (s, r = document) => r.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function createPhoneLinks({ state, findItem, itemOptions, dirty, status, uid }) {
  const P = {};
  const list = () => (state.project.phoneLinks ||= []);
  // Manda la lista al servidor (se enciende solo si hay algún enlace activo).
  P.sync = async () => {
    if (!state.project) return null;
    const ls = list().filter(l => findItem(l.itemId)).map(l => ({ ...l, color: l.color || findItem(l.itemId)?.color }));
    if (ls.length && !state.project.phoneLinksAdmin) state.project.phoneLinksAdmin = await window.tsl.sustoToken();
    return window.tsl.sustoSet(ls, state.project.phoneLinksAdmin || '');
  };
  P.add = async (itemId, person = '') => {
    const n = list().length + 1; const it = findItem(itemId);
    const l = { id: uid(), person, label: `SUSTO ${n}`, itemId: itemId || '', color: it?.color && it.color !== '#000000' ? it.color : '#bf190d', token: await window.tsl.sustoToken(), on: true };
    list().push(l); dirty(); return l;
  };
  // Direcciones posibles: la wifi del local (o la zona wifi de un móvil) y, si está preparado, Internet.
  const bases = (info, ts) => {
    const out = [];
    if (ts?.publicBase) out.push({ id: 'net', base: ts.publicBase, label: '🌍 Por Internet (funciona con datos y con cualquier wifi)' });
    for (const n of info.networks || []) {
      const tail = /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(n.address);
      out.push({ id: n.address, base: `http://${n.address}:${info.port}`, label: tail ? `🔒 Tailscale · ${n.address} (solo móviles con Tailscale)` : `📶 Misma wifi · ${n.address} (${n.name})` });
    }
    return out;
  };
  // Mensaje para cada persona y enlace de WhatsApp (wa.me abre WhatsApp Web, la app del PC o la del móvil).
  const COPY_TIP = 'Si no puedes pulsar el enlace, mantén el dedo encima, cópialo y pégalo en el navegador del móvil (Chrome o Safari).';
  P.copyTip = COPY_TIP;
  P.text = (l, url) => `Hola${l.person ? ' ' + l.person : ''} 👋 Este es tu botón «${l.label}» para el pasaje:\n\n${url}\n\n${COPY_TIP} Déjalo abierto: puedes pulsarlo todas las veces que quieras.`;
  // WhatsApp en dos mensajes: primero el saludo y después el enlace solo (así WhatsApp lo pone en azul y se abre con un toque).
  P.greet = (l) => `Hola${l.person ? ' ' + l.person : ''}! Este es un enlace para poder usar tu botón de trigger para tu personaje. Pulsa en el enlace que te envío a continuación. ${COPY_TIP}`;
  const digits = (l) => String(l.phone || '').replace(/[^0-9]/g, '');
  const wa = (l, text) => `https://wa.me/${digits(l)}?text=${encodeURIComponent(text)}`;
  P.waGreetUrl = (l) => wa(l, P.greet(l));
  P.waLinkUrl = (l, url) => wa(l, url);
  P.waUrl = (l, url) => wa(l, P.text(l, url));
  // «Los dos»: con su móvil guardado, la app de WhatsApp del PC envía el saludo y el enlace seguidos.
  // Sin móvil (o sin la app), un solo mensaje con el saludo y el enlace en su propia línea.
  P.sendBoth = async (l, url) => {
    if (digits(l) && window.tsl.waSendBoth) {
      const r = await window.tsl.waSendBoth(digits(l), [P.greet(l), url]);
      if (r?.ok) return { auto: true };
      if (r?.sent) return { auto: true, partial: true, error: r.error };
    }
    window.open(P.waUrl(l, url), '_blank'); return { auto: false };
  };
  P.dialog = async (preItemId) => {
    const dlg = $('#dlgOutputs');
    if (preItemId && !list().some(l => l.itemId === preItemId)) await P.add(preItemId);
    let where = localStorage.getItem('tsl.sustoWhere') || '';
    let ts = { installed: false };
    const draw = async (msg = '') => {
      const st = await P.sync(); const info = await window.tsl.sustoInfo();
      const bs = bases(info, ts); if (!bs.some(b => b.id === where)) where = bs[0]?.id || '';
      const base = bs.find(b => b.id === where)?.base || '';
      const L = list();
      const adminQr = base && state.project.phoneLinksAdmin && L.some(l => l.on !== false) ? await window.tsl.qr(`${base}/r/${state.project.phoneLinksAdmin}`) : null;
      const qrs = await Promise.all(L.map(l => base && l.on !== false && findItem(l.itemId) ? window.tsl.qr(`${base}/s/${l.token}`) : null));
      dlg.innerHTML = `<form method="dialog" class="dlg wide"><header>Botones de susto <em>por persona</em></header><div class="body">
        <div class="hint">Cada persona abre <b>su enlace</b> (o escanea su QR) en el navegador del móvil y ve <b>un solo botón grande</b>. Al pulsarlo se lanza el botón elegido, todas las veces que quiera. No hay que instalar nada. Cada enlace solo sirve para su botón; «🔑 Nuevo enlace» anula el anterior.<br><b>Por WhatsApp:</b> pulsa «🟢 1 · Saludo», envíalo, y después «🟢 2 · Enlace» y envíalo, o pulsa <b>«🟢 Los dos»</b> para mandarlo todo del tirón (con su móvil guardado y WhatsApp instalado en este PC se envían solos). El enlace llega solo y se abre con un toque. Con la dirección de internet (…ts.net) WhatsApp siempre lo pone en azul. Con la de la wifi (http://192.168…) algunos móviles no lo marcan: si pasa, usa la de internet.</div>
        <div class="inline"><label>Dirección de los enlaces</label><select id="slWhere" style="flex:1">${bs.map(b => `<option value="${esc(b.id)}" ${b.id === where ? 'selected' : ''}>${esc(b.label)}</option>`).join('') || '<option value="">(sin red)</option>'}</select></div>
        ${st?.error ? `<div class="hint" style="color:var(--orange)">⚠ ${esc(st.error)}</div>` : ''}
        <div class="sl-list">${L.map((l, i) => { const it = findItem(l.itemId); const url = base ? `${base}/s/${l.token}` : ''; return `<div class="sl-row" data-i="${i}">
          <div class="sl-qr">${qrs[i] ? `<img src="${qrs[i]}" alt="QR">` : `<div class="qr-off">${l.on === false ? 'Desactivado' : !it ? 'Elige un botón' : 'Sin red'}</div>`}</div>
          <div class="sl-form">
            <div class="inline"><input type="text" data-k="person" value="${esc(l.person)}" placeholder="Persona (p. ej. Ana)" style="width:130px"><input type="tel" data-k="phone" value="${esc(l.phone || '')}" placeholder="Móvil (opcional)" title="Su número con prefijo (p. ej. 34 600 000 000) para mandárselo por WhatsApp directamente" style="width:140px"><input type="text" data-k="label" value="${esc(l.label)}" placeholder="Texto del botón" style="flex:1" maxlength="30"><input type="color" data-k="color" value="${esc(l.color || '#bf190d')}" title="Color del botón en el móvil"></div>
            <div class="inline"><span class="hint">Lanza</span><select data-k="itemId" style="flex:1">${itemOptions(l.itemId, { empty: '— elige el botón que lanza —' })}</select><select data-k="mode" title="Qué pasa cada vez que la persona pulsa"><option value="" ${!l.mode ? 'selected' : ''}>Cada pulsación lo lanza otra vez</option><option value="button" ${l.mode === 'button' ? 'selected' : ''}>Como un clic en el botón</option></select><label class="inline" title="Desactivado: el enlace sigue existiendo pero el botón no hace nada"><input type="checkbox" data-k="on" ${l.on !== false ? 'checked' : ''}> activo</label></div>
            <div class="inline sl-url"><input type="text" readonly value="${esc(url)}" style="flex:1"><button type="button" data-a="wa" class="sl-wa" ${url ? '' : 'disabled'} title="Abre WhatsApp (Web o la app) con el saludo escrito. Envíalo y después pulsa «2 · Enlace»">🟢 1 · Saludo</button><button type="button" data-a="wa2" class="sl-wa" ${url ? '' : 'disabled'} title="Abre WhatsApp con el enlace solo: al llegar sale en azul y se abre con un toque">🟢 2 · Enlace</button><button type="button" data-a="wa12" class="sl-wa" ${url ? '' : 'disabled'} title="Envía el saludo y el enlace del tirón. Con su móvil guardado y la app WhatsApp en este PC, se envían los dos solos; si no, se abre un único mensaje con los dos">🟢 Los dos</button><button type="button" data-a="copy" ${url ? '' : 'disabled'}>📋 Copiar</button><button type="button" data-a="token" title="Crea un enlace nuevo: el anterior deja de funcionar">🔑 Nuevo enlace</button><button type="button" data-a="test" ${it ? '' : 'disabled'} title="Hace lo mismo que si la persona pulsara su botón">▶ Probar</button><button type="button" data-a="rm" class="danger" title="Borrar este enlace">✕</button></div>
          </div></div>`; }).join('') || '<div class="hint">Aún no hay enlaces. Pulsa «＋ Añadir persona».</div>'}</div>
        <div class="inline"><button type="button" data-a="add">＋ Añadir persona</button><span class="hint">${info.running ? `✔ Servidor de botones activo (puerto ${info.port}).` : 'El servidor se enciende solo cuando hay algún enlace activo.'}${info.presses?.length ? ` Última pulsación: ${esc(findItem(L.find(l => l.id === info.presses[0].id)?.itemId)?.name || '')} a las ${new Date(info.presses[0].t).toLocaleTimeString()}.` : ''}</span></div>
        ${adminQr ? `<div class="sl-row sl-admin"><div class="sl-qr"><img src="${adminQr}" alt="QR"></div><div class="sl-form"><b>📲 Enviar desde mi móvil</b><div class="hint">Escanea este QR con <b>tu</b> móvil: se abre una lista con todas las personas y un botón <b>WhatsApp</b> (o «Compartir») para mandarle a cada una su enlace desde tu teléfono. No hace falta que nadie fotografíe la pantalla. Este QR es solo para ti: no lo compartas.</div></div></div>` : ''}
        <h4>🌍 Fuera de la wifi (por Internet)</h4>
        <div class="hint">Con <b>Tailscale Funnel</b> los enlaces funcionan desde cualquier sitio, con datos móviles y sin que las personas instalen nada. Solo se abre a Internet esta página de botones (el mando completo del móvil no). Tú necesitas Tailscale en este PC con tu cuenta (gratis). Ver Manual (F1) › «Tailscale paso a paso».</div>
        <div class="inline" id="slTs">${!ts.checked ? '<span class="hint">Comprobando Tailscale…</span>' : !ts.installed ? '<span class="hint">Tailscale no está instalado en este PC.</span> <button type="button" data-a="tsinstall">⬇ Instalar Tailscale</button>'
          : `<span class="hint">${ts.running ? `✔ Tailscale conectado (${esc(ts.dns || ts.ip)})` : `⚠ Tailscale instalado pero sin conectar (${esc(ts.state || 'parado')}): ábrelo y entra con tu cuenta.`}${ts.funnel ? ' · 🌍 <b>abierto a Internet</b>' : ''}</span>
             ${ts.funnel ? '<button type="button" data-a="tsoff">Cerrar el acceso por Internet</button>' : `<button type="button" data-a="tson" class="danger" ${ts.running ? '' : 'disabled'}>🌍 Abrir los botones a Internet</button>`}<button type="button" data-a="tsref">↻</button>`}</div>
        ${msg ? `<div class="hint" style="border-left:3px solid var(--orange);padding-left:8px">${msg}</div>` : ''}
        <div class="hint">En la misma wifi: el móvil y el PC deben estar en la misma red; la primera vez Windows pide permiso en el cortafuegos (marca «Redes privadas»). Consejo: en el móvil, «Añadir a pantalla de inicio» deja el botón como si fuera una app.</div>
      </div><footer><button type="button" class="left" data-a="print" ${base && L.length ? '' : 'disabled'}>🖨 Imprimir tarjetas QR</button><button value="ok">Cerrar</button></footer></form>`;
      $('#slWhere', dlg).onchange = (e) => { where = e.target.value; localStorage.setItem('tsl.sustoWhere', where); draw(); };
      dlg.querySelectorAll('.sl-row[data-i]').forEach(row => {
        const l = L[Number(row.dataset.i)];
        row.querySelectorAll('[data-k]').forEach(inp => inp.addEventListener('change', () => {
          const k = inp.dataset.k; l[k] = inp.type === 'checkbox' ? inp.checked : inp.value.trim();
          if (k === 'itemId') { const it = findItem(l.itemId); if (it?.color && it.color !== '#000000' && (!l.color || l.color === '#bf190d')) l.color = it.color; }
          dirty(); draw();
        }));
        row.querySelector('[data-a=wa]').onclick = () => { window.open(P.waGreetUrl(l), '_blank'); status(`🟢 WhatsApp abierto con el saludo para ${l.person || l.label}${l.phone ? '' : ': elige el contacto'}. Envíalo y pulsa «2 · Enlace».`); };
        row.querySelector('[data-a=wa2]').onclick = () => { const u = row.querySelector('.sl-url input').value; window.open(P.waLinkUrl(l, u), '_blank'); status(`🟢 WhatsApp abierto con el enlace de ${l.person || l.label}${l.phone ? '' : ': elige el mismo contacto'}`); };
        row.querySelector('[data-a=wa12]').onclick = async (e) => { const b = e.currentTarget; const u = row.querySelector('.sl-url input').value; b.disabled = true; status(`🟢 Enviando los dos mensajes a ${l.person || l.label}… no toques el ratón ni el teclado unos segundos.`);
          try { const r = await P.sendBoth(l, u); status(r.auto ? (r.partial ? `⚠ Solo se envió el saludo a ${l.person || l.label}: pulsa «2 · Enlace».` : `✔ Saludo y enlace enviados a ${l.person || l.label} por WhatsApp. Compruébalo en el chat.`) : `🟢 WhatsApp abierto con el saludo y el enlace en un solo mensaje${l.phone ? '' : ': elige el contacto'}. Pulsa Enviar.`); } finally { b.disabled = false; } };
        row.querySelector('[data-a=copy]').onclick = () => { const u = row.querySelector('.sl-url input').value; navigator.clipboard?.writeText(P.text(l, u)); status('📋 Mensaje con el enlace copiado: pégalo en WhatsApp, Telegram, un correo…'); };
        row.querySelector('[data-a=token]').onclick = async () => { l.token = await window.tsl.sustoToken(); dirty(); status('🔑 Enlace nuevo: el anterior ya no funciona.'); draw(); };
        row.querySelector('[data-a=test]').onclick = () => P.onPress?.(l);
        row.querySelector('[data-a=rm]').onclick = () => { L.splice(L.indexOf(l), 1); dirty(); draw(); };
      });
      dlg.querySelector('[data-a=add]').onclick = async () => { await P.add(''); draw(); };
      dlg.querySelector('[data-a=print]').onclick = () => P.print(base);
      const tsBtn = (a, fn) => dlg.querySelector(`[data-a=${a}]`)?.addEventListener('click', fn);
      tsBtn('tsref', async () => { ts = { ...(await window.tsl.tailscaleStatus()), checked: true }; draw(); });
      tsBtn('tsinstall', async () => { status('Instalando Tailscale…'); const r = await window.tsl.depsInstall('tailscale'); ts = { ...(await window.tsl.tailscaleStatus()), checked: true }; draw(r.ok ? 'Tailscale instalado. Ábrelo (icono junto al reloj), entra con tu cuenta y vuelve aquí.' : 'Se ha abierto la web de Tailscale para descargarlo.'); });
      tsBtn('tson', async () => {
        status('Abriendo los botones a Internet…'); const r = await window.tsl.tailscaleFunnel(true); ts = { ...ts, ...r, checked: true };
        if (r.publicBase) { where = 'net'; localStorage.setItem('tsl.sustoWhere', where); }
        draw(r.needEnable ? 'Tailscale pide permiso para «Funnel» la primera vez: se ha abierto su web. Pulsa <b>Enable</b> (Activar) allí y luego vuelve a pulsar «🌍 Abrir los botones a Internet».'
          : r.ok ? `✔ Listo. Los enlaces empiezan por <b>${esc(r.publicBase)}</b> y funcionan desde cualquier sitio mientras este PC esté encendido con el programa abierto.` : `No se ha podido abrir: ${esc(r.error || 'error desconocido')}`);
      });
      tsBtn('tsoff', async () => { const r = await window.tsl.tailscaleFunnel(false); ts = { ...ts, ...r, checked: true }; if (where === 'net') where = ''; draw('Acceso por Internet cerrado. Los enlaces siguen funcionando en la misma wifi.'); });
      if (!ts.checked) window.tsl.tailscaleStatus().then(r => { ts = { ...r, checked: true }; if (dlg.open) draw(msg); });
    };
    await draw();
    dlg.onclose = () => {}; dlg.returnValue = '';
    if (!dlg.open) dlg.showModal();
    dlg.__links = { draw, list };
    return dlg;
  };
  // Tarjetas para imprimir o guardar en PDF (una por persona, con su QR).
  P.print = async (base) => {
    const cards = await Promise.all(list().filter(l => l.on !== false && findItem(l.itemId)).map(async l => ({ l, qr: await window.tsl.qr(`${base}/s/${l.token}`) })));
    const w = window.open('', '_blank', 'width=900,height=700'); if (!w) return;
    w.document.write(`<!DOCTYPE html><meta charset="utf-8"><title>Tarjetas de susto</title><style>body{font-family:sans-serif;margin:10mm}.c{display:inline-block;width:62mm;margin:4mm;padding:4mm;border:1px dashed #999;text-align:center;page-break-inside:avoid}.c img{width:54mm}.p{font-size:15px;font-weight:700}.b{font-size:12px;color:#555}</style>
      ${cards.map(({ l, qr }) => `<div class="c"><div class="p">${esc(l.person || l.label)}</div><img src="${qr}"><div class="b">Escanéalo con la cámara · botón «${esc(l.label)}»</div></div>`).join('')}<script>setTimeout(()=>print(),300)<\/script>`);
    w.document.close();
  };
  return P;
}
