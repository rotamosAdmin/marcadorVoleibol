# Design

## Context

- Hoy solo `startSet` de `web/src/app/scoreboard-view.ts` copia saque, marcador y tiempos muertos del primer `set_start` al estado inicial (`initialStateAfterStart`). «Cronología» cambia los eventos con `store.updateEvents` (`replaceEvent`, insertar, eliminar, reordenar), y nada vuelve a copiarlos.
- El estado inicial se lee en `scoreboardState` (`domain/scoreboard-svg.ts`), mientras no hay set empezado; en `proposeSet` (`domain/volleyball-rules.ts`), en el saque de todo set propuesto y en el marcador del primero; y en el formulario del estado inicial de «Marcador», que se ve antes del primer set y al deshacerlo.
- El historial de deshacer (`EventHistory` en `services/project-store.ts`) guarda solo los eventos, no el estado inicial.
- El overlay aparece por defecto al empezar el vídeo (`overlay.start: 'video_start'`), así que el tramo anterior al primer set se ve en casi todos los proyectos.

## Goals / Non-Goals

**Goals:**

- El estado inicial guardado siempre coincide con el inicio del primer set en saque, marcador y tiempos muertos, venga de donde venga el cambio.
- Un único sitio que lo garantice, para que ninguna vía nueva de cambiar eventos lo pase por alto.

**Non-Goals:**

- Alinear el número de set o los sets anteriores: tienen sus propias vías de corrección.
- La consola de anotar en directo: no permite editar eventos, y ya alterna el saque con su propia `alternateServe`, que se conserva.

## Decisions

### D1. Alinear el estado guardado, no derivarlo al leer

Una función pura del dominio, `alignInitialState(project)`, devuelve el proyecto con `initialState.serving`, `score` y `timeouts` tomados del primer `set_start`, o el mismo objeto si no hay nada que cambiar. Así el proyecto guardado y exportado es coherente, como pide el requisito.

Alternativa descartada: derivar un «estado inicial efectivo» en cada lectura (`scoreboardState`, `proposeSet`, formulario). Deja el dato guardado incoherente y obliga a acordarse de usar la versión derivada en cada lector nuevo.

### D2. Qué inicio de set cuenta

El primer `set_start` de la lista cuyo `setNumber` sea el `initialState.setNumber`. Si el primero tiene otro número (cronología incoherente, ya señalada como tal), no se alinea: copiar el saque o el marcador del set 2 al estado inicial del set 1 lo estropearía. Tampoco se alinea si `validateSetStart` rechaza su contenido, para no dejar un estado inicial que `validateInitialState` no admita.

Sin ningún `set_start`, el estado inicial se queda como esté, que es el valor del último inicio alineado. Así, eliminar o deshacer el inicio del primer set deja en el formulario lo último que se indicó, como hoy.

### D3. Aplicarlo en el almacén

`ProjectStore.update` aplica `alignInitialState` al resultado de cada cambio; cubre `updateEvents`, deshacer y rehacer (`#moveInHistory`) y cualquier `update` futuro. Como deshacer recupera los eventos y la alineación se recalcula a partir de ellos, el historial no necesita guardar el estado inicial. `add` (importar un proyecto) lo aplica también.

`open` lo aplica en memoria al abrir: si cambia algo, el proyecto queda alineado en pantalla y se guarda con el siguiente cambio. No se guarda al abrir, para no alterar `updatedAt` ni el orden de la lista de proyectos solo por abrirlo.

Con esto, la copia de `startSet` en `scoreboard-view.ts` sobra: se quita `initialStateAfterStart` si no queda otro uso. El aviso y la confirmación cuando el marcador difiere del indicado se conservan.

### D4. Alternar el saque en `proposeSet`

`proposeSet` recibe también los eventos (opcionales en su tipo, para no obligar a `validateInitialState`, que valida sin ellos) y propone el contrario del `serving` del último `set_start` registrado; sin ninguno, `initialState.serving`. Es el mismo criterio que `alternateServe` en `live-match.ts`. Lo usan los dos sitios que proponen un set en el estudio:

- «Marcador» (`scoreboard-view.ts`), que ya le pasa el proyecto con sus eventos.
- La inserción en «Cronología» (`draftsAt` en `timeline-view.ts`), que le pasa los eventos anteriores a la posición, de modo que se alterna respecto al último inicio de set previo.

El set decisivo (5.º, o 3.º al mejor de 3) se sortea en el reglamento; no se trata aparte: se propone el contrario y se puede elegir el otro, como en la consola en directo.

Alternativa descartada: guardar el saque propuesto en el estado inicial. Sería otro dato que mantener coherente; derivarlo del último inicio de set hace que una corrección en «Cronología» cambie también la propuesta siguiente.

### D5. Alinear también lo que se lee del almacén

Con solo D3 hay un hueco: `open` alinea en memoria y no guarda, así que un proyecto abierto y no tocado sigue guardado con el estado inicial viejo. La vista previa lee el proyecto abierto y se ve bien; pero `ProjectStore.get`, que usa la vista de vídeo para crear el paquete («la última versión: el nombre ha podido cambiar»), y `list` devolvían la copia guardada. El vídeo salía con el saque anterior hasta el siguiente cambio del proyecto.

`get` y `list` aplican `alignInitialState` al resultado. Sigue sin guardarse nada al leer, y `alignInitialState` devuelve el mismo objeto si ya está alineado, así que no cuesta nada en el caso normal. Un solo sitio —el almacén— garantiza que lo que sale de él es coherente, también para lectores futuros.

Alternativa descartada: guardar el proyecto alineado al abrirlo. Alteraría `updatedAt` y el orden de la lista solo por abrir un proyecto (D3).

## Risks / Trade-offs

- [Un proyecto abierto pero no tocado sigue guardado con el estado viejo] → Lo que se lee del almacén (`get`, `list`) sale alineado (D5), así que el vídeo, las estadísticas y la exportación lo ven bien; lo guardado se corrige con el siguiente cambio.
- [Alinear en cada `update` recorre los eventos hasta el primer `set_start`] → Casi siempre es de los primeros eventos; coste despreciable.
- [Quien está acostumbrado a que se proponga siempre el mismo saque puede no fijarse en el cambio] → La elección «Saca» sigue en la tarjeta de inicio de set, con la propuesta marcada.
- [Un `update` que no cambia nada salvo por la alineación generaría un guardado] → `update` ya descarta el cambio si devuelve el mismo objeto; `alignInitialState` devuelve el mismo objeto si ya está alineado.
