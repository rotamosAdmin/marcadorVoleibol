# Proposal

## Why

Un vídeo puede no empezar al principio del partido, por ejemplo en el quinto set. Antes de empezar ese set se pueden indicar los resultados de los anteriores, pero en cuanto se empieza a anotar desaparecen de la pantalla: si hay un error, o si aún no se sabían, la única salida es deshacer todo lo anotado hasta el inicio del set.

## What Changes

- **«Corregir los sets anteriores»** en «Marcador»: un apartado plegado, junto a «Corregir el marcador», disponible desde que empieza el primer set del vídeo, también entre sets y con el partido terminado. Solo aparece si el vídeo empieza en el set 2 o posterior.
- Contiene lo mismo que antes de empezar: los puntos de cada set anterior, o solo cuántos ganó cada equipo, y se puede pasar de una forma a la otra.
- Al pulsar **Corregir**, cambian los sets ganados y los resultados en la consola, en la vista previa y en el marcador de todo el vídeo. Lo anotado no se toca.
- No se guarda si un resultado no es válido, o si con él el partido habría terminado antes de sets que ya están anotados; se explica el motivo.

Fuera de alcance: cambiar el set en que empieza el vídeo una vez empezado, y los sets anotados en el propio vídeo, que ya se corrigen en «Cronología».

## Capabilities

### New Capabilities

_(ninguna)_

### Modified Capabilities

- `scoring-and-events`: los resultados de los sets anteriores al vídeo se pueden corregir con la anotación empezada.

## Impact

- `web/src/app/`: `scoreboard-view.ts` (apartado nuevo) e `initial-state-form.ts` (campos de los sets anteriores, compartidos).
- `web/src/domain/`: comprobación de que la corrección cabe con lo anotado.
- `docs/documento-funcional.md`, `docs/guia-de-uso.md` y `docs/problemas-frecuentes.md`, con una captura nueva.
- Sin cambios en el formato del proyecto, en el renderer ni en anotar en directo, que siempre empieza en el set 1.
