# Design

## Context

- `composition_filter` (`overlay.py`) monta el filtro: la grabación (`[base]`), encima los patrocinadores, el marcador y las capas, y al final `concat` con las pantallas. La salida es H.264 en `yuv420p`, de 8 bits.
- Lo elegido para cada proyecto está en `settings.json` (`VideoSettings`), no en el ZIP. Lo encolado se guarda en `cola.json` (`queue_file.py`).
- El reproductor de «Marcador» no puede abrir todos los formatos (por ejemplo, algunos HEVC), aunque FFmpeg sí los lea.
- El servidor local sirve un solo vídeo a la vez, el del reproductor.

Medido el 2026-12-28 con el FFmpeg del programa y un vídeo artificial Full HD a 50 imágenes por segundo, en un equipo con otras tareas: `eq` y `lutyuv` alargan la generación más o menos un tercio; `colortemperature`, mucho más (de 10 s a 28 s junto con `eq`). Son cifras orientativas.

## Goals / Non-Goals

**Goals:**
- Que la imagen de la pantalla y el vídeo final usen la misma cuenta.
- Ver los cambios al momento, sin llamar a FFmpeg en cada movimiento.
- Sin ajustes, la orden de FFmpeg es la misma que hoy.

**Non-Goals:**
- Nitidez, ruido, estabilización, recorte y ajustes por tramos.
- Convertir HDR a color normal: sigue el aviso actual.
- Aplicar los ajustes en el reproductor de «Marcador».

## Decisions

### D1. Cinco valores enteros de −100 a 100

`brightness`, `contrast`, `shadows`, `saturation` y `temperature`; 0 es no tocar. Se validan en Python (`ImageAdjustments`, módulo puro sin FFmpeg). Todo a 0 equivale a no tener ajustes.

### D2. Una sola tabla por canal, con `lutyuv`

Los ajustes se convierten en una función por canal, que FFmpeg calcula una vez como tabla. Con `y` entre 0 y 1 (rango 16-235) y cada ajuste entre −1 y 1:

1. Brillo: `y = y ^ (2 ^ −(0,8 · brillo))`. No levanta el negro ni quema el blanco.
2. Sombras: `y = y + a · y · (1 − y)³`, con `a = 2 · sombras` si es positivo y `0,9 · sombras` si es negativo. Con esos límites la curva nunca se invierte.
3. Contraste: `y = 0,5 + (y − 0,5) · (1 + 0,5 · contraste)`, recortado a 0-1.
4. Color: `u = 128 + (u − 128) · (1 + saturación) − 12 · temperatura`, `v = 128 + (v − 128) · (1 + saturación) + 8 · temperatura`, recortados a 16-240.

Las constantes eran de partida; tras las comprobaciones a mano del 2026-12-28 se quedan como están. No se han medido los tiempos con grabaciones reales (tarea 2.6).

Alternativas descartadas: `eq` con `colortemperature`, por lento y porque no se puede reproducir igual en la pantalla. El desplazamiento de `u` y `v` tiñe un poco el negro en valores extremos; se acepta y por eso su recorrido es corto.

### D3. Solo la grabación, antes de todo lo demás

El filtro se añade a la cadena de `[base]`, después de `setparams` y `scale` y antes de los patrocinadores, con `scale=out_range=tv,format=yuv420p` delante para que las grabaciones de rango completo o de más de 8 bits usen la misma tabla.

`[base]` se divide hoy también para las pantallas (`intro_first`, `closing_first`). La tarea 1.3 comprueba que las pantallas no cambian de color.

### D4. La imagen de la pantalla se calcula en la página

El puente da un fotograma original (`video_frame(video, ms)`), con el lado corto de 720 como mucho, y la página le aplica la tabla de D2 en un `canvas`. Mover un deslizador no llama a Python. El fotograma se pide de nuevo solo al cambiar de momento, con una pequeña espera, y vale solo la última petición.

Se usa FFmpeg y no el reproductor para que funcione con cualquier vídeo que se pueda generar.

La fórmula existe en Python y en TypeScript. Un fichero de casos compartido (ajustes, entrada y salida esperada), leído por las pruebas de los dos lados, evita que se separen.

### D5. Automático: propuesta calculada con toda la grabación

`suggest_adjustments(video)` lee 24 fotogramas pequeños repartidos entre el 5 % y el 95 % de la duración, buscando cada uno con `-ss` antes de `-i`, sin decodificar el resto. Descarta los casi negros y usa la mediana de los demás, para que un momento raro no pese.

