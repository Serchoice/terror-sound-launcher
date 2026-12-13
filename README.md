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

## Novedades v0.2
- **Mando móvil** (Android e iPhone) desde el navegador: código QR, clave, reconexión automática, instalable en la pantalla de inicio. Toque = acción principal, mantener = secundaria; PARAR, FUNDIR y GO siempre visibles.
- **Secuencias (cues con GO)**: pasos con espera aleatoria mín.–máx., «esperar GO», «hasta el final», fundir todo / parar todo como paso, repetición N veces o en bucle; siempre se pueden parar. Plantillas «sonido a intervalos aleatorios» y «susto con GO».
- **Grupos**: simultáneo, aleatorio (nunca el mismo dos veces seguidas), barajado y en orden.
- **Movimiento surround**: rodear al público, delante→detrás, izquierda→derecha por detrás, errático…
- **Variación aleatoria** de tono y volumen por sonido; **preescucha** con Alt+clic; botón **Solo**; **categorías biblioteca** ocultas; protección de ambientes; la pantalla del PC no se apaga durante el show.

## Desarrollo
```
npm install
npm start          # abre la app
npm test           # pruebas rápidas
npm run dist:win   # instalable + portable (solo cuando Sergio lo pida)
```
