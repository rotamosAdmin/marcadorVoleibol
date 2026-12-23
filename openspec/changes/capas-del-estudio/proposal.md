# Proposal

## Why

La auditoría del estudio (`docs/auditoria/02-estudio.md`) da una arquitectura sana, pero con una fuga: el adaptador de IndexedDB guarda piezas que usan otros módulos (`AUD-WEB-001`, Media). Cambiar de almacenamiento obligaría a mover la interfaz, el error de proyecto ilegible y las migraciones, que hoy solo ejecuta ese adaptador. Alrededor hay deuda pequeña del mismo tema: apertura de IndexedDB copiada en tres repositorios (`AUD-WEB-003`), pruebas de los servicios atadas a IndexedDB (`AUD-WEB-004`), una regla de lint de `domain/` que no veta el almacenamiento ni la red (`AUD-WEB-009`), dependencias en los dos sentidos entre `services`, `storage`, `import` y `export` (`AUD-WEB-002`), la API validando con el analizador de importación del estudio (`AUD-API-010`) y exportaciones que solo se usan dentro de su fichero (`AUD-WEB-007`).

## What Changes

- **Puerto separado del adaptador**: las interfaces `ProjectRepository`, `LiveMatchRepository` y `SponsorRepository` y el error `UnreadableProjectError` pasan a un fichero propio; `upgradeStoredMatch` pasa a `domain/`, como `migrateStored`. El adaptador de IndexedDB solo decide cuándo llamarlas.
- **Apertura y transacciones compartidas**: `openDatabase` e `inTransaction` comunes a los tres adaptadores, que rechazan siempre con un `Error`.
- **Repositorios en memoria** para las pruebas de `services/`; `fake-indexeddb` queda solo para las de `storage/`.
- **`domain/` sin globales del navegador**: el lint solo le da los de ES.
- **Orden de carpetas comprobado por el lint**: `domain` ← `format` ← `storage`/`services` ← `components` ← `app`, con utilidades genéricas en su carpeta y la validación del partido en directo en un módulo de formato que usan la API, el cliente y la importación.
- **Sin `export` de lo que solo se usa dentro de su fichero.**

Sin cambios visibles.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `project-management`: requisito nuevo «Almacenamiento intercambiable».

## Impact

- `web/src/storage/` (los tres repositorios y el fichero nuevo de interfaces), `web/src/domain/` (actualización de partidos guardados), `web/src/import/`, `web/src/export/`, `web/src/services/`, `web/src/components/` y `web/src/server/live-api.ts` (importaciones).
- `web/eslint.config.js`: globales de `domain/` y `no-restricted-imports` por carpeta.
- Pruebas de `web/src/services/` con repositorios en memoria.
- Hallazgos: `AUD-WEB-001`, `AUD-WEB-002`, `AUD-WEB-003`, `AUD-WEB-004`, `AUD-WEB-007`, `AUD-WEB-009`, `AUD-API-010`.
