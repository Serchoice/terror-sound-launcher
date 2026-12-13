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

## Novedades v0.3

- **Dolby Digital 5.1 en .ac3 y .vob (DVD)**, también DTS, MKV, MP4, MPG y otros: se convierten solos al añadirlos (sin pérdida añadida, en caché) y cada canal sale por su altavoz. Las pistas largas (más de 4 minutos) se reproducen desde el disco sin llenar la memoria.
- **Philips Hue**: botón 💡 Hue para vincular el puente (red local, sin nube). Botones de luz, sonidos que lanzan una luz a la vez y luces dentro de secuencias y shows. Efectos de terror: relámpago corto y largo, tormenta, fluorescente estropeado, rojo sangre, penumbra roja, latido, pulsos de colores, vela, respiración espectral, verde tóxico, alarma, estroboscopio, susto, apagón, oscurecer, color fijo y luz normal. «Luces normales» para todo y deja las luces como estaban.
- **Show (línea de tiempo)**: pista maestra con forma de onda y eventos en segundos exactos (lanzar, parar, fundir, luces…). Al escucharlo, la tecla **M** marca un relámpago en ese instante y la **N** un evento vacío.
- **Secuencias**: pasos «a la vez que el anterior» (varios botones y luces juntos, cada uno con su retraso), acciones de luz y plantilla «trueno + relámpago».
- **Iconos** (emojis de terror o imagen propia) y **fondo de pantalla** con oscurecido y opacidad de botones (🖼 Aspecto).
- **🔌 Tarjeta**: perfil del proyecto (óptico → home cinema, analógico → Z906 o estéreo). Pone la salida de Windows que toca al abrir el proyecto y deja la anterior al cerrar el programa. Avisa si la tarjeta no está en 5.1 y abre Creative App con los pasos.

El conversor incluido es FFmpeg (licencia GPL), usado como programa aparte.
