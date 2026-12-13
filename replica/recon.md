# Recon: Sound Show 2 → Terror Sound Launcher

Clean-room: se estudian funciones y flujos, no código ni recursos de Sound Show.
Propietario del clon: **Sergio Moral**.

## 1. Alcance
- **App y plataforma:** Sound Show 2.0.5 (Rust + Tauri). Escritorio Windows como objetivo y mando desde el móvil (Android e iOS).
- **Parte que se clona:** el bucle principal de un espectáculo: preparar botones → lanzar, fundir y parar sonidos en directo hacia varios altavoces → controlar desde otro dispositivo.
- **Usuario:** Sergio, para eventos y pasajes del terror. Uso propio, no comercial.

## 2. Fuentes
| Fuente | URL / ruta | Qué aporta |
|---|---|---|
| Apuntes de Sergio (34 págs.) | Manual Sound Show 2/Apuntes_Sound_Show_2_actualizado.pdf | Docs oficiales, notas de versión 2.0.0–2.0.5 y Discord resumidos |
| Web oficial | https://soundshow.app/es/ | Posicionamiento y lista de funciones |
| Docs: Free vs Pro y API WebSocket | soundshow.app/es/docs (resumen en los apuntes, cap. 2 y 10) | Funciones de pago y protocolo del mando |
| La app instalada (Pro, 2.0.x) | Acceso directo en la carpeta | Recorrida el 13/12/2026 con control de pantalla (ver sección 10) |
| Vídeos de YouTube (v1) | Enlazados desde soundshow.app | Flujos de Instrucciones y playlists |

## 3. Pantallas
| ID | Pantalla | Cómo se llega | Propósito | Componentes clave | Estados |
|---|---|---|---|---|---|
| S01 | Espacio de trabajo principal | Inicio | Lanzar en directo | Barra superior (Edit, menús), pestañas de categorías, rejilla 6x4, Favoritos, panel de reproductores, Next volume, botón de modo | vacío, sonando, modo edición |
| S02 | Modo edición | Botón Edit | Preparar el show | + en celda vacía, engranaje por panel, casilla de selección múltiple, arrastrar (Ctrl duplica, Alt enlaza) | sin selección, selección múltiple |
| S03 | Diálogo del elemento (playable) | Clic en botón en edición | Configurar un sonido | Nombre, color, icono, volumen, salida, canales, fundidos, bucle, inicio/fin, tags, acciones izq./der., tecla, MIDI | sonido, vídeo, playlist, random, instrucción… |
| S04 | Editor de forma de onda (Pro) | Desde S03 | Inicio, fin, bucles y marcadores | Forma de onda con zoom y RMS | — |
| S05 | Panel de Instrucciones | Panel / botón Instrucciones | Secuencias de cues con GO | Raíz + hijos, simultáneo/secuencial/aleatorio, autostart, retraso mín./máx., loop, GO (Enter) | vacío, en curso |
| S06 | Panel de playlist | Panel | Música en secuencia | Lista, autoplay, aleatorio, bucle, volumen propio | — |
| S07 | Opciones → Dispositivos de audio | Menú Opciones | Salidas lógicas a dispositivos físicos | Driver, salidas (subir/bajar), canales 5.1/7.1, búfer, rol preview | dispositivo desconectado |
| S08 | Opciones → Teclado y MIDI | Menú Opciones | Atajos y navegación | Tab/Ctrl+Tab categorías, atajos globales, acciones MIDI | — |
| S09 | Opciones → Integraciones → Servidor remoto | Menú Opciones | Mando web y Stream Deck | Puerto 8080, contraseña de 6 o más caracteres, servir página web, orígenes externos | parado, en marcha (n clientes) |
| S10 | Mando web (navegador del móvil) | http://IP:8080/ | Control remoto | Rejilla, reproductores, stop | desconectado, conectado |
| S11 | Opciones → Apariencia | Menú Opciones | Tema, textos, borde del botón activo | — | — |
| S12 | Proyecto → Editar/Nuevo/Abrir | Menú Proyecto | Rutas relativas, fusionar, ejemplo | — | — |
| S13 | Pantallas y visuales | Menú Ver | Vídeo, imagen, mapeado | Pantallas lógicas, capas, áreas | — |
| S14 | Iluminación | Opciones → Lighting | QLC+/MIDI | Luces, deslizadores | — |
| S15 | Acerca de / Diagnóstico | Menú About | Logs y soporte | — | — |

