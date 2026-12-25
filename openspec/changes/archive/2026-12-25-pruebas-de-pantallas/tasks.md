# Tasks

Tres grupos, tres incidencias y tres PR. El 2 y el 3 dependen del 1. Sin cambios visibles.

## 1. Cobertura y pruebas estables

Incidencia: #371. Hallazgos: `AUD-QA-003`, `AUD-QA-004`.

- [x] 1.1 `@vitest/coverage-v8`, `coverage.include`, umbral de `domain/` y `npm run coverage` (D1)
- [x] 1.2 `pytest-cov`, `.coverage` en `.gitignore` y el resumen de los dos en la CI
- [x] 1.3 Sin la aserción de 50 ms y con `testTimeout` (D2)
- [x] 1.4 Esperas «no ha empezado» del `renderer` con un evento (D2)
- [x] 1.5 `docs/desarrollo.md`: cómo medir la cobertura
- [x] 1.6 `npm run coverage` en `web/` y `pytest --cov` en `renderer/`

## 2. Cronología, diálogo de evento e importar en directo

Incidencia: #372. Hallazgos: `AUD-QA-001` (primera parte). Depende del grupo 1.

- [x] 2.1 Pruebas con jsdom de `timeline-view` y `event-dialog`: corregir, insertar y borrar eventos deja el proyecto como debe
- [x] 2.2 Pruebas de `live-import-form`: código válido, código que no existe y sin conexión
- [x] 2.3 Lógica que salga de las vistas, como funciones puras en `domain/` con sus pruebas
- [x] 2.4 `npm run coverage`: `timeline-view`, `event-dialog` y `live-import-form` por encima del 60 %

## 3. Cola de vídeos y formularios de reglas y estado inicial

Incidencia: #373. Hallazgos: `AUD-QA-001` (segunda parte). Depende del grupo 1.

- [x] 3.1 Pruebas de `queue-panel`: poner en cola, mover, quitar y cancelar con un escritorio falso
- [x] 3.2 Pruebas de `format-rules-form` e `initial-state-form`: lo que se guarda y los errores
- [x] 3.3 Lógica que salga de las vistas, como funciones puras en `domain/` con sus pruebas
- [x] 3.4 `npm run coverage`: los tres por encima del 60 %
