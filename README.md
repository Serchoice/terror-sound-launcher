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

## Novedades v0.4

- **Intensidad** (1–100 %) en cada luz: botones, sonidos con luz, pasos de secuencias y eventos del show.
- **14 efectos de terror nuevos**: chispazo eléctrico, bombilla muriéndose, poltergeist, persecución, televisión sin señal, fuego del infierno, morgue, relámpago rojo, disparos, explosión, flash de cámara, respiración roja, taquicardia y portal.
- **Mis efectos**: editor de efectos propios escritos en un lenguaje sencillo en español («rojo 80% en 2 s», «espera 0,2-1 s», «apaga», «parpadeo 8», «bucle»…). Gratis y sin internet.
- **Panel de luces en directo** (🎚 Panel): encender o apagar, brillo y color de cada luz o de todas, y lanzar efectos a mano.
- **Opciones por paso** (ideas de las multiacciones de Stream Deck): probabilidad, repetir N veces, volumen propio, saltar si ya suena, desactivar y nota. Acciones nuevas: «Volumen general a…» (con fundido) e «Ir a la categoría…».
- **Secuencia paso a paso**: cada pulsación del botón hace el siguiente paso y vuelve a empezar al final.

## Novedades v0.5

- **Editar** es el primer botón de la barra. **📖 Manual** (F1): manual completo a pantalla completa, con buscador y capturas.
- **16 ambientes de luz** (no de terror): chimenea, vela tranquila, cine (azul al 35 %), desierto, primavera, amanecer, anochecer, nublado, tormenta de verano, bosque, mar, aurora, noche, romántico, lectura y fiesta.
- **Mis efectos**: acepta frases más libres («luz roja al 50 por ciento fundido de 2 segundos»), enseña cómo las entiende y sugiere la palabra correcta si hay un error. Chuleta de ejemplos al lado. **Biblioteca personal** (en todos los proyectos) con importar y exportar (`.tslfx`).
- **⚙ Configuración**: ajustes del proyecto, ajustes por defecto de los proyectos nuevos y plantillas con importar y exportar (`.tsltpl`).
- **🎧 Monitorizar** (Ctrl+M): todo lo que pulses suena solo por los auriculares, sin luces, hasta que lo vuelvas a pulsar.
- **📦 Compilar proyecto**: carpeta con el proyecto y copia de todos sus sonidos, imágenes y efectos, para llevarlo a otro PC. Si faltan sonidos, se buscan y reenlazan.
- **Copia local automática**: los sonidos de discos externos se copian a «Escritorio › proyecto _ (nombre)» y el proyecto pasa a usar esa copia.

## Novedades v0.11
- Luces Hue: estrobos configurables (destellos, velocidad, color) y botón «mientras lo mantienes pulsado»; presets nuevos de fiesta, carruseles, naturaleza y calma, agrupados por apartados; volver al estado anterior con fundido (2 s) y duración opcional.
- «Luces normales» configurables también desde Hue y el panel de luces, y aplicadas al abrir.
- Modo Show: pinchar en la barra salta a ese momento. Reloj y cuentas atrás en la barra superior o sobre los botones.
- Grabar todo lo que suena en el programa o en el PC, a nivel fijo con limitador.
- Iconos por temáticas (terror, naturaleza y clima, animales, fantasía…) con dibujos propios, 48 colores y selector libre.
- Clic derecho › Eliminar, ↶ Deshacer / ↷ Rehacer en la barra de edición, ■ Parar junto a Probar, acciones «Lanzar / fade out» y «Fade in / parar».

## Novedades v0.10
- Show: varias pistas maestras fundidas entre sí, Pausar/Parar en el editor, marcas y cabezal arrastrables, seleccionar y duplicar eventos, volumen por evento, limitador (−0,5 a −6 dB), duración fija con fundido final y bucle fundido consigo mismo.
- Botón del show con tiempo transcurrido/restante, etiqueta «🎬 show» en los botones que lanza y pestaña roja a la derecha para volver al show.
- «Más» como desplegable en la barra superior; «Sonando» en el escritorio cuando hay pocos botones; animación tipo «lower third» al entrar y salir.
- Vídeo como fondo de pantalla; proyecto estéreo o 5.1; Modo Show (volumen, luces, pausar, detener; Esc para salir).