## 4. Flujos (clics del camino feliz entre paréntesis)
- **F01 Montar un pasaje:** S01 → Edit → arrastrar carpeta (crea categoría) → S03 por botón (color, tecla, salida) → guardar. (~6 + 4 por botón)
- **F02 Lanzar en directo:** S01 clic o tecla → reproductor en el panel → Fade/Stop. (1)
- **F03 Susto en un altavoz concreto:** S03 → salida → canal (p. ej. trasero izquierdo) → lanzar. (4) *Límite: SS2 no lee los WAV 5.1 como entrada; hay que exportar 6 pistas mono.*
- **F04 Secuencia de cues:** S05 → arrastrar sonidos → raíz simultánea o secuencial → autostart y retrasos → guardar → GO. (8 o más; según el propio desarrollador es lo menos amigable)
- **F05 Sonido aleatorio o a intervalos (cuervo cada 10–30 s):** S05 → raíz en bucle → retraso de 10 a 30 s. (6)
- **F06 Control desde el móvil:** S09 → puerto y contraseña → iniciar → abrir la URL en el móvil. (5) *Sin app para iOS; la app Remote es solo para Android y Windows.*
- **F07 Parar todo:** Esc o Fade All. (1)

## 5. Componentes
Botón de la rejilla (color, icono, insignias, progreso, borde activo), pestaña de categoría, rejilla configurable, reproductor (título, tiempo, forma de onda, volumen, pausa, stop, candado, enlace), deslizador de volumen y Next volume, niveles de volumen, crossfader, diálogo modal con buscador, selector de color, captura de tecla, medidor de nivel, árbol de instrucciones con GO, lista de playlist, tarjeta de salida de audio.

## 6. Modelo de datos inferido
- **Project** (nombre, rutas relativas, ajustes, outputs[], categories[]): confianza alta (.ssp, cap. 3).
- **Category** (nombre, color, filas y columnas, items[], subcategorías): alta.
- **Playable** (tipo sonido | vídeo | playlist | random | simultáneo | instrucción | acción | luz | midi | osc | comando; archivo, volumen, salida, mapeo de canales, fundidos, bucle e inicio/fin, marcadores, tags, acción izq./der., tecla, enlace al original): alta.
- **Instruction step** (target, acción start/stop/fade, modo simultáneo/secuencial/aleatorio, autostart, delay_min y delay_max, loop -1…n): alta (cap. 17).
- **LogicalOutput** (nombre, dispositivos[], canales, rol preview, búfer): alta.
- **Player** (runtime: id, playable, posición, volumen, locked): alta (API WebSocket).

## 7. Fuera de alcance (skip)
Sonidos de Freesound y su catálogo, licencias o cuentas de SS2, plugin de Stream Deck de SS2 (se haría uno propio), el protocolo exacto de su API (diseñamos uno propio), Twitch.

## 8. Tamaño
15 pantallas, 7 flujos y 6 entidades. Partes difíciles: (1) **audio multicanal fiable en Windows** (WASAPI con 5.1/7.1 y varias tarjetas a la vez); (2) **motor de Instrucciones** (temporización, aleatoriedad, bucles que se puedan parar); (3) **mando remoto en tiempo real** (servidor en la LAN con seguridad, PWA para iOS y Android). Tamaño **M** (unas semanas, por fases).

