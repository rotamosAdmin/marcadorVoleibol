# Tasks

Cuatro grupos, cuatro incidencias y cuatro PR. El 2 y el 4 dependen del 1; el 3 es independiente. Los grupos 3 y 4 cambian avisos visibles y actualizan en su PR `docs/documento-funcional.md` y `docs/problemas-frecuentes.md`.

## 1. Adaptador de plataforma

Incidencia: #355. Hallazgos: `AUD-API-004`, `AUD-API-006`, `AUD-API-007`, `AUD-API-008`, `AUD-API-009`.

- [x] 1.1 El origen como parámetro de `liveApi`, calculado en `vercel.ts` y en `dev-api.ts` (D1); pruebas con orígenes explícitos
- [x] 1.2 `vercel.ts` y `dev-api.ts` sobre `routeLiveApi` y el mismo envoltorio `route` (D2); prueba: un método no permitido da 405
- [x] 1.3 `safeDecode` (D3); prueba: `GET /api/live/%E0` da 404 sin registrar un error
- [x] 1.4 Registro de errores sin `command was:` (D2); prueba con un `UpstashError` simulado
- [x] 1.5 `rate-limits.ts` sin el SDK y `upstash-limits.ts` con el adaptador; `memory-store.testing.ts` con un nombre que diga que también es el almacén de desarrollo
- [x] 1.6 `docs/despliegue.md`: de dónde sale la IP y qué hay que cambiar en otra plataforma
- [x] 1.7 `npm test`, `npm run lint`, `npm run build` y `npm run build:api` en `web/`

## 2. Pruebas de contrato del almacén y los límites

Incidencia: #356. Hallazgos: `AUD-API-005`. Depende del grupo 1.

- [x] 2.1 `live-store.contract.ts` con condiciones, escrituras, renovación, borrado y caducidad, contra `MemoryStore` (D4)
- [x] 2.2 `rate-limits.contract.ts` con ventana, bloqueo y `blocked`, contra `MemoryLimits`. Encontró que `upstashLimits.blocked` buscaba el bloqueo sin el prefijo de la biblioteca y nunca daba `true`; corregido
- [x] 2.3 Las dos baterías contra `redisStore` y `upstashLimits` si hay `TEST_KV_REST_API_*`; se omiten sin ellas
- [x] 2.4 Servicios `redis` y `hiett/serverless-redis-http` en el trabajo `web` de `ci.yml`, con las variables de prueba; las pruebas de contrato pasan en la CI
- [x] 2.5 `docs/desarrollo.md`: cómo ejecutarlas en local
- [x] 2.6 `npm test` y `npm run lint` en `web/`

## 3. Envío y seguimiento que no se cuelgan

Incidencia: #357. Hallazgos: `AUD-PRF-001`, `AUD-PRF-011`, `AUD-WEB-008`.

- [x] 3.1 `AbortSignal.timeout(10_000)` en `#request` y `#read`, con el aborto como `offline` (D5); prueba con un `fetch` que no resuelve: «Sin conexión» y reintento
- [x] 3.2 `LiveFollower` sin consultas con la pestaña oculta; prueba con `visibilityState` simulado
- [x] 3.3 Textos de reintento con las fórmulas de D8
- [x] 3.4 Documentación: «Sin conexión» con una red que no responde en `docs/problemas-frecuentes.md`
- [x] 3.5 `npm test`, `npm run lint` y `npm run build` en `web/`

## 4. Partidos guardados y partido demasiado grande

Incidencia: #358. Hallazgos: `AUD-API-003`, `AUD-PRF-010`, `AUD-PRF-007`. Depende del grupo 1.

- [x] 4.1 `GET /api/matches/<id>` con el secreto (D6), en el límite `write`; pruebas: 204, 403 con secreto falso y con partido que no existe, y que no suma a `miss`
- [x] 4.2 `availableMatches` con esa ruta, de 4 en 4; pruebas: 12 partidos caducados no bloquean las lecturas y sin conexión no se borra ninguno
- [x] 4.3 `413 too-large` al crear y enviar, y su aviso en la pantalla de anotar (D7); pruebas en la API y en `live-sync`
- [x] 4.4 Documentación: ruta nueva en `docs/despliegue.md`; aviso en `docs/documento-funcional.md` y `docs/problemas-frecuentes.md`
- [x] 4.5 `npm test`, `npm run lint`, `npm run build` y `npm run build:api` en `web/`
