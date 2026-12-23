# Proposal

## Why

La cobertura real del estudio es del 45 % (`AUD-QA-001`, Media, `docs/auditoria/08-pruebas-y-ci.md`): el dominio, la importación, la exportación y el servidor están entre el 92 y el 99 %, pero las pantallas y componentes, casi a cero (8 %). Y esas pantallas tienen lógica que cambia datos: corregir eventos en la Cronología, el orden de la cola, los formularios de reglas y de estado inicial, el importador del marcador en directo. Un error ahí pasa la CI.

Además, la cifra que da la orden habitual (78 %) engaña porque no cuenta los ficheros que ninguna prueba carga, y la CI no mide la cobertura (`AUD-QA-003`), y hay pruebas que fallan con el equipo cargado o pasan por casualidad con esperas fijas (`AUD-QA-004`).

## What Changes

- **Cobertura medida bien y visible en la CI**: con todos los ficheros de `src/`, un resumen por carpeta, sin umbral global; un umbral para `domain/` que evite regresiones.
- **Pruebas estables**: sin aserciones de tiempo en milisegundos, con `testTimeout` y sin esperas fijas para comprobar que algo no ha pasado.
- **Pruebas con DOM de las pantallas con lógica de datos**, por orden de riesgo, con los localizadores de rol y nombre accesible de `docs/desarrollo.md`: Cronología y diálogo de evento, importar el marcador en directo, cola de vídeos, formularios de reglas y de estado inicial. Lo que se pueda, sacado a funciones puras.

Sin cambios visibles.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `interface-design`: requisito nuevo «Pantallas con datos probadas».

## Impact

- `web/package.json` (`@vitest/coverage-v8`, script `coverage`), `web/vite.config.ts` (`coverage.include`, `testTimeout`), `.gitignore` (`.coverage`), `renderer/requirements-dev.txt` (`pytest-cov`), `.github/workflows/ci.yml`.
- `web/src/domain/logo-palette.test.ts`, `web/src/server/live-api.test.ts`, `renderer/tests/test_video_queue.py`, `renderer/tests/test_desktop.py`.
- Pruebas nuevas en `web/src/app/` y `web/src/components/`; funciones puras nuevas en `web/src/domain/` donde la lógica lo pida.
- Hallazgos: `AUD-QA-001`, `AUD-QA-003`, `AUD-QA-004`.
