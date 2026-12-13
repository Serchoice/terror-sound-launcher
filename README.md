# Terror Sound Launcher

Lanzador de sonidos para espectáculos, eventos y pasajes del terror.
**Propietario y autor: Sergio Moral.** © Sergio Moral. Todos los derechos reservados.

## Qué hace (versión 0.1)
- Rejilla de botones por categorías (pestañas), con colores, teclas y arrastrar y soltar.
- **WAV 5.1 / 7.1 nativo**: cada canal del archivo sale por su altavoz (FL FR C LFE SL SR).
  La tarjeta debe estar configurada en 5.1 en Windows.
- Enviar un sonido mono o estéreo a uno o varios altavoces concretos (por ejemplo, solo el trasero izquierdo).
- Varias salidas lógicas, cada una a una tarjeta o dispositivo distinto, con tono de prueba por altavoz.
- Acciones de clic izquierdo y derecho: toggle, start, reiniciar, fade in, toggle con fundido, crossfade, parar y fundir.
- Modos globales Normal / Fade in / Crossfade, PARAR TODO (Esc) y FUNDIR TODO (F), bloqueo de sonidos.
- Volumen, bucle, inicio y fin, velocidad, panorama y fundidos por botón; reproductores con volumen en vivo y medidores.
- Proyectos `.tsl` con rutas relativas (portátiles) y copia `-prev` en cada guardado; borrador automático.
- La ventana siempre cabe en el monitor: se ajusta al área de trabajo y se recoloca al cambiar de pantalla o resolución.

## Desarrollo
```
npm install
npm start          # abre la app
npm test           # pruebas rápidas
npm run dist:win   # instalable + portable (solo cuando Sergio lo pida)
```
