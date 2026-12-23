# Design

## Context

Vitest corre en Node por defecto; solo `web/src/app/disputed-view.test.ts` usa jsdom. `docs/desarrollo.md` («Pruebas y aspecto») ya fija localizar por rol, nombre accesible, `aria-*` o `data-testid`, nunca por clase. No hay Playwright.

## Goals / Non-Goals

**Goals:**
- Que un error en la lógica de las pantallas con datos rompa la CI.
- Una cifra de cobertura que diga la verdad.

**Non-Goals:**
- Una cifra global como objetivo.
- Pruebas de extremo a extremo en un navegador real: se valorará cuando estas existan.
- Partir las vistas largas (`AUD-WEB-005`) más allá de lo que haga falta para probarlas.

## Decisions

### D1. Cobertura

`@vitest/coverage-v8`, `coverage.include: ['src/**/*.ts']` y `exclude` de pruebas y `*.testing.ts`; `npm run coverage` imprime el resumen. `coverage.thresholds` solo para `src/domain/**` (líneas 95 %). En la CI, un paso que ejecuta `npm run coverage` en lugar de `npm test`. En el `renderer`, `pytest-cov` y el resumen en la CI.

### D2. Pruebas estables

- `logo-palette.test.ts`: se quita la aserción de 50 ms y se deja la del resultado.
- `testTimeout: 15_000` en `vite.config.ts`.
- Las esperas «no ha empezado» de `test_video_queue.py` y `test_desktop.py` esperan a un evento que confirme que el trabajo ya se evaluó.

### D3. Orden de las pantallas

Por riesgo para los datos: grupo 2, `timeline-view` con `event-dialog` y `live-import-form`; grupo 3, `queue-panel`, `format-rules-form` e `initial-state-form`. Cada prueba monta la vista con el `AppContext` de pruebas y repositorios en memoria, y comprueba lo que queda guardado, no el DOM por dentro.

## Risks / Trade-offs

- [Pruebas de DOM frágiles ante cambios de texto] → Rol y nombre accesible, o `data-testid` cuando el texto cambie a menudo.
- [jsdom no tiene todo lo del navegador (vídeo, IndexedDB)] → `fake-indexeddb` o repositorios en memoria; el reproductor se sustituye por un doble.
