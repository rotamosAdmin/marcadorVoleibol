# Design

## Context

Los sets anteriores están en `initialState.previousSets`, fuera de los eventos. `replay` calcula a partir de ahí todo el partido, así que cambiar ese dato basta para actualizar la consola, la vista previa y la línea de tiempo del vídeo: solo falta una pantalla que lo permita. Hoy solo lo edita `createInitialStateForm`, que `scoreboard-view.ts` oculta en cuanto hay un `set_start` (`beforeFirstSet`).

El historial de «Deshacer» (`ProjectStore.updateEvents`) guarda solo la lista de eventos.

## Goals / Non-Goals

**Goals:**
- Reutilizar los campos y la validación que ya existen.
- No dejar eventos anotados sin efecto por una corrección.

**Non-Goals:**
- Ampliar el historial de «Deshacer» a datos que no son eventos.
- Cambiar `setNumber` con sets empezados: obligaría a renumerar los `set_start`.

## Decisions

**D1. Apartado propio en «Marcador», junto a «Corregir el marcador».** Es un `details` como aquel y sigue en pantalla con el set en juego, en el descanso y al terminar. Visible si `!beforeFirstSet(project)` y `initialState.setNumber > 1`. Alternativas descartadas: dejar el formulario inicial completo, porque el set, el marcador y los tiempos muertos ya están en el `set_start` y cambiarlos allí no tendría efecto; y ponerlo en «Cronología», porque estos sets no tienen eventos.

**D2. Se guarda con el botón «Corregir», no al escribir.** Con el partido en marcha, un valor a medias pero válido cambiaría el ganador de un set y el estado del partido. Antes del primer set se mantiene el guardado al momento.

**D3. Campos compartidos.** Se extrae de `initial-state-form.ts` el bloque de sets anteriores (elección de la forma, filas por set, sets ganados, lectura y claves de los campos) y lo usan los dos formularios. El aspecto y el comportamiento de antes del primer set no cambian.

**D4. Validación en dos pasos.** Primero `checkSets`, con el estado inicial corregido. Después, una función nueva y pura del dominio, `previousSetsProblem(log, previousSets)`, compara `replay` antes y después: si algún evento pasa a tener `match_finished`, devuelve el motivo. Se compara con lo que había para no bloquear por una incoherencia anterior. Que el partido deje de estar terminado sí se admite: solo hace falta seguir anotando.

**D5. Se guarda con `store.update`, sin historial.** Es lo mismo que hace hoy el estado inicial. Para volver atrás se corrige de nuevo. Si se deshace hasta antes del primer set, el formulario inicial muestra ya lo corregido, porque es el mismo dato.

## Risks / Trade-offs

- [«Deshacer» no revierte la corrección] → Se documenta; los valores se pueden volver a escribir.
- [Deshacer eventos, corregir y rehacerlos puede dejar un set tras el fin del partido] → Caso raro; «Cronología» ya lo avisa en el evento.
- [Los vídeos ya generados o en la cola conservan los resultados anteriores] → Se indica en la guía que hay que volver a generarlos.
- [Los datos que llegan mientras se escribe podrían rehacer los campos] → Solo se rehacen al cambiar lo guardado o al plegar, no con cada punto.
