# Design

## Context

- Un partido en directo es una lista de eventos (`LiveMatch.events`); el marcador sale siempre de `replay` (`match-state.ts`). El proyecto del estudio usa los mismos eventos y las mismas reglas.
- `cloud-match.ts` valida los eventos para la API, el cliente y el ZIP. Un **campo** desconocido se descarta en silencio; un **tipo de evento** desconocido hace rechazar el partido entero.
- `packageVersion` escribe cada proyecto con la versión más baja que tiene lo que usa. El estudio y el renderer deben conocer la misma.
- `toCloudMatch` elige campo a campo lo que sube. Quien sigue el partido lee solo el resumen (`LiveSummary`); el registro entero se lee para las estadísticas y para importar.
- En anotar, nada va dentro del área de punto, para que tocarlo no sume.

## Goals / Non-Goals

**Goals:**
- Durante el juego, ningún toque de más: la rotación y el líbero se calculan.
- Una sola fuente de verdad: deshacer, corregir y eliminar eventos recalculan la rotación sin código propio.
- El modelo sirve para los dos equipos, aunque la pantalla lleve solo uno.

**Non-Goals:**
- Árbitro automático: no se vigilan faltas de rotación ni límites de cambios.
- Cambiar el resumen público, el marcador del vídeo o la línea de tiempo del renderer.

## Decisions

### D1. Dos eventos nuevos y una marca en el punto

| Qué | Cómo se guarda |
|---|---|
| Dorsales puestos o corregidos | Evento `lineup`: `team` y `payload` `{ positions, libero, liberoFor }` |
| Cambio | Evento `substitution`: `team` y `payload` `{ out, in }` |
| Fallo de saque | `payload.serviceError: true` en el `point` del rival; si no, falta |

- `positions` son seis dorsales, de la posición 1 a la 6, siempre los de quienes juegan y nunca el del líbero. `libero` es un dorsal o `null`; `liberoFor`, de cero a dos dorsales de `positions`.
- `lineup` es absoluto, como la corrección de marcador: sirve para empezar el set, para activarla a mitad, para «Rotar», «Atrás» y «Editar dorsales».
- El fallo es una marca del punto y no otro evento: es un solo toque, se deshace de una vez y nunca queda un fallo sin su punto. Solo cuenta si quien anota no sacaba; si una edición lo cambia, el punto vale y la marca se ignora.

Alternativa descartada: guardar los dorsales dentro de `set_start`. No permite añadirlos después ni corregirlos.

### D2. La rotación es parte del estado del set

`SetState` gana `lineups`, opcional y por equipo; `set_start` lo vacía. Un módulo puro, `court-rotation.ts`, tiene la rotación, el cambio, quién está en el campo y la validación.

- `addPoint` rota la alineación de quien anota si no sacaba. `serve_change` y `score_correction` no rotan.
- Un cambio sustituye el dorsal en `positions` y en `liberoFor`.
- Un `lineup` no válido, o un `substitution` sin alineación, de alguien que no está o con alguien que ya está, se señala como incoherencia y no tiene efecto.

### D3. El líbero se calcula, no se registra

Quien ocupa cada posición sale de `positions`, `libero`, `liberoFor` y el saque: el líbero está en la 1, la 5 o la 6 si su titular está en `liberoFor`, salvo en la 1 cuando saca su equipo. Al exigir que las dos personas sean opuestas (tres posiciones de distancia), nunca harían falta dos líberos a la vez, y los cambios conservan esa condición.

Se sigue la regla general de que el líbero no saca. Las excepciones de alguna categoría quedan fuera: «Editar dorsales» permite quitarlo o cambiarlo.

### D4. Qué se guarda en cada sitio

- En el partido, solo en el dispositivo: `rotation: { team }`, o ausente si no se lleva. No sube a la nube ni cambia la revisión.
- En el dispositivo, como el tema: cómo se muestra (con botón o siempre visible), si se ve «Fallo de saque» y lo último elegido en el formulario.
- Al tomar el control, el equipo se deduce del último `lineup`; sin ninguno, sin rotación.
- Los partidos guardados antes no llevan `rotation`: quedan sin ella.

### D5. Pantalla de anotar

