// Manual de Terror Sound Launcher (ventana «Manual» con buscador).
// © Sergio Moral. Todos los derechos reservados.
const img = (f, alt) => `<figure><img src="manual/${f}" alt="${alt}" loading="lazy"><figcaption>${alt}</figcaption></figure>`;
const k = (t) => `<kbd>${t}</kbd>`;

export const SECTIONS = [
  { id: 'inicio', title: 'Primeros pasos', html: `
    <p>Terror Sound Launcher es un lanzador de sonidos y luces para pasajes del terror, espectáculos y eventos. Cada botón de la rejilla lanza un sonido, un grupo de sonidos, una secuencia, un show con línea de tiempo o un efecto de luz Philips Hue.</p>
    ${img('principal.png', 'Pantalla principal: barra superior, pestañas de categorías, rejilla de botones y panel de directo a la derecha')}
    <ul><li><b>Barra superior</b>: Editar (el primero, para tenerlo a mano), Nuevo, Abrir, Guardar, Salidas, Tarjeta, Hue, Aspecto, Mando, Configuración y Manual.</li>
    <li><b>Pestañas</b>: categorías para ordenar los botones (por escenas, salas, tipo de sonido…).</li>
    <li><b>Panel derecho</b>: PARAR TODO, FUNDIR TODO, Monitorizar, Luces normales, Panel de luces, GO, modo al pulsar, volumen general y lo que está sonando.</li></ul>
    <p>La ventana se ajusta siempre a tu monitor: nunca se sale de la pantalla.</p>` },
  { id: 'anadir', title: 'Añadir sonidos y botones', html: `
    <p>Pulsa ${k('Editar')} y después la casilla <b>+</b> de la rejilla, o arrastra archivos desde el Explorador a la rejilla.</p>
    <ul><li><b>Sonidos</b>: WAV (también 5.1), MP3, OGG, FLAC, M4A, AAC, AIFF y formatos de cine y DVD: <b>AC-3 (Dolby Digital), VOB, DTS, MKV, MP4, MPG</b>. Los de cine y DVD se convierten solos la primera vez (unos segundos) y conservan sus 6 canales.</li>
    <li><b>Grupo</b>: varios sonidos en un botón (al azar, barajado, en orden o todos a la vez).</li>
    <li><b>Secuencia</b>: pasos uno tras otro o a la vez, con esperas, GO, luces y más.</li>
    <li><b>Show</b>: una línea de tiempo con eventos en segundos exactos.</li>
    <li><b>Luz Philips Hue</b>: un botón que lanza un efecto de luz.</li></ul>
    <p>«+ Desde carpeta» crea una categoría con todos los sonidos de una carpeta. En modo edición puedes arrastrar los botones para moverlos (con ${k('Ctrl')} se duplican).</p>` },
  { id: 'sonido', title: 'Opciones de un sonido', html: `
    <p>En modo edición, haz clic en un botón para abrir sus opciones:</p>
    ${img('sonido.png', 'Opciones de un sonido, con la luz Hue que se lanza a la vez')}
    <ul><li><b>Nombre, color e icono</b> (emoji de terror o imagen propia).</li>
    <li><b>Clic izquierdo / derecho</b>: toggle, lanzar otra vez, reiniciar, fade in, toggle con fundido, crossfade, parar, fundir.</li>
    <li><b>Tecla</b>: atajo de teclado. ${k('Mayús')} + tecla hace la acción del clic derecho.</li>
    <li><b>Protegido</b>: no le afectan Parar todo ni Fundir todo (ideal para ambientes de fondo).</li>
    <li><b>Salida</b>, <b>movimiento surround</b> (el sonido gira alrededor del público), <b>altavoces fijos</b> y <b>panorama</b>.</li>
    <li><b>Bucle, fade in/out, inicio y fin, velocidad</b> y <b>variación aleatoria</b> de tono y volumen (cada grito suena distinto).</li>
    <li><b>Luz Philips Hue a la vez</b>: efecto, luces, intensidad, color y velocidad. Puede pararse al terminar el sonido.</li></ul>
    <p>${k('Alt')} + clic en un botón lo escucha solo por los auriculares (preescucha).</p>` },
  { id: 'salidas', title: 'Salidas de audio y 5.1', html: `
    <p>En <b>Salidas</b> eliges por qué tarjeta suena cada salida. Puedes tener varias (por ejemplo, una sala y otra) y una de <b>Preescucha</b> para tus auriculares.</p>
    <p>Un WAV 5.1 (o AC-3/VOB) suena con cada canal en su altavoz si la salida está en 5.1. Con los botones de prueba suena ruido por cada altavoz y «Vuelta completa» los recorre todos.</p>
    <p><b>Ojo con el cable óptico (S/PDIF)</b>: solo lleva estéreo. Para 5.1 por óptico, la tarjeta tiene que codificar en Dolby Digital Live (ver «Tarjeta de sonido»).</p>` },
  { id: 'tarjeta', title: 'Tarjeta de sonido (óptico, Z906, estéreo)', html: `
    ${img('tarjeta.png', 'Montaje de la tarjeta para este proyecto')}
    <p>Con <b>🔌 Tarjeta</b> eliges el montaje de cada proyecto: <b>óptico → home cinema</b> (5.1 con Dolby Digital Live), <b>analógico → Logitech Z906</b> (3 jacks, 5.1) o <b>estéreo</b>. Al abrir el proyecto, el programa pone como salida de Windows la que toca y, al cerrar el programa, deja la que había.</p>
    <p>Creative App no deja que otros programas cambien sus ajustes. Si la tarjeta no está en 5.1, el programa te avisa, te abre Creative App y te muestra los pasos:</p>
    <ul><li><b>Óptico</b>: Reproducción › Altavoces en 5.1 · rango completo, virtualización y redirección de bajos desmarcados · tipo Personalizada · Mezclador › salida óptica = Stereo Mix · Codificador = Dolby Digital Live · Super X-Fi apagado.</li>
    <li><b>Z906</b>: FRONT → verde, REAR → negro, C/SUB → naranja · Z906 en INPUT 1 · Creative App en 5.1 · Windows › «Altavoces (Sound Blaster X4)» en 5.1.</li></ul>` },
  { id: 'directo', title: 'En directo: parar, fundir, GO y monitorizar', html: `
    <ul><li><b>PARAR TODO</b> (${k('Esc')}): corta todo al instante y deja las luces como estaban (salvo lo protegido).</li>
    <li><b>FUNDIR TODO</b> (${k('F')}): baja todo con fundido.</li>
    <li><b>GO</b> (${k('Intro')}): avanza la secuencia que está esperando.</li>
    <li><b>Al pulsar</b>: Normal, Fade in (todo entra con fundido) o Crossfade (funde lo que suena y entra lo nuevo).</li>
    <li><b>🎧 Monitorizar</b> (${k('Ctrl')}+${k('M')}): mientras está activo, todo lo que pulses suena <b>solo por tus auriculares</b> y las luces no se disparan. Vuelve a pulsarlo para volver al público. Necesita una salida con el rol «Preescucha».</li>
    <li><b>Sonando</b>: cada reproductor tiene Solo (S), Fade, Parar y su volumen.</li></ul>` },
  { id: 'grupos', title: 'Grupos', html: `
    <p>Un grupo lanza sonidos de una lista: <b>Aleatorio</b> (nunca el mismo dos veces seguidas), <b>Barajado</b> (no repite hasta que suenen todos), <b>En orden</b> o <b>Simultáneo</b> (todos a la vez, cada uno con su retraso aleatorio). Truco: guarda los sonidos en una categoría oculta para que no ocupen la rejilla.</p>` },
  { id: 'secuencias', title: 'Secuencias (cues y multiacciones)', html: `
    ${img('paso.png', 'Pasos de una secuencia con sus opciones')}
    <p>Cada paso espera un tiempo (fijo o al azar entre mín. y máx.) y hace una acción: lanzar, lanzar con fade, parar, fundir, fundir todo, parar todo, luz Hue, parar luces, volumen general, ir a una categoría o solo esperar.</p>
    <ul><li><b>GO</b>: el paso espera a que pulses GO.</li>
    <li><b>Hasta el final</b>: no sigue hasta que termine el sonido.</li>
    <li><b>A la vez que el anterior</b>: sale junto con el paso de arriba (varios botones y luces a la vez).</li>
    <li><b>⋯ Más opciones</b>: probabilidad (%), repetir N veces, volumen propio, saltar si ya suena, desactivar y nota.</li>
    <li><b>Al pulsar: paso a paso</b>: cada pulsación hace el siguiente paso, como una multiacción alterna del Stream Deck.</li>
    <li><b>Repetir</b>: una vez, N veces o en bucle hasta que la pares.</li></ul>
    <p>Plantillas: sonido a intervalos aleatorios, susto con GO y trueno + relámpago.</p>` },
  { id: 'show', title: 'Show: línea de tiempo', html: `
    ${img('show.png', 'Editor de show: forma de onda, cabezal y eventos')}
    <p>Elige una <b>pista maestra</b> y añade eventos en segundos exactos (lanzar o parar botones, luces, volumen…). El reloj del show va sincronizado con la pista.</p>
    <ul><li>Haz clic en la onda para mover el cabezal y pulsa <b>Escuchar desde el cabezal</b>.</li>
    <li>Mientras suena, pulsa ${k('M')} para marcar un efecto de luz en ese instante (perfecto para los truenos) y ${k('N')} para un evento vacío.</li>
    <li>El tiempo de cada evento se puede escribir como <code>1:23.50</code> o en segundos.</li></ul>` },
  { id: 'hue', title: 'Philips Hue: vincular', html: `
    ${img('hue.png', 'Vincular el puente Hue')}
    <p>El PC y el puente Hue deben estar en la misma red. En <b>💡 Hue</b>: «Buscar puente» (o escribe su IP), <b>pulsa el botón redondo del puente</b> y en menos de 30 segundos «Vincular». Todo funciona en tu red local, sin internet.</p>
    <p>Hue admite unas 10 órdenes por segundo: con muchas luces los efectos muy rápidos se reparten entre ellas.</p>` },
  { id: 'efectos', title: 'Efectos de luz y botones de luz', html: `
    ${img('luz.png', 'Botón de luz con efecto, luces, intensidad, color y velocidad')}
    <p>Hay más de 50 efectos. <b>Terror</b>: relámpago corto y largo, tormenta, fluorescente estropeado, rojo sangre, penumbra roja, latido, taquicardia, pulsos de colores, vela, respiración espectral, verde tóxico, alarma, estroboscopio, susto, apagón, chispazo, bombilla muriéndose, poltergeist, persecución, TV sin señal, fuego del infierno, morgue, relámpago rojo, disparos, explosión, flash de cámara, portal… <b>Ambientes</b>: chimenea, vela tranquila, cine (azul al 35 %), desierto, primavera, amanecer, anochecer, nublado, tormenta de verano, bosque, mar, aurora, noche, romántico, lectura y fiesta.</p>
    <p>Cada efecto tiene <b>luces</b> (todas, una habitación o las que elijas), <b>intensidad</b> (1–100 %), <b>color</b> y <b>velocidad</b>. Los efectos en bucle siguen hasta que los paras; al pararlos las luces vuelven a como estaban. <b>💡 Luces normales</b> para todo.</p>` },
  { id: 'misefectos', title: 'Mis efectos: crear los tuyos', html: `
    ${img('efectos.png', 'Editor de efectos propios con ejemplos al lado')}
    <p>En <b>💡 Hue › 🎛 Mis efectos</b> escribes órdenes en español, una por línea. Gratis y sin internet. Si te equivocas, el programa te dice qué no entiende y te sugiere la palabra correcta («rjo» → «rojo»). Si escribes con tus palabras («luz roja al 50 por ciento fundido de 2 segundos»), te enseña cómo lo ha entendido («rojo 50% en 2 s»).</p>
    <table><tr><th>Escribe</th><th>Hace</th></tr>
    <tr><td><code>rojo 80%</code></td><td>Enciende en rojo al 80 %</td></tr>
    <tr><td><code>azul 40% en 3 s</code></td><td>Funde a azul en 3 segundos</td></tr>
    <tr><td><code>apaga en 2 s</code></td><td>Apaga con fundido</td></tr>
    <tr><td><code>espera 0,5 s</code> · <code>espera 0,2-1 s</code></td><td>Pausa fija o al azar</td></tr>
    <tr><td><code>apaga espera 0,1 s 5 veces</code></td><td>Repite esa línea</td></tr>
    <tr><td><code>morado 100% al azar</code> · <code>por turnos</code></td><td>Una luz al azar / una cada vez</td></tr>
    <tr><td><code>relámpago</code> · <code>parpadeo 8</code> · <code>latido</code></td><td>Atajos</td></tr>
    <tr><td><code>bucle</code> · <code>repetir 3</code></td><td>Repite el efecto entero</td></tr></table>
    <p><b>⭐ Guardar en mi biblioteca</b> lo deja disponible en todos tus proyectos. <b>Exportar / Importar</b> crea archivos <code>.tslfx</code> para pasar efectos a otras personas.</p>` },
  { id: 'panel', title: 'Panel de luces en directo', html: `
    ${img('panel.png', 'Panel de luces: interruptor, brillo y color de cada luz')}
    <p><b>🎚 Panel</b> abre un control flotante: interruptor, brillo y color de cada luz o de todas a la vez, y un desplegable para lanzar cualquier efecto a mano.</p>` },
  { id: 'aspecto', title: 'Iconos y fondo de pantalla', html: `
    <p>En las opciones de cada botón: <b>Icono</b> › Emojis o Imagen propia (un PNG con transparencia queda genial). En <b>🖼 Aspecto</b>: fondo de pantalla, oscurecido, mosaico, opacidad de los botones y tamaño de los iconos.</p>` },
  { id: 'mando', title: 'Mando desde el móvil', html: `
    ${img('mando.png', 'Código QR para conectar el móvil')}
    <p>En <b>📱 Mando</b> enciendes el servidor y escaneas el QR con el móvil (Android o iPhone, en la misma WiFi). Tienes los botones, PARAR, FUNDIR, GO, volumen, luces normales y lo que está sonando. Toque = acción principal; mantener pulsado = secundaria. Se puede instalar como app desde el navegador del móvil.</p>` },
  { id: 'config', title: 'Configuración, predeterminados y plantillas', html: `
    <p>En <b>⚙ Configuración</b>:</p>
    <ul><li><b>Este proyecto</b>: nombre, fundido por defecto, rejilla, copia local y pantalla encendida.</li>
    <li><b>Proyectos nuevos</b>: «Usar los ajustes de este proyecto en los nuevos» guarda salidas, fundido, rejilla, montaje de tarjeta, fondo, etc. como punto de partida.</li>
    <li><b>Plantillas</b>: guarda un proyecto como plantilla (con o sin botones), crea proyectos nuevos desde ella y expórtala o impórtala (<code>.tsltpl</code>).</li></ul>` },
  { id: 'otropc', title: 'Llevar el proyecto a otro PC y copia local', html: `
    <ul><li><b>📦 Compilar proyecto</b> (en Configuración): crea una carpeta con el proyecto y una copia de todos los sonidos, iconos, fondo y efectos de luz. Cópiala al otro PC y ábrela con <b>Abrir</b>.</li>
    <li><b>Sonidos no encontrados</b>: si falta algún archivo, el programa te pregunta dónde está. «Buscar en una carpeta» enlaza de golpe todos los que tengan el mismo nombre.</li>
    <li><b>Copia local automática</b>: si el proyecto usa sonidos de un disco externo o USB, se copian a <b>Escritorio › proyecto _ (nombre)</b> y el proyecto pasa a usar y guardarse en esa carpeta. Así suenan al instante y sin cortes. Se puede cambiar o desactivar en Configuración.</li></ul>` },
  { id: 'teclas', title: 'Atajos de teclado', html: `
    <table><tr><td>${k('Esc')}</td><td>Parar todo</td></tr><tr><td>${k('F')}</td><td>Fundir todo</td></tr><tr><td>${k('Intro')}</td><td>GO</td></tr>
    <tr><td>${k('Tab')} / ${k('Mayús')}+${k('Tab')}</td><td>Siguiente / anterior categoría</td></tr><tr><td>${k('Ctrl')}+${k('E')}</td><td>Modo edición</td></tr>
    <tr><td>${k('Ctrl')}+${k('S')} / ${k('Ctrl')}+${k('O')}</td><td>Guardar / Abrir</td></tr><tr><td>${k('Ctrl')}+${k('M')}</td><td>Monitorizar por auriculares</td></tr>
    <tr><td>${k('F1')}</td><td>Este manual</td></tr><tr><td>${k('Alt')}+clic</td><td>Preescucha de un sonido</td></tr><tr><td>Tecla del botón / ${k('Mayús')}+tecla</td><td>Acción izquierda / derecha</td></tr></table>` },
  { id: 'problemas', title: 'Problemas frecuentes', html: `
    <ul><li><b>El 5.1 sale en estéreo</b>: la tarjeta no está en 5.1 en Windows o Creative App. Mira «Tarjeta de sonido».</li>
    <li><b>Por óptico solo se oyen dos altavoces</b>: falta Dolby Digital Live en Creative App.</li>
    <li><b>Un sonido tarda en sonar</b>: está en un disco lento; deja activada la copia local.</li>
    <li><b>Las luces no responden</b>: el PC y el puente tienen que estar en la misma red; vuelve a vincular en 💡 Hue.</li>
    <li><b>El móvil no conecta</b>: misma WiFi, y permite el programa en el cortafuegos de Windows la primera vez.</li></ul>` },
  { id: 'acerca', title: 'Acerca de', html: `<p><b>Terror Sound Launcher</b> · © Sergio Moral. Todos los derechos reservados. Incluye FFmpeg (licencia GPL) como programa aparte para leer formatos de cine y DVD.</p>` },
];