## Novedades v0.9.1

- **Guardar con el nombre del proyecto**: si cambias el nombre en ⚙ Configuración y guardas, la carpeta «proyecto _ nombre» y el `.tsl` pasan a llamarse igual (con sus sonidos e imágenes y las rutas al día). Si ya existe una carpeta con ese nombre, pregunta. Al guardar con el diálogo, el nombre que escribes es el del proyecto.
- Guardar dentro de una carpeta cualquiera siempre crea «proyecto _ nombre» (antes no se creaba si esa carpeta tenía una subcarpeta «sonidos»).
- **Arranque cortado** si se cerró el programa con la pestaña «Más» abierta: la ventana salía vacía y no se abría el proyecto del doble clic. Arreglado.
- Si no se puede guardar, sale un aviso con el motivo (antes no pasaba nada).
- Prueba: `TSL_TEST=1 xvfb-run -a electron --no-sandbox tests/smoke-v9-guardar.js <muestras>`.

## Novedades v0.9

- **Proyecto vacío al abrirlo (arreglado)**: lo que añadías sin pulsar Guardar solo quedaba en el borrador interno, y el `.tsl` seguía vacío. Ahora el título marca ● «sin guardar», al cerrar pregunta si guardar, Abrir y Ctrl+O preguntan antes, y al abrir un proyecto con cambios sin guardar de la última vez ofrece recuperarlos.
- Fundidos visibles en la forma de onda de «Sonando»: la envolvente (fade in, fundido automático y Fade al parar) se dibuja en la onda y la onda se apaga o se enciende con el volumen real (FADE IN / FADE OUT).
- Botón en marcha con borde de color propio y pulsante (azul por defecto; 🖼 Aspecto), también en el móvil.
- Modo edición: **seleccionar varios** (☑, Ctrl+clic, Mayús+clic, Ctrl+A) y cambiar en todos, copiar, cortar, duplicar, mover o eliminar.
- Panel de luces: **enlazar luces** (🔗): lo que haces en una enlazada pasa en todas, también los efectos.
- **«Luces normales» configurable** (⚙ Configuración): además de restaurar, puede poner un ambiente, efecto o color con intensidad.
- Vídeo en la misma pantalla que el programa: siempre delante.
- Móvil: pestaña **💡 luces** con el panel en directo, y el mismo fondo de pantalla que el PC. Red **Tailscale** reconocida en el QR para usar el mando con datos móviles.
- Prueba: `TSL_TEST=1 xvfb-run -a electron --no-sandbox tests/smoke-v9.js <muestras>` (puente Hue simulado).

## Novedades v0.8

- Pestaña «Más» (columna derecha): mezcla (volumen del próximo y crossfader A/B), pantalla de vídeo, QLC+, OSC y MIDI, reloj y temporizadores, programaciones, notas y lista, grabar, voz rápida, historial y recientes.
- Tipos de botón nuevos: vídeo/imagen a pantalla (src/screen), lista de reproducción, voz (System.Speech → WAV), QLC+ (WebSocket), OSC/HTTP/MIDI, ejecutar programa y enlace. Integraciones de red en src/integrations.js.
- Efectos de audio por botón con preajustes de terror, ducking, pausa, marcadores y editor de forma de onda, matriz de mezcla y EQ por salida, favoritos, etiquetas, buscador (Ctrl+F) y deshacer (Ctrl+Z).
- Prueba: `TSL_TEST=1 xvfb-run electron --no-sandbox tests/smoke-v8.js <muestras>` (QLC+, OSC y web simulados).

## Novedades v0.7

