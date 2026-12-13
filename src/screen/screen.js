// Pantalla de vídeo e imágenes (proyector o monitor) — © Sergio Moral
(() => {
  const layers = new Map(); // id -> elemento
  const url = (p) => 'tslmedia://f/?p=' + encodeURIComponent(p);
  const report = () => window.screenApi.state([...layers.keys()]);
  function remove(id, fade) {
    const el = layers.get(id); if (!el) return;
    layers.delete(id); report();
    el.style.transitionDuration = Math.max(0, fade) + 's'; el.style.opacity = '0';
    setTimeout(() => { try { if (el.pause) el.pause(); el.removeAttribute('src'); el.load?.(); } catch {} el.remove(); }, Math.max(0, fade) * 1000 + 60);
    // Fundir también el volumen del vídeo.
    if (el.tagName === 'VIDEO' && fade > 0) { const v0 = el.volume, t0 = performance.now(); const st = () => { const k = Math.min(1, (performance.now() - t0) / (fade * 1000)); el.volume = v0 * (1 - k); if (k < 1 && el.isConnected) requestAnimationFrame(st); }; st(); }
  }
  async function show(c) {
    if (layers.has(c.id)) remove(c.id, 0);
    const el = document.createElement(c.kind === 'image' ? 'img' : 'video');
    el.className = 'layer ' + (c.fit || 'contain'); el.style.zIndex = String(Date.now() % 1e9);
    if (c.kind === 'video') {
      el.loop = !!c.loop; el.volume = Math.max(0, Math.min(1, c.volume ?? 1)); el.playsInline = true;
      if (c.sinkId && c.sinkId !== 'default' && el.setSinkId) { try { await el.setSinkId(c.sinkId); } catch {} }
      if (c.mute) el.muted = true;
      el.onended = () => { window.screenApi.ended(c.id); if (c.end === 'hold') return; remove(c.id, c.fade || 0); };
      el.onerror = () => { window.screenApi.ended(c.id); remove(c.id, 0); };
    }
    el.src = url(c.file);
    document.body.appendChild(el);
    layers.set(c.id, el); report();
    if (c.kind === 'video') { try { await el.play(); } catch {} }
    const fade = Math.max(0, Number(c.fade) || 0);
    // Las capas anteriores se funden (salvo que el botón diga «encima»).
    if (!c.overlay) for (const id of [...layers.keys()]) if (id !== c.id) remove(id, fade);
    requestAnimationFrame(() => { el.style.transitionDuration = fade + 's'; el.style.opacity = '1'; });
    if (c.kind === 'image' && Number(c.duration) > 0) setTimeout(() => { if (layers.get(c.id) === el) { window.screenApi.ended(c.id); remove(c.id, fade); } }, c.duration * 1000);
  }
  window.screenApi.onCmd((c) => {
    if (c.op === 'show') show(c);
    else if (c.op === 'stop') remove(c.id, Number(c.fade) || 0);
    else if (c.op === 'black') for (const id of [...layers.keys()]) remove(id, Number(c.fade) || 0);
    else if (c.op === 'pause') { const el = layers.get(c.id); if (el?.pause) c.on ? el.pause() : el.play(); }
    else if (c.op === 'ident') { const d = document.getElementById('ident'); d.textContent = c.text; d.style.display = 'flex'; setTimeout(() => { d.style.display = 'none'; }, 2500); }
  });
})();
