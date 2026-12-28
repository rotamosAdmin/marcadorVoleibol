# Formato del proyecto

Versión de esquema: **8**. Cada proyecto se escribe con la más baja que tiene todo lo que usa, para que lo sigan abriendo las versiones anteriores de la aplicación: la **3** si no usa nada posterior, la **4** si es un amistoso, la **5** si tiene una portada personalizada (`presentation.cover.design`), la **6** si tiene alguna pieza de patrocinio (`sponsorPieces`), la **7** si se juegan todos los sets (`rules.playAllSets`) y la **8** si algún evento lleva dorsales, un cambio o un fallo de saque (`lineup`, `substitution` o `serviceError`). La definición exacta son los tipos de [`project.ts`](../web/src/domain/project.ts) y [`package-format.ts`](../web/src/domain/package-format.ts); aquí se explica su significado.

## Convenciones

- **Tiempos de vídeo** (`...Ms`): enteros en milisegundos desde el inicio del vídeo.
- **Fechas de registro** (`...At`): ISO 8601 en UTC. La del partido es `AAAA-MM-DD`.
- **Equipos**: `A` y `B`. Un marcador es `{ "A": 10, "B": 8 }`.
- **Textos opcionales**: cadena vacía. **Otros valores opcionales**: `null`.
- **Colores**: `#rrggbb`.
- **Medidas del diseño**: unidades en las que el lado corto del vídeo mide 1080. La posición, en cambio, va en porcentaje del vídeo.

## En el disco

La aplicación de Windows guarda cada proyecto en `%LOCALAPPDATA%\VolleyScore\projects\<id>.json`: `schema_version`, `project` (como `project.json` del ZIP), `scoreboard` (como `design/scoreboard.json`) y `logos` (los PNG de los escudos, de la portada y de los patrocinadores en base64, por el nombre que tienen en el ZIP). Los atajos y lo elegido para el vídeo de cada proyecto (`videos`: ruta, carpeta de destino y calidad) están aparte, en `settings.json`, y no viajan en el ZIP.

## Proyecto

