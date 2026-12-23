# Tasks

Dos grupos, dos incidencias y dos PR. El 2 depende del 1. Sin cambios visibles: no hace falta tocar la documentación de uso.

## 1. Repositorios tras su puerto

Incidencia: #353. Hallazgos: `AUD-WEB-001`, `AUD-WEB-003`, `AUD-WEB-004`, `AUD-WEB-009`.

- [x] 1.1 `storage/repositories.ts` con las tres interfaces y `UnreadableProjectError` (D1); actualizar las importaciones de `import/` y `desktop-project-repository.ts`
- [x] 1.2 `upgradeStoredMatch` a `domain/live-match-upgrade.ts` (D2), con sus pruebas
- [x] 1.3 `storage/indexed-db.ts` con `openDatabase` e `inTransaction` (D3), usado por los tres adaptadores; prueba: un fallo con `request.error` nulo rechaza con un `Error`
- [x] 1.4 `services/memory-repositories.testing.ts` y las pruebas de `services/` sin `fake-indexeddb`
- [x] 1.5 `domain/` con `globals.es2024` y `crypto` (D5); comprobar que `npm run lint` falla si `domain/` usa `localStorage` o `fetch`
- [x] 1.6 `npm test`, `npm run lint` y `npm run build` en `web/`

## 2. Orden de carpetas

Incidencia: #354. Hallazgos: `AUD-WEB-002`, `AUD-API-010`, `AUD-WEB-007`.

- [x] 2.1 `util/` con `crc32`, `base64` y `element`; `format/` con la lectura y escritura del paquete y `parseCloudMatch` (D4)
- [x] 2.2 Constantes de calidad a `domain/`, rutas en un módulo propio, `queue-panel-text` junto a `queue-panel` y el tema en directo por el contexto
- [x] 2.3 `no-restricted-imports` por carpeta en `web/eslint.config.js`; `npx madge --circular` sin ciclos entre carpetas
- [x] 2.4 Quitar el `export` de lo que `knip` marca y solo se usa dentro de su fichero; decidir `downloadIcon`
- [x] 2.5 `npm run build:api`: el paquete de la API no crece (de 319,48 kB a 309,45 kB; con gzip, de 61,50 a 58,57)
- [x] 2.6 `npm test`, `npm run lint` y `npm run build` en `web/`