## 9. Dónde el clon puede superar a SS2
1. WAV 5.1 y 7.1 nativos como entrada (SS2 no lo admite; está confirmado por su desarrollador el 06/11/2026).
2. Mando móvil para iOS y Android con la misma página (SS2 no tiene app para iOS).
3. Instrucciones más simples: editor visual de cues, con «Fundir todo» como paso (SS2 no lo tiene) y bucles que siempre se pueden parar.
4. Botón «solo», preescucha con Mayús+clic y separación entre botones (peticiones sin resolver en SS2).
5. Ventana que nunca se sale de la pantalla.

## 10. Hallazgos en la app real (13/12/2026)
- **Menús:** Proyecto (Nuevo, Abrir, Abrir reciente, Guardar, Guardar como, Configurar, Deshacer, Rehacer) · Opciones (Preferencias, Apariencia, Dispositivos de audio, Pantallas, Integraciones, Iluminación, Teclado, MIDI, Diagnóstico) · Vistas (Pantalla completa Alt+Enter, Paneles, Páginas, Ventanas, Diseños) · Acerca de.
- **Paneles (más de 60, todos acoplables):** Reproductores, Instrucciones, Listas de reproducción, Favoritos, Cuadrícula de playables, Categorías y especiales, Siguiente volumen y panorámica, Volumen, Velocidad, Timers, Crossfader, Ducking, Marcadores, Historial, Forma de onda, **Surround Panner**, Nivel de volumen, BPM, Notas, Listas de verificación, Reloj, Programaciones, Temporizador, Síntesis de voz, Micrófono, Grabar salida, Control remoto (Conexión, **Código QR remoto**, Control remoto web, Clientes conectados, Registro de conexión), MIDI, OBS, Twitch, QLC, Pantallas, Webcam y efectos sueltos.
- **Dispositivos de audio (S07):** salidas con rol Principal o Preescucha, color, etiqueta, varios drivers por salida, búfer avanzado. **Canales de salida:** modo 5.1 con una **matriz de mezcla** (I/D de entrada → FL, FR, C, LFE, SL, SR en %) y preajustes (Predeterminado, Surround mono, Frontal, Trasero, Izquierda, Derecha, Centro, Frontal I, Frontal D, Trasero I, Trasero D). **Speaker layout:** posición del oyente y de cada altavoz para el panoramizado espacial (desactivado por defecto). **Cadena de efectos por salida:** EQ de 3 y de 5 bandas, filtros de paso alto y bajo, distorsión, compresor, trémolo, chorus, eco y reverb con preajustes.
- **Configuración de Sergio:** salida Principal = *Interfaz SPDIF (Sound Blaster X4)*, 6 canales a 48 kHz en modo 5.1; Preescucha = *Altavoces (Sound Blaster X4)*.
- **Su proyecto:** categoría «Ambientes horror 5.1» con botones **Simultáneos** («Prueba altavoces 5.1», «Madrid Terror») que lanzan **6 pistas mono** (madridterrorL, R, C, LFE, Lsd, Rsd) guardadas en una categoría oculta «archivos desglosados» (17 elementos). Es justo el rodeo que hace falta en SS2 porque no admite WAV 5.1. **En Terror Sound Launcher basta con un botón por WAV 5.1.**
- **Diálogo del elemento:** buscador de ajustes, «Organizar secciones», General (nombre, color o color de la categoría, categoría, posición, descripción, etiquetas, icono, bloqueado), Acciones del ratón (sustitución del clic izquierdo y derecho), lista de hijos con orden por arrastre, Acciones (restablecer marcadores).
- **Integraciones → Servidor remoto:** inicio automático, puerto 8080, host anunciado, contraseña, permitir orígenes externos, servir página web, supervisión con número de clientes y registro de conexiones.
- **Nota técnica:** S/PDIF solo transporta PCM estéreo. El 5.1 por S/PDIF tiene que ir codificado (Dolby Digital Live o DTS Connect) por el driver de la tarjeta. Hay que comprobar en el PC de Sergio cómo funciona la X4 con 6 canales PCM en WASAPI compartido. La salida analógica 7.1 de la X4 («Altavoces») no tiene esta limitación.