- Brillo, sombras y contraste: a partir de los percentiles 1, 25, 50 y 99 de la luz.
- Saturación: solo sube, y solo si el color es claramente pobre.
- Temperatura: solo con los píxeles casi grises. El suelo de un pabellón (naranja, azul o verde) engañaría a una media de toda la imagen. Si hay pocos píxeles grises, queda en 0.
- Ningún valor propuesto pasa de ±40.

La propuesta parte siempre de la grabación original, no de los deslizadores: pulsarlo dos veces da lo mismo. La parte que decide es pura y se prueba con medidas inventadas. Una imagen ya correcta da todo a 0 y se dice «La imagen ya está bien.».

Alternativa descartada: 30 segundos seguidos. Un tiempo muerto o un plano del banquillo darían ajustes malos para el resto.

### D6. Previsualización: el mismo filtro, solo 30 segundos

Se reutiliza `composition_filter` sin pantallas de antes ni final. El vídeo se busca con `-copyts -start_at_zero -ss inicio -t 30`, de modo que marcador, capas y patrocinadores siguen en los tiempos de la grabación, y al final se resta el inicio a imagen y sonido. Comprobado el 2026-12-28 con el marcador: un cambio en el segundo 7 aparece en el segundo 1 de un fragmento que empieza en el 6.

- Se genera a la resolución del resultado y con la calidad elegida, para ver también la compresión. Con peso máximo usa siempre una pasada con su techo de tasa: con «Lento» es una aproximación.
- Si quedan menos de 30 segundos, empieza antes; si el vídeo es más corto, entero.
- Medido el 2026-12-28 con una grabación artificial de una hora a 720p y 25 imágenes por segundo: las barras de desplazamiento tardan lo mismo con un inicio tardío (9 s en los dos casos), porque su imagen se lee una sola vez. Lo que sí repetía su imagen desde el principio eran las capas largas, como la portada sobre el vídeo (más de 45 s): se recortan al fragmento y bajan a 11 s.
- Los `.mts`, `.m2ts` y `.ts` no tienen índice y FFmpeg puede llegar tarde al momento pedido: se leen desde 2 segundos antes y se corta después.

Va en su propio hilo, fuera de la cola: esperar a que acabe un set de horas la haría inútil. Mientras se genera otro vídeo, los dos van más lentos. Solo hay una a la vez; pedir otra, o generar el vídeo, cancela la que esté en marcha.

El archivo se guarda en una carpeta temporal con el prefijo de siempre: se borra al hacer otra, al cambiar de proyecto y al cerrar; si falla, al volver a abrir. El servidor local lo sirve en su propia dirección, sin quitar el vídeo del reproductor. La página suelta el archivo antes de pedir otra, porque Windows no deja borrar uno abierto.

### D7. Lo elegido y la cola

`VideoChoice` gana `image`, con lectura tolerante: lo que falte o no valga es 0. Otra clave de los ajustes (`lastImages`) guarda los últimos valores distintos de 0 de los dos últimos proyectos en que se cambiaron, para que «Usar los últimos» siga ofreciendo los de otro proyecto después de tocar los propios.

`prepare_video` recibe los ajustes; `RenderJob` y `Order` los llevan. En `cola.json` son un campo opcional y la versión no sube: una cola guardada antes se recupera sin ajustes.

### D8. Pantalla

Un grupo «Imagen» entre «Vídeo del partido» y «Vídeo con marcador», plegado de partida, con «Sin ajustes» o «Con ajustes» en su cabecera. Usa los componentes y colores actuales: filas de `listGroup`, control segmentado, botones `button--tinted` y el escenario de vista previa.

- Ventana ancha: imagen a la izquierda y deslizadores a la derecha. Estrecha: imagen encima.
- Bajo la imagen, el momento (un campo de tiempo y una barra) y el control «Original» / «Ajustada».
- Cada deslizador lleva su nombre y su valor en cifras tabulares, y se maneja con el teclado.
- «Automático», «Usar los últimos» y «Restablecer» en una fila; «Previsualizar 30 segundos» debajo, con su avance y «Cancelar».
- La previsualización ocupa el sitio de la imagen, con sus controles y un botón para volver a la imagen.
- Sin textos explicativos: solo avisos.

El momento de partida es el del primer evento con tiempo; si no hay, un tercio de la grabación.

## Risks / Trade-offs

- [En 4K la previsualización puede tardar minutos] → Avance y «Cancelar»; la imagen fija cubre casi todos los ajustes.
- [La propuesta automática puede no gustar] → Nunca se aplica sin verla, con límites cortos y retocable.
- [La imagen y el vídeo no coinciden al detalle por la conversión de color del navegador] → Misma fórmula, casos compartidos y una comprobación con tolerancia.
- [Subir sombras hace visible el ruido y puede aumentar el peso] → Se ve en la previsualización; el peso máximo se sigue respetando.
