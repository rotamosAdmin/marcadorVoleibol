# Design

## Context

`domain/` ya es una hoja y cada proveedor del estudio tiene su interfaz (`docs/auditoria/02-estudio.md`, «Capas y proveedores»). Lo que falla es dónde viven algunas piezas: la interfaz de los repositorios y su error están en el fichero del adaptador de IndexedDB, las migraciones solo las ejecuta ese adaptador y varias carpetas de infraestructura se importan entre sí en los dos sentidos.

## Goals / Non-Goals

**Goals:**
- Sustituir IndexedDB solo obliga a escribir un adaptador (simulacro: esfuerzo S).
- Un orden de carpetas que el lint pueda imponer.

**Non-Goals:**
- Partir las vistas largas (`AUD-WEB-005`): se hace al tocarlas.
- Quitar el repositorio de proyectos del navegador (`AUD-CON-005`): solo se documenta.

## Decisions

### D1. Interfaces en `storage/repositories.ts`

`ProjectRepository`, `LiveMatchRepository`, `SponsorRepository` y `UnreadableProjectError` se mueven a `web/src/storage/repositories.ts`, sin dependencias de IndexedDB. `import/` y `desktop-project-repository.ts` importan de ahí. *Alternativa descartada*: llevarlas a `domain/`; son contratos de persistencia, no reglas del modelo.

### D2. Migraciones fuera del adaptador

`upgradeStoredMatch` pasa a `domain/live-match-upgrade.ts`. Los adaptadores llaman a `migrateStored` y a `upgradeStoredMatch` al leer; el de IndexedDB lo sigue haciendo dentro de `onupgradeneeded` cuando hace falta reescribir lo guardado.

### D3. `storage/indexed-db.ts`

`openDatabase(name, version, upgrade)` (abrir, reintentar si falla, cerrar ante `versionchange`) e `inTransaction(database, store, mode, operation)`, que rechaza con `request.error ?? new Error(…)`. Los tres adaptadores las usan.

### D4. Orden de carpetas

`domain` ← `format` ← `storage` y `services` ← `components` ← `app`, con `util/` (`crc32`, `base64`, `element`) usable desde todas salvo `domain`:

- `format/`: lectura y escritura del paquete y del formato en la nube; recibe de `import/` y `export/` lo que no es de pantalla, y `parseCloudMatch` con sus piezas (lo usan la API, el cliente y la importación).
- Constantes de calidad (`LIMIT_MODES`, `QUALITIES`) a `domain/`; `projectHash` y `SPONSORS_HASH` a un módulo de rutas sin dependencias de `app`; `queue-panel-text` junto a `queue-panel`; el tema en directo, por el contexto.
- Una regla `no-restricted-imports` por carpeta en `web/eslint.config.js`, como la de `domain/`.

Al aplicarlo (#354):

- `import/` y `export/` desaparecen: todo pasa a `format/` salvo `importProject` e `importLiveMatch`, que usan `ProjectStore` y van a `services/`. `parseCloudMatch` y las piezas del partido quedan en `format/cloud-match.ts`, y los validadores básicos en `format/parsers.ts`: la API ya no carga el validador de proyectos.
- `exportProject` recibe siempre cómo reducir los escudos (`withScoreboardLogos` y `withLogoIn` desde `services/save-copy.ts`), en lugar de importarlos.
- `storage/` declara lo que necesita del puente con Python (`ProjectFiles`, `SettingsFile`) y `Desktop` las amplía: `storage/` no importa de `services/`.
- Las rutas van a `routes/routes.ts`, que solo depende de `domain/`; `size-limit-text`, que usa `queue-panel-text`, también pasa a `components/`.
- El tema en directo llega por `AppContext.liveTheme` (`LiveThemeStorage`).
- Las pruebas de `services/` pueden importar de `server/`, para probar los clientes contra la API con el almacén en memoria.
- `downloadIcon` queda como único icono de la flecha sobre la bandeja; «Importar marcador» lo usa también.

### D5. `domain/` con globales de ES

En `web/eslint.config.js`, `domain/` recibe `globals.es2024` en lugar de `globals.browser`, con `no-undef` activo (typescript-eslint lo apaga en TypeScript, y sin él los globales no se comprobarían). Se añaden a mano los que `domain/` ya usa y existen igual en Node: `crypto`, `btoa`, `atob`, `TextEncoder`, `TextDecoder` y `URL`; sus pruebas, además, `performance`.

## Risks / Trade-offs

- [Muchas importaciones cambian de ruta en un PR] → Dos grupos: primero los repositorios (pequeño), después el orden de carpetas; ninguno cambia comportamiento y las pruebas existentes lo comprueban.
- [El paquete de la API cambia de tamaño] → Se mide `npm run build:api` antes y después; debe bajar o quedarse igual.
