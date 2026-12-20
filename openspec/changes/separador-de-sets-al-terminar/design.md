# Design

## Context

- En el horizontal, `layOut` (`web/src/domain/scoreboard-svg.ts`) devuelve una sola fila: celdas de A (equipo, sets ganados, puntuación) y, en espejo, las de B. Al terminar el partido `hidesScore` oculta la puntuación y los sets ganados se muestran siempre (F3), así que A y B quedan separados solo por `gap`.
- En `buildBoard`, cuando la franja de resultados es más ancha que la fila (`width > rowsWidth`), `draw` suma esa diferencia justo antes de la primera celda de B: el hueco entre los sets ganados crece y queda vacío.
- La franja ya dibuja «-» entre cada pareja con `drawPairs` (`label('-', …, LOSER_OPACITY)`) y reserva `DASH_WIDTH` para él.

Motivación y alcance: ver `proposal.md`. Requisitos: ver `specs/scoreboard-designer/spec.md`.

## Goals / Non-Goals

**Goals:**
- Que el resultado final horizontal se lea «3 - 1», con el «-» centrado en el hueco, sea cual sea su ancho.
- Que el guion no mueva nada que ya estaba.

**Non-Goals:**
- Cambiar el apilado, la franja de resultados o los datos guardados.
- Hacer configurable el separador: es parte del marcador de partido terminado, como el letrero.

## Decisions

### D1. Se dibuja en `draw`, no como una celda más

El «-» no es una celda de la fila: se dibuja en `draw` al final de la fila, centrado entre el borde derecho de la celda de sets ganados de A y el izquierdo de la de B, ya con el sobrante sumado. Como celda tendría un `team` y el sobrante se repartiría mal (quedaría descentrado). Se dibuja con `label('-', …, 'middle')` y `LOSER_OPACITY`, igual que en `drawPairs`, al tamaño de los sets ganados (`sizes.score * SETS_SIZE`).

*Alternativa descartada*: una celda separadora entre A y B. Obliga a tocar la lógica de cambio de equipo y deja el guion fuera de centro cuando hay sobrante.

### D2. Su sitio se reserva en el ancho de la fila, solo al terminar

El hueco mínimo entre los sets ganados al terminar es `DASH_WIDTH * tamaño` más un margen a cada lado, y se suma al ancho de la fila (`rowsWidth`) solo cuando `matchEnd !== null` en horizontal. `scoreboardSlots` y `drawScoreboard` ya miden el marcador de partido terminado aparte del normal (`largest`), por lo que la imagen reserva el sitio y mide igual en todos los momentos. Mientras se juega no cambia nada, porque entonces el hueco lo ocupa la puntuación.

### D3. Con el sobrante, centrado

Si la franja es más ancha que la fila, el guion va en el centro del hueco total (mínimo + sobrante), no junto a uno de los equipos.

### D4. Solo con los dos sets ganados a la vista

Al terminar, los sets ganados se ven siempre, por lo que el guion siempre tiene dos cifras a las que separar. Si una prueba descubre un caso sin ellas (p. ej. fila de un solo equipo), no se dibuja.

## Risks / Trade-offs

- [El marcador ocupa un poco más al terminar si el hueco es menor que el guion] → Es la misma imagen ya reservada (D2); crece hacia el interior del vídeo como en «El marcador crece».
- [Dos cambios sobre el mismo dibujo, `marcador-de-partido-terminado` sin archivar] → Los requisitos son independientes (ADDED, no MODIFIED) y el código parte de lo ya fusionado; si se archiva antes o después, no hay conflicto.

## Migration Plan

Sin migración: no cambian los datos guardados. Los vídeos ya generados no se modifican. Revertir es deshacer el PR.
