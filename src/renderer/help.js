// Ayudas «ⓘ» (v0.18.1): al pasar el ratón por una opción de una ventana aparece una ⓘ; al pulsarla se abre
// un panel al lado (sin tapar las opciones) con para qué sirve, cómo se usa, sugerencias y la parte del manual.
// Cada ayuda se reconoce por el nombre del control que hay a la derecha de la etiqueta (name="…") o, si no
// tiene, por el texto de la etiqueta. Para añadir una ayuda nueva basta con añadir una entrada a HELP.
// © Sergio Moral. Todos los derechos reservados.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Qué hace cada tipo de efecto (sirve para Hue y DMX).
const KIND = {
  once: 'Este efecto <b>acaba solo</b>: no necesita duración.',
  loop: 'Este efecto va <b>en bucle</b> hasta que lo pares (vuelve a pulsar el botón, PARAR TODO o «Luces normales») o hasta la <b>Duración</b> que pongas.',
  state: 'Este efecto <b>deja la luz puesta</b> así hasta que otro efecto la cambie o la pares.',
};
// Notas concretas de algunos efectos DMX.
const DMX_FX = {
  color: 'Enciende los focos con el <b>Color</b> y la <b>Intensidad</b> elegidos.',
  off: 'Apaga los focos (negro). Útil para un apagón de golpe antes de un susto.',
  fadeIn: 'Sube poco a poco hasta el color elegido. La <b>Duración</b> es lo que tarda en llegar.',
  flashShort: 'Un relámpago rápido (dos golpes de luz fría). Perfecto con un trueno o un portazo.',
  flashLong: 'Un relámpago largo con varios golpes y una cola que se apaga.',
  storm: 'Relámpagos al azar, cada vez distintos. <b>Velocidad</b> = cada cuánto caen (2 = el doble de seguidos).',
  strobe: 'Destellos del color elegido. Se manejan con <b>destellos por segundo</b> y <b>destellos en total</b>. La Velocidad no se usa. Si pones destellos en total, para solo al acabarlos.',
  flicker: 'Fallo eléctrico: parpadeo irregular, como un fluorescente estropeado.',
  pulse: 'Latido de corazón (dos golpes y pausa). Muy bueno en rojo y con poca intensidad.',
  breathe: 'Sube y baja muy despacio, como una respiración.',
  fire: 'Llama de fuego o vela, en naranjas. No usa el color elegido.',
  police: 'Rojo y azul alternando entre los focos.',
  chase: 'La luz salta de un foco a otro. Necesita 2 focos o más.',
  rainbow: 'Recorre todos los colores despacio.',
  smoke: 'Echa humo con la potencia y los segundos que elijas.',
};
const kindOfSelect = (sel) => sel?.selectedOptions?.[0]?.closest('optgroup')?.label || '';
const effectInfo = (dlg, name, kinds) => {
  const sel = dlg.querySelector(`[name=${name}]`); if (!sel || !sel.value) return '<p>Ahora no hay ningún efecto elegido.</p>';
  const label = sel.selectedOptions[0]?.textContent || sel.value;
  const k = kinds?.(sel.value);
  return `<p class="hp-now">Elegido ahora: <b>${esc(label)}</b>${kindOfSelect(sel) ? ` <span class="hint">(${esc(kindOfSelect(sel))})</span>` : ''}</p>${DMX_FX[sel.value] && name === 'dxEffect' ? `<p>${DMX_FX[sel.value]}</p>` : ''}${k && KIND[k] ? `<p>${KIND[k]}</p>` : ''}`;
};

