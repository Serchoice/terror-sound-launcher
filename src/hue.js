// Philips Hue: conexión con el puente (bridge) de la red local y efectos de luz de terror.
// Usa la API local del puente (sin nube). Los efectos se ejecutan aquí, en el proceso
// principal, con un regulador de envío (~10 órdenes/s, el límite que recomienda Hue)
// que agrupa las órdenes pendientes de cada luz para que no se acumule retraso.
// © Sergio Moral. Todos los derechos reservados.
const https = require('https');
const http = require('http');

// ---------- Colores ----------
function rgbToXy(r, g, b) {
  const lin = (c) => { c /= 255; return c > 0.04045 ? Math.pow((c + 0.055) / 1.055, 2.4) : c / 12.92; };
  r = lin(r); g = lin(g); b = lin(b);
  const X = r * 0.664511 + g * 0.154324 + b * 0.162028;
  const Y = r * 0.283881 + g * 0.668433 + b * 0.047685;
  const Z = r * 0.000088 + g * 0.072310 + b * 0.986039;
  const s = X + Y + Z || 1;
  return [Number((X / s).toFixed(4)), Number((Y / s).toFixed(4))];
}
const hex = (h) => { h = String(h).replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) || 0); };
const C = {
  red: rgbToXy(255, 0, 0), blood: rgbToXy(180, 0, 0), orange: rgbToXy(255, 90, 0), fire: rgbToXy(255, 60, 0),
  green: rgbToXy(40, 255, 0), purple: rgbToXy(120, 0, 255), blue: rgbToXy(0, 40, 255), cold: [0.28, 0.29], warm: [0.46, 0.41],
  white: [0.3227, 0.329],
};
const rnd = (a, b) => a + Math.random() * (b - a);
const PARTY = [rgbToXy(255, 0, 0), rgbToXy(0, 80, 255), rgbToXy(0, 255, 60), rgbToXy(255, 0, 200), rgbToXy(255, 200, 0), rgbToXy(140, 0, 255), rgbToXy(0, 230, 255)];
function hueXy(h) { h = ((h % 360) + 360) % 360; const f = (n) => { const k = (n + h / 60) % 6; return 255 * (1 - Math.max(0, Math.min(k, 4 - k, 1))); }; return rgbToXy(f(5), f(3), f(1)); }
// Estrobo configurable. modo: all | alt | random | chase. Hue no es un estrobo profesional: cada orden a una luz
// tarda ~0,1 s, así que con muchas luces el ritmo real baja (se ajusta solo para no atascar el puente).
async function strobeRun(fx, mode, defCount = 0, colors = false, panic = false) {
  const p = fx.p || {}; const n = fx.lights.length || 1;
  const count = p.count != null && p.count !== '' ? Math.max(0, Number(p.count) || 0) : defCount;
  const rate = Math.max(0.5, Math.min(10, Number(p.rate) || 4)) * fx.speed;
  const per = mode === 'all' ? n : mode === 'alt' ? Math.ceil(n / 2) : 1;
  const period = Math.max(1000 / rate, per * 2 * 100);
  const on = Math.min(90, period * 0.4);
  const xy0 = p.color ? rgbToXy(...hex(p.color)) : C.white;
  for (let i = 0; (!count || i < count) && !fx.cancelled(); i++) {
    const xy = colors ? pick(PARTY) : xy0;
    const only = mode === 'alt' ? fx.lights.filter((_, k) => k % 2 === i % 2) : mode === 'random' ? [pick(fx.lights)] : mode === 'chase' ? [fx.lights[i % n]] : null;
    fx.set({ on: true, bri: 254, xy, transitiontime: 0 }, only); await fx.sleep(on);
    fx.set({ on: false, transitiontime: 0 }, only); await fx.sleep((panic ? rnd(0.4, 2.2) : 1) * (period - on));
  }
}
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// ---------- Efectos ----------
// Cada efecto recibe fx = { set(estado, luces?), sleep(ms), lights, color, speed, cancelled() }
// once: termina solo y restaura las luces; loop: dura hasta que lo paras; state: deja las luces así.
const EFFECTS = {
  // Interno (v0.16): el brillo lo marca el volumen del sonido, que llega desde la interfaz (live()).
  live: { hidden: true, label: 'Luz que sigue al volumen', kind: 'loop', async run(fx) {
    let last = -1;
    while (!fx.cancelled()) {
      const v = Math.round(Math.max(0, Math.min(1, fx.live())) * 50) / 50;
      if (v !== last) { last = v; fx.set({ on: true, bri: Math.max(1, Math.round(1 + 253 * v)), ...(fx.color ? { xy: fx.color } : {}), transitiontime: 1 }); }
      await fx.sleep(100);
    }
  } },
  flashShort: { label: '⚡ Relámpago corto', kind: 'once', async run(fx) {
    fx.set({ on: true, bri: 254, xy: C.cold, transitiontime: 0 }); await fx.sleep(90);
    fx.set({ on: false, transitiontime: 0 }); await fx.sleep(rnd(60, 140));
    fx.set({ on: true, bri: 254, xy: C.cold, transitiontime: 0 }); await fx.sleep(120);
  } },
  flashLong: { label: '⚡⚡ Relámpago largo', kind: 'once', async run(fx) {
    const n = Math.round(rnd(4, 7));
    for (let i = 0; i < n && !fx.cancelled(); i++) {
      fx.set({ on: true, bri: Math.round(rnd(180, 254)), xy: C.cold, transitiontime: 0 }); await fx.sleep(rnd(60, 180));
      fx.set({ on: i === n - 1 ? true : Math.random() < 0.3, bri: 40, transitiontime: 0 }); await fx.sleep(rnd(40, 220));
    }
    fx.set({ on: true, bri: 254, xy: C.cold, transitiontime: 0 }); await fx.sleep(250);
    fx.set({ bri: 1, transitiontime: 6 }); await fx.sleep(600);
  } },
  // fx.storm.freq: 'normal' (cada 4–14 s), 'rare' (cada 12–35 s) o 'sound' (los relámpagos los ponen
  // los golpes del sonido de truenos elegido: aquí solo queda la luz azul de fondo).
  storm: { label: '🌩 Tormenta (relámpagos al azar, en bucle)', kind: 'loop', async run(fx) {
    fx.set({ on: true, bri: 25, xy: C.blue, transitiontime: 10 }); await fx.sleep(1200);
    const freq = fx.storm?.freq || 'normal';
    if (freq === 'sound') { while (!fx.cancelled()) await fx.sleep(300); return; }
    while (!fx.cancelled()) {
      await fx.sleep((freq === 'rare' ? rnd(12000, 35000) : rnd(4000, 14000)) / fx.speed); if (fx.cancelled()) break;
      await (Math.random() < 0.6 ? EFFECTS.flashShort : EFFECTS.flashLong).run(fx);
      fx.set({ on: true, bri: 25, xy: C.blue, transitiontime: 4 });
    }
  } },
  fluoro: { label: '💡 Fluorescente estropeado (parpadeo, en bucle)', kind: 'loop', async run(fx) {
    while (!fx.cancelled()) {
      const burst = Math.round(rnd(2, 9));
      for (let i = 0; i < burst && !fx.cancelled(); i++) {
        fx.set({ on: true, bri: Math.round(rnd(150, 254)), xy: C.cold, transitiontime: 0 }); await fx.sleep(rnd(40, 160) / fx.speed);
        fx.set({ on: false, transitiontime: 0 }); await fx.sleep(rnd(40, 300) / fx.speed);
      }
      // A veces se queda encendido un rato, a veces apagado.
      if (Math.random() < 0.55) { fx.set({ on: true, bri: 230, xy: C.cold, transitiontime: 0 }); await fx.sleep(rnd(500, 3500) / fx.speed); }
      else { fx.set({ on: false, transitiontime: 0 }); await fx.sleep(rnd(300, 2000) / fx.speed); }
    }
  } },
  blood: { label: '🩸 Rojo sangre (fijo)', kind: 'state', async run(fx) { fx.set({ on: true, bri: 220, xy: fx.color || C.blood, transitiontime: 3 }); } },
  redDim: { label: '🔴 Penumbra roja (fijo)', kind: 'state', async run(fx) { fx.set({ on: true, bri: 35, xy: C.blood, transitiontime: 10 }); } },
  heartbeat: { label: '❤ Latido rojo (en bucle)', kind: 'loop', async run(fx) {
    while (!fx.cancelled()) {
      fx.set({ on: true, bri: 254, xy: C.red, transitiontime: 0 }); await fx.sleep(140 / fx.speed);
      fx.set({ bri: 40, transitiontime: 1 }); await fx.sleep(160 / fx.speed);
      fx.set({ bri: 200, transitiontime: 0 }); await fx.sleep(140 / fx.speed);
      fx.set({ bri: 10, transitiontime: 4 }); await fx.sleep(700 / fx.speed);
    }
  } },
  pulse: { label: '🌈 Pulsos de colores (en bucle)', kind: 'loop', async run(fx) {
    const cols = [C.red, C.purple, C.green, C.blood, C.blue];
    let i = 0;
    while (!fx.cancelled()) {
      fx.set({ on: true, bri: 254, xy: cols[i++ % cols.length], transitiontime: 6 }); await fx.sleep(900 / fx.speed);
      fx.set({ bri: 15, transitiontime: 6 }); await fx.sleep(900 / fx.speed);
    }
  } },
  colorPulse: { label: '🔆 Pulso del color elegido (en bucle)', kind: 'loop', async run(fx) {
    while (!fx.cancelled()) {
      fx.set({ on: true, bri: 254, xy: fx.color || C.red, transitiontime: 5 }); await fx.sleep(700 / fx.speed);
      fx.set({ bri: 10, transitiontime: 5 }); await fx.sleep(700 / fx.speed);
    }
  } },
  candle: { label: '🕯 Vela / antorcha (en bucle)', kind: 'loop', async run(fx) {
    while (!fx.cancelled()) { fx.set({ on: true, bri: Math.round(rnd(60, 190)), xy: pick([C.fire, C.orange]), transitiontime: Math.round(rnd(1, 3)) }); await fx.sleep(rnd(120, 320) / fx.speed); }
  } },
  ghost: { label: '👻 Respiración espectral morada (en bucle)', kind: 'loop', async run(fx) {
    while (!fx.cancelled()) {
      fx.set({ on: true, bri: 160, xy: C.purple, transitiontime: 25 }); await fx.sleep(2600 / fx.speed);
      fx.set({ bri: 8, transitiontime: 25 }); await fx.sleep(2600 / fx.speed);
    }
  } },
  toxic: { label: '☣ Verde tóxico (fijo)', kind: 'state', async run(fx) { fx.set({ on: true, bri: 200, xy: C.green, transitiontime: 3 }); } },
  alarm: { label: '🚨 Alarma rojo / azul (en bucle)', kind: 'loop', async run(fx) {
    let a = true;
    while (!fx.cancelled()) {
      fx.lights.forEach((l, i) => fx.set({ on: true, bri: 254, xy: (i % 2 === 0) === a ? C.red : C.blue, transitiontime: 0 }, [l]));
      a = !a; await fx.sleep(450 / fx.speed);
    }
  } },
  scare: { label: '😱 Susto (apagón y rojo de golpe)', kind: 'state', async run(fx) {
    fx.set({ on: false, transitiontime: 0 }); await fx.sleep(1200);
    fx.set({ on: true, bri: 254, xy: C.red, transitiontime: 0 });
  } },
  blackout: { label: '⬛ Apagón total', kind: 'state', async run(fx) { fx.set({ on: false, transitiontime: 0 }); } },
  fadeOff: { label: '🌑 Oscurecer despacio (3 s)', kind: 'state', async run(fx) { fx.set({ bri: 1, transitiontime: 30 }); await fx.sleep(3000); fx.set({ on: false }); } },
  color: { label: '🎨 Color fijo elegido', kind: 'state', async run(fx) { fx.set({ on: true, bri: fx.bri ?? 220, xy: fx.color || C.red, transitiontime: 3 }); } },
  normal: { label: '🏠 Luz normal (blanco cálido)', kind: 'state', async run(fx) { fx.set({ on: true, bri: 220, xy: C.warm, transitiontime: 8 }); } },
  spark: { label: '⚡ Chispazo eléctrico (cortocircuito)', kind: 'once', async run(fx) {
    for (let i = 0; i < 6 && !fx.cancelled(); i++) { fx.set({ on: true, bri: 254, xy: [0.17, 0.2], transitiontime: 0 }); await fx.sleep(rnd(30, 70)); fx.set({ on: false, transitiontime: 0 }); await fx.sleep(rnd(30, 160)); }
  } },
  dying: { label: '🪫 Bombilla muriéndose (parpadea y se apaga)', kind: 'once', async run(fx) {
    let b = 220;
    while (b > 10 && !fx.cancelled()) { fx.set({ on: true, bri: Math.round(b), xy: C.warm, transitiontime: 0 }); await fx.sleep(rnd(150, 600) / fx.speed); if (Math.random() < 0.5) { fx.set({ on: false, transitiontime: 0 }); await fx.sleep(rnd(60, 250)); } b *= 0.8; }
    fx.set({ on: false, transitiontime: 3 }); await fx.sleep(400);
  }, restoreAfter: false },
  poltergeist: { label: '👻 Poltergeist (cada luz se enciende y apaga por su cuenta)', kind: 'loop', async run(fx) {
    while (!fx.cancelled()) {
      const l = pick(fx.lights); const on = Math.random() < 0.5;
      fx.set(on ? { on: true, bri: Math.round(rnd(80, 254)), xy: pick([C.cold, C.warm, C.purple, C.green]), transitiontime: 0 } : { on: false, transitiontime: 0 }, [l]);
      await fx.sleep(rnd(150, 1200) / fx.speed);
    }
  } },
  chase: { label: '🏃 Persecución (la luz salta de una lámpara a otra)', kind: 'loop', async run(fx) {
    let i = 0;
    fx.set({ on: false, transitiontime: 0 }); await fx.sleep(300);
    while (!fx.cancelled()) {
      const cur = fx.lights[i % fx.lights.length], prev = fx.lights[(i + fx.lights.length - 1) % fx.lights.length];
      if (fx.lights.length > 1) fx.set({ on: false, transitiontime: 0 }, [prev]);
      fx.set({ on: true, bri: 254, xy: fx.color || C.red, transitiontime: 0 }, [cur]);
      i++; await fx.sleep(500 / fx.speed);
    }
  } },
  tv: { label: '📺 Televisión sin señal (parpadeo azulado)', kind: 'loop', async run(fx) {
    while (!fx.cancelled()) { fx.set({ on: true, bri: Math.round(rnd(40, 230)), xy: pick([C.cold, [0.2, 0.22], [0.25, 0.27]]), transitiontime: 0 }); await fx.sleep(rnd(80, 260) / fx.speed); }
  } },
  hellfire: { label: '🔥 Fuego del infierno (rojo y naranja)', kind: 'loop', async run(fx) {
    while (!fx.cancelled()) { fx.set({ on: true, bri: Math.round(rnd(90, 254)), xy: pick([C.red, C.fire, C.orange, C.blood]), transitiontime: Math.round(rnd(0, 2)) }); await fx.sleep(rnd(90, 260) / fx.speed); }
  } },
  morgue: { label: '🧊 Morgue (frío verdoso tenue)', kind: 'state', async run(fx) { fx.set({ on: true, bri: 60, xy: [0.26, 0.38], transitiontime: 20 }); } },
  redLightning: { label: '🩸⚡ Relámpago rojo', kind: 'once', async run(fx) {
    fx.set({ on: true, bri: 254, xy: C.red, transitiontime: 0 }); await fx.sleep(110);
    fx.set({ on: false, transitiontime: 0 }); await fx.sleep(rnd(60, 150));
    fx.set({ on: true, bri: 254, xy: C.red, transitiontime: 0 }); await fx.sleep(180);
  } },
  gunshots: { label: '🔫 Disparos (fogonazos)', kind: 'once', async run(fx) {
    const n = Math.round(rnd(3, 6));
    for (let i = 0; i < n && !fx.cancelled(); i++) { fx.set({ on: true, bri: 254, xy: C.orange, transitiontime: 0 }); await fx.sleep(50); fx.set({ on: false, transitiontime: 0 }); await fx.sleep(rnd(120, 450)); }
  } },
  explosion: { label: '💥 Explosión (destello y se apaga lento)', kind: 'once', async run(fx) {
    fx.set({ on: true, bri: 254, xy: C.white, transitiontime: 0 }); await fx.sleep(120);
    fx.set({ bri: 254, xy: C.orange, transitiontime: 2 }); await fx.sleep(300);
    fx.set({ bri: 1, xy: C.red, transitiontime: 30 }); await fx.sleep(3100);
  } },
  photo: { label: '📸 Flash de cámara', kind: 'once', async run(fx) { fx.set({ on: true, bri: 254, xy: C.white, transitiontime: 0 }); await fx.sleep(90); fx.set({ on: false, transitiontime: 0 }); await fx.sleep(600); } },
  breathRed: { label: '🫁 Respiración roja lenta (en bucle)', kind: 'loop', async run(fx) {
    while (!fx.cancelled()) { fx.set({ on: true, bri: 200, xy: C.blood, transitiontime: 30 }); await fx.sleep(3200 / fx.speed); fx.set({ bri: 5, transitiontime: 30 }); await fx.sleep(3200 / fx.speed); }
  } },
  tachy: { label: '💓 Taquicardia (latido cada vez más rápido)', kind: 'loop', async run(fx) {
    let k = 1;
    while (!fx.cancelled()) {
      fx.set({ on: true, bri: 254, xy: C.red, transitiontime: 0 }); await fx.sleep(120 / k);
      fx.set({ bri: 30, transitiontime: 0 }); await fx.sleep(130 / k);
      fx.set({ bri: 200, transitiontime: 0 }); await fx.sleep(120 / k);
      fx.set({ bri: 5, transitiontime: 2 }); await fx.sleep(600 / k);
      k = Math.min(3, k * 1.08 * fx.speed ** 0.1);
    }
  } },
  portal: { label: '🌀 Portal (verde y morado alternos)', kind: 'loop', async run(fx) {
    let a = true;
    while (!fx.cancelled()) { fx.lights.forEach((l, i) => fx.set({ on: true, bri: 220, xy: (i % 2 === 0) === a ? C.green : C.purple, transitiontime: 8 }, [l])); a = !a; await fx.sleep(1200 / fx.speed); }
  } },
  // ---------- Ambientes (no terror) ----------
  fireplace: { group: 'ambient', label: '🔥 Chimenea', kind: 'loop', async run(fx) {
    while (!fx.cancelled()) { fx.set({ on: true, bri: Math.round(rnd(90, 170)), xy: pick([C.fire, C.orange, [0.6, 0.38]]), transitiontime: Math.round(rnd(2, 5)) }); await fx.sleep(rnd(300, 700) / fx.speed); }
  } },
  candleSoft: { group: 'ambient', label: '🕯 Vela tranquila', kind: 'loop', async run(fx) {
    while (!fx.cancelled()) { fx.set({ on: true, bri: Math.round(rnd(70, 120)), xy: [0.56, 0.4], transitiontime: Math.round(rnd(3, 8)) }); await fx.sleep(rnd(400, 1200) / fx.speed); }
  } },
  cinema: { group: 'calm', label: '🎬 Cine (azul al 35 %)', kind: 'state', async run(fx) { fx.set({ on: true, bri: 89, xy: [0.17, 0.12], transitiontime: 30 }); } },
  desert: { group: 'ambient', label: '🏜 Desierto (calor ámbar)', kind: 'loop', async run(fx) {
    while (!fx.cancelled()) { fx.set({ on: true, bri: Math.round(rnd(170, 230)), xy: pick([[0.52, 0.42], [0.5, 0.43], [0.55, 0.41]]), transitiontime: 40 }); await fx.sleep(4500 / fx.speed); }
  } },
  spring: { group: 'ambient', label: '🌸 Primavera', kind: 'loop', async run(fx) {
    const cols = [[0.38, 0.5], [0.42, 0.46], [0.4, 0.3], [0.33, 0.45]];
    while (!fx.cancelled()) { fx.lights.forEach(l => fx.set({ on: true, bri: Math.round(rnd(150, 210)), xy: pick(cols), transitiontime: 50 }, [l])); await fx.sleep(6000 / fx.speed); }
  } },
  sunrise: { group: 'ambient', label: '🌅 Amanecer (1 minuto)', kind: 'state', async run(fx) {
    fx.set({ on: true, bri: 1, xy: [0.67, 0.32], transitiontime: 0 }); await fx.sleep(600);
    const stages = [[60, [0.64, 0.34]], [140, [0.58, 0.39]], [210, [0.5, 0.42]], [254, [0.4, 0.4]]];
    for (const [b, xy] of stages) { if (fx.cancelled()) return; fx.set({ bri: b, xy, transitiontime: Math.round(150 / fx.speed) }); await fx.sleep(15000 / fx.speed); }
  } },
  sunset: { group: 'ambient', label: '🌇 Anochecer (1 minuto)', kind: 'state', async run(fx) {
    const stages = [[200, [0.5, 0.42]], [130, [0.6, 0.37]], [60, [0.5, 0.25]], [15, [0.2, 0.12]]];
    fx.set({ on: true, transitiontime: 0 });
    for (const [b, xy] of stages) { if (fx.cancelled()) return; fx.set({ bri: b, xy, transitiontime: Math.round(150 / fx.speed) }); await fx.sleep(15000 / fx.speed); }
  } },
  cloudy: { group: 'ambient', label: '☁ Nublado', kind: 'loop', async run(fx) {
    while (!fx.cancelled()) { fx.set({ on: true, bri: Math.round(rnd(80, 150)), xy: [0.3, 0.31], transitiontime: 60 }); await fx.sleep(rnd(6000, 10000) / fx.speed); }
  } },
  stormAmb: { group: 'ambient', label: '⛈ Tormenta de verano (relámpagos sueltos)', kind: 'loop', async run(fx) {
    fx.set({ on: true, bri: 60, xy: [0.25, 0.25], transitiontime: 20 }); await fx.sleep(2000);
    while (!fx.cancelled()) {
      await fx.sleep(rnd(12000, 40000) / fx.speed); if (fx.cancelled()) break;
      await (Math.random() < 0.7 ? EFFECTS.flashShort : EFFECTS.flashLong).run(fx);
      fx.set({ on: true, bri: 60, xy: [0.25, 0.25], transitiontime: 10 });
    }
  } },
  forest: { group: 'ambient', label: '🌲 Bosque', kind: 'loop', async run(fx) {
    while (!fx.cancelled()) { fx.lights.forEach(l => fx.set({ on: true, bri: Math.round(rnd(70, 130)), xy: pick([[0.33, 0.55], [0.38, 0.52], [0.3, 0.5]]), transitiontime: 40 }, [l])); await fx.sleep(5000 / fx.speed); }
  } },
  sea: { group: 'ambient', label: '🌊 Mar (olas azules)', kind: 'loop', async run(fx) {
    let i = 0;
    while (!fx.cancelled()) { fx.lights.forEach((l, k) => fx.set({ on: true, bri: (i + k) % 2 ? 200 : 90, xy: (i + k) % 2 ? [0.16, 0.2] : [0.17, 0.08], transitiontime: 30 }, [l])); i++; await fx.sleep(3200 / fx.speed); }
  } },
  aurora: { group: 'ambient', label: '🌌 Aurora boreal', kind: 'loop', async run(fx) {
    while (!fx.cancelled()) { fx.lights.forEach(l => fx.set({ on: true, bri: Math.round(rnd(90, 200)), xy: pick([C.green, [0.2, 0.5], C.purple, [0.17, 0.3]]), transitiontime: 50 }, [l])); await fx.sleep(5500 / fx.speed); }
  } },
  night: { group: 'calm', label: '🌙 Noche (azul oscuro)', kind: 'state', async run(fx) { fx.set({ on: true, bri: 30, xy: [0.16, 0.08], transitiontime: 30 }); } },
  romantic: { group: 'calm', label: '💗 Romántico (rosa suave)', kind: 'state', async run(fx) { fx.set({ on: true, bri: 90, xy: [0.45, 0.25], transitiontime: 30 }); } },
  reading: { group: 'calm', label: '📖 Luz de lectura', kind: 'state', async run(fx) { fx.set({ on: true, bri: 254, xy: [0.37, 0.37], transitiontime: 10 }); } },
  // ---------- Estrobos (fx.p: count = destellos, 0 = sin fin; rate = destellos por segundo; color, blanco por defecto) ----------
  strobe: { group: 'strobe', label: '✴ Estrobo (todas a la vez)', kind: 'loop', async run(fx) { await strobeRun(fx, 'all'); } },
  strobeBurst: { group: 'strobe', label: '✴✴ Ráfaga de estrobo (se para sola)', kind: 'once', async run(fx) { await strobeRun(fx, 'all', 8); } },
  strobeAlt: { group: 'strobe', label: '↔ Estrobo alterno (una sí, otra no)', kind: 'loop', async run(fx) { await strobeRun(fx, 'alt'); } },
  strobeRandom: { group: 'strobe', label: '🎲 Estrobo al azar (salta de luz en luz)', kind: 'loop', async run(fx) { await strobeRun(fx, 'random'); } },
  strobeChase: { group: 'strobe', label: '🏃 Estrobo en cadena (recorre las luces)', kind: 'loop', async run(fx) { await strobeRun(fx, 'chase'); } },
  strobeColors: { group: 'strobe', label: '🌈 Estrobo de colores', kind: 'loop', async run(fx) { await strobeRun(fx, 'all', 0, true); } },
  strobePanic: { group: 'strobe', label: '😵 Estrobo de pánico (ritmo irregular)', kind: 'loop', async run(fx) { await strobeRun(fx, 'all', 0, false, true); } },
  // ---------- Fiesta y discoteca ----------
  party: { group: 'party', label: '🎉 Fiesta (colores)', kind: 'loop', async run(fx) {
    while (!fx.cancelled()) { fx.lights.forEach(l => fx.set({ on: true, bri: 254, xy: pick(PARTY), transitiontime: 3 }, [l])); await fx.sleep(900 / fx.speed); }
  } },
  disco: { group: 'party', label: '🪩 Discoteca (cambios rápidos)', kind: 'loop', async run(fx) {
    while (!fx.cancelled()) { fx.set({ on: true, bri: 254, xy: pick(PARTY), transitiontime: 0 }, [pick(fx.lights)]); await fx.sleep(Math.max(110, 260 / fx.speed)); }
  } },
  rainbow: { group: 'party', label: '🌈 Arcoíris suave', kind: 'loop', async run(fx) {
    let h = 0; while (!fx.cancelled()) { fx.lights.forEach((l, i) => fx.set({ on: true, bri: 220, xy: hueXy(h + i * 360 / fx.lights.length), transitiontime: 15 }, [l])); h = (h + 25) % 360; await fx.sleep(1500 / fx.speed); }
  } },
  club: { group: 'party', label: '💜 Club (morado y azul al ritmo)', kind: 'loop', async run(fx) {
    let a = false; while (!fx.cancelled()) { fx.set({ on: true, bri: 254, xy: a ? C.purple : C.blue, transitiontime: 1 }); await fx.sleep(250 / fx.speed); fx.set({ bri: 60, transitiontime: 2 }); await fx.sleep(250 / fx.speed); a = !a; }
  } },
  beat: { group: 'party', label: '🥁 Al ritmo (120 pulsos/min, color elegido)', kind: 'loop', async run(fx) {
    while (!fx.cancelled()) { fx.set({ on: true, bri: 254, xy: fx.color || C.red, transitiontime: 0 }); await fx.sleep(120); fx.set({ bri: 40, transitiontime: 3 }); await fx.sleep(Math.max(150, 500 / fx.speed - 120)); }
  } },
  neon: { group: 'party', label: '🟣 Neón (rosa y cian)', kind: 'loop', async run(fx) {
    let a = true; while (!fx.cancelled()) { fx.lights.forEach((l, i) => fx.set({ on: true, bri: 230, xy: (i % 2 === 0) === a ? rgbToXy(255, 0, 170) : rgbToXy(0, 230, 255), transitiontime: 6 }, [l])); a = !a; await fx.sleep(1200 / fx.speed); }
  } },
  // ---------- Carruseles y persecuciones ----------
  carousel: { group: 'motion', label: '🎠 Carrusel (el color gira por las luces)', kind: 'loop', async run(fx) {
    let k = 0; while (!fx.cancelled()) { fx.lights.forEach((l, i) => fx.set({ on: true, bri: i === k % fx.lights.length ? 254 : 25, xy: fx.color || C.orange, transitiontime: 2 }, [l])); k++; await fx.sleep(500 / fx.speed); }
  } },
  carouselRainbow: { group: 'motion', label: '🎡 Carrusel arcoíris', kind: 'loop', async run(fx) {
    let k = 0; while (!fx.cancelled()) { fx.lights.forEach((l, i) => fx.set({ on: true, bri: 230, xy: hueXy((i + k) * 360 / Math.max(3, fx.lights.length)), transitiontime: 4 }, [l])); k++; await fx.sleep(700 / fx.speed); }
  } },
  pingpong: { group: 'motion', label: '🏓 Ping-pong (va y vuelve)', kind: 'loop', async run(fx) {
    let k = 0, d = 1; while (!fx.cancelled()) { fx.lights.forEach((l, i) => fx.set({ on: true, bri: i === k ? 254 : 15, xy: fx.color || C.white, transitiontime: 1 }, [l])); if (fx.lights.length > 1) { k += d; if (k <= 0 || k >= fx.lights.length - 1) d = -d; } await fx.sleep(400 / fx.speed); }
  } },
  wave: { group: 'motion', label: '🌊 Ola de brillo', kind: 'loop', async run(fx) {
    let t = 0; while (!fx.cancelled()) { fx.lights.forEach((l, i) => fx.set({ on: true, bri: Math.round(40 + 214 * (0.5 + 0.5 * Math.sin(t - i))), xy: fx.color || C.blue, transitiontime: 6 }, [l])); t += 0.8; await fx.sleep(700 / fx.speed); }
  } },
  police: { group: 'motion', label: '🚓 Policía (rojo y azul girando)', kind: 'loop', async run(fx) {
    let k = 0; while (!fx.cancelled()) { fx.lights.forEach((l, i) => fx.set({ on: true, bri: 254, xy: (i + k) % 2 ? C.red : C.blue, transitiontime: 0 }, [l])); k++; await fx.sleep(300 / fx.speed); }
  } },
  lighthouse: { group: 'motion', label: '🗼 Faro (barrido lento)', kind: 'loop', async run(fx) {
    let k = 0; while (!fx.cancelled()) { const n = fx.lights.length; fx.lights.forEach((l, i) => fx.set({ on: true, bri: i === k % n ? 254 : 1, xy: C.warm, transitiontime: 8 }, [l])); k++; await fx.sleep(1100 / fx.speed); }
  } },
  // ---------- Más naturaleza y clima ----------
  rain: { group: 'ambient', label: '🌧 Lluvia (gris azulado que va y viene)', kind: 'loop', async run(fx) {
    while (!fx.cancelled()) { fx.lights.forEach(l => fx.set({ on: true, bri: Math.round(rnd(50, 110)), xy: [0.27, 0.29], transitiontime: 12 }, [l])); await fx.sleep(1400 / fx.speed); }
  } },
  snow: { group: 'ambient', label: '❄ Nevada (blanco frío brillante)', kind: 'loop', async run(fx) {
    while (!fx.cancelled()) { fx.lights.forEach(l => fx.set({ on: true, bri: Math.round(rnd(170, 254)), xy: [0.29, 0.30], transitiontime: 20 }, [l])); await fx.sleep(2200 / fx.speed); }
  } },
  autumn: { group: 'ambient', label: '🍂 Otoño (ocres y naranjas)', kind: 'loop', async run(fx) {
    const P = [rgbToXy(200, 90, 20), rgbToXy(160, 60, 10), rgbToXy(220, 140, 40)]; while (!fx.cancelled()) { fx.lights.forEach(l => fx.set({ on: true, bri: 170, xy: pick(P), transitiontime: 30 }, [l])); await fx.sleep(3500 / fx.speed); }
  } },
  summer: { group: 'ambient', label: '☀ Verano (sol intenso)', kind: 'state', async run(fx) { fx.set({ on: true, bri: 254, xy: [0.47, 0.43], transitiontime: 20 }); } },
  underwater: { group: 'ambient', label: '🐠 Bajo el agua', kind: 'loop', async run(fx) {
    while (!fx.cancelled()) { fx.lights.forEach(l => fx.set({ on: true, bri: Math.round(rnd(60, 160)), xy: pick([rgbToXy(0, 120, 255), rgbToXy(0, 200, 200), rgbToXy(0, 80, 180)]), transitiontime: 15 }, [l])); await fx.sleep(1700 / fx.speed); }
  } },
  // ---------- Calma ----------
  relax: { group: 'calm', label: '🧘 Relajación (turquesa respirando)', kind: 'loop', async run(fx) {
    while (!fx.cancelled()) { fx.set({ on: true, bri: 140, xy: rgbToXy(0, 190, 170), transitiontime: 40 }); await fx.sleep(4000 / fx.speed); fx.set({ bri: 60, transitiontime: 40 }); await fx.sleep(4000 / fx.speed); }
  } },
  warmDim: { group: 'calm', label: '🛋 Cálida y tenue', kind: 'state', async run(fx) { fx.set({ on: true, bri: 70, xy: [0.52, 0.41], transitiontime: 20 }); } },
  daylight: { group: 'calm', label: '🏢 Luz de día (blanco neutro)', kind: 'state', async run(fx) { fx.set({ on: true, bri: 254, xy: [0.3227, 0.329], transitiontime: 10 }); } },
  restore: { label: '↩ Restaurar las luces como estaban', kind: 'restore', async run() {} },
};
// ---------- Efectos propios (los pasos los crea el usuario) ----------
// paso: { on, color '#rrggbb', bri 0-100, fade s, wait s, waitMax s, target 'all'|'random'|'each' }
function stateOf(l) {
  if (!l?.state) return null;
  const s = l.state; const st = { on: s.on, bri: s.bri };
  if (s.colormode === 'xy' && s.xy) st.xy = s.xy; else if (s.colormode === 'ct' && s.ct) st.ct = s.ct; else if (s.colormode === 'hs') { st.hue = s.hue; st.sat = s.sat; }
  return st;
}
function customEffect(c) {
  const steps = Array.isArray(c.steps) ? c.steps : [];
  const loops = c.loop ? Infinity : Math.max(1, Number(c.repeat) || 1);
  return {
    kind: c.loop ? 'loop' : 'once',
    async run(fx) {
      for (let n = 0; n < loops && !fx.cancelled(); n++) {
        for (const st of steps) {
          if (fx.cancelled()) return;
          const times = Math.max(1, Number(st.times) || 1);
          for (let t = 0; t < times && !fx.cancelled(); t++) {
            if (st.on !== undefined || st.color || st.bri != null) {
              const body = { transitiontime: Math.round((Number(st.fade) || 0) * 10) };
              if (st.on === false) body.on = false;
              else {
                body.on = true;
                if (st.bri != null) body.bri = Math.max(1, Math.round(Number(st.bri) * 2.54));
                if (st.color) body.xy = rgbToXy(...hex(st.color));
              }
              const only = st.target === 'random' ? [pick(fx.lights)] : st.target === 'one' ? [fx.lights[(n + t) % fx.lights.length]] : null;
              fx.set(body, only);
            }
            const w = Number(st.wait) || 0, wm = Number(st.waitMax) || 0;
            const ms = (wm > w ? rnd(w, wm) : w) * 1000;
            if (ms > 0) await fx.sleep(ms / fx.speed);
          }
        }
        if (!steps.some(s => Number(s.wait) > 0 || Number(s.waitMax) > 0)) await fx.sleep(200);
      }
    },
  };
}
const effectList = () => Object.entries(EFFECTS).filter(([, e]) => !e.hidden).map(([id, e]) => ({ id, label: e.label, kind: e.kind, group: e.group || 'terror' }));

