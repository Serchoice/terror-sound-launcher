// Dibujo de las teclas (72×72 a doble tamaño) con el color, icono y nombre del botón de la app.
window.TSL = window.TSL || {};
TSL.APP = 'ws://127.0.0.1:8091';
TSL.drawKey = function (b, opt = {}) {
  const S = 144; const cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d');
  const on = !!opt.on, off = !!opt.offline;
  x.fillStyle = '#000'; x.fillRect(0, 0, S, S);
  const color = off ? '#333' : (b && b.color) || '#891200';
  x.fillStyle = color; x.globalAlpha = on ? 1 : 0.8; x.fillRect(on ? 10 : 0, on ? 10 : 0, on ? S - 20 : S, on ? S - 20 : S); x.globalAlpha = 1;
  const g = x.createLinearGradient(0, 0, 0, S); g.addColorStop(0, 'rgba(255,255,255,.14)'); g.addColorStop(1, 'rgba(0,0,0,.5)'); x.fillStyle = g; x.fillRect(0, 0, S, S);
  if (on) { x.strokeStyle = opt.activeColor || '#2f8cff'; x.lineWidth = 10; x.strokeRect(5, 5, S - 10, S - 10); }
  const icon = off ? '⚠️' : (b && (b.icon || b.tag)) || '';
  x.textAlign = 'center'; x.fillStyle = '#fff'; x.shadowColor = '#000'; x.shadowBlur = 6;
  if (icon) { x.font = '52px "Segoe UI Emoji", "Apple Color Emoji", sans-serif'; x.textBaseline = 'middle'; x.fillText(icon, S / 2, 52); }
  const name = off ? 'App cerrada' : b ? b.name : (opt.label || 'Elige un botón');
  const words = String(name).split(/\s+/); const maxL = icon ? 2 : 3; let fs = icon ? 24 : 30; let lines = [];
  const wrap = () => { x.font = `800 ${fs}px "Segoe UI", Arial, sans-serif`; lines = []; let l = ''; for (const w of words) { const t = l ? l + ' ' + w : w; if (x.measureText(t).width > S - 16 && l) { lines.push(l); l = w; } else l = t; } if (l) lines.push(l); };
  wrap(); while (lines.length > maxL && fs > 15) { fs -= 2; wrap(); }
  const L = lines.slice(0, maxL); if (lines.length > maxL) L[maxL - 1] += '…'; const lh = fs * 1.1;
  x.textBaseline = 'alphabetic';
  const y0 = icon ? S - 14 - (L.length - 1) * lh : S / 2 - (L.length - 1) * lh / 2 + fs / 3;
  L.forEach((t, i) => x.fillText(t, S / 2, y0 + i * lh, S - 10));
  return cv.toDataURL('image/png');
};

// Tecla de nivel (volumen o luces) con su barra.
TSL.drawLevel = function (L, v, opt = {}) {
  const S = 144; const cv = document.createElement('canvas'); cv.width = cv.height = S; const x = cv.getContext('2d');
  x.fillStyle = '#111'; x.fillRect(0, 0, S, S);
  x.textAlign = 'center'; x.fillStyle = '#fff'; x.shadowColor = '#000'; x.shadowBlur = 4;
  x.font = '40px "Segoe UI Emoji", "Apple Color Emoji", sans-serif'; x.textBaseline = 'middle'; x.fillText(opt.offline ? '⚠️' : L.icon, S / 2, 34);
  x.font = '800 30px "Segoe UI", Arial, sans-serif'; x.fillText(opt.offline ? '—' : v + '%', S / 2, 80);
  x.shadowBlur = 0; x.fillStyle = '#333'; x.fillRect(14, 104, S - 28, 16);
  x.fillStyle = opt.offline ? '#555' : L.color; x.fillRect(14, 104, (S - 28) * (opt.offline ? 0 : v / 100), 16);
  x.font = '700 16px "Segoe UI", Arial, sans-serif'; x.fillStyle = '#bbb'; x.textBaseline = 'alphabetic';
  const st = opt.step; x.fillText(L.name + (st ? (st > 0 ? '  +' : '  ') + st : ''), S / 2, 140);
  return cv.toDataURL('image/png');
};
