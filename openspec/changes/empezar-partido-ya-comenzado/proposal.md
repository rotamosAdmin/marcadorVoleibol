# Proposal

## Why

Un partido en directo solo se puede empezar a anotar en el set 1 a 0-0. Quien llega con el partido empezado no puede anotarlo sin inventarse los puntos que se ha perdido, así que ese partido se queda sin seguir ni guardar.

## What Changes

- **«El partido ya ha empezado»** en el formulario de partido nuevo, apagado de entrada. Al encenderlo se indica el set, los puntos, quién saca, los tiempos muertos ya pedidos y, desde el set 2, los sets anteriores.
- **Sets anteriores** con sus resultados o, si no se saben, solo cuántos ganó cada equipo, como ya permite el programa de Windows.
- **Corregirlo después** en los ajustes del partido: todo mientras no se haya anotado nada; con puntos anotados, solo los sets anteriores, por ejemplo cuando alguien dice cómo quedó el primero.
- **Seguir, resultado y estadísticas** cuentan lo indicado y marcan lo que no se anotó como «Sin datos», sin inventar puntos ni duraciones.
- **Importar en Windows** el partido por código conserva el punto de partida.
- Quien empieza un partido desde el principio no nota ningún cambio, salvo la opción nueva.

Fuera de esta propuesta: anotar los puntos que se perdieron, corregir el tanteo de un set ya empezado a anotar y juntar lo anotado por dos personas en partidos distintos.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `live-scoring`: empezar un partido ya comenzado, corregir el punto de partida y cómo se ve en el resultado y en las estadísticas.
- `live-sharing`: la nube guarda el punto de partida, y quien sigue el partido lo ve bien contado.
- `project-import-export`: el punto de partida al importar por código.

## Impact

- `web/src/domain/`: `live-match.ts`, `live-cloud.ts`, `live-summary.ts`, `live-import.ts` y `match-stats.ts`.
- `web/src/format/cloud-match.ts` y `web/src/server/live-api.ts`.
- `web/src/app/`: formulario, ajustes, seguir, fin de partido y estadísticas, con su imagen y su PDF.
- El formato de los proyectos **no cambia**: ya tiene estado inicial. Pero un programa de Windows anterior no entiende estos partidos al importarlos **por código**: hay que publicar uno nuevo antes que la opción en la web.
- La propuesta `integrar-con-rotamos` tiene en cuenta estos partidos.
- `docs/`: documento funcional, guía de uso, problemas frecuentes, despliegue y capturas.
