# Tasks

Un solo grupo, una incidencia y un PR. El PR actualiza en el mismo cambio `docs/documento-funcional.md` y, si les afecta, `docs/guia-de-uso.md` y `docs/problemas-frecuentes.md`. No cambia ninguna pantalla, así que no hay capturas que repetir. El `.exe` no se regenera hasta que se pida.

## 1. Estado inicial alineado con el inicio del primer set

- [ ] 1.1 Añadir en `web/src/domain/` la función pura `alignInitialState` (D1, D2); pruebas: copia saque, marcador y tiempos muertos del primer `set_start` del set del estado inicial; devuelve el mismo objeto si ya coincide; no cambia nada sin `set_start`, si el primero es de otro set o si su contenido no es válido; nunca toca `setNumber` ni `previousSets`
- [ ] 1.2 Aplicarla en `ProjectStore.update`, `add` y `open` (D3), sin guardar al abrir; pruebas en `project-store.test.ts`: cambiar en los eventos el saque del inicio del set 1 deja el estado inicial con el nuevo, deshacer lo devuelve y rehacer lo repite, abrir un proyecto desalineado lo muestra alineado sin cambiar `updatedAt`, y cambiar el inicio del set 2 no toca el estado inicial
- [ ] 1.3 Quitar de `startSet` en `web/src/app/scoreboard-view.ts` la copia al estado inicial que ya hace el almacén, conservando el aviso y la confirmación de marcador distinto; verificar que siguen pasando las pruebas de `set-start-text.test.ts` y que empezar el set 1 desde 0-0 con 13-10 indicado deja 0-0 en el estado inicial
- [ ] 1.4 Prueba de dominio del escenario de la incidencia: con el marcador visible desde el principio del vídeo, tras alinear, `scoreboardChanges` da el saque corregido desde 0 ms y el set propuesto en «Marcador» y al insertar en «Cronología» lo toma también
- [ ] 1.5 Comprobar en la aplicación: anotar unos puntos del set 1 con saque de A, cambiar en «Cronología» el inicio a saque de B y ver en la vista previa el saque en B antes del inicio del set; deshacer y ver que vuelve a A
- [ ] 1.6 Documentación: en `docs/documento-funcional.md`, «Inicio de set» indica que el saque, el marcador y los tiempos muertos del estado inicial siguen al inicio del primer set también cuando se corrige en «Cronología», y deja de decir que para cambiarlos hay que deshacer ese inicio; revisar `docs/guia-de-uso.md` y `docs/problemas-frecuentes.md`
- [ ] 1.7 `npm test`, `npm run lint` y `npm run build` en `web/`

## Workflow follow-up

- Archivar el cambio cuando la incidencia esté fusionada.
