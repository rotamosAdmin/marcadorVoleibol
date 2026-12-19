# Design

## Context

- `drawScoreboard` (`web/src/domain/scoreboard-svg.ts`) dibuja el marcador de la vista previa, el reproductor y el vídeo; el `renderer` recibe las imágenes ya hechas, así que no cambia.
- `ScoreboardState.matchEnd` vale `null` mientras se juega y el ganador (o `'draw'`) desde el evento que termina el partido. Hoy solo la opción `previousSets` hace que, con `matchEnd`, el último set se añada a los resultados y se oculte la puntuación (`hidesScore`).
- El saque (`serveItem`) y las marcas (`showMarks`) se dibujan según `visible.serve` y `visible.timeouts`, sin mirar `matchEnd`. El saque reserva su sitio aunque el equipo no saque.
- Todas las imágenes de un proyecto miden igual (`ScoreboardSlots`, E6): se calcula el marcador más grande que llegará a verse (con el final y con los resultados que acumulará) y todas ocupan ese tamaño, de modo que el marcador no se mueve entre un momento y otro.

Motivación y alcance: ver `proposal.md`. Requisitos: ver `specs/scoreboard-designer/spec.md`.

## Goals / Non-Goals

**Goals:**
- Un solo sitio decide qué ve el marcador de partido terminado, y vista previa, reproductor y vídeo lo comparten.
- Que el marcador no cambie de tamaño ni se desplace al llegar al final por quitar el saque o las marcas.

**Non-Goals:**
- Tocar las opciones del diseño (`visible.serve`, `visible.timeouts`, `visible.previousSets`): su valor se conserva y solo se ignora al terminar el partido.
- Cambiar el formato del proyecto, del paquete o del `renderer`.

## Decisions

### D1. Los resultados de los sets, forzados por el estado y no por el diseño

Al terminar el partido, `drawScoreboard` trata `previousSets` como activada: añade el último set a los resultados anteriores y oculta la puntuación. Se hace en `drawScoreboard` y en `hidesScore`, con la misma condición (`matchEnd !== null`), no en el diseño, para que no cambien proyectos ni paquetes ya guardados.

*Alternativa descartada*: activar `previousSets` en el diseño al abrir un proyecto. Cambiaría el vídeo mientras se juega y rompe «proyectos anteriores se ven igual».

### D2. El saque y las marcas se quitan, pero su sitio no

Con `matchEnd !== null`, `serveItem` no dibuja el punto y `showMarks` es falso. El marcador conserva la anchura y la altura que tenía justo antes de terminar el partido, como ya hace con la puntuación oculta (U3): se reutiliza el marcador «como estaba» (`unfinished`) para medir. Así los equipos, los escudos y los sets no se mueven al llegar el último punto.

*Alternativa descartada*: encoger el marcador sin saque ni marcas. El marcador saltaría de tamaño en el último punto y desharía el principio de que nada se mueva.

### D3. El sitio que reserva el marcador cuenta los resultados forzados

`scoreboardSlots` calcula hoy `results` como los resultados de sets anteriores y `matchEnd` como «el partido llega a terminar». Con D1, aunque la opción esté desactivada, el marcador de partido terminado muestra todos los sets, así que su mayor tamaño incluye esos resultados siempre. `drawScoreboard` mide el mayor con y sin final (`largest`) usando los resultados forzados en el segundo, aunque `previousSets` esté desactivada.

### D4. Un partido que empieza en un set avanzado

Los sets indicados en «Sets» como «Solo cuántos ganó cada equipo» no tienen puntos y no aparecen: al terminar se ven solo los de los sets que hay en el proyecto (ya recogido en «Último set como los demás»). No se inventan resultados.

### D5. Fuera de alcance: panel de anotación y «Seguir»

«Anotar» y «Seguir» ya sustituyen las zonas de los equipos por la ventana de fin de partido; el panel de anotación del estudio es una herramienta para quien edita y debe seguir pudiendo pedir un tiempo muerto o corregir el saque al deshacer. No se cambian.

## Risks / Trade-offs

- [El marcador queda con un hueco donde iban el saque y las marcas] → Es la decisión D2: se prefiere que nada se mueva a un marcador más compacto. Si se ve mal en las capturas, se reconsidera sin tocar los requisitos, porque no fijan el tamaño.
- [Con la opción desactivada, el marcador de partido terminado crece al aparecer los resultados] → Ya ocurre con la opción activada; la imagen reserva el sitio (D3) y el marcador crece hacia el interior del vídeo («Crecimiento del marcador»).
- [Un vídeo de muchos sets en horizontal con la letra de la franja muy pequeña] → La franja reduce su letra para que quepan cinco parejas, como ya exige «Último set como los demás».

## Migration Plan

Sin migración: no cambian los datos guardados. Los vídeos ya generados no se modifican; los nuevos se hacen con el marcador nuevo. Revertir es deshacer el PR.
