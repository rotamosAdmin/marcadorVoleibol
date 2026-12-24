# Proposal

## Why

Los partidos que se anotan en la web se guardan completos en el móvil, pero cuando caducan en la nube (30 días después de su último cambio) la web los borra también del móvil (`availableMatches`). Quien anota pierde así todo rastro de lo que ha anotado: no puede consultar un resultado del mes pasado ni descargar el partido para el estudio.

## What Changes

- **Los partidos caducados se quedan en el móvil**: al ver que la nube ya no tiene un partido, la web lo marca como caducado en lugar de borrarlo, y no vuelve a preguntar por él.
- **«Histórico» en la pantalla de anotar**: un plegado nuevo, debajo de «Partidos anteriores», con los partidos caducados del más reciente al más antiguo. Cada uno muestra su fecha, su nombre y su resultado, y permite abrir su final, descargarlo y eliminarlo. No se puede continuar ni compartir su enlace, porque ya no funciona.
- **Eliminar del histórico** borra solo del móvil, sin conexión y con una confirmación.
- **Documentación**: en `docs/problemas-frecuentes.md`, que el histórico se pierde al borrar los datos del navegador o al anotar en una ventana privada (incógnito), y que conviene usar una ventana normal.

Fuera del alcance: guardar el histórico fuera del móvil (un enlace personal o cuentas) y conservarlo en modo incógnito, que ningún navegador permite. Instalar la web como aplicación, que lo hace más estable, va en `instalar-como-app`.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `app-home`: «Partidos anteriores al anotar» deja de borrar los caducados; requisito nuevo «Histórico de partidos».
- `live-sharing`: «Comprobar los partidos guardados» (de `ordenar-api-en-directo`) pasa los caducados al histórico en lugar de quitarlos.

## Impact

- `web/src/domain/live-match.ts`: `CloudLink` con la fecha en que se vio caducado.
- `web/src/services/live-match-pruner.ts`: marcar en lugar de borrar; no comprobar los ya caducados.
- `web/src/services/live-match-remover.ts`: un caducado se elimina solo del móvil, sin red.
- `web/src/app/live-match-list.ts`: el plegado «Histórico»; la vista de anotar abre el final de un caducado sin conectarse.
- Depende de archivar `ordenar-api-en-directo`, que añade a `live-sharing` el requisito que aquí se modifica.
- Visible: el plegado nuevo. `docs/documento-funcional.md` (con captura), `docs/guia-de-uso.md` y `docs/problemas-frecuentes.md`.
