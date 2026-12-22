# Design

## Context

- `matchStats` (`web/src/domain/match-stats.ts`) recibe un `ScoredMatch` del directo, lo pasa por `liveLog` y `replay`, y mide con `recordedAt`. Devuelve `MatchStats` (`startedAt`, `durationMs`, `sets[]` con `score`, `winner`, `durationMs`, `columns`). Las columnas ya tienen el tipo `correction`, que se dibuja como un tanteo de partida.
- `matchStatsScreen` (`web/src/components/match-stats-screen.ts`) dibuja la pantalla a partir de `MatchStats`, los equipos (`LiveTeam`: nombre y color) y los sets ganados. `openShareMenu` (`web/src/app/share-menu.ts`) genera imagen y PDF a partir de un `MatchShare` y ofrece «Compartir historial» (apagado sin código). `shareOrDownload` descarga cuando no se pueden compartir archivos; en el `.exe` esa descarga se cancela (ver D9).
- Un `Project` guarda `initialState` (`setNumber`, `previousSets` como `results` o solo `won`, tanteo, saque y tiempos muertos de partida), `events` con `videoTimeMs` (puede ser `null` en un importado sin situar) y `recordedAt`, `match.date`/`match.time` y, si viene de la nube, `liveSource`. `currentState` y `replay` reconstruyen el marcador del proyecto; `state.finished` dice si el partido ha terminado.
- Los proyectos se guardan en `ProjectRepository` (IndexedDB), que ya lista todos para «Abrir proyecto existente».

Motivación y alcance: ver `proposal.md`. Requisitos: ver `specs/project-statistics/spec.md`.

## Goals / Non-Goals

**Goals:**
- Reutilizar el cálculo, la pantalla, la imagen y el PDF del directo, sin una segunda versión de las estadísticas.
- Combinar varios proyectos en unas estadísticas del partido sin tocar ninguno.

**Non-Goals:**
- Guardar en el proyecto qué proyectos se eligieron para cada set: se proponen de nuevo cada vez.
- Cambiar el formato del proyecto, el del paquete o el `renderer`.

## Decisions

### D1. El cálculo trabaja sobre pasos de `replay` con un reloj inyectado

`matchStats` se parte en dos: `collectSets(steps, clocks)` hace lo que hoy hace `collect` sobre cualquier secuencia de `MatchStep` y devuelve los sets, si cada uno está cerrado o ganado y la duración del primer punto al final; cada `clock(event)` devuelve el instante del evento en milisegundos o `null`, y cada duración se mide con el primer reloj que da tiempo a sus dos extremos. El directo pasa `Date.parse(event.recordedAt)`; el proyecto pasa `videoTimeMs` (D3). `matchStats(match)` sigue existiendo para el directo con la misma salida, y se añade `projectSetStats(project)` que devuelve los sets del proyecto. Las pruebas actuales de `match-stats` no cambian.

*Alternativa descartada*: convertir el proyecto en un `ScoredMatch` falso. Perdería el estado inicial a mitad de partido y obligaría a inventar horas reales.

### D2. Combinar es componer una lista de `SetStats`

`combineStats(main, picks)` arma `MatchStats` así: por cada set anterior a `initialState.setNumber`, el `SetStats` de ese número sacado del proyecto elegido o, si no hay, un set sin datos (D4); detrás, los sets del proyecto principal. El resultado en sets se cuenta con los ganadores de cada `SetStats`; un set sin datos con `previousSets.kind === 'won'` no tiene ganador, así que el resultado sale de `initialState.previousSets.won` más los sets del proyecto. `startedAt` no se usa en el estudio (D5).

### D3. Duración de un set: vídeo, o la hora real si viene de la nube

