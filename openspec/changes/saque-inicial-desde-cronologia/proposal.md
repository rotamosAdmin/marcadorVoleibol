# Proposal

## Why

En el estudio, al empezar el primer set, el saque, el marcador y los tiempos muertos con los que empieza se copian también en el estado inicial del proyecto. Si después se corrige ese inicio de set en «Cronología» (por ejemplo, quién sacó primero), solo cambia el evento: el estado inicial conserva el valor erróneo, y el marcador sigue mostrándolo en todo lo que lee del estado inicial. Una corrección hecha en «Cronología» tiene que verse en el marcador, como cualquier otra.

Lo observado en el código:

- La vista previa y el vídeo dibujan el estado inicial mientras no ha empezado ningún set. Con el marcador visible desde el principio del vídeo, que es lo predeterminado, el saque erróneo se ve desde el principio hasta el inicio del set.
- El set que se propone en «Marcador», y el que se inserta en «Cronología», toman el saque del estado inicial.
- Si se deshace el inicio del primer set, el estado inicial que se despliega en «Marcador» vuelve con el saque erróneo.
- Desde el inicio del set en adelante, el marcador ya se recalcula con los eventos y sí muestra el saque corregido.

## What Changes

- Al corregir en «Cronología» el inicio del primer set del proyecto, el saque, el marcador inicial y los tiempos muertos ya pedidos que se guarden pasan también al estado inicial, igual que al empezarlo desde «Marcador».
- Lo mismo ocurre con cualquier cambio en los eventos que altere ese inicio de set: insertarlo, eliminarlo o reordenarlo en «Cronología», y deshacer o rehacer esos cambios.
- Al abrir un proyecto guardado con el estado inicial desalineado por este fallo, se alinea con el inicio del primer set.
- El número de set y los sets anteriores del estado inicial no cambian: siguen corrigiéndose donde ya se hacía.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `scoring-and-events`: nuevo requisito para que la coherencia entre el inicio del primer set y el estado inicial se mantenga también cuando ese inicio se corrige después, y no solo al empezarlo.
- `event-timeline`: corregir en «Cronología» el inicio del primer set se refleja en el marcador desde el principio del vídeo y en lo que se propone después.

## Impact

- `web/src/domain/`: una función pura que alinea el estado inicial con el inicio del primer set.
- `web/src/services/project-store.ts`: aplicarla en cada cambio de eventos (`updateEvents`, deshacer, rehacer) y al abrir un proyecto.
- `web/src/app/scoreboard-view.ts`: el inicio del primer set desde «Marcador» puede usar la misma alineación en lugar de la suya.
- Documentación: `docs/documento-funcional.md` («Inicio de set» y «Cronología»). No cambia ninguna pantalla, así que no hay capturas que repetir.
- Sin cambios en el formato del proyecto, en la importación y exportación ni en el renderer.