class HueBridge {
  constructor(cfg = {}) {
    this.cfg = { ip: '', username: '', rate: 10, ...cfg };
    this.pending = new Map();   // lightId -> estado pendiente (se fusionan)
    this.order = [];            // orden de envío (rueda)
    this.runs = new Map();      // runId -> { cancelled, lights, effect }
    this.saved = new Map();     // lightId -> estado antes de los efectos
    this.nextRun = 1;
    this.timer = null;
    this.lightsCache = null;
    this.onLog = () => {};
    this.onEnded = () => {}; // avisa a la interfaz cuando un efecto termina o se sustituye
  }
  configure(cfg) { Object.assign(this.cfg, cfg); this.lightsCache = null; }
  get paired() { return !!(this.cfg.ip && this.cfg.username); }

  // ---------- HTTP ----------
  request(method, p, body, ip = this.cfg.ip, timeout = 4000) {
    return new Promise((resolve, reject) => {
      if (!ip) return reject(new Error('Falta la dirección del puente Hue.'));
      const plain = /^http:\/\//.test(ip);
      const host = ip.replace(/^https?:\/\//, '');
      const [hostname, port] = host.split(':');
      const lib = plain ? http : https;
      const data = body === undefined ? null : Buffer.from(JSON.stringify(body));
      const req = lib.request({ hostname, port: port || (plain ? 80 : 443), path: p, method, timeout,
        rejectUnauthorized: false, // el puente usa un certificado propio en la red local
        headers: data ? { 'Content-Type': 'application/json', 'Content-Length': data.length } : {} }, (res) => {
        let s = ''; res.on('data', d => s += d); res.on('end', () => { try { resolve(JSON.parse(s || 'null')); } catch { reject(new Error('Respuesta no válida del puente')); } });
      });
      req.on('timeout', () => req.destroy(new Error('El puente Hue no responde (¿misma red WiFi?)')));
      req.on('error', reject);
      if (data) req.write(data);
      req.end();
    });
  }
  async discover() {
    // Servicio oficial de Philips: devuelve los puentes de tu misma red.
    const found = await new Promise((resolve) => {
      https.get('https://discovery.meethue.com/', { timeout: 5000 }, (res) => {
        let s = ''; res.on('data', d => s += d); res.on('end', () => { try { resolve(JSON.parse(s)); } catch { resolve([]); } });
      }).on('error', () => resolve([])).on('timeout', function () { this.destroy(); resolve([]); });
    });
    return (Array.isArray(found) ? found : []).map(b => ({ id: b.id, ip: b.internalipaddress }));
  }
  async pair(ip) {
    const r = await this.request('POST', '/api', { devicetype: 'terror_sound_launcher#pc' }, ip);
    const ok = r?.[0]?.success?.username;
    if (ok) { this.configure({ ip, username: ok }); return { ok: true, username: ok, ip }; }
    const e = r?.[0]?.error;
    if (e?.type === 101) return { ok: false, needButton: true, error: 'Pulsa el botón redondo del puente Hue y vuelve a darle a «Vincular» (tienes 30 segundos).' };
    return { ok: false, error: e?.description || 'No se pudo vincular' };
  }
  async lights(force = false) {
    if (!this.paired) return [];
    if (this.lightsCache && !force) return this.lightsCache;
    const r = await this.request('GET', `/api/${this.cfg.username}/lights`);
    if (Array.isArray(r) && r[0]?.error) throw new Error(r[0].error.description);
    this.lightsCache = Object.entries(r || {}).map(([id, l]) => ({ id, name: l.name, type: l.type, reachable: l.state?.reachable !== false, color: !!l.state?.xy, state: l.state }));
    return this.lightsCache;
  }
  async groups() {
    if (!this.paired) return [];
    const r = await this.request('GET', `/api/${this.cfg.username}/groups`);
    return Object.entries(r || {}).filter(([, g]) => g.lights?.length).map(([id, g]) => ({ id, name: g.name, type: g.type, lights: g.lights }));
  }

  // ---------- Envío regulado ----------
  // Tope general de intensidad (Modo Show): todo lo que se manda a las luces se escala con él.
  setCap(pct) {
    this.cap = Math.max(0.01, Math.min(1, (Number(pct) || 100) / 100));
    this.uncapped ||= new Map();
    for (const l of this.lightsCache || []) {
      if (!l.state?.on) continue;
      const b = this.uncapped.get(l.id) ?? l.state.bri ?? 254;
      this.queue(l.id, { bri: b, transitiontime: 2 });
    }
    return Math.round(this.cap * 100);
  }
  queue(lightId, st) {
    if (st.bri != null) { this.uncapped ||= new Map(); this.uncapped.set(lightId, st.bri); }
    const cur = this.pending.get(lightId);
    this.pending.set(lightId, cur ? { ...cur, ...st } : { ...st });
    if (!this.order.includes(lightId)) this.order.push(lightId);
    if (!this.timer) { this.pump(); this.timer = setInterval(() => this.pump(), Math.round(1000 / Math.max(2, this.cfg.rate || 10))); }
  }
  pump() {
    const id = this.order.shift();
    if (id === undefined) { clearInterval(this.timer); this.timer = null; return; }
    const st = this.pending.get(id); this.pending.delete(id);
    // Con la luz apagada no se puede cambiar el color: solo se manda «off».
    const body = st.on === false ? { on: false, transitiontime: st.transitiontime ?? 0 } : { ...st };
    if (body.bri != null && this.cap != null && this.cap < 1) body.bri = Math.max(1, Math.round(body.bri * this.cap));
    this.request('PUT', `/api/${this.cfg.username}/lights/${id}/state`, body, this.cfg.ip, 2000).catch(e => this.onLog('Hue: ' + e.message));
  }

  async resolveLights(lights) {
    if (!lights?.length || lights.includes('all')) return (await this.lights()).filter(l => l.reachable).map(l => l.id);
    return lights.map(String);
  }
  async snapshot(ids) {
    const all = await this.lights(true).catch(() => []);
    for (const id of ids) {
      if (this.saved.has(id)) continue; // ya guardado por un efecto anterior
      const l = all.find(x => x.id === id); if (!l?.state) continue;
      this.saved.set(id, stateOf(l));
    }
  }
  restore(ids, transitiontime = 4) {
    for (const id of ids || [...this.saved.keys()]) {
      const st = this.saved.get(id); if (!st) continue;
      if (st.on) this.queue(id, { ...st, transitiontime }); else this.queue(id, { on: false, transitiontime });
      this.saved.delete(id);
    }
  }

  // Lanza un efecto. Devuelve el id de la ejecución (para pararlo).
  async start({ effect, lights, color, bri, speed = 1, intensity = 100, restoreAfter, restoreFade, duration, strobe, storm, custom } = {}) {
    if (!this.paired) throw new Error('Philips Hue no está vinculado.');
    const def = custom ? customEffect(custom) : EFFECTS[effect]; if (!def) throw new Error('Efecto desconocido: ' + effect);
    restoreAfter ??= def.restoreAfter;
    const k = Math.max(0.01, Math.min(1, (Number(intensity) || 100) / 100));
    const ids = await this.resolveLights(lights);
    if (def.kind === 'restore') { this.stopAll(true); return null; }
    // Un efecto nuevo sustituye a otro que esté usando las mismas luces.
    // Los efectos fijos (un color, una intensidad, un ambiente) se quedan «puestos» hasta que su botón
    // se apaga, y entonces las luces vuelven a como estaban antes (prev). Un relámpago encima de un
    // color fijo no lo quita: al acabar vuelve a ese color.
    const prev = new Map();
    for (const [rid, r] of this.runs) {
      if (!r.lights.some(l => ids.includes(l))) continue;
      if (def.kind === 'state' && r.kind === 'state') { for (const [l, st] of r.prev || []) if (ids.includes(l)) prev.set(l, st); this.stop(rid, false); }
      else if (r.kind !== 'state') this.stop(rid, false);
    }
    if (def.kind === 'state') {
      // Estado previo: el que guardó otro efecto (antes de un bucle) o el actual de la luz.
      const all = await this.lights(true).catch(() => []);
      for (const id of ids) {
        if (prev.has(id)) continue;
        if (this.saved.has(id)) { prev.set(id, this.saved.get(id)); this.saved.delete(id); continue; }
        const st = stateOf(all.find(x => x.id === id)); if (st) prev.set(id, st);
      }
    } else await this.snapshot(ids);
    const runId = this.nextRun++;
    const tt = Math.round(Math.max(0, Number(restoreFade ?? 2)) * 10); // fundido al volver (décimas de s)
    const run = { id: runId, effect, lights: ids, cancelled: false, kind: def.kind, prev, tt, restoreAfter };
    this.runs.set(runId, run);
    const fx = {
      lights: ids, speed: Math.max(0.2, Number(speed) || 1), bri, color: color ? rgbToXy(...hex(color)) : null, p: strobe || {}, storm: storm || {},
      cancelled: () => run.cancelled,
      live: () => run.live ?? 0,
      sleep: (ms) => new Promise(r => setTimeout(r, Math.max(0, ms))),
      set: (st, only) => {
        if (run.cancelled) return;
        // Intensidad del botón: escala el brillo de todo el efecto.
        if (st.bri != null && k < 1) st = { ...st, bri: Math.max(1, Math.round(st.bri * k)) };
        for (const id of only || ids) this.queue(id, st);
      },
    };
    def.run(fx).catch(e => this.onLog('Efecto Hue: ' + e.message)).finally(() => {
      const wasCancelled = run.cancelled;
      if (def.kind === 'state' && !wasCancelled) return; // sigue «puesto» hasta que se apague
      if (this.runs.get(runId) === run) { this.runs.delete(runId); this.onEnded(runId); }
      // Al acabar solo (relámpago, ráfaga, estrobo con N destellos) vuelve a como estaban, con fundido.
      if (!wasCancelled && (restoreAfter ?? true)) this.restore(ids, tt);
    });
    // Duración: los bucles y colores fijos se apagan solos y vuelven al estado anterior.
    if (Number(duration) > 0 && def.kind !== 'once') setTimeout(() => { if (this.runs.get(runId) === run) this.stop(runId, restoreAfter ?? true); }, Number(duration) * 1000);
    return runId;
  }
  live(runId, v) { const r = this.runs.get(Number(runId)); if (r) r.live = Number(v) || 0; return !!r; }
  stop(runId, restore = true) {
    const r = this.runs.get(runId); if (!r) return;
    r.cancelled = true; this.runs.delete(runId); this.onEnded(runId);
    if (!restore) return;
    const tt = r.tt ?? 4;
    if (r.kind !== 'state') return this.restore(r.lights, tt);
    // Color fijo apagado: cada luz vuelve a como estaba antes de encenderlo.
    for (const [id, st] of r.prev || []) {
      if (this.saved.has(id)) { this.saved.set(id, st); continue; } // hay un efecto encima: volverá a esto al acabar
      this.queue(id, st.on ? { ...st, transitiontime: tt } : { on: false, transitiontime: tt });
    }
  }
  stopAll(restore = true) {
    const states = [...this.runs.values()].filter(r => r.kind === 'state');
    for (const id of [...this.runs.keys()]) this.stop(id, false);
    if (restore) {
      this.restore();
      // Los colores fijos, del último al primero, para volver al estado de antes de todo.
      for (const r of states.reverse()) for (const [id, st] of r.prev || []) this.queue(id, st.on ? { ...st, transitiontime: 4 } : { on: false, transitiontime: 4 });
    }
  }
  // Control en directo desde el panel de luces.
  setLight(id, st) {
    const body = { ...st };
    if (body.color) { body.xy = rgbToXy(...hex(body.color)); delete body.color; }
    if (body.briPct != null) { body.bri = Math.max(1, Math.round(body.briPct * 2.54)); delete body.briPct; }
    for (const [rid, r] of this.runs) if (r.lights.includes(String(id))) this.stop(rid, false);
    this.saved.delete(String(id));
    this.queue(String(id), body);
    if (this.lightsCache) { const l = this.lightsCache.find(x => x.id === String(id)); if (l?.state) Object.assign(l.state, body); }
  }
  status() { return { paired: this.paired, ip: this.cfg.ip, running: [...this.runs.values()].map(r => ({ id: r.id, effect: r.effect })) }; }
}

module.exports = { HueBridge, EFFECTS, effectList, rgbToXy };
