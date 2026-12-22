# Proposal

## Why

Con el diseño horizontal, el marcador de partido terminado oculta la puntuación y deja los sets ganados de cada equipo a un lado y a otro, con un hueco vacío entre ellos (que además se ensancha cuando los resultados de la franja inferior ocupan más que la fila). El resultado final se lee mal —«3 … 1»— y el hueco queda como un fallo de diseño. Los resultados de cada set ya se separan con «-» («25-18»); los sets totales deben hacer lo mismo.

## What Changes

- **Separador «-» entre los sets ganados**: con el diseño horizontal, desde que termina el partido y hasta que el marcador desaparece, entre los sets ganados del equipo A y los del equipo B el marcador MUST mostrar un «-», centrado en el hueco, de modo que se lea «3 - 1».
- **El hueco deja de estar vacío, sin mover nada**: el guion ocupa el sitio que ya había; los equipos, los escudos, los sets ganados y la franja de resultados conservan su tamaño y su posición.
- **Mientras se juega, igual que hasta ahora**: sin separador, con la puntuación en su sitio.

Fuera de esta propuesta:
- El diseño apilado: ahí los sets ganados van uno bajo otro, sin hueco entre ellos.
- Los resultados de cada set de la franja inferior, que ya llevan su «-».
- «Anotar», «Seguir» y las estadísticas, que no dibujan este marcador.
- El formato del proyecto y el del paquete para el `renderer`: no cambian.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `scoreboard-designer`: se añade el requisito «Separador de los sets ganados al terminar». No toca los requisitos que modifica el cambio `marcador-de-partido-terminado` (aún sin archivar), para que no choquen al archivar.

## Impact

- `web/src/domain/scoreboard-svg.ts`: dibujo de la fila horizontal del marcador de partido terminado (`layOut` y `draw` de `buildBoard`) y el ancho mínimo de la fila. Lo usan la vista previa, el reproductor, el panel de diseño y el vídeo, por lo que el `renderer` no necesita cambios.
- Pruebas del marcador en `web/src/domain/scoreboard-svg.test.ts`.
- Documentación: `docs/documento-funcional.md` y la captura del marcador de partido terminado de `docs/capturas/` (`exe-65-marcador-partido-terminado.png` si lo muestra en horizontal); `docs/guia-de-uso.md` y `docs/problemas-frecuentes.md` si les afecta.
- Cambia el aspecto de los vídeos que se generen a partir de ahora; los ya generados no se tocan.
- Depende, en el código, de que `marcador-de-partido-terminado` esté fusionado (ya lo está): parte del marcador sin puntuación al terminar.