- **Botón «Rotación»**: abajo a la derecha de la tarjeta, a la altura de las marcas de tiempo muerto, hermano del área de punto y con 44 px de alto. Los puntos no cambian de tamaño.
- **Ventana**: `<dialog>` modal con el color del equipo, sobre su tarjeta. Al ser modal, tocar fuera solo la cierra: no puede sumar un punto. Dorsales de 60 px, y debajo «Rotar», «Atrás» y «Editar dorsales». Tocar un dorsal enseña en la misma ventana quién puede entrar.
- **Siempre visible**: el campo va a la derecha de los puntos en vertical y debajo en horizontal; es un solo botón que abre la ventana, porque en móviles pequeños los dorsales quedan en 40 px.
- **Fallo de saque**: comparte fila con «Tiempo muerto». Con la cuenta atrás en marcha, el tiempo muerto muestra solo el tiempo, sin el nombre del equipo, para que quepan los dos: el juego puede reanudarse con un fallo antes de llegar a 00:00.
- **Dorsales del set**: la ventana sale al cerrar el descanso (o al acabar su cuenta atrás) y, en el set 1, al abrir el partido. Cerrarla no bloquea nada: «Rotación» la vuelve a abrir mientras no haya dorsales.

Las maquetas del 2026-12-28 se comprobaron a 390 × 844 y 360 × 640, en vertical y en horizontal. La variante que abría los dorsales dentro de la tarjeta se descartó porque en el móvil pequeño se pisaban.

### D6. Empezar el set con los dorsales

«Empezar set» registra `set_start` y `lineup` con la misma hora. «Deshacer» ya quita juntos un inicio de set y su primer punto si comparten hora; la regla se amplía a `lineup`. Se usa el saque que toca por turno; si no es el correcto, se corrige con el indicador, que no hace rotar.

### D7. Estadísticas

`match-stats.ts` calcula, con el estado **anterior** a cada punto, una fila por dorsal titular en la posición 1:

- Rotación: puntos ganados y perdidos, sacando o recibiendo.
- Al saque: puntos ganados y perdidos, mejor racha de ganados seguidos y fallos.

La fila se identifica por el dorsal de la posición 1 y no por un número de rotación, porque es lo que se entiende sin explicación y no exige saber quién coloca. Una racha se corta al perder un punto, al cambiar de set o si cambia quien saca. La tabla del partido suma los sets. Los fallos por equipo se cuentan también sin alineación.

Se muestra en la pantalla compartida por la web y el estudio. El estudio le pasa los nombres de `players`; la web, ninguno. La imagen y el PDF no cambian.

### D8. Versión 8 del formato

`packageVersion` da 8 si hay algún `lineup`, `substitution` o `serviceError`. La migración de 7 a 8 no cambia nada. El renderer solo sube su versión conocida: lee la línea de tiempo, y estos eventos no crean estados distintos.

En la sincronización con la hora real reciben tiempo como los demás, así que no necesitan una regla propia en la cronología. Al intercambiar equipos (`apply-scoreboard.ts`) cambia su `team`.

## Risks / Trade-offs

- [Un programa de Windows sin actualizar no puede importar un partido con dorsales, y perdería en silencio los fallos de saque] → Publicar la versión de Windows antes de activar la rotación en la web, y explicarlo en «Problemas frecuentes».
- [Una web abierta con la versión anterior no puede leer el registro] → Seguir el partido no se ve afectado; para lo demás ya existe el aviso de versión nueva.
- [Si se olvida un cambio, las estadísticas atribuyen puntos a quien no estaba] → El campo se consulta con un toque y se corrige; queda dicho en la guía.
- [Pedir seis dorsales puede molestar a quien solo quiere el marcador] → «Sin rotación» a un toque, y se recuerda para el siguiente partido.
- [Los dorsales son visibles para quien tenga el código] → Sin nombres, que solo están en el ordenador.
- [El registro crece] → Un `lineup` ocupa unos 250 bytes; el límite es de 96 KB y un partido de cinco sets ronda los 45 KB. Se mide en la tarea 1.4.

## Migration Plan

1. Grupo 1: la web, la API y el estudio entienden los datos nuevos, pero nada los crea aún.
2. Publicar una versión del programa de Windows que ya los importe.
3. Grupos 2 y 3: anotar los crea. Las estadísticas (grupo 4) y la cronología (grupo 5) pueden ir antes o después.

Volver atrás después del paso 3 dejaría sin poder leerse los partidos en curso con dorsales: hay que corregir hacia delante, u ocultar la opción sin quitar la lectura.
