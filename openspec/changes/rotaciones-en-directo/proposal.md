# Proposal

## Why

Quien anota en directo no puede registrar la rotación de su equipo ni los fallos de saque, así que las estadísticas de después no dicen en qué rotación se gana o se pierde, ni qué pasa con cada persona al saque. Otras aplicaciones lo ofrecen a cambio de muchos botones; aquí anota la misma persona que lleva los puntos, y casi todo se puede deducir de ellos.

## What Changes

- **Rotación de un equipo**, opcional: seis dorsales al empezar cada set, ya puestos desde el segundo. Avanza sola con los puntos.
- **Botón «Rotación»** en la tarjeta del equipo: abre una ventana con el campo y se cierra con «×» o tocando fuera. En los ajustes se elige **No**, **Con botón** (por defecto) o **Siempre visible**.
- **Líbero automático**: se indica por quiénes entra, y entra y sale solo.
- **Cambios** tocando un dorsal, y **Rotar** o **Atrás** si la rotación no cuadra.
- **Fallo de saque**: un botón por equipo que, con un toque, da el punto al rival y registra el fallo. Funciona también sin rotación.
- **Estadísticas**, en la web y en el programa de Windows: fallos de saque por equipo y, por cada dorsal, los puntos ganados y perdidos en su rotación y al saque.
- **Volcado a Windows**: todo llega al importar el partido por código. Allí los dorsales se muestran con el nombre que tengan en «Equipos».
- La nube pasa a guardar dorsales, sin nombres. La pantalla para seguir el partido no cambia.
- Los proyectos con estos datos usan la versión **8** del formato: hace falta actualizar el programa de Windows para importarlos.

Fuera de esta propuesta: la rotación del rival (segunda fase), mostrarla al seguir el partido o en el vídeo, más de un líbero, contar o limitar los cambios, faltas de rotación, saques directos y otras acciones de juego, y anotar rotaciones desde el estudio.

## Capabilities

### New Capabilities

- `court-rotation`: dorsales en el campo, rotación, líbero, cambios, fallo de saque y sus estadísticas.

### Modified Capabilities

- `live-scoring`: elegir de qué equipo se lleva la rotación al crear el partido, empezar un set desde sus dorsales y más datos en «Estadísticas».
- `live-sharing`: la nube puede guardar dorsales, sin nombres.
- `project-import-export`: versión 8 del formato y volcado de los datos nuevos.
- `project-statistics`: las estadísticas del estudio incluyen los datos nuevos, con nombres.
- `event-timeline`: la cronología muestra la rotación, los cambios y los fallos de saque.

## Impact

- `web/src/domain/`: módulo nuevo de rotación; `project.ts`, `volleyball-rules.ts`, `match-state.ts`, `live-match.ts`, `match-stats.ts`, `project-stats.ts`, `apply-scoreboard.ts` y `package-format.ts`.
- `web/src/format/`: `cloud-match.ts` y `migrations.ts`. La API valida con el mismo código; sus direcciones no cambian.
- `web/src/app/` y `components/`: anotar, formulario inicial, ajustes, estadísticas y cronología.
- `renderer/`: solo la versión conocida del paquete. El vídeo no cambia.
- `docs/formato-proyecto.md`, `documento-funcional.md`, `guia-de-uso.md`, `problemas-frecuentes.md` y capturas.