- Cada proyecto en su carpeta: «Nuevo» pide nombre y lugar (Escritorio por defecto) y crea `proyecto _ nombre` con el `.tsl` dentro. Guardar copia ahí todo lo que esté fuera (por defecto, siempre), sin repetir lo ya copiado.
- Abrir `.tsl` con doble clic aunque el programa ya esté abierto (una sola instancia); aviso si el archivo está dañado.
- Forma de onda en «Sonando» más alta, con el minuto al pasar el ratón; las pistas de un mismo botón saltan juntas.
- Mando móvil: «Sonando» siempre visible, imágenes de los botones (ruta `/img/<id>` con clave), ping cada segundo con reconexión si la conexión se queda colgada (iPhone), recarga automática si la página es de otra versión, errores del móvil avisados en el PC, tocar la barrita = saltar.
- Prueba: `TSL_TEST=1 xvfb-run electron --no-sandbox tests/smoke-v7.js <muestras>`.

## Novedades v0.6

- **Toggle de secuencias arreglado**: el segundo toque apaga la secuencia entera aunque ya haya hecho todos sus pasos (sonidos, secuencias que lanzó y luces). Las luces fijas (colores, intensidades, ambientes) vuelven a como estaban al apagarlas, también en los botones de luz.
- **Mover, copiar y pegar botones** entre categorías: arrastrar a una pestaña (se abre si te quedas encima), Ctrl al soltar = copiar, clic derecho (copiar, cortar, duplicar, pegar, mover a, copiar a) y Ctrl+C / Ctrl+X / Ctrl+V.
- **Colocación automática o libre** en modo edición (huecos donde quieras) y ordenar por nombre, tipo o color.
- **Grupos con luces** (botones de luz creados) y **volumen propio** de cada sonido dentro del grupo.
- **Imagen propia de fondo** con el texto encima (o pequeña encima / debajo del texto).
- Etiquetas **ESTÉREO**, **MONO** y **🎞 VÍDEO** además de 5.1.
- **Sonando** con forma de onda: clic o arrastrar para ir a otro momento, y velocidad/tono en directo.
- **Candado de Monitorizar**: lo que ya sonaba para el público queda bloqueado 🔒 hasta desactivarlo.
- **Guardar copia todo** a la carpeta del proyecto (sonidos, imágenes, fondos y efectos de luz de la biblioteca que usa).
- **Biblioteca de efectos**: gestionar (renombrar, borrar varios, exportar) y aviso para sobrescribir si el nombre ya existe (también en importar y plantillas).
- **Mando móvil**: el botón que suena se ilumina y «Sonando» se actualiza aunque el PC esté minimizado; menú ☰ que se cierra; control en directo de cada sonido (forma de onda, volumen, velocidad, solo, fundir, parar); **✎ Editar** botones desde el móvil; elegir la red del QR para usarlo con la **zona wifi del móvil** cuando no hay wifi.
- Prueba: `xvfb-run -a electron --no-sandbox tests/smoke-v6.js <carpeta con estereo.wav, mono.wav, prueba-5.1.wav y video.mp4>`.

## Novedades v0.12

- **Copiar y pegar atributos** (clic derecho en modo edición): todo lo de un botón menos su sonido, para pegarlo en otros.
- **🔍 Buscar sonido tecleando** al añadir un botón, al instante y con escucha al pasar el ratón. Las carpetas se eligen en ⚙ Configuración y valen para todos los proyectos.
- **Editor de forma de onda** con Reproducir / Pausa (Espacio), Parar y línea blanca que se mueve también mientras suena.
- **Bucle con fundido**: el final se funde con el principio (1-2 s) para que la vuelta no se note. También en pistas largas.
- **Luz Hue con pestañas** «Efecto de luz» y «Luz fija» (color e intensidad).
- **Arrastrar entre dos botones** con raya de inserción (también en colocación libre).
- Corregido: la lista «Sonando» ya no se rehace entera al lanzar un show (las ondas no saltan); «Probar desde el cabezal» arranca los sonidos de eventos anteriores por su sitio, dibuja esos sonidos en la línea de tiempo y no se salta la pista maestra si aún no se había leído.

