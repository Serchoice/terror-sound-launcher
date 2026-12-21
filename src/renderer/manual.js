// Manual de Terror Sound Launcher (ventana «Manual» con buscador).
// © Sergio Moral. Todos los derechos reservados.
const img = (f, alt) => `<figure><img src="manual/${f}" alt="${alt}" loading="lazy"><figcaption>${alt}</figcaption></figure>`;
const k = (t) => `<kbd>${t}</kbd>`;

export const SECTIONS = [
  { id: 'inicio', title: 'Primeros pasos', html: `
    <p><b>Ayudas ⓘ</b>: en cualquier ventana de opciones, pasa el ratón por una opción y pulsa la <b>ⓘ</b> que aparece a su lado. Se abre un cuadro al lado con para qué sirve, cómo se usa, sugerencias y la parte del manual, sin cerrar la ventana. Ciérralo con <b>✕ Cerrar</b>.</p>
    <p>Terror Sound Launcher es un lanzador de sonidos y luces para pasajes del terror, espectáculos y eventos. Cada botón de la rejilla lanza un sonido, un grupo de sonidos, una secuencia, un show con línea de tiempo o un efecto de luz Philips Hue.</p>
    ${img('principal.png', 'Pantalla principal: barra superior, pestañas de categorías, rejilla de botones y panel de directo a la derecha')}
    <ul><li><b>Barra superior</b>: <b>✎ Editar</b> (el primero, en naranja, para tenerlo a mano), Nuevo, Abrir, Guardar, Salidas, Salas, Tarjeta, <b>💡 Luces</b> (Philips Hue, DMX, cabezas móviles, mis efectos, panel en directo y luces normales, todo en un sitio), Mando, <b>⚙ Configuración</b> (también el Aspecto y «Configurar luces normales»), Más, Modo Show, buscar y Manual.</li>
    <li><b>Pestañas</b>: categorías para ordenar los botones (por escenas, salas, tipo de sonido…). En modo edición puedes <b>cambiarlas de sitio arrastrando la pestaña</b> y soltándola delante o detrás de otra.</li>
    <li><b>Panel derecho</b>: PARAR TODO, FUNDIR TODO, Monitorizar, Luces normales, Panel de luces, GO, modo al pulsar, volumen general y lo que está sonando (con su forma de onda).</li></ul>
    <p>La ventana se ajusta siempre a tu monitor: nunca se sale de la pantalla.</p>` },
  { id: 'anadir', title: 'Añadir sonidos y botones', html: `
    <p>Pulsa ${k('Editar')} y después la casilla <b>+</b> de la rejilla, o arrastra archivos desde el Explorador a la rejilla.</p>
    <ul><li><b>Sonidos con el explorador</b> o <b>🔍 Buscar sonido tecleando</b>: escribe parte del nombre («trueno», «grito mujer»…) y salen al instante los sonidos de tus carpetas, como en el programa Everything. Con <b>🎧 Escuchar al pasar</b> oyes cada sonido al poner el ratón encima (por la salida de preescucha si la tienes). ${k('↑')} ${k('↓')} para moverte, ${k('Enter')} o doble clic para añadir; clic marca varios. Las carpetas se eligen en <b>📁 Carpetas…</b> o en <b>⚙ Configuración › Buscador de sonidos</b> y valen para todos los proyectos. Si tienes instalado <b>Everything</b> (gratis, de voidtools), el buscador le pregunta a él y responde al instante también en discos externos (verás «⚡ Buscando con Everything»); si está cerrado lo abre en segundo plano, y si no lo tienes te ofrece el botón <b>⚡ Instalar Everything</b>. Sin carpetas elegidas busca en todos tus discos.</li>
    <li>Formatos: WAV (también 5.1), MP3, OGG, FLAC, M4A, AAC, AIFF y formatos de cine y DVD: <b>AC-3 (Dolby Digital), VOB, DTS, MKV, MP4, MPG</b>. Los de cine y DVD se convierten solos la primera vez (unos segundos) y conservan sus 6 canales.</li>
    <li><b>Grupo</b>: varios sonidos en un botón (al azar, barajado, en orden o todos a la vez).</li>
    <li><b>Secuencia</b>: pasos uno tras otro o a la vez, con esperas, GO, luces y más.</li>
    <li><b>Show</b>: una línea de tiempo con eventos en segundos exactos.</li>
    <li><b>Luz Philips Hue</b>: un botón que lanza un efecto de luz.</li></ul>
    <p>«+ Desde carpeta» crea una categoría con todos los sonidos de una carpeta. Las ventanas para elegir archivos se abren en la última carpeta que usaste (una para sonidos, otra para imágenes, otra para carpetas…), y el buscador vuelve con lo último que escribiste.</p>
    <p><b>🖼 Imagen en el tapiz</b> (Añadir botón › Imagen): un plano o croquis al lado de los botones. En modo edición la arrastras donde quieras y la agrandas tirando de sus esquinas; mantiene la proporción (con ${k('Mayús')} no). Si la dejas a un lado, los botones le hacen sitio. Clic derecho en la imagen: proporción sí/no, delante de los botones, copiar (y «Pegar imagen» con clic derecho en el + de otra categoría), copiar o mover a otra categoría, cambiar o quitar. Las ondas de «Sonando» también se apartan de la imagen.</p>
    <p><b>🎤 Micrófono en directo</b> (➕ Más › Micrófono en directo): la voz de una actriz con micro de diadema o corbata sale por la salida y los altavoces que elijas, mezclada con los sonidos, con su volumen y un <b>efecto base</b> (por defecto, un poco de reverb). Para cambiarle la voz en un momento concreto crea botones <b>🎤 Micrófono / cambio de voz</b> (Añadir botón › Más tipos): demonio, fantasma, ultratumba… con fundido muy corto; pueden durar mientras mantienes pulsado (también desde el móvil o el Stream Deck), unos segundos o hasta volver a pulsar. Otros botones abren/cierran o silencian el micro. Retardo: unos 20–40 ms con reverb y unos 20 ms más con cambio de tono. Conexión recomendada: un micro inalámbrico digital con receptor USB o con salida a la entrada de micro de la tarjeta; <b>evita el Bluetooth</b> (mucho retardo y calidad de teléfono).</p>
    <p><b>Sin retardo (voz directa por la tarjeta)</b>: el retardo del micro (50–80 ms) es de Windows y no se puede quitar desde la app. Con un micro enchufado a la <b>entrada de micro de la tarjeta</b> (en la X4, el minijack), activa la escucha directa del micrófono en la tarjeta (Creative App › Mezclador: «Micrófono» en la parte de reproducción, sin silenciar; o en Windows › Sonido › Reproducción › altavoces de la X4 › Propiedades › Niveles › Micrófono). La voz sale entonces al instante por los altavoces. En la app marca <b>Voz directa por la tarjeta</b>: solo añade la reverb del efecto base (un pequeño retardo en la reverb suena natural). Mejor por la salida analógica: por la óptica con Dolby Digital Live la codificación añade retardo. Un micro USB (como un Yeti) no puede ir directo a la tarjeta.</p>
    <p><b>Micros que funcionan bien</b> (se enchufan al USB y Windows los ve como un micrófono normal):</p>
    <ul><li><b>Diadema</b>: Samson XPD2 Headset (2,4 GHz digital, receptor USB, alcance unos 30 m).</li>
    <li><b>Corbata (solapa)</b>: Hollyland Lark M2 con receptor USB-C (2,4 GHz, muy pequeño; desactiva su reducción de ruido para que la voz suene natural). Si el PC no tiene USB-C, con un adaptador USB-C a USB-A.</li>
    <li>Cualquier kit inalámbrico UHF con salida de jack o XLR conectado a la entrada de micro de la tarjeta de sonido también vale.</li></ul>
    <p><b>Para la voz directa sin retardo</b> el receptor tiene que ir a la <b>entrada de micro de la tarjeta</b> (minijack de 3,5 mm), no al USB: los receptores USB y el Bluetooth pasan por Windows y vuelven a tener retardo. Valen, por ejemplo, el Hollyland Lark M2 <b>versión cámara</b> (receptor con minijack), el Rode Wireless GO II o un kit de petaca UHF de teatro (Sennheiser XS Wireless o EW; con salida XLR, usa un cable XLR a minijack). La actriz solo lleva el transmisor.</p>
    <p>En ➕ Más › 🎤 Micrófono elige el micro en «Micrófono», sube el volumen hasta que el medidor llegue a la mitad cuando la actriz habla normal y prueba lejos de los altavoces.</p>
    <p><b>🧰 Programas complementarios</b>: la primera vez que abres la app en un PC, un asistente comprueba qué falta (Everything, aplicación y plugin de Stream Deck, cable virtual VB-Cable) y lo instala con <b>Instalar lo marcado</b>. Ninguno es obligatorio. Puedes volver a abrirlo en ➕ Más › 🧰 Programas complementarios.</p>
    <p><b>🎛 Plugin de Stream Deck</b> (recomendado): ➕ Más › 🎛 Stream Deck › <b>Instalar plugin</b>. En la aplicación Stream Deck aparece la categoría «Terror Sound Launcher» con: <b>Botón</b> (eliges el botón en una lista; la tecla se ilumina mientras suena y las luces «mantener» duran lo que la tengas pulsada), <b>Parar todo</b>, <b>Fundir todo</b>, <b>GO</b> y los deslizadores <b>Volumen general</b> e <b>Intensidad de luces</b> (como en el Modo Show): en un Stream Deck + se giran con el dial y al pulsarlo silencian o recuperan; en una tecla suben o bajan un paso (pon −5 para bajar), silencian o ponen un valor fijo. Si la app está cerrada, las teclas avisan y se conectan solas al abrirla.</p>
    <p><b>🎛 Stream Deck sin plugin</b>: clic derecho en un botón › <b>Llevar a Stream Deck…</b>. Te da la orden para la acción <b>Sistema › Abrir</b> del Stream Deck (pulsar, clic derecho, parar todo, fundir todo y GO) y guarda un icono PNG del botón para la tecla. Con el 📱 Mando encendido también te da una dirección web para plugins como «Web Requests» o «API Ninja».</p>
    <p>Cada botón de sonido lleva una etiqueta con lo que es su archivo: <b>5.1</b> (o 7.1), <b>ESTÉREO</b>, <b>MONO</b> y <b>🎞 VÍDEO</b> si el sonido sale de un archivo de vídeo.</p>` },
  { id: 'colocar', title: 'Mover, copiar y colocar botones', html: `
    ${img('libre.png', 'Modo edición con la barra de colocación y la colocación libre (huecos)')}
    <p>En modo edición aparece una barra encima de la rejilla:</p>
    <ul><li><b>Colocación Automática</b>: los botones van seguidos, en orden. Arrastra uno <b>entre dos botones</b>: sale una raya naranja y al soltar se coloca ahí (mitad izquierda de un botón = delante de él, mitad derecha = detrás).</li>
    <li><b>Colocación Libre</b>: cada botón va en la casilla que quieras y los huecos se quedan vacíos. Arrastra un botón a un hueco para ponerlo ahí; al borde de otro botón para meterlo entre dos (los siguientes se corren un sitio); o al centro de otro para intercambiarlos.</li>
    <li><b>Ordenar</b>: A→Z, por tipo o por color, de un golpe.</li></ul>
    <p><b>Llevar botones a otra categoría (carpeta)</b>:</p>
    <ul><li>Arrastra el botón y suéltalo encima de la pestaña. Si lo mantienes un momento encima, la pestaña se abre y puedes soltarlo en el sitio exacto.</li>
    <li>Con ${k('Ctrl')} pulsado al soltar, se <b>copia</b> en vez de moverse.</li>
    <li><b>Clic derecho</b> en un botón: Editar, Copiar, Cortar, Duplicar, Pegar aquí, <b>Mover a ▸</b> y <b>Copiar a ▸</b> cualquier categoría.</li>
    <li><b>🎨 Copiar atributos</b> / <b>🖌 Pegar atributos</b> (clic derecho): copia todo lo de un botón (volumen, fundidos, bucle, efectos de audio, salida y altavoces, luces, color, icono, acciones…) <b>menos su sonido</b>, y pégalo en otro botón del mismo tipo que tenga otro sonido. Si tienes varios seleccionados, se pega en todos.</li>
    <li><b>Varios a la vez</b>: en modo edición pulsa <b>☑ Seleccionar varios</b> y toca los botones (o ${k('Ctrl')}+clic; ${k('Mayús')}+clic marca un rango; ${k('Ctrl')}+${k('A')} todos). Arriba salen <b>✎ Cambiar en todos</b> (color, icono, acciones, volumen, fundidos, bucle, salida, luz…; lo que dejes en «sin cambios» no se toca), Copiar, Cortar, Duplicar, Mover a y Eliminar (${k('Supr')}). ${k('Esc')} quita la selección.</li>
    <li>Atajos: ${k('Ctrl')}+${k('C')} copia y ${k('Ctrl')}+${k('X')} corta el botón que tienes debajo del ratón; ${k('Ctrl')}+${k('V')} pega en la categoría abierta (o en el hueco bajo el ratón). También con el botón 📋 Pegar de la barra.</li></ul>
    ${img('menu.png', 'Clic derecho en modo edición: copiar, cortar, mover a otra categoría…')}
    <p>Al <b>mover</b> o <b>cortar y pegar</b>, el botón sigue siendo el mismo: las secuencias, grupos y shows que lo usan siguen funcionando. Al <b>copiar</b> se crea un botón nuevo e independiente.</p>` },
  { id: 'sonido', title: 'Opciones de un sonido', html: `
    <p>En modo edición, haz clic en un botón para abrir sus opciones:</p>
    ${img('sonido.png', 'Opciones de un sonido, con la luz Hue que se lanza a la vez')}
    <ul><li><b>Nombre, color e icono</b> (emoji de terror o imagen propia).</li>
    <li><b>Clic izquierdo / derecho</b>: toggle, lanzar otra vez, reiniciar, fade in, toggle con fundido, crossfade, parar, fundir.</li>
    <li><b>Tecla</b>: atajo de teclado. ${k('Mayús')} + tecla hace la acción del clic derecho.</li>
    <li><b>Protegido</b>: no le afectan Parar todo ni Fundir todo (ideal para ambientes de fondo).</li>
    <li><b>Salida</b>, <b>movimiento surround</b> (el sonido gira alrededor del público), <b>altavoces fijos</b> (con <b>Todos</b>, el sonido sale a la vez por los 5 altavoces y el subwoofer) y <b>panorama</b>.</li>
    <li><b>Bucle</b>, con la opción <b>fundir el final con el principio</b> (1-2 s): la vuelta del bucle entra fundiéndose y no se nota el corte.</li>
    <li><b>Fade in/out, inicio y fin, velocidad</b> y <b>variación aleatoria</b> de tono y volumen (cada grito suena distinto).</li>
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
    <li><b>Candado al monitorizar</b>: al activar Monitorizar, todo lo que ya estaba sonando o luciendo para el público queda <b>bloqueado 🔒</b>: no se puede lanzar ni parar (ni siquiera con Parar todo) hasta que desactives Monitorizar. Así no tocas el show por error mientras pruebas algo por los auriculares.</li>
    <li><b>Sonando</b>: cada sonido muestra su <b>forma de onda</b>. Al pasar el ratón por encima ves a qué minuto saltarías; haz clic o arrastra para llevar el sonido a ese momento (las pistas de un 5.1 desglosado saltan juntas). Debajo tienes su volumen 🔊 y su velocidad y tono ⏩ (doble clic = normal), además de Solo (S), Fade y Parar.</li></ul>
    ${img('monitor.png', 'Monitorizando: lo que ya sonaba queda con candado')}` },
  { id: 'grupos', title: 'Grupos', html: `
    <p>Un grupo lanza sonidos de una lista: <b>Aleatorio</b> (nunca el mismo dos veces seguidas), <b>Barajado</b> (no repite hasta que suenen todos), <b>En orden</b> o <b>Simultáneo</b> (todos a la vez, cada uno con su retraso aleatorio). Truco: guarda los sonidos en una categoría oculta para que no ocupen la rejilla.</p>
    ${img('grupo.png', 'Grupo con volumen propio para cada sonido y luces del grupo')}
    <ul><li><b>Volumen de cada sonido</b>: déjalo vacío para usar el del propio botón, o escribe otro (0–150 %) solo para este grupo.</li>
    <li><b>💡 Luces del grupo</b>: elige botones de luz que ya hayas creado. Se encienden cada vez que lanzas el grupo y se apagan con él, y las luces vuelven a como estaban.</li></ul>
    <p>¿Grupo o secuencia? El grupo es lo más rápido para «un sonido al azar con su luz». Para controlar el orden, los tiempos y el GO, usa una secuencia.</p>` },
  { id: 'secuencias', title: 'Secuencias (cues y multiacciones)', html: `
    ${img('paso.png', 'Pasos de una secuencia con sus opciones')}
    <p>Cada paso espera un tiempo (fijo o al azar entre mín. y máx.) y hace una acción: lanzar, lanzar con fade, parar, fundir, fundir todo, parar todo, luz Hue, parar luces, volumen general, ir a una categoría o solo esperar.</p>
    <ul><li><b>GO</b>: el paso espera a que pulses GO.</li>
    <li><b>Hasta el final</b>: no sigue hasta que termine el sonido.</li>
    <li><b>A la vez que el anterior</b>: sale junto con el paso de arriba (varios botones y luces a la vez).</li>
    <li><b>⋯ Más opciones</b>: probabilidad (%), repetir N veces, volumen propio, saltar si ya suena, desactivar y nota.</li>
    <li><b>Al pulsar: paso a paso</b>: cada pulsación hace el siguiente paso, como una multiacción alterna del Stream Deck.</li>
    <li><b>Repetir</b>: una vez, N veces o en bucle hasta que la pares.</li>
    <li><b>Toggle y Toggle con fundido</b>: el primer toque lanza la secuencia; el segundo la apaga <b>entera</b>, aunque ya haya hecho todos sus pasos: para sus sonidos (con fundido si es «toggle con fundido»), las secuencias que lanzó y sus luces. Si la secuencia encendió un color, una intensidad o un efecto, <b>las luces vuelven a como estaban antes</b>.</li></ul>
    <p>Plantillas: sonido a intervalos aleatorios, susto con GO y trueno + relámpago.</p>` },
  { id: 'show', title: 'Show: línea de tiempo', html: `
    ${img('show.png', 'Editor de show: forma de onda, cabezal y eventos')}
    <p>Añade una o varias <b>pistas maestras</b>: suenan una detrás de otra y cada una entra <b>fundiéndose</b> con la anterior los segundos que pongas. Después añade eventos en segundos exactos (lanzar o parar botones, luces, volumen…). El reloj del show va sincronizado con las pistas.</p>
    <ul><li><b>Escuchar trozos de la pista</b>: coloca la línea blanca (cabezal) donde quieras y pulsa ${k('Espacio')}: suena desde ahí. Vuelve a pulsar ${k('Espacio')} y se pausa en ese punto. En pausa puedes <b>mover la línea</b> con el ratón: al pulsar ${k('Espacio')} otra vez suena desde donde la dejes. Si haces clic en otro punto mientras suena, salta allí y sigue sonando.</li>
    <li>${k('←')} ${k('→')} mueven la línea 1 segundo (con ${k('Mayús')}, 5 segundos) e ${k('Inicio')} la lleva al principio.</li>
    <li><b>Zoom</b>: con el puntero encima de la línea de tiempo, gira la <b>rueda del ratón</b> (acerca o aleja alrededor del puntero). La rueda también hace zoom en el editor de forma de onda y en las marcas de «Luces que siguen al sonido». Con ${k('Mayús')} + rueda te desplazas a los lados.</li>
    <li>Clic en la línea de tiempo = mover el cabezal (también se arrastra). <b>Arrastra las marcas</b> para cambiarlas de sitio.</li>
    <li>Clic en una marca la selecciona (${k('Ctrl')} = varias, ${k('Mayús')} = rango). Con marcas seleccionadas: <b>⧉ Duplicar en el cabezal</b> (${k('Ctrl')}+${k('D')}) o borrar (${k('Supr')}).</li>
    <li><b>▶ Probar desde el cabezal</b> (también el «▶ Probar» de abajo: siempre desde la línea blanca), <b>⏸ Pausar</b> / continuar y <b>■ Parar</b>. Si pruebas desde la mitad, los sonidos que se lanzaron antes y seguirían sonando (un ambiente, por ejemplo) arrancan ya por el punto que les toca.</li>
    <li>Debajo de las pistas maestras se ven los <b>sonidos que lanzan los eventos</b>, con su forma de onda y lo que duran (↻ = en bucle).</li>
    <li>Cada evento que lanza un sonido tiene su propio <b>volumen</b> (vacío = el del botón).</li>
    <li>La línea de tiempo dura lo que el <b>sonido más largo</b> del show (pistas maestras y sonidos de los eventos, también los que van en bucle).</li>
    <li><b>Final del show</b>: arrastra la barra roja <b>FIN</b> de la línea de tiempo (o escribe el tiempo) para que el show acabe ahí. Al llegar: <b>Fundir y parar</b> (con los segundos que pongas), <b>Parar en seco</b>, <b>Volver al principio fundiendo</b> o <b>Volver al principio</b> con corte seco. Vacío: acaba con el sonido más largo.</li>
    <li><b>Limitar volumen</b> (−0,5 / −1 / −2 / −3 / −5 / −6 dB): limitador en directo para que el show nunca pique ni distorsione.</li>
    <li>Mientras suena, pulsa ${k('M')} para marcar un efecto de luz en ese instante y ${k('N')} para un evento vacío. El tiempo se puede escribir como <code>1:23.50</code> o en segundos.</li></ul>
    <p>Con un show en marcha, su botón muestra el <b>tiempo que lleva y el que falta</b>, los botones que lanza llevan la etiqueta <b>🎬 nombre del show</b> y aparece una <b>pestaña roja a la derecha</b> que te lleva a su botón.</p>` },
  { id: 'modoshow', title: 'Modo Show', html: `
    ${img('modo-show.png', 'Modo Show')}
    <p>Pulsa <b>🎭 Modo Show</b> en la barra superior: la pantalla se limpia y solo quedan el fondo y cuatro mandos grandes: <b>volumen general</b>, <b>intensidad de luces</b> (tope para todas las luces Hue, también para los efectos), <b>Pausar show</b> y <b>Detener show</b>. Arriba se ve el show en marcha con su tiempo. Sal con ${k('Esc')}.</p>` },
  { id: 'hue', title: 'Philips Hue: vincular', html: `
    ${img('hue.png', 'Vincular el puente Hue')}
    <p>El PC y el puente Hue deben estar en la misma red. En <b>💡 Luces › 💡 Philips Hue</b>: «Buscar puente» (o escribe su IP), <b>pulsa el botón redondo del puente</b> y en menos de 30 segundos «Vincular». Todo funciona en tu red local, sin internet.</p>
    <p>Hue admite unas 10 órdenes por segundo: con muchas luces los efectos muy rápidos se reparten entre ellas.</p>` },
  { id: 'efectos', title: 'Efectos de luz y botones de luz', html: `
    ${img('luz.png', 'Botón de luz con efecto, luces, intensidad, color y velocidad')}
    <p>Hay unos 75 efectos, repartidos en apartados del desplegable: <b>🩸 Terror</b> (relámpagos, tormenta, fluorescente, latido, poltergeist, susto, apagón…), <b>✴ Estrobos</b> (todas a la vez, ráfaga, alterno, al azar, en cadena, de colores y de pánico), <b>🪩 Fiesta y discoteca</b> (fiesta, discoteca, arcoíris, club, al ritmo, neón), <b>🎠 Carruseles y persecuciones</b> (carrusel, carrusel arcoíris, ping-pong, ola, policía, faro), <b>🌿 Naturaleza y clima</b> (amanecer, anochecer, lluvia, nevada, otoño, verano, mar, bajo el agua, aurora, bosque…) y <b>🛋 Calma y luz normal</b>.</p>
    <p><b>Estrobos</b>: eliges cuántos destellos (vacío = sin fin), cuántos por segundo y el color (blanco por defecto). Hue no es un estrobo profesional: con una luz da unos 4-5 destellos por segundo y con más luces el programa baja el ritmo para no atascar el puente. Marca <b>«Solo mientras lo mantienes pulsado»</b> para un botón que lanza estrobos mientras lo pulsas (ratón, su tecla o el móvil) y para al soltar.</p>
    <p><b>🌩 Tormenta</b>: elige la <b>frecuencia</b>: <b>básica</b> (un relámpago cada 4–14 s), <b>poco frecuente</b> (cada 12–35 s) o <b>siguiendo el sonido de los truenos</b>: eliges un sonido de tormenta, suena a la vez y cada trueno fuerte lanza un relámpago (con luz azul tenue de fondo).</p>
    <p><b>También en DMX</b>: lanza el mismo efecto en tus focos DMX. Debajo sale <b>Intensidad DMX</b>: con «igual que Hue» usan la intensidad de las Hue; quítalo para darles su propia intensidad (los LED DMX suelen brillar más).</p>
    <p><b>Al terminar</b>: «volver a como estaban las luces» con el fundido que elijas (2 s por defecto). Con <b>Duración</b>, los efectos en bucle o fijos se apagan solos pasado ese tiempo.</p>
    <p>En un botón de luz (y en la luz de un sonido) el apartado <b>Efecto</b> tiene dos pestañas: <b>✨ Efecto de luz</b> (efecto, intensidad, color, velocidad, estrobo y «solo mientras lo mantienes pulsado») y <b>🎨 Luz fija</b> (un color y su intensidad, que se queda puesto hasta que lo apagas).</p>
    <p>Cada efecto tiene <b>luces</b> (todas, una habitación o las que elijas), <b>intensidad</b> (1–100 %), <b>color</b> y <b>velocidad</b>. Los efectos en bucle siguen hasta que los paras; al pararlos las luces vuelven a como estaban. <b>💡 Luces normales</b> para todo; en <b>⚙ Configuración</b>, en <b>💡 Hue</b> o en el panel de luces (⚙) puedes hacer que además ponga un ambiente, efecto o color con su intensidad, y que se pongan <b>solas al abrir el programa</b>.</p>
    <p>En el <b>🎚 Panel en directo</b>, el botón <b>⛓/🔗</b> de cada luz la <b>enlaza</b>: lo que hagas en una enlazada (encender, intensidad, color o lanzarle un efecto) pasa en todas las enlazadas. «Desenlazar» las suelta.</p>` },
  { id: 'misefectos', title: 'Mis efectos: crear los tuyos', html: `
    ${img('efectos.png', 'Editor de efectos propios con ejemplos al lado')}
    <p>En <b>💡 Luces › 🎛 Mis efectos de luz</b> escribes órdenes en español, una por línea. Gratis y sin internet. Si te equivocas, el programa te dice qué no entiende y te sugiere la palabra correcta («rjo» → «rojo»). Si escribes con tus palabras («luz roja al 50 por ciento fundido de 2 segundos»), te enseña cómo lo ha entendido («rojo 50% en 2 s»).</p>
    <table><tr><th>Escribe</th><th>Hace</th></tr>
    <tr><td><code>rojo 80%</code></td><td>Enciende en rojo al 80 %</td></tr>
    <tr><td><code>azul 40% en 3 s</code></td><td>Funde a azul en 3 segundos</td></tr>
    <tr><td><code>apaga en 2 s</code></td><td>Apaga con fundido</td></tr>
    <tr><td><code>espera 0,5 s</code> · <code>espera 0,2-1 s</code></td><td>Pausa fija o al azar</td></tr>
    <tr><td><code>apaga espera 0,1 s 5 veces</code></td><td>Repite esa línea</td></tr>
    <tr><td><code>morado 100% al azar</code> · <code>por turnos</code></td><td>Una luz al azar / una cada vez</td></tr>
    <tr><td><code>relámpago</code> · <code>parpadeo 8</code> · <code>latido</code></td><td>Atajos</td></tr>
    <tr><td><code>bucle</code> · <code>repetir 3</code></td><td>Repite el efecto entero</td></tr></table>
    <p><b>⭐ Guardar en mi biblioteca</b> lo deja disponible en todos tus proyectos. Si ya tienes uno con el mismo nombre, el programa te pregunta si quieres <b>sobrescribirlo</b> o guardarlo como copia (lo mismo al importar). <b>Exportar / Importar</b> crea archivos <code>.tslfx</code> para pasar efectos a otras personas.</p>
    ${img('biblioteca.png', 'Gestionar mi biblioteca: renombrar, borrar y exportar tus efectos')}
    <p><b>📚 Gestionar mi biblioteca</b> te enseña todos tus efectos guardados: cámbiales el nombre, bórralos (uno o varios marcados) o expórtalos. Te avisa si algún botón del proyecto lo usa. Los efectos que usa un proyecto se guardan también dentro de él, así que aunque los borres de tu biblioteca esos botones siguen funcionando.</p>
    <p><b>Botones de luz con Toggle</b>: un color fijo (rojo sangre, cine azul…) se queda encendido hasta que vuelves a pulsar el botón; entonces las luces vuelven a como estaban. Un relámpago encima de un color fijo vuelve a ese color al acabar.</p>` },
  { id: 'panel', title: 'Panel de luces en directo', html: `
    ${img('panel.png', 'Panel de luces: interruptor, brillo y color de cada luz')}
    <p><b>🎚 Panel</b> abre un control flotante: interruptor, brillo y color de cada luz o de todas a la vez, y un desplegable para lanzar cualquier efecto a mano.</p>` },
  { id: 'aspecto', title: 'Iconos y fondo de pantalla', html: `
    ${img('imagen.png', 'Botón con imagen propia de fondo y el texto encima')}
    <p>En las opciones de cada botón: <b>Icono</b> › Emojis o Imagen propia. Con <b>Imagen propia</b> eliges cómo se ve: <b>de fondo, con el texto encima</b> (por defecto), pequeña encima del texto o pequeña debajo del texto. En <b>⚙ Configuración › 🖼 Aspecto</b>: fondo de pantalla (imagen o <b>vídeo</b> en bucle y sin sonido), oscurecido, mosaico, opacidad de los botones y tamaño de los iconos.</p>
    <p>En <b>⚙ Configuración</b>: <b>Tipo de proyecto</b> (5.1 o estéreo; en estéreo se ocultan movimientos, altavoces y matriz) y <b>«Sonando» en el escritorio</b> (automático, siempre o nunca).</p>` },
  { id: 'tipos', title: 'Más tipos de botón (vídeo, voz, QLC+, OSC…)', html: `
    <p>Al pulsar <b>+</b> en modo edición, debajo de los tipos de siempre están <b>Más tipos</b>. Todos se pueden usar también en secuencias, shows y grupos (paso «Lanzar»).</p>
    <ul><li><b>🎞 Vídeo / imagen</b>: lo muestra a pantalla completa en el monitor o proyector elegido en <b>Más › Pantalla</b> (si solo tienes un monitor, se abre en una ventana al lado). Fundido de entrada y salida, bucle, volumen y salida de sonido del vídeo, «quedarse en el último fotograma» o fundir a negro, imagen durante X segundos y capas «encima».</li>
    <li><b>📃 Lista de reproducción</b>: varias pistas seguidas, en orden o al azar, en bucle y con fundido entre ellas. Clic derecho = <b>siguiente pista</b>.</li>
    <li><b>🗣 Voz</b>: dice un texto con las voces de Windows. Sale por la salida y los altavoces que elijas y admite efectos (voz de ultratumba, demonio…).</li>
    <li><b>🎛 QLC+</b>: enciende o apaga una función de QLC+ (escena, chaser, show) o mueve un botón de su consola virtual. Antes, conéctalo en <b>Más › QLC+</b> (QLC+ debe tener el acceso web activado: opción <code>-w</code>).</li>
    <li><b>📡 OSC / HTTP / MIDI</b>: manda un mensaje OSC (IP, puerto, dirección y valores), abre una dirección web o envía una nota, CC o cambio de programa MIDI.</li>
    <li><b>🖥 Ejecutar programa</b>: abre un programa, un acceso directo o un archivo.</li>
    <li><b>🔗 Enlace</b>: lanza otro botón de cualquier categoría, como si lo pulsaras.</li></ul>
    <p>Nuevas acciones de clic: <b>Pausa / continuar</b> y <b>Siguiente pista</b>. Nuevos pasos de secuencia y eventos de show: <b>Pausa</b>, <b>Siguiente pista</b> y <b>Pantalla en negro</b>.</p>` },
  { id: 'efectosaudio', title: 'Efectos de audio, ducking, crossfader y editor de onda', html: `
    <p>En las opciones de un sonido, apartado <b>🎛 Efectos y mezcla</b>:</p>
    <ul><li><b>Efectos…</b>: preajustes de terror (voz de ultratumba, demonio, fantasma, radio rota, teléfono, megafonía de hospital, detrás de la pared, sótano, catedral, eco de cueva, trémolo de latido, pesadilla) y ajustes finos: ecualizador de 5 bandas, quitar graves/agudos, tono, reverb, eco, distorsión, chorus, trémolo y compresor. Un 5.1 sigue sonando en sus 6 altavoces.</li>
    <li><b>Ducking</b>: mientras suena este botón (una voz, un aviso), los demás bajan el % que digas y vuelven solos al terminar.</li>
    <li><b>Crossfader</b>: marca sonidos como <b>A</b> o <b>B</b> y muévelos con el crossfader de <b>Más › Mezcla</b> (los botones A y B hacen el paso en 2 s).</li>
    <li><b>✂ Editor de forma de onda</b>: arrastra la barra verde (inicio) y la roja (fin), haz doble clic para poner <b>marcadores</b> y rueda del ratón para el zoom. <b>▶ Reproducir / ⏸ Pausa</b> (o ${k('Espacio')}) y <b>■ Parar</b>; clic o arrastrar mueve la <b>línea blanca</b> donde quieras, también mientras suena (sigue sonando desde ahí). Los marcadores salen en «Sonando» como rayas azules: clic = saltar ahí.</li>
    <li><b>Pausa</b>: botón ❚❚ en «Sonando», la <b>barra espaciadora</b> pausa o continúa todo, y en el móvil «⏸ Pausa».</li></ul>
    ${img('efectos.png', 'Efectos de audio con preajustes de terror')}
    <p>En <b>Salidas</b>, cada salida tiene ahora <b>Mezcla</b> (para sonidos mono o estéreo: surround mono por todos los altavoces, solo traseros, delanteros y traseros, solo central o una matriz personalizada) y un <b>ecualizador</b> de graves, medios y agudos para corregir los altavoces o la sala.</p>` },
  { id: 'mas', title: 'Pestaña «Más»', html: `
    <p>En la barra superior, <b>➕ Más ▾</b> abre un desplegable con apartados que se abren y cierran:</p>
    <ul><li><b>Mezcla</b>: volumen del próximo botón que pulses (solo para ese) y crossfader A/B.</li>
    <li><b>Pantalla</b>: en qué monitor o proyector salen los vídeos, «Identificar», <b>Negro</b> y cerrar la pantalla.</li>
    <li><b>QLC+</b>: conectar (IP:puerto, normalmente <code>127.0.0.1:9999</code>), lista de funciones con ▶/■ y botones de la consola virtual.</li>
    <li><b>OSC y MIDI</b>: puerto para recibir OSC (<code>/tsl/go</code>, <code>/tsl/stop</code>, <code>/tsl/fade</code>, <code>/tsl/trigger "Nombre"</code>, <code>/tsl/master 80</code>, <code>/tsl/black</code>) y MIDI: entrada, y GO / Parar / Fundir con «Aprender». Cada botón tiene su campo <b>MIDI › Aprender</b>.</li>
    <li><b>Reloj y temporizadores</b>: reloj, cronómetro del show y cuentas atrás que pueden lanzar un botón al llegar a cero. Se ven también en el móvil.</li>
    <li><b>Programaciones</b>: lanzar un botón a una hora o cada X minutos.</li>
    <li><b>Notas y lista de comprobación</b>: notas del show y la lista de «antes de abrir», que se guarda con el proyecto.</li>
    <li><b>Grabar</b>: del micrófono o de lo que suena por una salida; la grabación queda como un botón nuevo (carpeta «grabaciones» del proyecto).</li>
    <li><b>Voz rápida</b>: escribir un texto y decirlo ya, o crear un botón de voz.</li>
    <li><b>Historial</b>: qué se lanzó, cuándo y desde dónde (PC, móvil, MIDI, OSC, programación…). Se puede copiar.</li>
    <li><b>Proyectos recientes</b>.</li></ul>
    ${img('mas.png', 'La pestaña «Más» y la barra de favoritos')}
    <h4>Favoritos, etiquetas y buscador</h4>
    <p>Marca un botón como <b>⭐ favorito</b> y aparece en la barra de arriba, esté en la categoría que esté. Ponle <b>etiquetas</b> y búscalo con <b>🔍</b> o ${k('Ctrl')}+${k('F')}: escribe, flechas para elegir e ${k('Intro')} para lanzarlo.</p>
    ${img('buscar.png', 'Buscador de botones')}
    <h4>Deshacer</h4><p>En modo edición: ${k('Ctrl')}+${k('Z')} deshace y ${k('Ctrl')}+${k('Y')} rehace.</p>` },
  { id: 'mando', title: 'Mando desde el móvil', html: `
    <p>En <b>📱 Mando</b> enciendes el servidor y escaneas el QR con el móvil (Android o iPhone). Tienes los botones, PARAR, FUNDIR, GO, volumen, luces normales y lo que está sonando. Toque = acción principal; mantener pulsado = secundaria. Se puede instalar como app desde el navegador del móvil.</p>
    <div class="two">${img('movil.png', 'Mando: el botón que suena se ilumina')}${img('movil-directo.png', 'Sonido en directo: forma de onda, volumen y velocidad')}${img('movil-editar.png', 'Editar un botón desde el móvil')}</div>
    <ul><li>El botón que está sonando se <b>ilumina</b> y la lista <b>🔊 Sonando</b> (abajo, siempre visible) muestra lo que suena ahora, aunque el PC tenga la ventana minimizada. Si pone «sin datos hace X s», el móvil ha perdido la conexión y se reconecta solo.</li>
    <li>Los botones muestran las <b>imágenes</b> que les hayas puesto en el PC (de fondo, encima o debajo del texto).</li>
    <li><b>Toca la barrita</b> de un sonido en «Sonando» para saltar a ese punto sin abrir nada.</li>
    <li>Si tenías el mando como icono en la pantalla del móvil con una versión antigua, se <b>actualiza solo</b> al conectar.</li>
    <li><b>Toca un sonido de «Sonando»</b> para controlarlo en directo: forma de onda (toca o arrastra para ir a otro momento), volumen, velocidad y tono, Solo, Fundir y Parar.</li>
    <li><b>✎ Editar</b> (arriba): toca un botón para cambiar su nombre, color, volumen, bucle, fundidos y lo que hace al tocar y al mantener pulsado. Pulsa Guardar en el PC para conservarlo.</li>
    <li>El menú <b>☰</b> se cierra con ✕, tocando fuera o con ☰ otra vez.</li>
    <li><b>💡 Luces</b> (abajo): el panel de luces en directo en el móvil. Enciende, apaga, intensidad y color de cada luz o de todas, <b>🔗 enlaza</b> luces para que cambien juntas, lanza efectos (en todas, en las enlazadas o en una) y «Luces normales».</li>
    <li>El móvil muestra el mismo <b>fondo de pantalla</b> y el mismo <b>borde de botón en marcha</b> que el PC.</li></ul>
    <h4>Usarlo con datos móviles (fuera de la wifi)</h4>
    <p>La dirección del mando es de tu wifi: con datos móviles el móvil no llega al PC y la pantalla se queda en blanco. La forma segura de usarlo desde cualquier sitio es <b>Tailscale</b>, una red privada gratuita entre tus propios dispositivos (nada queda abierto a Internet):</p>
    <ol><li>Instala Tailscale en el PC (tailscale.com/download) y entra con tu cuenta.</li>
    <li>Instala la app Tailscale en el iPhone o Android y entra con <b>la misma cuenta</b>. Déjala activada.</li>
    <li>En el PC, abre <b>📱 Mando</b> y en «Red del QR» elige la que pone <b>Tailscale</b>. Escanea el QR y añádelo a la pantalla de inicio (sustituye al icono anterior: funciona con wifi y con datos).</li>
    <li>Si no conecta, en el Firewall de Windows permite «Terror Sound Launcher» también en redes públicas.</li></ol>
    <h4>Sin wifi: con la zona wifi del móvil</h4>
    <p>Si en el local no hay wifi, activa la <b>zona wifi</b> de tu móvil (iPhone: Ajustes › Compartir internet; Android: Ajustes › Zona wifi / Compartir conexión) y conecta el PC a esa red. En 📱 Mando pulsa «↻ Actualizar redes», elige esa red en <b>Red del QR</b> y escanéalo. El móvil y el PC hablan directamente entre ellos: funciona aunque no haya cobertura y casi no gasta datos. Si no conecta, marca esa wifi como <b>red privada</b> en Windows.</p>
    ${img('mando.png', 'Código QR y red elegida para el QR')}` },
  { id: 'sustos', title: 'Botones de susto por persona (enlace o QR)', html: `
    <p>Cada persona del equipo (actores, monitores…) puede tener <b>su propio botón</b> en su móvil: abre su enlace o escanea su QR y ve <b>un único botón grande</b> («SUSTO 1», «Puerta», «Grito»…). Al pulsarlo, el programa hace lo mismo que un clic en el botón que elijas. No hay que instalar nada: se abre en el navegador.</p>
    <ol><li>Abre <b>📱 Mando › 📲 Botones de susto por persona</b> (o clic derecho en un botón › <b>📲 Dar a una persona</b>).</li>
    <li>Pulsa <b>＋ Añadir persona</b>: escribe su nombre, el texto del botón, el color y qué botón lanza.</li>
    <li>Mándale su enlace por WhatsApp en <b>dos mensajes</b>: <b>🟢 1 · Saludo</b> abre WhatsApp con el saludo escrito; envíalo y pulsa <b>🟢 2 · Enlace</b>, que manda el enlace solo, en azul, para abrirlo con un toque. Si guardas su <b>móvil</b> (con prefijo, p. ej. 34 600 000 000) va directo a su chat. Con la dirección de internet (…ts.net) el enlace siempre sale en azul; con la de la wifi (http://192.168…) algunos móviles no lo marcan.</li>
    <li><b>📲 Enviar desde mi móvil</b>: escanea ese QR con <b>tu</b> móvil y te sale la lista de personas con un botón WhatsApp (o «Compartir») para cada una. Ese QR es solo para ti.</li>
    <li>En el móvil, «Añadir a pantalla de inicio» lo deja como si fuera una app.</li></ol>
    <ul><li>Cada enlace solo sirve para su botón. <b>🔑 Nuevo enlace</b> crea otro y el anterior deja de funcionar. Quita «activo» para desactivarlo un rato sin borrarlo.</li>
    <li><b>Se puede pulsar todas las veces que quiera</b>: cada pulsación vuelve a lanzar el sonido o el efecto aunque el anterior siga sonando (los shows y secuencias vuelven a empezar). Si prefieres que haga lo mismo que un clic en el botón (por ejemplo, encender y apagar), elige «Como un clic en el botón».</li>
    <li>En el móvil, <b>🔆 Pantalla siempre encendida</b> viene marcado: la pantalla no se apaga ni se bloquea mientras la página esté abierta. En algunos iPhone hay que tocar la pantalla una vez para que se active.</li>
    <li>Los enlaces se guardan con el proyecto. Los enlaces van en un servidor aparte (puerto 8092) del mando completo.</li>
    <li><b>Misma wifi</b>: elige en «Dirección de los enlaces» la red del local (o la zona wifi del móvil). La primera vez Windows pide permiso en el cortafuegos: marca «Redes privadas».</li>
    <li><b>Fuera de la wifi</b> (con datos, en otro sitio): pulsa <b>🌍 Abrir los botones a Internet</b>. Usa Tailscale Funnel (ver «Tailscale paso a paso»). Las personas <b>no</b> necesitan Tailscale: solo tú, en el PC. Solo se abre a Internet la página de botones; el mando completo sigue privado.</li></ul>` },
  { id: 'tailscale', title: 'Tailscale paso a paso (móvil sin wifi)', html: `
    <p><b>Tailscale</b> es gratis y crea una red privada entre tus propios aparatos (PC, iPhone, Android) que funciona con cualquier wifi o con datos móviles. Sirve para dos cosas: usar <b>tu mando del móvil</b> lejos de la wifi del local, y abrir los <b>botones de susto por persona</b> a Internet.</p>
    <h4>1. En el PC (una sola vez)</h4>
    <ol><li>Instálalo desde el <b>asistente de programas complementarios</b> (o desde tailscale.com/download, «Windows»).</li>
    <li>Ábrelo: aparece un icono junto al reloj de Windows. Pulsa <b>Log in</b> y entra con una cuenta (Google, Microsoft o Apple). Apunta cuál usas.</li>
    <li>En el icono de Tailscale debe poner <b>Connected</b> (conectado). Activa «Run unattended» (sigue conectado aunque no hayas iniciado sesión) si el PC del pasaje arranca solo.</li></ol>
    <h4>2. En el móvil (para tu mando)</h4>
    <ol><li>Instala la app <b>Tailscale</b> (App Store o Google Play) y entra con <b>la misma cuenta</b> que en el PC.</li>
    <li>Acepta crear la «VPN» (es la conexión privada de Tailscale) y deja el interruptor activado.</li>
    <li>En el PC abre <b>📱 Mando</b>, activa el mando y en «Red del QR» elige la que pone <b>Tailscale</b> (empieza por 100.).</li>
    <li>Escanea el QR con la cámara del móvil y guárdalo en la pantalla de inicio. Ya funciona con wifi o con datos, desde cualquier sitio.</li></ol>
    <h4>3. Para los botones de susto de otras personas (Funnel)</h4>
    <ol><li>En <b>📲 Botones de susto por persona</b> pulsa <b>🌍 Abrir los botones a Internet</b>.</li>
    <li>La primera vez Tailscale abre su web pidiendo permiso para «Funnel»: pulsa <b>Enable</b> (activar) y vuelve a pulsar el botón en el programa.</li>
    <li>Los enlaces pasan a empezar por <b>https://nombre-del-pc….ts.net</b>. Ya puedes repartirlos: funcionan en cualquier móvil, sin instalar nada, mientras el PC esté encendido con el programa abierto.</li>
    <li>Para cerrarlo: <b>Cerrar el acceso por Internet</b>. Los enlaces vuelven a funcionar solo en la misma wifi.</li></ol>
    <h4>Si algo no va</h4>
    <ul><li>El móvil no conecta al mando: comprueba que la app Tailscale del móvil está activada y con la misma cuenta, y que en el PC pone «Connected».</li>
    <li>Windows bloquea la conexión: en el Firewall de Windows permite «Terror Sound Launcher» también en redes públicas.</li>
    <li>El enlace de Internet tarda la primera vez unos segundos (Tailscale prepara el certificado https).</li></ul>` },
  { id: 'config', title: 'Configuración, predeterminados y plantillas', html: `
    <p>En <b>⚙ Configuración</b>:</p>
    <ul><li><b>Este proyecto</b>: nombre, fundido por defecto, rejilla, copia local, <b>copiar al guardar</b> y pantalla encendida.</li>
    <li><b>🖼 Aspecto…</b>: fondo de pantalla, iconos, colores y reloj (antes estaba en la barra de arriba).</li>
    <li><b>💡 Configurar luces normales…</b>: qué luces toca el botón «Luces normales» (<b>Hue, DMX o las dos</b>) y cómo quedan: como estaban antes de los efectos, o con un color, ambiente o efecto con su intensidad (en DMX, en los aparatos que elijas). También se abre desde 💡 Luces.</li>
    <li><b>Buscador de sonidos</b>: las carpetas donde busca «🔍 Buscar sonido tecleando» (con sus subcarpetas). Se guardan para todos los proyectos.</li>
    <li><b>Proyectos nuevos</b>: «Usar los ajustes de este proyecto en los nuevos» guarda salidas, fundido, rejilla, montaje de tarjeta, fondo, etc. como punto de partida.</li>
    <li><b>Plantillas</b>: guarda un proyecto como plantilla (con o sin botones), crea proyectos nuevos desde ella y expórtala o impórtala (<code>.tsltpl</code>). Si ya hay una con el mismo nombre, te pregunta si sobrescribirla.</li></ul>` },
  { id: 'otropc', title: 'Carpeta del proyecto, guardar y llevar a otro PC', html: `
    <ul><li><b>Cada proyecto vive en su carpeta</b>: al pulsar <b>Nuevo</b> pones el nombre y eliges dónde (por defecto el <b>Escritorio</b>), y el programa crea ya la carpeta <b>proyecto _ (nombre)</b> con el archivo <code>.tsl</code> dentro.</li>
    <li><b>Guardar lo copia todo</b>: cada vez que pulsas <b>Guardar</b>, se copian a esa carpeta (subcarpetas <code>sonidos</code> e <code>imagenes</code>) todos los sonidos, imágenes de botones y fondos que estén fuera de ella, estén donde estén (otra carpeta del Escritorio, un disco externo, un USB…), y el proyecto pasa a usar esas copias. Los que ya están no se vuelven a copiar. Los efectos de luz de tu biblioteca que usa también se guardan dentro del proyecto. En ⚙ Configuración › «Copia local» puedes elegir copiar solo lo de discos externos, o nada.</li>
    <li><b>Proyectos de versiones anteriores</b>: si el <code>.tsl</code> estaba suelto en el Escritorio, al guardarlo pasa a su propia carpeta con todos sus archivos.</li>
    <li><b>Abrir con doble clic</b>: un <code>.tsl</code> se abre en el programa aunque ya esté abierto; antes te pregunta si quieres guardar el proyecto actual. Si el archivo está dañado, te lo dice.</li>
    <li><b>Llevarlo a otro PC</b>: copia la carpeta entera del proyecto (USB, nube…) y ábrela con <b>Abrir</b>. También tienes <b>📦 Compilar proyecto</b> en Configuración, que hace una copia aparte.</li>
    <li><b>Sonidos no encontrados</b>: si falta algún archivo, el programa te pregunta dónde está. «Buscar en una carpeta» enlaza de golpe todos los que tengan el mismo nombre.</li></ul>
    ${img('nuevo.png', 'Proyecto nuevo: nombre y dónde crear su carpeta')}` },
  { id: 'salas', title: 'Salas: zonas del pasaje (v0.16)', html: `
    <p>Una <b>sala</b> es una zona del pasaje con sus altavoces y sus luces: «Recepción», «Quirófano», «Sótano»… Se crean con ${k('🚪 Salas')} en la barra superior.</p>
    <ul><li>Cada sala tiene <b>salida</b> (tarjeta de sonido), <b>altavoces</b> (canales de esa salida; sin marcar = todos), <b>luces Hue</b> y, si quieres, un <b>ambiente</b> (un bucle que suena siempre en esa sala).</li>
    <li>Con <b>🔈 Probar</b> suena un pitido solo por los altavoces de la sala, para comprobar el cableado.</li>
    <li>En cada botón de sonido eliges <b>Sala</b> en lugar de salida y altavoces. Si cambias de local, solo cambias la sala y todos sus botones la siguen.</li>
    <li>En las luces puedes elegir una sala (🚪) o <b>«Las de la sala del botón»</b>.</li>
    <li>En el panel derecho cada sala tiene su <b>medidor, volumen, silencio 🔇, ambiente 🌫 y parar ⏹</b> (con fundido). «▶ Ambientes» lanza los ambientes de todas las salas.</li>
    <li>En secuencias y shows hay dos acciones nuevas: <b>Volumen de una sala a…</b> y <b>Parar una sala</b>.</li></ul>
    <p>Para tener muchas salas hace falta una tarjeta con muchas salidas (por ejemplo una interfaz de estudio USB) o varias tarjetas. Cada salida puede usar hasta 8 canales.</p>` },
  { id: 'lucessonido', title: 'Luces que siguen al sonido (v0.16)', html: `
    <p>En cada botón de sonido, apartado <b>⚡ Luces que siguen al sonido</b>:</p>
    <ul><li><b>Relámpagos en los golpes</b>: pulsa <b>🔍 Detectar golpes</b> y el programa pone una marca amarilla en cada golpe fuerte de la onda (un trueno, un portazo). Clic en la onda = añadir una marca; clic derecho = quitarla. La <b>sensibilidad</b> decide cuántos golpes encuentra. Cada vez que suena, el relámpago cae siempre en el mismo sitio, aunque pauses o saltes en la onda.</li>
    <li><b>Adelanto</b>: las bombillas Hue tardan 0,1–0,2 s en reaccionar; el efecto se lanza un poco antes para que coincida.</li>
    <li><b>En directo, según el volumen</b>: o bien el brillo sube y baja con el volumen (con brillo mínimo y máximo y un color), o bien salta un destello cada vez que hay un golpe fuerte.</li></ul>
    <p>Funciona también cuando el sonido lo lanza un show, una secuencia o un grupo. En Monitorizar no se encienden las luces. Las Hue aceptan unas 10 órdenes por segundo: para estrobos muy rápidos van mejor los focos DMX.</p>` },
  { id: 'dmx', title: 'DMX: focos, humo y cabezas móviles (v0.17)', html: `
    <p>Con ${k('💡 Luces')} › ${k('🎛 DMX')} el programa maneja directamente focos DMX, máquinas de humo, estrobos y cabezas móviles, sin QLC+.</p>
    <p><b>Montaje</b>: PC → cable USB-DMX (por ejemplo DSD TECH SH-RS09B) → <b>DMX IN</b> del primer foco → su <b>DMX OUT</b> al DMX IN del siguiente… y el <b>terminador de 120 Ω</b> en el DMX OUT del último aparato.</p>
    <p><b>⚙ Configurar</b>:</p>
    <ul><li><b>Interfaz</b>: «Cable USB Open DMX» para el DSD TECH, Enttec Open DMX y otros cables FTDI; «USB DMX Pro» para Enttec DMX USB Pro o Eurolite USB-DMX512 PRO; «Art-Net» para nodos de red. El puerto «Automático» busca la interfaz sola. Queda guardada en este PC y se conecta sola al abrir el programa.</li>
    <li><b>Aparatos</b>: nombre, modelo y <b>dirección</b> (la que pones en el propio aparato). Los focos <b>LED36PAR</b> vienen incluidos: en el foco pulsa MENU hasta <b>d001</b> (7 canales) y elige la dirección con UP/DOWN; el segundo foco en <b>d008</b>; guarda con ENTER. Si dos aparatos se pisan los canales, la fila sale en rojo.</li>
    <li><b>👁 Identificar</b>: el aparato parpadea en blanco 3 segundos.</li>
    <li><b>⬇ Importar de QLC+</b>: abre la biblioteca de aparatos de QLC+ (cabezas móviles, máquinas de humo…) y eliges el modo que tiene puesto el aparato. <b>✎ Modelo propio</b>: dices qué hace cada canal mirando el manual.</li></ul>
    <p><b>🎚 En directo</b>: intensidad y color de cada foco, humo mientras mantienes pulsado y un cuadro para mover las cabezas móviles (izquierda/derecha = pan, arriba/abajo = tilt). Es el <b>estado de reposo</b>: cómo quedan los aparatos sin efectos. <b>📍 Guardar posición</b> guarda dónde apuntan las cabezas («Puerta», «Público»…) para usarlo en botones.</p>
    <p><b>Botón 🎛 Luz DMX</b> (Añadir botón): color fijo, apagar, fundido, relámpagos, tormenta, estrobo (destellos por segundo y cuántas veces), fallo eléctrico, latido, fuego, policía, persecución entre focos, arcoíris, <b>humo</b> (cantidad y segundos), <b>posición</b> y movimientos de cabezas móviles (círculo, ocho, barrido, buscando). «Solo mientras mantienes pulsado» sirve para estrobos y humo. También en secuencias y shows («Luz DMX (efecto)»), en las <b>salas</b> (aparatos DMX de cada sala), con un sonido («Luz DMX a la vez que el sonido») y en <b>Luces que siguen al sonido</b>: con DMX el relámpago cae justo en el trueno, sin retraso.</p>
    <p>PARAR TODO y «Luces normales» paran también los efectos DMX. El tope de luces del Modo Show también vale para el DMX.</p>` },
  { id: 'led36par', title: 'Montar los focos LED36PAR paso a paso', html: `
    <p>Guía para los focos <b>LED36PAR</b> (36 LED, 36 W) con la interfaz USB <b>DSD TECH SH-RS09B</b>. Hazlo una vez; el foco recuerda la dirección aunque lo desenchufes.</p>
    <p><b>1. En el propio foco</b> (enchufado a la corriente). Debajo de la pantalla hay 4 botones: <b>A = MENU</b>, <b>B = UP</b> (subir), <b>C = DOWN</b> (bajar) y <b>D = ENTER</b> (guardar).</p>
    <ul><li>Pulsa <b>MENU</b> varias veces hasta que la pantalla muestre algo que empiece por <b>d</b> (por ejemplo <code>d001</code>). Es el modo DMX de <b>7 canales</b>, el que usa el programa.</li>
    <li>Con <b>UP/DOWN</b> deja el número en <b>001</b> y pulsa <b>ENTER</b>: parpadea 3 veces = guardado.</li>
    <li>El segundo foco, igual pero en <b><code>d008</code></b> (el primero ocupa los canales 1 a 7). Un tercero iría en <code>d015</code>, un cuarto en <code>d022</code>… (de 7 en 7).</li>
    <li>Si la pantalla se queda en <code>A00x</code>, <code>P050</code>, <code>L050</code>, <code>E050</code>, <code>soud</code>, <code>r255</code>… el foco está en un modo automático y <b>no hace caso al ordenador</b>. Tiene que poner <code>dXXX</code>.</li>
    <li><code>C001</code> es el modo de solo 3 canales (rojo, verde, azul): no lo uses salvo que lo elijas también en el programa («LED36PAR · 3 canales»).</li>
    <li>Si algo se lía: mantén <b>MENU 3 segundos</b> y vuelve a los valores de fábrica (sale <code>DEFA</code>). No toques el menú que sale manteniendo ENTER 5 segundos (corriente de los LED): el fabricante lo desaconseja.</li></ul>
    <p><b>2. Cables</b></p>
    <ul><li>Ordenador → interfaz <b>DSD TECH</b> (USB) → su conector XLR al <b>DMX IN</b> del primer foco.</li>
    <li><b>DMX OUT</b> del primer foco → cable XLR de 3 pines → <b>DMX IN</b> del segundo.</li>
    <li>El <b>terminador de 120 Ω</b> en el <b>DMX OUT</b> del último foco.</li>
    <li>Cada foco va además enchufado a la corriente: el cable DMX solo lleva la señal.</li></ul>
    <p><b>3. Conectar la interfaz</b>: ${k('💡 Luces')} › ${k('🎛 DMX')} › <b>⚙ Configurar</b> › Tipo <b>Cable USB «Open DMX» (DSD TECH…)</b>, Puerto <b>Automático</b> y <b>Conectar</b>. El Estado debe decir <b>● Conectada</b> y los <b>cuadros/s</b> (cuántas veces por segundo se manda la señal: 25 o más es lo normal). Si no la encuentra, pulsa ↻; Windows instala solo el controlador la primera vez.</p>
    <p><b>4. Dar de alta los focos</b>: en la misma pestaña, <b>🔎 Añadir aparato por marca y modelo…</b>, escribe <b>led36</b>, elige <b>LED36PAR · 7 canales (modo d001)</b> y en «cuántos» pon los que tengas. El programa les pone solo las direcciones 1, 8, 15… (las mismas del paso 1). Una fila en rojo = dos focos se pisan los canales.</p>
    <p><b>5. Comprobar</b>: <b>👁 Identificar</b> hace parpadear en blanco el foco de esa fila 3 segundos (así sabes cuál es cuál y le pones nombre: «Izquierda», «Puerta»…). En <b>🎚 En directo</b> sube la intensidad y elige un color.</p>
    <p><b>Si no responde</b>: mira que la pantalla del foco ponga <code>dXXX</code> con el número correcto, que el Estado diga Conectada, que el cable vaya a DMX <b>IN</b> (no OUT) y que esté el terminador.</p>
    <p><b>Canales del foco</b> (modo d001, por si los necesitas en otro programa): 1 intensidad general · 2 rojo · 3 verde · 4 azul · 5 blanco · 6 función (0–50 manual, 51–100 salto, 101–150 gradual, 151–200 pulso, 201–255 sonido) · 7 velocidad de la función. El programa deja el canal 6 a 0 y hace él los efectos.</p>` },
  { id: 'botondmx', title: 'Opciones de un botón de luz DMX', html: `
    <p>Las mismas opciones salen en un botón <b>🎛 Luz DMX</b>, en <b>Luz DMX a la vez que el sonido</b> (dentro de un botón de sonido), en secuencias y en shows. Solo se ven las que sirven para el efecto elegido.</p>
    <ul><li><b>Efecto</b>: lo que hace la luz. Básicos (color fijo, apagar, fundido a un color), terror (relámpagos, tormenta, fallo eléctrico, latido), estrobo, ambiente (respiración, fuego), fiesta (policía, persecución, arcoíris), humo y cabezas móviles. También tus efectos de <b>🎛 Mis efectos</b>.</li>
    <li><b>Aparatos</b>: a qué focos va. «Todos los aparatos», uno, los de una sala o <b>Elegir varios…</b>.</li>
    <li><b>Color</b>: el color de la luz. El <b>blanco puro</b> (#ffffff) enciende además el LED blanco del foco, que da más luz.</li>
    <li><b>Intensidad</b>: lo fuerte que brilla, del 1 al 100 %. Para un estrobo que impresione, ponla al 100 %.</li>
    <li><b>Velocidad</b> (solo en efectos que se mueven: tormenta, fallo eléctrico, latido, respiración, fuego, policía, persecución, arcoíris, cabezas móviles y tus efectos): 1 = normal, 2 = el doble de rápido, 0,5 = la mitad. En el estrobo no se usa: allí mandan los destellos por segundo.</li>
    <li><b>Estrobo · destellos por segundo</b>: lo seguidos que van (por ejemplo 4 = cuatro por segundo, 15 = muy seguidos). <b>Destellos en total</b>: cuántos hace y para solo (0 = sin parar, hasta que lo apagues). Ejemplo: «4 destellos muy seguidos» = 15 por segundo y 4 en total. Cada destello sale siempre entero, aunque la interfaz vaya justa; el ritmo máximo real es la mitad de los <b>cuadros/s</b> que ves en 🎛 DMX › Configurar (con 30 cuadros/s, unos 15 destellos por segundo).</li>
    <li><b>Humo</b>: potencia (%) y segundos que echa humo.</li>
    <li><b>Posición, movimiento, escena y grabación</b>: solo para cabezas móviles (ver «Cabezas móviles»).</li>
    <li><b>Duración</b>: segundos que dura el efecto y luego se apaga solo. Vacío = hasta que lo apagues (vuelves a pulsar el botón, PARAR TODO o «Luces normales»). Los efectos que acaban solos (relámpago, humo, estrobo con destellos en total) no la necesitan.</li>
    <li><b>Solo mientras mantienes pulsado</b> (botones de luz): el efecto dura lo que tengas el botón pulsado. Ideal para estrobo y humo.</li>
    <li><b>Apagar el efecto cuando termine o pares el sonido</b> (en un botón de sonido): la luz se apaga a la vez que el sonido. Desmárcalo si quieres que la luz siga después.</li></ul>` },
  { id: 'cabezas', title: 'Cabezas móviles y efectos Hue + DMX (v0.18)', html: `
    <p><b>Luz nueva</b>: ${k('💡 Luces')} › ${k('🎛 DMX')} › Configurar › <b>＋ Luz nueva (buscar y poner en marcha)</b>. Escribe la marca y el modelo («uking 50w», «stairville», «par», «humo»…) o <b>pega el enlace de Amazon</b>. El programa lo busca en su lista, en la biblioteca gratuita <b>Open Fixture Library</b> (y en QLC+ si lo tienes) y, si no sale, en la <b>biblioteca completa de Internet</b> (🌐). Elige el modo (9CH, 11CH…) y cuántos tienes: les pone la siguiente dirección libre y se abre el asistente <b>▶ Poner en marcha</b>. Si no aparece en ningún sitio, «📄 Buscar el manual» abre la búsqueda en el navegador: copia su tabla de canales y pégala con «📋 Pegar la tabla del manual».</p>
    <p><b>▶ Poner en marcha</b> (en cada aparato de la lista): te dice qué poner en el menú del aparato (dirección y modo), comprueba que la interfaz está conectada y hace pruebas de un clic: encender en blanco, mover de lado a lado, subir y bajar, rojo y gobo. Contestas ✔ Sí o ✖ No; si algo falla te dice qué revisar y, en la UKing, puede probar la otra versión de su tabla o ajustar la rueda. Ojo: con un cable USB-DMX normal el foco no le dice al PC qué modelo es, por eso hay que buscarlo por su nombre.</p>
    <p><b>Si tu modelo no aparece</b> (pasa con marcas de Amazon que venden lo mismo con otro nombre): pulsa <b>📋 Pegar la tabla del manual</b>, pega o escribe la tabla de canales («1 Pan, 2 Pan fino, 3 Tilt…») y el programa reconoce cada canal. Puedes corregir cualquiera.</p>
    <p><b>Rueda de colores y gobos</b>: las cabezas baratas no mezclan cualquier color: tienen una rueda con colores fijos. El programa elige el hueco más parecido al color que pidas. Si un hueco no coincide, ajústalo en <b>🎨 Rueda y gobos</b> (pulsa ▶ para probar cada uno).</p>
    <p><b>Panel de cabezas</b> (${k('💡 Luces')} › ${k('🎯 Cabezas móviles')}): una ventana flotante que no tapa los botones, así puedes lanzar sonidos y mover las cabezas a la vez.</p>
    <ul><li><b>Calibrar</b> (una vez por montaje): pulsa «🎯 Calibrar escenario» y lleva la luz a las 4 esquinas del escenario. Desde ese momento, el recuadro es el escenario visto desde arriba (abajo el público): pinchas donde quieres la luz y todas las cabezas apuntan a ese punto, cada una desde su sitio.</li>
    <li><b>Sin calibrar</b> el recuadro es pan (izquierda/derecha) y tilt (arriba/abajo). Las flechas del teclado afinan; con Mayúsculas, pasos grandes.</li>
    <li><b>Color, intensidad y gobo</b> a la derecha. «🔦 Spot al centro» = blanco al 100 % en el centro del escenario.</li>
    <li><b>🎬 Escenas</b>: guarda «Centro escenario», «Puerta izquierda»… con posición, color, intensidad y gobo de todas las cabezas. ▶ va a la escena con el fundido que elijas.</li>
    <li><b>⏺ Grabar</b>: mueve con el ratón y el programa lo repite igual. Si eliges un sonido, suena desde el principio mientras grabas y, al terminar, te pregunta si quieres que el movimiento se repita cada vez que suene ese botón.</li></ul>
    <p><b>En un momento exacto del sonido</b>: en el botón de sonido, apartado <b>🎬 Cabezas móviles en la onda</b>, añade «en 0:12, escena Centro escenario, fundido 2 s». Con «⏱ Añadir en el punto que suena ahora» lo marcas mientras escuchas (pulsa antes ▶ Probar). En un show, usa el evento <b>Luz DMX › 🎬 Escena guardada</b> o <b>⏺ Movimiento grabado</b> en la línea de tiempo.</p>
    <p><b>Mis efectos de luz para Hue y DMX</b>: los efectos que escribes en 🎛 Mis efectos sirven para los dos. En el editor eliges dónde probarlo; en un botón de luz Hue, «También en DMX» lanza el mismo efecto en los focos; y en un botón DMX salen en el grupo «🎛 Mis efectos». Para cabezas móviles puedes escribir <code>posición Centro en 2 s</code> (una escena guardada) y <code>gobo 2</code>. En DMX los relámpagos y parpadeos salen al instante, sin el retraso de las Hue.</p>
    <p><b>Efectos propios de las cabezas móviles</b> (v0.22): en un botón ${k('Luz DMX')}, si eliges solo cabezas móviles, salen <b>sus</b> efectos (y no los de los focos): <b>aparecer y quedarse</b> (aparición en fundido, desaparición en fundido, luz fija a medida con color, gobo, intensidad y estrobo seco, moverse a oscuras), <b>moverse</b> (baile en todas direcciones, con gobos, con colores; círculo, ocho y barrido), <b>terror</b> (te he encontrado, mirada nerviosa, golpe al público, hipnosis, relámpago que se mueve, latido, sirena) y <b>utilidades</b> (aparcar y reiniciar la cabeza). Cada efecto enseña solo sus opciones y una frase de lo que hace. La «Posición» puede ser una escena guardada: es donde aparece, se para o alrededor de donde baila.</p>
    <p>Un efecto de focos mandado a «Todos los aparatos» o a una sala (una tormenta, un relámpago…) ya <b>no mueve las cabezas</b>. En «Luces que siguen al sonido» puedes marcar que las cabezas salten a otro sitio en cada golpe. Los relámpagos ya no giran la rueda de colores (la rueda no se mueve a oscuras y el blanco frío es el hueco abierto) y el estrobo sin fin usa el estrobo propio de la cabeza, que es seco. Para calibrarlo: ${k('▶ Poner en marcha')} › «✴ Estrobo seco (4 por segundo)», cuenta los destellos y pulsa «Va más rápido» o «Va más lento».</p>
    <p><b>Panel</b> (🎚 Luces en directo): además de las Hue salen tus focos DMX (encender, intensidad y color) y las cabezas, con su gobo y el botón «🎯 Mover…» que abre el panel de cabezas para apuntarlas con el ratón.</p>
    <p><b>Montaje de la UKing 50 W</b> (ZQ02006, 7 colores + blanco y 7 gobos): en su pantalla, pulsa MENU hasta <b>A001</b> y pon con UP/DOWN la dirección que indica la lista (por ejemplo A015); ENTER. En <b>CHnd</b> elige <b>CH11</b> (el de 9 no tiene el movimiento fino). Si <b>SoUd</b> está en ON, ponlo en OFF. Cable XLR desde tus focos PAR (DMX OUT) a su DMX IN, y el terminador en la última. Canales en 11CH: 1 pan, 2 pan fino, 3 tilt, 4 tilt fino, 5 color, 6 gobo, 7 estrobo, 8 intensidad, 9 velocidad, 10 auto/sonido, 11 reinicio. Después pulsa <b>▶ Poner en marcha</b>.</p>` },
  { id: 'teclas', title: 'Atajos de teclado', html: `
    <table><tr><td>${k('Esc')}</td><td>Parar todo</td></tr><tr><td>${k('F')}</td><td>Fundir todo</td></tr><tr><td>${k('Intro')}</td><td>GO</td></tr>
    <tr><td>${k('Tab')} / ${k('Mayús')}+${k('Tab')}</td><td>Siguiente / anterior categoría</td></tr><tr><td>${k('Ctrl')}+${k('E')}</td><td>Modo edición</td></tr>
    <tr><td>${k('Ctrl')}+${k('S')} / ${k('Ctrl')}+${k('O')}</td><td>Guardar / Abrir</td></tr><tr><td>${k('Ctrl')}+${k('C')} / ${k('X')} / ${k('V')}</td><td>Copiar / cortar / pegar botones (modo edición)</td></tr><tr><td>${k('Ctrl')}+${k('M')}</td><td>Monitorizar por auriculares</td></tr>
    <tr><td>${k('Ctrl')}+${k('F')}</td><td>Buscar y lanzar un botón</td></tr><tr><td>${k('Ctrl')}+${k('Z')} / ${k('Ctrl')}+${k('Y')}</td><td>Deshacer / rehacer (modo edición; también ↶ en la barra de edición)</td></tr><tr><td>${k('Espacio')}</td><td>Pausa / continuar lo que suena</td></tr><tr><td>${k('F1')}</td><td>Este manual</td></tr><tr><td>${k('Alt')}+clic</td><td>Preescucha de un sonido</td></tr><tr><td>Tecla del botón / ${k('Mayús')}+tecla</td><td>Acción izquierda / derecha</td></tr></table>
    <p><b>Teclas globales</b> (⚙ Configuración): las teclas de los botones funcionan aunque el programa esté minimizado o detrás de otra ventana. Ideal para un teclado numérico inalámbrico o un puntero de presentaciones en manos de un actor. Recomendado: solo F1–F24, teclado numérico y Ctrl/Alt + tecla (una letra sola dejaría de escribirse en los demás programas). También puedes poner una tecla global para <b>GO</b> y otra para <b>Parar todo</b>. Con una tecla global, los botones «mientras pulsas» se encienden y apagan con cada pulsación.</p>` },
  { id: 'problemas', title: 'Problemas frecuentes', html: `
    <ul><li><b>El 5.1 sale en estéreo</b>: la tarjeta no está en 5.1 en Windows o Creative App. Mira «Tarjeta de sonido».</li>
    <li><b>Por óptico solo se oyen dos altavoces</b>: falta Dolby Digital Live en Creative App.</li>
    <li><b>Un sonido tarda en sonar</b>: está en un disco lento; deja activada la copia local.</li>
    <li><b>Las luces no responden</b>: el PC y el puente tienen que estar en la misma red; vuelve a vincular en 💡 Luces › Philips Hue.</li>
    <li><b>El móvil no conecta</b>: misma red (wifi del local o zona wifi del móvil), elige la red correcta en «Red del QR» y permite el programa en el cortafuegos de Windows la primera vez (la wifi tiene que ser «privada»).</li>
    <li><b>Un botón no responde y tiene un candado 🔒</b>: estás monitorizando y ya sonaba para el público. Desactiva Monitorizar.</li></ul>` },
  { id: 'acerca', title: 'Acerca de', html: `<p><b>Terror Sound Launcher</b> · © Sergio Moral. Todos los derechos reservados. Incluye FFmpeg (licencia GPL) como programa aparte para leer formatos de cine y DVD, y la biblioteca de aparatos DMX de Open Fixture Library (licencia MIT, open-fixture-library.org).</p>` },
];
