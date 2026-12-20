# Tasks

Un solo grupo, una incidencia y un PR. El PR actualiza en el mismo cambio `docs/documento-funcional.md` y, si les afecta, `docs/guia-de-uso.md`, `docs/problemas-frecuentes.md` y las capturas. El `.exe` no se regenera hasta que se pida.

## 1. Sin resultado anterior mientras se genera

- [x] 1.1 En `renderOutcome`, dejar `ended` en `null` también cuando hay un vídeo en marcha (D1), de modo que desaparezcan el texto, los avisos y **Abrir carpeta** del anterior; prueba en la vista de vídeo: tras un cancelado, al arrancar otro solo se ve su avance
- [x] 1.2 Pruebas de los casos: terminado y luego otro en marcha, cancelar el nuevo (aparece su «Cancelado»), terminar el nuevo (aparece su ruta y **Abrir carpeta**), vídeo de otro proyecto en marcha, y cola en pausa sin nada en marcha (el resultado anterior se sigue viendo)
- [x] 1.3 Comprobarlo en el `.exe`: cancelar un vídeo, volver a «Vídeo» y pulsar **Generar vídeo**; el texto de cancelado no debe verse bajo «Preparando el marcador…»
- [x] 1.4 Documentación: actualizar en `docs/documento-funcional.md` el resultado que se ve en **Vídeo**, y revisar `docs/guia-de-uso.md`, `docs/problemas-frecuentes.md` y las capturas
- [x] 1.5 `npm test`, `npm run lint` y `npm run build` en `web/`