| Campo | Contenido |
|---|---|
| `id` | Identificador único (UUID) |
| `createdAt`, `updatedAt` | Creación y última modificación |
| `match` | Nombre (obligatorio), fecha, competición, categoría, hora (`time`, `HH:MM`), lugar (`venue`), una línea libre para la portada (`note`) y `videoDurationMs` o `null` |
| `teams` | Equipos `A` y `B`: nombre, abreviatura, nombre corto, colores, escudo o `null` y alineación (`players`) |
| `rules` | `bestOf` (3, 5 o `friendly`, amistoso) y `sets`: objetivo, diferencia y máximo de tiempos muertos por equipo (`maxTimeouts`, de 0 a 5) propuestos para cada set; en un amistoso, una sola regla, común a todos. `playAllSets: true`, solo al mejor de 3 o de 5, si se juegan todos los sets: quien llega a los necesarios es el ganador, pero el partido no termina hasta acabar el último. Si falta, termina al haber ganador |
| `initialState` | Desde dónde empieza el proyecto |
| `events` | Lista ordenada de eventos |
| `overlay` | Cuándo aparece el marcador (`start`: `video_start` o `first_set_start`) y cuándo desaparece (`endMs`; `null`, al final) |
| `designs` | Diseños guardados; al menos uno |
| `activeDesignId` | El diseño que se usa |
| `presentation` | Pantallas de la presentación: `cover` (portada) y `lineup` (alineación), cada una con `enabled` y `durationMs`; la portada, además, con `design` si se ha personalizado |
| `liveSource` | Opcional. Si se importó de un partido anotado en directo: su código de lectura (`code`) y el set importado (`setNumber`; `null`, el partido entero). Sirve para preguntar si reemplazar al importarlo de nuevo |
| `sponsors` | Opcional. Patrocinadores del proyecto, en el orden en que se muestran; véase [Patrocinadores](#patrocinadores) |
| `sponsorPieces` | Opcional. Cómo se ven en el vídeo: hasta 8 piezas |

### Estado inicial

`setNumber`, `score`, `serving` y `timeouts` (tiempos muertos ya pedidos por cada equipo, hasta `maxTimeouts`) describen el primer set del proyecto. `previousSets` son los sets ya jugados, de una de estas formas:

- `{ "kind": "results", "results": [{ "A": 25, "B": 20 }] }`: con sus resultados. Los sets ganados se deducen.
- `{ "kind": "won", "won": { "A": 1, "B": 1 } }`: set aislado, solo cuántos ganó cada equipo.

El estado inicial y `rules.sets` son lo que se **propone** al empezar un set. Una vez empezado, manda su evento `set_start`.

### Presentación

Las dos pantallas están desactivadas por defecto; duran de 3000 a 30 000 ms, 8000 la portada y 10 000 la alineación si no se cambia. La portada va primero.

- `players`: hasta 14 por equipo, `{ "number": 7, "name": "Ane", "libero": false, "captain": true }`, en el orden en que se muestran. El dorsal va del 0 al 99 y no se repite en el equipo; el nombre puede estar vacío. `captain` marca la capitanía, como mucho una por equipo; si falta, es `false`.
- La portada muestra escudos y nombres de los equipos y, de los demás datos del partido, solo los rellenos. Sin `design`, con la plantilla «Clásica»: todo apilado y centrado, sin hueco para lo que falta.
- La alineación muestra una columna por equipo con alineación; si ninguno tiene, no se incluye en el vídeo.

#### Portada personalizada

`cover.design` solo existe si se ha tocado la portada; si falta, es la «Clásica» sin tocar, y el proyecto se sigue escribiendo con la versión 3 o 4.

- `template`: la plantilla de la que parte, `classic` («Clásica»), `versus` («Cara a cara») o `lower-third` («Franja inferior»).
- `placement`: `{ "kind": "before" }`, antes de la grabación, o `{ "kind": "over", "startMs": 40000 }`, encima de ella desde ese momento.
- `background`, lo que va detrás de los elementos:
  - `{ "kind": "color" }`: el color de fondo del diseño, o el de `color` si lo tiene.
  - `{ "kind": "gradient", "from": "#000000", "to": "#1e3a8a", "angle": 90 }`: degradado de dos colores; `angle` en grados, 0 de izquierda a derecha y 90 de arriba abajo.
  - `{ "kind": "image", "image": "pabellon", "fit": "cover" }`: una imagen de `images`, recortada para cubrir la portada (`cover`) o entera con el color de fondo del diseño alrededor (`contain`).
  - `{ "kind": "transparent" }`: nada; antes de la grabación se ve su primer fotograma y, encima, la grabación.
- `veil`: `{ color, opacity }`, un velo encima del fondo; `opacity` de 0 a 1, y con 0 no se dibuja.
- `elements`: en orden de capas, el último delante. Cada uno con `id`, `kind`, `visible`, `box` y `style`:
  - `kind`: un dato del partido, `competition` (competición y categoría), `name`, `logo-A`, `logo-B`, `team-A`, `team-B` (nombre del equipo, subrayado con su color si el diseño usa los colores de los equipos), `versus`, `datetime`, `venue`, `note` o `band` (la franja de la plantilla inferior), con el tipo como `id` y como mucho uno de cada; o algo añadido, `text`, con su `text`, o `image`, con la clave de su imagen en `image`.
  - El texto de los datos se lee del partido al dibujar, no se copia. Un elemento cuyo dato está vacío, o un escudo de un equipo sin escudo, no se dibuja ni deja hueco.
  - `box`: `{ x, y, width, height }` en porcentaje del ancho y del alto de la portada, desde arriba a la izquierda. Al dibujarse se pega al borde si se sale. El tamaño de letra sale del alto de la caja (una línea) y se reduce si el texto no cabe en su ancho. Las imágenes se encajan enteras y centradas, sin deformarse.
  - `style`, todo opcional: `color`, `opacity` (de 0 a 1), `align` (`start`, `middle` o `end`; por defecto, `middle`) y `fontFamily`. Lo que falta sale del diseño, así que cambiar el diseño cambia la portada salvo en lo elegido en ella.
- `images`: `{ "pabellon": { "file": "assets/cover/pabellon.png", "width": 1920, "height": 1280 } }`, justo las que usan los elementos y el fondo. La clave lleva solo minúsculas, cifras y guiones, y da nombre al archivo.

### Patrocinadores

`sponsors` son copias de los de la biblioteca: `id` (el de origen), `name`, `slogan` (vacío si no tiene), `updatedAt` (el que tenía al copiarlo) y `logo`, `{ "file": "assets/sponsors/<id>.png", "width": 600, "height": 200 }`. El proyecto no depende de la biblioteca: cambiarla no lo cambia. Si en ella hay uno con el mismo `id` y un `updatedAt` posterior, se puede actualizar. Tener patrocinadores sin ninguna pieza no cambia ni el vídeo ni la versión.

Cada pieza de `sponsorPieces` tiene `id`, `kind` y `sponsorIds`: cuáles muestra, sin repetir y todos del proyecto. El orden en que salen es siempre el de `sponsors`. Las medidas van en unidades de diseño y `position` es como la del marcador.

| `kind` | Pieza | Opciones |
|---|---|---|
| `fixed` | Logo fijo | `arrangement` (`row` o `column`), `position`, `size` (alto de cada logo, de 40 a 400), `opacity` (de 0.1 a 1) y `window` |
| `carousel` | Carrusel: de uno en uno, por turnos | `position`, `size`, `everyMs` (de 5000 a 60 000) y `window` |
| `ticker` | Barra de desplazamiento | `edge` (`top` o `bottom`), `height` (de 40 a 200), `speed` (`slow`, `medium` o `fast`), `showSlogans`, `background` (`color` y `opacity`, de 0 a 1) y `schedule` |
| `bumper` | Cortinilla: logo, nombre y lema, uno distinto cada vez | `position`, `durationMs` (de 5000 a 30 000) y `everyMs` (de 1 a 30 minutos) |
| `breaks` | Pausas: un panel centrado con los logos | `timeouts`, `betweenSets` y `timeoutMs` (lo que dura en un tiempo muerto, de 10 000 a 60 000) |
| `closing` | Pantalla final, después de la grabación; como mucho una | `title` (hasta 80 caracteres; puede estar vacío) y `durationMs` (de 3000 a 30 000) |

- `window`: `{ "kind": "all" }`, toda la grabación, o `{ "kind": "range", "fromMs": 600000, "toMs": 900000 }`.
- `schedule`: `{ "kind": "always" }` o `{ "kind": "every", "everyMs": 300000, "durationMs": 30000 }`, con `durationMs` (de 5 segundos a 10 minutos) menor que `everyMs` (de 1 a 30 minutos). Como en la cortinilla, la primera vez es al cumplirse `everyMs`.
- Los tiempos son de la grabación. El panel de las pausas no se guarda: sale de la cronología. Un tiempo muerto cuenta si tiene efecto; un descanso va del `set_end`, o del punto que decide el set si no lo hay, al `set_start` siguiente. Si a uno de los dos le falta el tiempo, no hay panel.
- Un logo apaisado ocupa a lo ancho, como mucho, tres veces su alto; a partir de ahí se reduce entero.
- La barra queda debajo de las demás piezas; el resto, en el orden de la lista, la última delante. Todas, debajo del marcador, y ninguna se ve mientras la portada está encima.
- Una pieza sin patrocinadores es válida, pero no se ve.

### Eventos

El orden de la lista determina el marcador; el tiempo, cuándo se ve. El marcador nunca se guarda: se calcula.

Todos tienen `id`, `type`, `videoTimeMs` (`null` si está pendiente), `recordedAt` y `payload`.

| `type` | `team` | `payload` | Efecto |
|---|---|---|---|
| `set_start` | — | `setNumber`, `score`, `serving`, `timeouts`, `targetPoints`, `minLead`, `maxTimeouts` | Empieza un set |
| `point` | Quien anota | `{}` o `{ "serviceError": true }` | Suma un punto y le da el saque. Con `serviceError`, porque el rival ha fallado el saque; si quien anota ya sacaba, el punto vale y la marca se ignora |
| `timeout` | Quien lo pide | `{}` | Suma un tiempo muerto, si hay un set en juego y al equipo le quedan; si no, no tiene efecto |
| `serve_change` | Quien pasa a sacar | `{}` | Cambia el saque |
| `score_correction` | — | `score` | Fija el marcador, en valor absoluto |
| `lineup` | De quién son | `positions`, `libero`, `liberoFor` | Pone los dorsales del equipo en el campo, en valor absoluto |
| `substitution` | Quien cambia | `out`, `in` | El dorsal `in` ocupa el sitio de `out` |
| `set_end` | — | `{}` | Cierra el set. El ganador se deduce; si el set no está ganado, no tiene efecto. En un amistoso cierra el set con cualquier marcador salvo 0-0: lo gana quien va por delante y, con empate, nadie, pero cuenta como jugado |
| `match_end` | — | `{}` | Solo en un amistoso y entre sets: termina el partido. Lo gana quien tiene más sets; con los mismos, empate. En otro formato o con un set en juego no tiene efecto |

```json
{
  "id": "0b0f3c1e-6a0e-4a55-9d0e-0d6f3f0e8a11",
  "type": "point",
  "team": "B",
  "videoTimeMs": 18500,
  "recordedAt": "2026-12-07T18:30:00.000Z",
  "payload": {}
}
```

#### Rotación

Un equipo lleva rotación en un set desde su primer `lineup`; cada `set_start` la vacía. No cambia el marcador ni el vídeo, y se calcula, como el marcador, con los eventos.

- `positions`: seis dorsales, de la posición 1 (la de saque) a la 6. Son siempre los de quienes juegan, nunca el del líbero. `libero`: su dorsal o `null`. `liberoFor`: por quiénes entra, hasta dos dorsales de `positions` y, si son dos, en posiciones opuestas (1 y 4, 2 y 5 o 3 y 6); vacío si no hay líbero.
- Los dorsales van del 0 al 99, sin repetir entre los seis y el líbero. No llevan nombres ni tienen por qué estar en `players`.
- El equipo rota al ganar un punto sin tener el saque: quien está en la 2 pasa a la 1, y quien está en la 1, a la 6. `serve_change` y `score_correction` no hacen rotar.
- El líbero no se registra: ocupa la 1, la 5 o la 6 cuando le toca a alguien de `liberoFor`, salvo la 1 si saca su equipo.
- Un cambio sustituye el dorsal también en `liberoFor`. Sin dorsales puestos, si `out` no está en `positions` o si `in` ya está o es el líbero, se señala y no tiene efecto. Tampoco lo tiene ninguno de los dos eventos sin un set en juego.

### Diseños

- `nameStyle`: qué se muestra de cada equipo, `full` (nombre), `short` (nombre corto) o `abbreviation` (abreviatura). Si está vacío, el nombre.
- `visible`: qué elementos se ven. `timeouts` son las marcas de tiempos muertos y `timeoutNotice`, su letrero. `previousSets` es el resultado de los sets anteriores; es opcional y, si falta, no se ven.
- `finish`: acabado del marcador, `flat` (plano) o `broadcast` (televisivo: brillo, filete y nombres en mayúsculas). Es opcional y, si falta, es `flat`, así que el marcador de un proyecto anterior se dibuja igual que antes. Una versión que no lo conozca lo ignora y dibuja el marcador plano.
- `position`: junto a qué bordes se coloca (`anchor`) y a qué distancia de ellos, de 0 a 100, en porcentaje del ancho (`offsetX`) y del alto (`offsetY`) del vídeo. Centrado, la distancia no cuenta. El marcador nunca se sale: si hace falta, se queda pegado al borde contrario.
- `scale`: 1 es el tamaño normal. Si el marcador no cabe en el vídeo, se reduce.

## En el navegador

La web publicada no gestiona proyectos: no se puede crear ni importar ninguno, y su portada es la del marcador en directo. Solo se conserva, y se abre si se llega a `#/proyecto/<id>`, lo que se guardó con versiones anteriores, en la base de datos IndexedDB `volleyscore`, almacén `projects`, con un registro por proyecto. Los escudos, las imágenes de la portada y los logos de los patrocinadores se guardan dentro, como bytes PNG. Su versión es la del esquema: al subir, los proyectos guardados pasan una vez por las mismas migraciones que los paquetes.

## En el paquete ZIP

| Archivo | Tipo | Contenido |
|---|---|---|
| `project.json` | `ProjectFile` | El proyecto sin `designs`; el escudo es `{ file, width, height }` |
| `design/scoreboard.json` | `ScoreboardFile` | `designs` |
| `assets/team_a_logo.png`, `assets/team_b_logo.png` | PNG | Escudos, si los hay |
| `assets/cover/<clave>.png` | PNG | Imágenes de la portada personalizada, de hasta 1920 píxeles de lado |
| `assets/sponsors/<id>.png` | PNG | Logos de los patrocinadores del proyecto, de hasta 1024 píxeles de lado |
| `overlay/timeline.json` | `TimelineFile` | Derivado: qué imagen se ve desde cada milisegundo |
| `overlay/frames/0001.svg`… | SVG | Derivado: una imagen por estado distinto |
| `overlay/intro/0001.svg`… | SVG | Derivado: una imagen por pantalla de la presentación, de 1920 × 1080 |
| `overlay/layers/0001.svg`… | SVG | Derivado: una imagen por capa encima de la grabación, de 1920 × 1080 |
| `overlay/sponsors/0001.svg`… | SVG | Derivado: las imágenes de las piezas de patrocinio, la tira de la barra y la pantalla final |
| `metadata/version.json` | `VersionFile` | `schema_version`, aplicación, versión y fecha |

`project.json` y `design/scoreboard.json` son la fuente de verdad. `overlay/` se genera a partir de ellos y es lo que usa el renderer, sin aplicar reglas de voleibol:

- `renderable` y `problems`: si el paquete sirve para generar vídeo y, si no, por qué, en frases para el usuario. No sirve si no hay eventos, si alguno tiene el tiempo ausente, negativo o anterior al del evento previo, o si el marcador no llega a verse. Entonces `states` está vacío y no hay imágenes.
- `states`: lista de `{ fromMs, frame }` en orden de tiempo estricto: de los eventos simultáneos solo queda el último. No todos los estados vienen de un evento: el letrero de un tiempo muerto termina a los 30 segundos, o antes con un punto o con el inicio o el final de un set. Antes del primero no se ve el marcador. Un estado puede repetir una imagen anterior, pero no la del inmediatamente anterior. Puede haber tiempos posteriores al final del vídeo. Un estado con `frame: null` no muestra el marcador: es el hueco mientras la portada está encima de la grabación, tras el que vuelve con el estado de ese momento; nunca es el primero.
- `endMs`: cuándo desaparece; `null`, al final del vídeo.
- `size`, en unidades de diseño, `position` y `scale`: tamaño y colocación, como en el diseño. Todas las imágenes miden igual: si el diseño muestra el letrero de tiempo muerto, `size` incluye su franja, transparente cuando no se ve; y si muestra los sets anteriores, el sitio de todos los que llegan a verse.
- `intro`: la presentación, `{ background, screens: [{ frame, durationMs }] }`, con las pantallas en orden; sin ninguna si no hay presentación o si el paquete no sirve para generar vídeo. El motor encaja cada pantalla en el vídeo conservando sus proporciones y rellena el resto con `background`, salvo en las que llevan `transparent: true` (la portada sin fondo), que dejan ver el primer fotograma de la grabación detrás y alrededor. La grabación empieza tras la suma de las duraciones, pero los tiempos de `states` y `endMs` siguen siendo los del vídeo original. La portada encima del vídeo no está aquí, sino en `layers`.
- `layers`: solo si hay alguna; hoy, la portada encima del vídeo. Lista de `{ frame, fromMs, toMs, fadeMs }`: se ve de `fromMs` a `toMs` (sin incluirlo), en tiempos de la grabación, encima de ella y del marcador, y entra y sale con un fundido de `fadeMs`. El motor la encaja como las pantallas, pero sin rellenar alrededor, y no alarga el vídeo. Con pantallas antes de la grabación se desplaza con ella.
- `sponsors`: solo si se ve alguna pieza de patrocinio. `pieces`, de abajo arriba, todas debajo del marcador y en tiempos de la grabación. Cada una es de un tipo:
  - `{ "kind": "frames", size, position, fadeMs, states }`: imágenes quietas. Se coloca como el marcador, con escala 1. `states` es como el del marcador, también con `frame: null` cuando no se ve; sin él al final, dura hasta que acaba la grabación. El número de imágenes no depende de la duración: los turnos las repiten. `fadeMs` es el fundido al aparecer desde su `fromMs`, al desaparecer justo antes del estado vacío y al pasar de una imagen a otra desde el cambio; con 0 no hay.
  - `{ "kind": "ticker", strip, size, edge, speed, background, intervals }`: la barra de desplazamiento. Una franja quieta de todo el ancho del vídeo, con `background`, y encima la imagen `strip`, que lleva los logos una sola vez, sin fondo y con el hueco final incluido. Se repite una tras otra hasta cubrir el ancho y se mueve hacia la izquierda: a los `t` segundos de empezar su intervalo, la primera está en `x = -((t · speed · ancho del vídeo) mod ancho de la tira)`. `speed` va en anchos del vídeo por segundo. Un intervalo con `toMs: null` llega hasta el final de la grabación.
- `closing`: solo si hay pantalla final, `{ frame, durationMs }`. Va después de la grabación, de 1920 × 1080 como las de `intro` y con su mismo `background` alrededor.
- `sources`: SHA-256 de los dos archivos de origen, para detectar paquetes editados a mano.

```json
{
  "renderable": true,
  "problems": [],
  "size": { "width": 250, "height": 152 },
  "position": { "anchor": "bottom-right", "offsetX": 2.5, "offsetY": 5 },
  "scale": 1.25,
  "states": [
    { "fromMs": 2000, "frame": "overlay/frames/0001.svg" },
    { "fromMs": 18500, "frame": "overlay/frames/0002.svg" }
  ],
  "endMs": null,
  "intro": {
    "background": "#0f172a",
    "screens": [{ "frame": "overlay/intro/0001.svg", "durationMs": 10000 }]
  },
  "layers": [{ "frame": "overlay/layers/0001.svg", "fromMs": 0, "toMs": 8000, "fadeMs": 500 }],
  "sources": { "project.json": "9f86d0…", "design/scoreboard.json": "60303a…" }
}
```

Los archivos JSON están en UTF-8. Los nombres del ZIP son ASCII, y no se usan ZIP64 ni cifrado.

### Al importar en la web

- Se lee primero `metadata/version.json`. Una versión posterior a la conocida se rechaza; las anteriores pasan por las migraciones de [`migrations.ts`](../web/src/format/migrations.ts), igual que los proyectos guardados en el disco al abrirlos. Las versiones 1 y 2 quedan sin datos de la presentación y con ella desactivada; desde la 3 no cambia nada, y una de la 3 tiene la portada «Clásica» antes de la grabación.
- La primera web publicada, de la que viene `fixtures/match-web.zip`, usaba la versión 2 y no abría paquetes de la 3.
- Un amistoso exportado (versión 4), una portada personalizada (versión 5), unas piezas de patrocinio (versión 6), un partido con todos los sets (versión 7) o uno con rotación, cambios o fallos de saque (versión 8) no los abre una aplicación anterior: avisa de que hace falta una más reciente.
- Solo se leen los archivos de origen, los escudos, las imágenes de la portada y los logos de los patrocinadores, que descomprimidos no pueden pasar de 50 MB. `overlay/` se ignora.
- Se valida todo antes de guardar. Se admite lo que la aplicación permite guardar, como eventos sin tiempo, y se descartan los campos desconocidos. Se rechaza, indicando el campo, un nombre, una abreviatura o un nombre corto de equipo, o el nombre de una jugadora o un jugador, de más de 100 caracteres, y el logo de un patrocinador que no esté en `assets/sponsors/<id>.png` con el `id` de su patrocinador. Se rechazan los dorsales repetidos en un equipo, explicando cuál, y una portada personalizada a la que le falte o le sobre alguna imagen. También, unas piezas de patrocinio con opciones fuera de sus límites, más de 8, dos pantallas finales o con un patrocinador que no está en el proyecto, un amistoso con `playAllSets` y unos dorsales (`lineup`) que no cumplan lo dicho en [Rotación](#rotación). Un cambio incoherente se admite y se señala en la cronología.
- Si el proyecto trae patrocinadores que no están en la biblioteca, se ofrece añadirlos a ella. El proyecto los conserva igual.

### Al generar el vídeo

- Solo se admiten las versiones de la 3 a la 8: el renderer lee la línea de tiempo y no necesita entender el amistoso ni el diseño de la portada. De la 5 usa los estados vacíos, las pantallas transparentes y `layers`; las imágenes de `assets/cover/` no las lee, porque van incrustadas en los SVG. De la 6, `sponsors` (hasta 8 piezas, con imágenes de hasta 100 000 unidades de lado) y `closing`; los logos de `assets/sponsors/` tampoco los lee. De la 7 no usa nada nuevo: el fin del partido ya viene en la línea de tiempo. De la 8 tampoco: la rotación no cambia el marcador. No se extrae nada: los archivos necesarios se leen por su nombre y, descomprimidos, no pueden pasar de 500 MB.
- Se rechaza si no es apto para vídeo o si las huellas de `sources` no coinciden.
- Las imágenes, también las de la presentación, solo pueden usar los elementos y atributos que dibuja la web, medir lo que indica `size` e incrustar PNG de hasta 1920 píxeles de lado. La única referencia admitida es el relleno de un rectángulo con un degradado lineal del mismo dibujo, `fill="url(#id)"`, para el fondo de la portada. Si el dibujo del marcador empieza a usar otros, hay que añadirlos en [`safe_svg.py`](../renderer/src/volleyscore_renderer/safe_svg.py).

## Biblioteca de patrocinadores

No forma parte de ningún proyecto: se guarda en su propia base de datos de IndexedDB (`volleyscore-sponsors`), con un registro por patrocinador (`id`, `name`, `slogan`, `logo` en PNG con su ancho y alto, `updatedAt`).

Al exportarla se crea un ZIP `*.patrocinadores.zip` con:

| Archivo | Contenido |
|---|---|
| `sponsors.json` | `format` (`volleyscore-sponsors`), `version` (1), `application`, `createdAt` y `sponsors`: por patrocinador, `id`, `name`, `slogan`, `updatedAt` y `logo` (`file`, `width`, `height`) |
| `logos/<id>.png` | El logo, ya convertido a PNG de 1024 px como máximo |

`id` solo lleva minúsculas, cifras y guiones, y `logo.file` es siempre `logos/<id>.png`. Se rechaza el archivo entero si falta `sponsors.json`, su `format` no es el esperado, su `version` es posterior, hay más de 200 patrocinadores, un `id` se repite, un nombre está vacío o un lema pasa de 80 caracteres, falta un logo o no es un PNG con las medidas declaradas. Al importar, el nombre repetido (sin distinguir mayúsculas ni acentos) se resuelve con «Sustituir» (conserva el `id` de la biblioteca y renueva `updatedAt`) o «Conservar los dos».

## Paquetes de prueba

Los de `fixtures/` son el contrato entre las dos aplicaciones: las pruebas web comprueban que se generan con el mismo contenido y las del renderer los leen. Se regeneran con `npm run fixtures`, en `web/`, salvo `match-v1.zip` y `match-web.zip`.

| Archivo | Contenido |
|---|---|
| `match.zip` | Apto para vídeo: escudos, dos diseños, todos los tipos de evento, simultáneos, imágenes repetidas y final en 55 s |
| `match-v1.zip` | El anterior, exportado con el esquema 1, para probar la migración |
| `incomplete.zip` | No apto: un tiempo pendiente, uno negativo y uno desordenado; sin escudos |
| `last-set.zip` | Apto para vídeo: el último set, con tiempos muertos, sets anteriores, fin del partido y el marcador apilado y arrastrado |
| `friendly.zip` | Amistoso, con la versión 4: empieza en el set 3 tras uno ganado y otro empatado, el set 3 se corta 15-19 y el partido termina en empate en ese mismo momento, con el letrero en los colores generales |
| `presentation.zip` | `match.zip` con todos los datos de la portada, alineaciones de 14 y 3 deportistas con líberos, y portada y alineación de 3 y 4 s |
| `cover-over.zip` | `match.zip` con la versión 5 y la portada encima de la grabación de 00:40 a 00:48, sin fondo y con solo un texto arriba a la derecha: el marcador desaparece mientras está |
| `sponsors.zip` | `match.zip` con la versión 6, dos patrocinadores y las seis piezas, para una grabación de 2:10 |
| `all-sets.zip` | Al mejor de 3 con todos los sets, con la versión 7: empieza en el set 2 con 1-0, el local lo gana sin que salga el letrero y el partido termina 2-1 al ganar el visitante el set 3 |
| `rotation.zip` | `match.zip` con la versión 8: dorsales del local en los dos sets, un cambio en cada uno y un fallo de saque del local. El marcador es idéntico |
| `match-web.zip` | Exportado por la web publicada, con el esquema 2; no se regenera |
| `placement.json` | Casos de colocación del marcador |