Para cada set, si su primer punto y su cierre (o lo que lo gana, como hoy en `endOf`) tienen `videoTimeMs`, la duración es la diferencia en el vídeo. Si alguno no lo tiene y el proyecto tiene `liveSource`, se usa `recordedAt`, como en el directo. Si no, `durationMs: null`. Un proyecto anotado en el estudio tiene `recordedAt` de cuando se hizo clic, que no sirve para medir.

### D4. Un set sin datos es un `SetStats` sin columnas

Se añade `missing: true` a `SetStats` (sin columnas, `durationMs: null`, `score` del estado inicial o `null` si solo se sabe cuántos se ganaron). `matchStatsScreen`, la imagen y el PDF dibujan una tarjeta con el número y el tanteo, sin la fila de cronología ni la duración. La duración total es `null` si algún set tiene `durationMs: null` (en el directo esto no cambia: ahí todos los sets tienen hora).

### D5. Cabecera: «Partido» del proyecto principal

La fecha y la hora salen de `match.date` y `match.time` del proyecto desde el que se pulsa, ya formateadas como en el directo; vacías, no se muestran. La pantalla recibe la cabecera ya resuelta (`date`, `time`, `durationMs`) en lugar de calcularla desde `startedAt`, y el directo la resuelve con `formatStartDate`/`formatStartTime` como hasta ahora.

### D6. Duración total

Un solo proyecto con todo el partido: del primer punto al cierre del último, con el reloj de D3 (en el vídeo incluye los descansos grabados). Con proyectos combinados: suma de las duraciones de los sets, porque cada uno mide en su vídeo y no hay un reloj común.

### D7. Candidatos para un set anterior

Para el set `k`, son candidatos los demás proyectos guardados en los que, tras `replay`, el set `k` existe y está cerrado o ganado. Se propone uno solo si es el único con los mismos nombres de equipo en A y B y el mismo tanteo que `previousSets.results[k-1]`; con `kind: 'won'` se propone el único con los mismos equipos. En cualquier otro caso, «Sin datos». La lista va del más reciente al más antiguo, con nombre del proyecto y tanteo del set. Leer todos los proyectos es aceptable: son pocos y ya se leen para la lista.

### D8. Dirección y flujo

`#/proyecto/<id>/estadisticas?set=2` para un set y `#/proyecto/<id>/estadisticas?partido&s1=<id>&s2=` para el partido entero (vacío = sin datos). Así «Volver» del navegador y la recarga funcionan, y la pantalla recalcula con los proyectos tal como estén. La elección (D7) y el aviso de sets sin datos son un diálogo sobre «Marcador» (`choice-dialog`/`confirm-dialog`); al confirmar se navega a la dirección. Un identificador de proyecto que ya no existe se trata como «Sin datos».

### D9. Compartir sin historial

`openShareMenu` recibe `history: false` para no crear ese botón (en lugar de dejarlo apagado). En el `.exe` no se puede descargar (pywebview cancela las descargas), así que `openShareMenu` recibe también `save`, que guarda con el puente: `save_zip` pasa a ser `save_file` y la ventana «Guardar como» de Windows toma el tipo de la extensión (ZIP, PDF o PNG). En el navegador se comparte o se descarga como hasta ahora. Los equipos del proyecto se pasan como `LiveTeam` con su nombre y `colors.primary`. El tema de la imagen es el de la aplicación, que ya lee `currentImageTheme`.

## Risks / Trade-offs

- [Proyectos con los equipos cambiados de lado no se proponen] → Se pueden elegir a mano; la cronología sale con los colores del proyecto elegido por posición. Se documenta en `docs/problemas-frecuentes.md`.
- [El vídeo de un set no grabó el final] → El set sale con la duración hasta el último evento con tiempo; es lo mismo que ya hace `endOf` con lo anotado.
- [La imagen y el PDF crecen con sets sin cronología] → Son tarjetas más bajas que las normales; no rompen la paginación del PDF.

## Migration Plan

Sin migración: no cambia ningún formato guardado. Revertir es deshacer el PR.

## Open Questions

Ninguna.
