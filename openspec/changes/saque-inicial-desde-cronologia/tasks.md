# Tasks

Tres grupos, cada uno con su incidencia y su PR; el segundo, tras el primero, y el tercero, un fallo del primero hallado al probar el vídeo. Cada PR actualiza en el mismo cambio `docs/documento-funcional.md` y, si les afecta, `docs/guia-de-uso.md` y `docs/problemas-frecuentes.md`. El primer grupo no cambia ninguna pantalla; el segundo solo la propuesta de saque. El `.exe` no se regenera hasta que se pida.

## 1. Estado inicial alineado con el inicio del primer set

- [x] 1.1 Añadir en `web/src/domain/` la función pura `alignInitialState` (D1, D2); pruebas: copia saque, marcador y tiempos muertos del primer `set_start` del set del estado inicial; devuelve el mismo objeto si ya coincide; no cambia nada sin `set_start`, si el primero es de otro set o si su contenido no es válido; nunca toca `setNumber` ni `previousSets`
- [x] 1.2 Aplicarla en `ProjectStore.update`, `add` y `open` (D3), sin guardar al abrir; pruebas en `project-store.test.ts`: cambiar en los eventos el saque del inicio del set 1 deja el estado inicial con el nuevo, deshacer lo devuelve y rehacer lo repite, abrir un proyecto desalineado lo muestra alineado sin cambiar `updatedAt`, y cambiar el inicio del set 2 no toca el estado inicial
- [x] 1.3 Quitar de `startSet` en `web/src/app/scoreboard-view.ts` la copia al estado inicial que ya hace el almacén, conservando el aviso y la confirmación de marcador distinto; verificar que siguen pasando las pruebas de `set-start-text.test.ts` y que empezar el set 1 desde 0-0 con 13-10 indicado deja 0-0 en el estado inicial
- [x] 1.4 Prueba de dominio del escenario de la incidencia: con el marcador visible desde el principio del vídeo, tras alinear, `scoreboardChanges` da el saque corregido desde 0 ms, en la vista previa igual que para el vídeo
- [x] 1.5 Comprobar en la aplicación: anotar unos puntos del set 1 con saque de A, cambiar en «Cronología» el inicio a saque de B y ver en la vista previa el saque en B antes del inicio del set; deshacer y ver que vuelve a A
- [x] 1.6 Documentación: en `docs/documento-funcional.md`, «Inicio de set» indica que el saque, el marcador y los tiempos muertos del estado inicial siguen al inicio del primer set también cuando se corrige en «Cronología», y deja de decir que para cambiarlos hay que deshacer ese inicio; revisar `docs/guia-de-uso.md` y `docs/problemas-frecuentes.md`
- [x] 1.7 `npm test`, `npm run lint` y `npm run build` en `web/`

## 2. Saque propuesto alternado

- [x] 2.1 `proposeSet` admite los eventos y propone el saque contrario al del último `set_start`, o el del estado inicial si no hay ninguno (D4); pruebas en `volleyball-rules.test.ts`: segundo set tras un primero con saque de A, primer set del proyecto sin eventos, saque del set anterior corregido, y llamada sin eventos como la de `validateInitialState`
- [x] 2.2 Pasar los eventos desde «Marcador» y desde `draftsAt` en `timeline-view.ts`; pruebas: el set 2 propuesto en «Marcador» saca B tras un set 1 que empezó A, y el inicio de set insertado tras un set que empezó B propone A
- [x] 2.3 Comprobar que la consola en directo sigue alternando igual: pasan las pruebas de `live-match.test.ts` sin cambiarlas
- [x] 2.4 Comprobar en la aplicación: terminar el set 1 empezado con saque de A y ver propuesto en «Marcador» el set 2 con saque de B; elegir A y empezarlo con saque de A
- [x] 2.5 Documentación: en `docs/documento-funcional.md`, «Inicio de set» indica qué saque se propone en cada set; revisar `docs/guia-de-uso.md` y `docs/problemas-frecuentes.md`. Si la captura `exe-13-marcador-inicio-set.png` u otra muestra un set 2 o posterior propuesto, repetirla (cómo, en `docs/desarrollo.md`)
- [x] 2.6 `npm test`, `npm run lint` y `npm run build` en `web/`

## 3. Estado inicial alineado también al leer (vídeo)

- [x] 3.1 `ProjectStore.get` y `list` aplican `alignInitialState` al resultado (D5), sin guardar nada; pruebas en `project-store.test.ts`: un proyecto guardado desalineado, abierto sin cambios, se lee con el saque del inicio del set 1, con su `updatedAt` y su contenido guardado intactos, y su primer cambio del marcador (`scoreboardChanges`), el del vídeo, muestra ese saque desde el principio mientras el proyecto sin alinear mostraba el anterior
- [ ] 3.2 Comprobar en la aplicación: con un proyecto guardado antes de la corrección y con el set 1 empezado después del 0:00, abrirlo sin tocar nada, generar el vídeo y ver en su primer fotograma el saque que muestra la vista previa
- [x] 3.3 Documentación: en `docs/documento-funcional.md`, «Inicio de set» indica que el vídeo y la exportación usan también el estado inicial alineado; revisar `docs/guia-de-uso.md` y `docs/problemas-frecuentes.md`
- [x] 3.4 `npm test`, `npm run lint` y `npm run build` en `web/`

## Workflow follow-up

- Archivar el cambio cuando las tres incidencias estén fusionadas.