## v0.15.1
- Micrófono: «Voz directa por la tarjeta» (`settings.mic.direct`): la app solo añade la reverb/eco del efecto base (`buildFx(..., wetOnly)`), la voz seca va por la escucha directa de la tarjeta sin retardo.

## v0.15
- Micrófono en directo (`src/renderer/mic.js`, `pitch-worklet.js`): voz por la salida/altavoces elegidos, volumen 0–200 %, efecto base y botones tipo `mic` (cambio de voz con fundido, mantener, duración; abrir/cerrar; silenciar). Sin echoCancellation/noiseSuppression/AGC. Prueba `tests/smoke-mic.js` (micro falso de Chromium).
- Asistente de programas complementarios (primera vez en cada PC y en ➕ Más): Everything (winget), aplicación Stream Deck (winget Elgato.StreamDeck), plugin de Stream Deck (incluido, con aviso de versión nueva) y VB-Cable (descarga oficial, pide administrador). Lista en `src/main.js` (depsStatus); si la app empieza a usar otro programa externo, añadirlo ahí y subir `ASSISTANT_REV` en app.js. Prueba `tests/smoke-v15.js` (TSL_FAKE_WIN=1).

## v0.14
- «Sonando» en el escritorio se aparta de las imágenes del tapiz y va por delante.
- Copiar, pegar, copiar a y mover a otra categoría las imágenes del tapiz.
- Stream Deck: órdenes `--boton=<id> [--derecho]`, `--parar`, `--fundir`, `--go` (segunda instancia, sin traer la ventana) y API del mando `GET /api/boton/<id>?k=CLAVE`, `/api/parar`, `/api/fundir`, `/api/go`. Diálogo «Llevar a Stream Deck…» con icono PNG 288×288.
- Móvil: los nombres largos ya no empujan el icono fuera del botón.
- Plugin propio de Stream Deck (`streamdeck/com.sergiomoral.tsl.sdPlugin`, plugin HTML SDK 2 sin dependencias): acciones Botón (lista, tecla iluminada al sonar, mantener luces), Parar, Fundir, GO, Volumen general e Intensidad de luces (dial de Stream Deck + o tecla). Habla con la app por `ws://127.0.0.1:8091` (`src/streamdeck-server.js`, rechaza Origin web). `node tools/pack-streamdeck.js` crea `vendor/streamdeck/TerrorSoundLauncher.streamDeckPlugin`, que va en el instalador (resources/streamdeck) y en la release. Se instala desde ➕ Más › Stream Deck. Prueba: `tests/smoke-sd.js` (Stream Deck falso).

## v0.13
- Las ventanas de abrir recuerdan la última carpeta usada (por tipo) y el buscador recuerda la última búsqueda.
- «Todos» en altavoces fijos (5 altavoces y subwoofer a la vez).
- Imágenes en el tapiz por categoría (`c.images`): mover, redimensionar por las esquinas (proporcional por defecto, Mayús libre), los botones les dejan sitio; se copian al guardar el proyecto.
- Mover categorías arrastrando la pestaña en modo edición.

## v0.12.2
- El buscador de sonidos usa **Everything** (voidtools) si está instalado: resultados al instante, también en discos externos. Lo abre en segundo plano si está cerrado y, si no está, ofrece instalarlo (winget o su web). Sin Everything, sigue el índice propio.
- El instalador lleva `es.exe` (línea de comandos de Everything, licencia MIT) en `resources/es`.

## v0.12.1

- **Buscador de sonidos rápido también en discos externos**: el índice se guarda en disco y al abrir el buscador sale al instante; la primera lectura va en segundo plano (varias carpetas a la vez) y se puede buscar mientras llegan los archivos. Al arrancar el programa se prepara solo.