// what = para qué sirve · how = cómo se usa · tips = sugerencias · manual = id de la sección del manual.
export const HELP = [
  // ---------- Comunes a todos los botones ----------
  { text: 'Nombre', names: ['name'], title: 'Nombre', what: 'El texto que se ve en el botón.', how: 'Escríbelo corto: se lee mejor en el botón y en el móvil.', tips: ['Empieza por un número («1 Grito») para ordenar los botones de un pasaje.'], manual: 'anadir' },
  { text: 'Color', title: 'Color del botón', what: 'El color del botón en la rejilla.', how: 'Pulsa una muestra o «Otro…» para cualquier color.', tips: ['Usa un color por tipo: rojo sustos, azul ambientes, amarillo luces. Lo encuentras de un vistazo en directo.'], manual: 'anadir' },
  { text: 'Icono', title: 'Icono', what: 'Un dibujo en el botón: emoji, icono o una imagen tuya.', how: '«Emojis…» abre la lista; «Imagen propia…» elige una foto o dibujo del PC.', tips: ['Las imágenes también salen en el móvil y en el Stream Deck.'], manual: 'aspecto' },
  { names: ['iconMode'], title: 'Imagen propia', what: 'Cómo se coloca la imagen propia en el botón.', how: 'De fondo (el texto encima) o pequeña encima o debajo del texto. Solo sirve si el icono es una imagen.', manual: 'aspecto' },
  { names: ['left', 'right'], title: 'Clic izquierdo y clic derecho', what: 'Qué pasa al pulsar el botón con cada botón del ratón.', how: '<b>Toggle</b>: lanza y, si ya suena, para. <b>Start</b>: lanza otra vez encima. <b>Reiniciar</b>: vuelve a empezar. <b>Fade in</b> / <b>Toggle con fundido</b>: entra y sale fundiendo. <b>Crossfade</b>: funde lo que suena con este. <b>Parar</b>, <b>Fundir hasta parar</b> y <b>Pausa</b>.', tips: ['Clic izquierdo «Toggle» y derecho «Fundir hasta parar» es la combinación más cómoda en directo.', 'Mayúsculas + la tecla del botón hace lo del clic derecho.'], manual: 'anadir' },
  { text: 'Tecla', title: 'Tecla', what: 'Una tecla del teclado que pulsa este botón.', how: 'Pulsa en el recuadro y luego la tecla. «Quitar» la borra. Mayúsculas + tecla = acción del clic derecho.', tips: ['Con «Teclas globales» (⚙ Configuración) funcionan aunque la ventana esté detrás o minimizada.'], manual: 'teclas' },
  { names: ['locked'], title: 'Protegido', what: 'Que «Parar todo», «Fundir todo» y los crossfades no le afecten.', how: 'Márcalo en los ambientes de fondo que deben seguir sonando pase lo que pase.', tips: ['Para parar un botón protegido, púlsalo a él directamente.'], manual: 'directo' },
  { names: ['fav', 'tags'], title: 'Favorito y etiquetas', what: '⭐ lo pone en la barra de favoritos; las etiquetas sirven para buscarlo.', how: 'Escribe palabras separadas por comas: «grito, pasillo, mujer».', tips: ['El buscador 🔍 encuentra los botones por sus etiquetas.'], manual: 'anadir' },
  { text: 'MIDI', title: 'MIDI', what: 'Lanzar el botón desde un teclado o controlador MIDI.', how: 'Pulsa «🎹 Aprender» y luego la tecla o pad del aparato.', manual: 'mas' },
  // ---------- Botón de sonido ----------
  { text: 'Archivo', title: 'Archivo', what: 'El archivo de sonido que suena.', how: '«Cambiar…» elige otro. Debajo ves su formato, canales y duración.', tips: ['Los WAV 5.1 suenan por los altavoces que marca el archivo.', '«Guardar copia» en el proyecto copia los sonidos a su carpeta para llevarlo a otro PC.'], manual: 'sonido' },
  { names: ['volume', 'volumeN'], title: 'Volumen', what: 'El volumen de este sonido (100 % = como está el archivo).', how: 'Por encima de 100 % lo sube, hasta 150 %.', tips: ['Si al subirlo se distorsiona, mejor baja los demás.'], manual: 'sonido' },
  { names: ['room'], title: 'Sala', what: 'Manda el sonido a una sala (sus altavoces, luces y volumen) en vez de elegir salida y altavoces.', how: 'Crea las salas con «🚪 Salas…». Si cambias de local, cambias la sala y todos sus botones la siguen.', manual: 'salas' },
  { names: ['output'], title: 'Salida', what: 'Por qué tarjeta o salida de audio suena.', how: 'Las salidas se crean en «Salidas» (arriba).', tips: ['La salida de preescucha sirve para Monitorizar por auriculares.'], manual: 'salidas' },
  { names: ['motion', 'motionTime'], title: 'Movimiento surround', what: 'El sonido se mueve entre los altavoces: rodea al público o pasa por detrás.', how: 'Elige el recorrido y los segundos que tarda cada vuelta. Necesita salida 5.1 o 7.1.', tips: ['Pasos o susurros que dan la vuelta a la sala impresionan mucho.'], manual: 'salidas' },
  { text: 'Altavoces fijos', title: 'Altavoces fijos', what: 'Por qué altavoces concretos sale el sonido.', how: 'Marca los altavoces en el dibujo. Sin marcar = como venga el archivo.', manual: 'salidas' },
  { names: ['pan'], title: 'Panorama (estéreo)', what: 'Más a la izquierda o a la derecha.', how: 'Mueve la barra; en el centro suena igual por los dos lados.', manual: 'sonido' },
  { names: ['loop', 'loopX', 'loopXfade'], title: 'Bucle', what: 'Que el sonido se repita sin parar.', how: '«Fundir el final con el principio» hace que la vuelta no se note (pon 1–2 s).', tips: ['Ideal para ambientes: lluvia, viento, latidos.'], manual: 'sonido' },
  { names: ['fadeIn'], title: 'Fade in', what: 'Segundos que tarda en subir el volumen al empezar.', how: '0 = entra de golpe.', manual: 'sonido' },
  { names: ['fadeOut', 'autoFadeOut'], title: 'Fade out', what: 'Segundos que tarda en apagarse al pararlo.', how: '«Fundir solo al final» lo funde también cuando acaba por sí mismo.', manual: 'sonido' },
  { names: ['start', 'end'], title: 'Inicio / fin', what: 'Desde qué segundo empieza y en cuál acaba (sin tocar el archivo).', how: '0 en el fin = hasta el final. El «✂ Editor de forma de onda» lo hace a ojo.', manual: 'efectosaudio' },
  { text: 'Marcadores', title: 'Marcadores', what: 'Puntos con nombre dentro del sonido para saltar a ellos en «Sonando».', how: 'Se ponen en el ✂ Editor de forma de onda.', manual: 'efectosaudio' },
  { text: 'Efectos de audio', title: 'Efectos de audio', what: 'Reverb, eco, voz de monstruo, radio, ecualizador…', how: 'Pulsa «🎛 Efectos…» y elige un preajuste o ajusta a mano.', manual: 'efectosaudio' },
  { names: ['duck'], title: 'Ducking', what: 'Mientras suena este, los demás bajan de volumen.', how: 'Pon cuánto bajan (por ejemplo 60 %). 0 = no.', tips: ['Perfecto para voces y avisos encima de la música.'], manual: 'efectosaudio' },
  { names: ['xf'], title: 'Crossfader', what: 'Lado A o B del crossfader de la pestaña «Más».', how: 'Al mover el crossfader, sube un lado y baja el otro.', manual: 'efectosaudio' },
  { names: ['speed'], title: 'Velocidad (sonido)', what: 'Más rápido o más lento (también cambia el tono).', how: '1 = normal, 0,5 = la mitad (más grave), 2 = el doble (más agudo).', tips: ['0,7–0,8 en una voz la vuelve más siniestra.'], manual: 'sonido' },
  { names: ['varyPitch', 'varyVol'], title: 'Variación aleatoria', what: 'Cada vez suena un poco distinto.', how: 'Tono ± % y volumen ± dB al azar en cada pulsación.', tips: ['Ideal para golpes, pasos y gritos que se repiten mucho.'], manual: 'sonido' },
  // ---------- Luz Hue ----------
  { names: ['hueMode'], title: 'Tipo de luz (Hue)', what: 'Efecto de luz (algo que se mueve o cambia) o luz fija (un color quieto).', how: 'Pulsa una de las dos pestañas; cambian las opciones de abajo.', manual: 'efectos' },
  { names: ['hueEffect'], title: 'Efecto de luz (Hue)', what: 'Lo que hacen las bombillas Hue.', how: 'Los efectos van por grupos: terror, estrobos, fiesta, ambiente… «🎛 Mis efectos» son los que escribes tú.', dyn: (dlg) => effectInfo(dlg, 'hueEffect', (v) => /^(strobeBurst|flashShort|flashLong|spark|dying|redLightning|gunshots|explosion|photo)$/.test(v) ? 'once' : null), tips: ['Las Hue tardan 0,1–0,2 s en reaccionar: para golpes exactos, los focos DMX van mejor.'], manual: 'efectos' },
  { names: ['hueFixColor'], title: 'Color fijo (Hue)', what: 'El color de la luz fija.', how: 'Pulsa una muestra o el recuadro para cualquier color.', manual: 'efectos' },
  { names: ['hueLights'], title: 'Luces Hue', what: 'Qué bombillas Hue usa.', how: '«Elegir varias…» para marcar algunas. Las de la sala del botón también se pueden elegir.', manual: 'efectos' },
  { names: ['hueInt'], title: 'Intensidad (Hue)', what: 'Lo fuerte que brillan las Hue.', how: 'Del 1 al 100 %.', manual: 'efectos' },
  { names: ['hueColor', 'hueSpeed'], title: 'Color · velocidad (Hue)', what: 'El color (para «Color fijo elegido» y «Pulso del color elegido») y la velocidad del efecto.', how: 'Velocidad 1 = normal, 2 = el doble de rápido.', manual: 'efectos' },
  { names: ['sbCount', 'sbRate', 'sbColor'], title: 'Estrobo (Hue)', what: 'Cuántos destellos, cuántos por segundo y de qué color.', how: 'Vacío = sin fin, hasta que lo pares.', tips: ['Las Hue llegan a unos 4–5 destellos por segundo. Para estrobos rápidos usa los focos DMX.'], manual: 'efectos' },
  { names: ['hueHold'], title: 'Solo mientras lo mantienes pulsado', what: 'El efecto dura lo que tengas pulsado el botón (ratón, tecla o móvil).', how: 'Al soltar, para y vuelve la luz de antes.', manual: 'efectos' },
  { names: ['hueRestore', 'hueRestFade'], title: 'Al terminar (Hue)', what: 'Si al acabar el efecto las luces vuelven a como estaban.', how: 'Con un fundido de los segundos que pongas.', manual: 'efectos' },
  { names: ['hueDur'], title: 'Duración (Hue)', what: 'Segundos que dura un efecto en bucle o fijo.', how: 'Vacío = hasta que lo apagues.', manual: 'efectos' },
  { names: ['hueDmxInt', 'hueDmxSame'], title: 'Intensidad DMX', what: 'Lo fuerte que brillan los focos DMX cuando el botón Hue los lanza con «También en DMX».', how: 'Con «igual que Hue» marcado usan la misma intensidad que las Hue. Quítalo y mueve la barra para darles otra (del 1 al 100 %).', tips: ['Los LED DMX suelen brillar mucho más que una Hue: bájalos para que no deslumbren.'], manual: 'cabezas' },
  { names: ['stormFreq', 'stormSound'], title: 'Frecuencia de la tormenta', what: 'Cada cuánto caen los relámpagos de la tormenta.', how: '<b>Básica</b>: uno cada 4–14 s. <b>Poco frecuente</b>: uno cada 12–35 s. <b>Siguiendo el sonido de los truenos</b>: eliges un sonido de tormenta; suena a la vez y cada trueno fuerte lanza un relámpago (en Hue y en DMX). La velocidad sigue sirviendo para la básica y la poco frecuente.', tips: ['Si al sonido de truenos ya le pusiste «Relámpagos en los golpes» (marcas en la onda), se usan esas marcas.'], manual: 'efectos' },
  { names: ['hueDmx'], title: 'También en DMX', what: 'Lanza el mismo efecto en tus focos DMX a la vez.', how: 'Elige los focos. Si sale «⚠ este efecto solo existe en Hue», no tiene equivalente DMX.', manual: 'cabezas' },
  { names: ['hueStop'], title: 'Parar con el sonido (Hue)', what: 'El efecto de luz para cuando acaba o paras el sonido.', how: 'Desmárcalo si quieres que la luz siga después.', manual: 'efectos' },
  // ---------- Luz DMX ----------
  { names: ['dxEffect'], title: 'Efecto (DMX)', what: 'Lo que hacen los focos DMX.', how: 'Van por grupos: básicos, terror, estrobos, ambiente, fiesta, humo y cabezas móviles. Al cambiar de efecto, abajo solo salen las opciones que ese efecto usa.', dyn: (dlg) => effectInfo(dlg, 'dxEffect', (v) => ({ color: 'state', off: 'state', fadeIn: 'state', position: 'state', scene: 'state', flashShort: 'once', flashLong: 'once', smoke: 'once', track: 'once' }[v] || 'loop')), tips: ['En DMX los relámpagos y destellos salen al instante, sin el retraso de las Hue.', 'Con «▶ Probar» lo ves en los focos sin guardar.'], manual: 'botondmx' },
  { names: ['dxFix'], title: 'Aparatos (DMX)', what: 'A qué focos o aparatos va el efecto.', how: '«Todos», uno, los de una sala, o «Elegir varios…».', tips: ['Pon nombre a cada foco en 🎛 DMX › Configurar («Izquierda», «Puerta»): aquí los reconocerás.'], manual: 'botondmx' },
  { names: ['dxColor'], title: 'Color (DMX)', what: 'El color de la luz.', how: 'Pulsa el recuadro y elige. El <b>blanco puro</b> enciende además el LED blanco del foco (más luz).', tips: ['Rojo muy oscuro con poca intensidad da mucha tensión.'], manual: 'botondmx' },
  { names: ['dxInt'], title: 'Intensidad (DMX)', what: 'Lo fuerte que brilla, del 1 al 100 %.', how: 'Arrastra la barra; el número de al lado es el valor.', tips: ['Para estrobos y relámpagos, al 100 %.'], manual: 'botondmx' },
  { names: ['dxSpeed'], title: 'Velocidad (DMX)', what: 'Lo rápido que va el efecto.', how: '1 = normal, 2 = el doble de rápido, 0,5 = la mitad. Solo sale en los efectos que la usan.', manual: 'botondmx' },
  { names: ['dxRate', 'dxCount'], title: 'Estrobo (DMX)', what: 'Destellos por segundo (lo seguidos que van) y destellos en total (cuántos hace antes de parar).', how: '0 en total = sin parar, hasta que lo apagues. Cada destello sale siempre entero.', tips: ['4 destellos muy seguidos: 15 por segundo y 4 en total.', 'Un disparo: 8 por segundo, 1 en total. Una ráfaga de ametralladora: 12 por segundo, 6 en total.', 'El máximo real es la mitad de los «cuadros/s» de 🎛 DMX › Configurar.'], manual: 'botondmx' },
  { names: ['dxSmoke', 'dxSmokeS'], title: 'Humo', what: 'Potencia y segundos que echa humo la máquina.', how: 'Con «Solo mientras mantienes pulsado», echa humo mientras pulses.', tips: ['Mejor varios golpes cortos que uno largo: el humo tarda en verse.'], manual: 'botondmx' },
  { names: ['dxScene', 'dxFade'], title: 'Escena', what: 'Una escena guardada de cabezas móviles (posición, color, intensidad y gobo).', how: 'Se guardan en 🎯 Cabezas móviles. El fundido es lo que tardan en llegar.', manual: 'cabezas' },
  { names: ['dxTrack', 'dxLoop'], title: 'Grabación', what: 'Un movimiento de cabezas que grabaste con el ratón.', how: '«En bucle» lo repite sin parar.', manual: 'cabezas' },
  { names: ['dxPos', 'dxPan', 'dxTilt'], title: 'Posición (cabezas móviles)', what: 'Hacia dónde apuntan las cabezas.', how: 'Elige una posición guardada o escribe pan (izquierda–derecha) y tilt (arriba–abajo) en %.', manual: 'cabezas' },
  { names: ['dxSize', 'dxLight'], title: 'Movimiento', what: 'Tamaño del círculo, ocho o barrido, y si se enciende la luz mientras se mueve.', how: '30 % = movimiento mediano.', manual: 'cabezas' },
  { names: ['dxDur', 'dxHold'], title: 'Duración (DMX)', what: 'Segundos que dura el efecto antes de apagarse solo.', how: 'Vacío = hasta que lo apagues. «Solo mientras mantienes pulsado» = lo que dure tu pulsación.', tips: ['Con un número de destellos en total no hace falta duración.'], manual: 'botondmx' },
  { names: ['dxStopWith'], title: 'Apagar con el sonido', what: 'La luz DMX se apaga cuando acaba o paras el sonido.', how: 'Desmárcalo si quieres que la luz siga después del sonido.', manual: 'botondmx' },
  { text: 'Escenas', names: [], title: 'Cabezas móviles en la onda', what: 'Mover las cabezas a una escena en un segundo exacto del sonido.', how: '«＋ Añadir escena» y escribe el momento (min:s). O pulsa ▶ Probar y «⏱ Añadir en el punto que suena ahora» cuando llegue el momento.', manual: 'cabezas' },
  { names: ['dmxTrack'], title: 'Movimiento grabado', what: 'Un movimiento grabado que se repite cada vez que suena este sonido.', how: 'Se graba en 🎯 Cabezas móviles › ⏺ Grabar.', manual: 'cabezas' },
  // ---------- Luces que siguen al sonido ----------
  { names: ['lsMode'], title: 'Luces que siguen al sonido', what: 'Las luces reaccionan al sonido: relámpagos en los golpes o brillo según el volumen.', how: '«Relámpagos en los golpes»: pulsa 🔍 Detectar golpes y revisa las marcas. «Según el volumen»: reacciona en directo.', tips: ['Con un trueno, relámpagos en los golpes y focos DMX: cae justo en el golpe.'], manual: 'lucessonido' },
  { names: ['lsStyle'], title: 'Cómo', what: 'Brillo que sube y baja con el volumen, o un destello en cada golpe fuerte.', how: 'Elige una de las dos.', manual: 'lucessonido' },
  { names: ['lsSens'], title: 'Sensibilidad', what: 'Cuántos golpes encuentra: a la derecha, más.', how: 'Muévela y vuelve a pulsar 🔍 Detectar golpes.', manual: 'lucessonido' },
  { text: 'Marcas', title: 'Marcas', what: 'Dónde caen los relámpagos (rayas amarillas en la onda).', how: 'Clic = añadir · clic derecho = quitar · Ctrl + clic derecho = quitarlas todas.', manual: 'lucessonido' },
  { names: ['lsGap'], title: 'Separación mínima', what: 'Tiempo mínimo entre dos destellos.', how: 'Súbela si salen demasiados seguidos.', manual: 'lucessonido' },
  { names: ['lsLead'], title: 'Adelanto', what: 'Lanza el efecto un poco antes para que la luz coincida con el golpe.', how: 'Hue: 150 ms. Con solo DMX puedes poner 0.', manual: 'lucessonido' },
  { names: ['lsEffect'], title: 'Efecto del golpe', what: 'Qué destello sale en cada golpe.', how: 'Relámpago corto, largo, chispazo…', manual: 'lucessonido' },
  { names: ['lsMin', 'lsMax'], title: 'Brillo mínimo y máximo', what: 'Entre qué brillos se mueve la luz según el volumen.', how: 'Mínimo 5 % = casi apagada en silencio.', manual: 'lucessonido' },
  { names: ['lsLights', 'lsDmx'], title: 'Qué luces', what: 'Qué bombillas Hue y qué focos DMX siguen al sonido.', how: 'Puedes usar solo Hue, solo DMX o los dos.', manual: 'lucessonido' },
  { names: ['lsColor', 'lsInt'], title: 'Color · intensidad', what: 'Color (solo en «según el volumen») e intensidad máxima.', how: 'Elige el color y arrastra la barra.', manual: 'lucessonido' },
  // ---------- Grupos y secuencias ----------
  { names: ['mode'], title: 'Modo del grupo', what: 'Cómo suenan los sonidos del grupo.', how: '<b>Simultáneo</b>: todos a la vez. <b>Aleatorio</b>: uno al azar (nunca el mismo dos veces seguidas). <b>Barajado</b>: uno distinto cada vez hasta agotarlos. <b>En orden</b>: el siguiente cada vez.', tips: ['Aleatorio con 4–5 gritos distintos: el público nunca oye el mismo dos veces.'], manual: 'grupos' },
  { names: ['delayMin', 'delayMax'], title: 'Retraso aleatorio', what: 'En «Simultáneo», cada sonido entra con un retraso al azar entre esos segundos.', how: '0 y 0 = todos a la vez exacta.', tips: ['Varios pasos con 0–1,5 s parecen un grupo de gente andando.'], manual: 'grupos' },
  { names: ['pressMode'], title: 'Al pulsar (secuencia)', what: 'Si la secuencia se hace entera de una vez o un paso en cada pulsación.', how: '«Paso a paso» = cada pulsación (o GO) hace el siguiente paso.', tips: ['Paso a paso es ideal para un actor: tú das el GO cuando él llega a su sitio.'], manual: 'secuencias' },
  { names: ['repeat'], title: 'Repetir', what: 'Cuántas veces se repite la secuencia.', how: 'Una vez, varias o en bucle hasta que la pares.', manual: 'secuencias' },
  // ---------- Configuración ----------
  { names: ['cFade'], title: 'Fundido por defecto', what: 'Segundos que tarda «Fundir todo» y los fundidos sin tiempo propio.', how: '2–3 s suele ir bien.', manual: 'config' },
  { names: ['cCols', 'cRowH'], title: 'Columnas y alto de botón', what: 'Cuántos botones caben por fila y lo altos que son.', how: 'Menos columnas = botones más grandes, mejor en pantalla táctil.', manual: 'config' },
  { names: ['cLocal'], title: 'Copia local', what: 'Qué archivos se copian a la carpeta del proyecto.', how: '«Siempre» copia todo lo de fuera: así el proyecto funciona en otro PC o si desconectas el disco externo.', manual: 'otropc' },
  { names: ['cCopySave'], title: 'Al guardar', what: 'Copiar los sonidos, imágenes y efectos al guardar.', how: 'Déjalo marcado si vas a llevar el proyecto a otro PC.', manual: 'otropc' },
  { names: ['cFormat'], title: 'Tipo de proyecto', what: '5.1 (altavoces, movimientos surround) o estéreo (2 canales).', how: 'En estéreo se ocultan las opciones de altavoces y movimientos.', tips: ['Con el home cinema por óptico o la Z906, elige 5.1.'], manual: 'tarjeta' },
  { names: ['cPlayMain'], title: '«Sonando» en el escritorio', what: 'Dónde se ve la lista de lo que suena con su onda.', how: 'Automático la pone debajo de los botones si cabe.', manual: 'directo' },
  { text: 'Botón «Luces normales»', title: 'Luces normales', what: 'Cómo quedan las luces al pulsar «Luces normales».', how: '«Configurar…» elige el color y brillo de cada luz, o dejarlas como estaban.', tips: ['Ponlo como luz de sala para entre pases.'], manual: 'efectos' },
  { names: ['cGKeys'], title: 'Teclas globales', what: 'Que las teclas de los botones funcionen aunque la ventana esté detrás o minimizada.', how: 'Recomendado: «solo F1–F24, teclado numérico y Ctrl/Alt + tecla», para no bloquear la escritura en otros programas.', manual: 'teclas' },
  { text: 'GO · Parar todo', title: 'Teclas de GO y Parar todo', what: 'Teclas propias para GO (siguiente paso) y Parar todo.', how: 'Pulsa en el recuadro y luego la tecla.', tips: ['Un puntero de presentaciones o teclado numérico inalámbrico va genial para moverte por el pasaje.'], manual: 'teclas' },
  { names: ['cAwake'], title: 'Pantalla encendida', what: 'Evita que el PC se suspenda o apague la pantalla durante el espectáculo.', how: 'Márcalo en el PC del show.', manual: 'config' },
  { names: ['dxGobo', 'dxShake'], title: 'Gobo', what: 'El dibujo que proyecta la cabeza móvil.', how: '«Sin cambiar» deja el que tenga. «vibrando» hace que el gobo tiemble (en la UKing).', tips: ['Si el gobo no es el que esperas, ajústalo en DMX › Configurar › 🎨 Rueda y gobos.'], manual: 'cabezas' },
  { names: ['dxStrobeOn', 'dxRate2'], title: 'Estrobo propio de la cabeza', what: 'Usa el estrobo que trae la cabeza: es seco y no mueve la rueda de colores.', how: 'Marca la casilla y pon los destellos por segundo. Si no coinciden, calíbralo en «▶ Poner en marcha» › «✴ Estrobo seco».', manual: 'cabezas' },
  { names: ['lsMovers'], title: 'Cabezas móviles al golpe', what: 'En cada golpe del sonido las cabezas saltan a otro sitio a oscuras y dan un fogonazo.', how: 'Las cabezas no hacen el relámpago de los focos: con esto tienen su propio efecto.', manual: 'cabezas' },
  // ---------- Ventana DMX ----------
  { names: ['dxDriver'], title: 'Tipo de interfaz DMX', what: 'Qué aparato conecta el PC con los focos.', how: 'Tu <b>DSD TECH SH-RS09B</b> es «Cable USB Open DMX». «USB DMX Pro» para Enttec Pro o Eurolite PRO. «Art-Net» para nodos de red.', manual: 'led36par' },
  { names: ['dxIp'], title: 'IP del nodo Art-Net', what: 'La dirección del aparato de red que convierte a DMX.', how: '255.255.255.255 = a toda la red (vale casi siempre).', manual: 'dmx' },
  { names: ['dxPort'], title: 'Puerto', what: 'El puerto USB de la interfaz.', how: '«Automático» la busca solo. ↻ vuelve a buscar si la acabas de enchufar.', manual: 'led36par' },
  { text: 'Estado', title: 'Estado de la interfaz', what: 'Si la interfaz está conectada y cuántos cuadros por segundo envía.', how: 'Conectar / Desconectar. Con 25 cuadros/s o más los estrobos rápidos salen bien.', tips: ['Si no conecta: desenchufa y vuelve a enchufar el USB y pulsa ↻.'], manual: 'led36par' },
];

// Busca la ayuda de una etiqueta del formulario.
function find(label) {
  const sib = label.nextElementSibling;
  const names = [];
  for (const el of [label, sib]) { if (!el) continue; for (const x of [el, ...(el.querySelectorAll?.('[name],select[id],input[id]') || [])]) { if (x.name) names.push(x.name); if (x.id && /^(INPUT|SELECT|TEXTAREA)$/.test(x.tagName)) names.push(x.id); } }
  for (const n of names) { const h = HELP.find(e => e.names?.includes(n)); if (h) return h; }
  const t = label.textContent.trim().replace(/\s+/g, ' ');
  if (!t) return null;
  return HELP.find(e => e.text && e.text === t) || null;
}

export function installHelp({ loadManual } = {}) {
  let cur = null; // { dlg, entry, panel }
  const close = () => { if (!cur) return; cur.panel.remove(); cur.dlg.classList.remove('help-shift'); cur.dlg.removeEventListener('change', cur.onChange); window.removeEventListener('resize', cur.place); cur = null; };
  const place = () => {
    if (!cur) return; const { dlg, panel } = cur;
    dlg.classList.remove('help-shift');
    let r = dlg.getBoundingClientRect(); const W = 330, gap = 10;
    if (window.innerWidth - r.right < W + gap + 8) { dlg.classList.add('help-shift'); r = dlg.getBoundingClientRect(); }
    const left = Math.min(window.innerWidth - W - 8, r.right + gap);
    Object.assign(panel.style, { left: left + 'px', top: Math.max(8, r.top) + 'px', width: W + 'px', maxHeight: Math.max(200, Math.min(window.innerHeight - 16, r.height)) + 'px' });
  };
  const render = () => {
    if (!cur) return; const { entry: h, dlg, panel } = cur;
    panel.innerHTML = `<header><b>ⓘ ${esc(h.title)}</b><button type="button" data-a="close" title="Cerrar la ayuda">✕ Cerrar</button></header><div class="hp-body">
      ${h.what ? `<h5>Para qué sirve</h5><p>${h.what}</p>` : ''}
      ${h.dyn ? h.dyn(dlg) : ''}
      ${h.how ? `<h5>Cómo se usa</h5><p>${h.how}</p>` : ''}
      ${h.tips?.length ? `<h5>💡 Sugerencias</h5><ul>${h.tips.map(t => `<li>${t}</li>`).join('')}</ul>` : ''}
      ${h.manual ? `<button type="button" data-a="man">📖 Ver esta parte del manual</button><div class="hp-man" hidden></div>` : ''}</div>`;
    panel.querySelector('[data-a=close]').onclick = close;
    const mb = panel.querySelector('[data-a=man]');
    if (mb) mb.onclick = async () => {
      const box = panel.querySelector('.hp-man');
      if (!box.hidden) { box.hidden = true; mb.textContent = '📖 Ver esta parte del manual'; return; }
      const S = (await loadManual?.()) || []; const s = S.find(x => x.id === h.manual);
      box.innerHTML = s ? `<h5>${esc(s.title)}</h5>${s.html}` : '<p class="hint">Búscalo en el Manual (F1).</p>';
      box.querySelectorAll('img').forEach(i => i.remove());
      box.hidden = false; mb.textContent = '📖 Ocultar el manual'; box.scrollIntoView({ block: 'nearest' });
    };
  };
  const open = (dlg, entry, label) => {
    if (cur && cur.dlg === dlg && cur.entry === entry) return close();
    if (cur && cur.dlg !== dlg) close();
    if (!cur) {
      const panel = document.createElement('aside'); panel.className = 'help-panel';
      dlg.appendChild(panel);
      cur = { dlg, panel, onChange: () => { if (cur?.entry?.dyn) render(); }, place: () => place() };
      dlg.addEventListener('change', cur.onChange); window.addEventListener('resize', cur.place);
      dlg.addEventListener('close', close, { once: true });
    }
    cur.entry = entry; cur.label = label;
    dlg.querySelectorAll('.helpi.on').forEach(b => b.classList.remove('on'));
    label.querySelector('.helpi')?.classList.add('on');
    render(); place();
  };
  const scan = () => {
    for (const label of document.querySelectorAll('dialog[open] .form > label:not([data-help])')) {
      label.dataset.help = '1';
      const h = find(label); if (!h) continue;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'helpi'; b.tabIndex = -1; b.textContent = 'i'; b.title = 'Ayuda: ' + h.title;
      b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); open(label.closest('dialog'), find(label) || h, label); });
      label.appendChild(b); label.classList.add('has-help');
    }
    if (cur && (!cur.dlg.open || !cur.dlg.isConnected || !cur.panel.isConnected)) { const d = cur; cur = null; d.panel.remove(); d.dlg.classList.remove('help-shift'); }
  };
  let t = 0;
  new MutationObserver(() => { if (!t) t = requestAnimationFrame(() => { t = 0; scan(); }); }).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
  scan();
  return { close, scan, find };
}
