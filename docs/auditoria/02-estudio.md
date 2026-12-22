# Estudio: arquitectura y calidad (`AUD-WEB`)

- **Fecha:** 2026-12-23
- **Commit de `main` auditado:** `ff5ea67` (tras el grupo 1; el código de `web/` no ha cambiado desde `a6ad884`, el de la línea base).
- **Alcance:** los 203 ficheros del área 2 en `00-inventario.md`: `web/src/{app,components,domain,services,storage,import,export,styles}`, `web/src/main.ts`, `web/eslint.config.js`, `web/index.html` y `web/public/`. `web/src/server` y `api/` son del área 3: aquí solo se miran como consumidores de `domain` e `import`. Las pruebas (`*.test.ts`) son del área 8 y se usan solo como evidencia. `web/svg-comparison/` es una herramienta de desarrollo del área 7.
- **Herramientas y órdenes** (ninguna queda instalada; tras cada una, `git status` solo mostraba `docs/auditoria/`):
  - `madge` 8.0.0, ciclos entre ficheros: `npx --yes madge@8.0.0 --circular --extensions ts --exclude '\.test\.ts$' --ts-config tsconfig.json src` (en `web/`).
  - Dependencias entre carpetas: `grep` de los `import … from '../<carpeta>/'` fuera de pruebas, agrupado por carpeta de origen y destino.
  - `jscpd` 5.4.4: `npx --yes jscpd@5.4.4 web/src api --reporters json --output <temporal> --silent --ignore "**/*.test.ts"` (desde la raíz).
  - `knip` 6.57.0: `npx --yes knip@6.57.0 --no-progress` (en `web/`).
  - `eslint` 10.16.0 con `typescript-eslint` 8.75.0 `strictTypeChecked`, más `complexity` 15, `max-lines-per-function` 80, `max-lines` 600 y `max-params` 4, **sin pruebas ni `server/`**: `npx eslint -c <temporal>/eslint.strict.mjs "src/**/*.ts" -f json -o <temporal>/eslint.json` (en `web/`). La configuración temporal importa `typescript-eslint` y `globals` de `web/node_modules`.
  - Lectura del código para confirmar cada pista y para las comprobaciones sin herramienta (proveedores, estado, errores y textos).

## Resumen

| Severidad | Hallazgos |
|---|---:|
| Crítica | 0 |
| Alta | 0 |
| Media | 1 |
| Baja | 8 |
| Informativa | 2 |

La arquitectura del estudio es sana: `domain` no importa de ninguna otra carpeta ni usa el DOM (lo impone ya `web/eslint.config.js`), las reglas de voleibol están en un único sitio, cada proveedor (IndexedDB, `localStorage`, `pywebview`, la API en directo) está detrás de una interfaz propia y las vistas liberan sus suscripciones con un `AbortSignal`. Lo único que conviene corregir es que el adaptador de IndexedDB guarda piezas que usan otros módulos (AUD-WEB-001): cambiar de almacenamiento obligaría a tocar ficheros fuera del adaptador. El resto son mejoras de orden (dependencias cruzadas entre carpetas de infraestructura, código repetido en los repositorios, vistas muy largas) que pueden agruparse o quedarse en el informe.

## Hallazgos

### AUD-WEB-001 · El adaptador de IndexedDB guarda piezas que usan otros módulos

- **Severidad:** Media
- **Categoría:** arquitectura
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado
- **Evidencia:**
  - `web/src/storage/project-repository.ts:5-20`: en el mismo fichero que `IndexedDbProjectRepository` están la interfaz `ProjectRepository` y el error `UnreadableProjectError`, que importan `web/src/import/import-project.ts:4` y `web/src/storage/desktop-project-repository.ts:15` (el adaptador del ejecutable).
  - `web/src/storage/project-repository.ts:73-75` y `:98-106`: las migraciones del modelo del proyecto (`migrateStored`, de `import/migrations.ts`) se aplican dentro de `onupgradeneeded`, es decir, solo las ejecuta el adaptador de IndexedDB.
  - `web/src/storage/live-match-repository.ts:14-29`: `upgradeStoredMatch`, que completa los partidos en directo guardados con versiones anteriores (credenciales, reglas, rehacer, intercambio), vive en el adaptador.
- **Impacto:** para sustituir IndexedDB (simulacro de la sección «Capas y proveedores») no basta con escribir un adaptador nuevo: hay que mover el error y la interfaz, y reescribir en el nuevo almacén las migraciones y la actualización de partidos, que hoy no se pueden reutilizar. Borrar el fichero del adaptador rompe `import/` y el adaptador del ejecutable. No hay error hoy; es deuda que encarece un cambio de proveedor.
- **Recomendación:** separar el puerto del adaptador: un fichero con las interfaces `ProjectRepository`, `LiveMatchRepository`, `SponsorRepository` y `UnreadableProjectError` (por ejemplo `storage/repositories.ts`), y llevar `upgradeStoredMatch` a `domain/` (es lógica del modelo, como `migrateStored`). El adaptador de IndexedDB solo decide cuándo llamarlas.
- **Relacionado:** AUD-WEB-002, AUD-WEB-003, AUD-WEB-004.

### AUD-WEB-002 · Dependencias cruzadas entre carpetas de infraestructura

- **Severidad:** Baja
- **Categoría:** arquitectura
- **Esfuerzo:** M
- **Decisión propuesta:** corregir (agrupado con AUD-WEB-001)
- **Estado:** confirmado
- **Evidencia:** `domain` es una hoja (0 importaciones de otras carpetas), pero entre las demás hay dependencias en ambos sentidos, sin ciclos entre ficheros (`madge` solo encuentra los de AUD-WEB-010):
  - `storage` ↔ `import`: `storage/project-repository.ts:3` y `storage/desktop-project-repository.ts:11-12` importan de `import/`; `import/import-project.ts:4` importa de `storage/`.
  - `services` ↔ `export` y `services` ↔ `import`: `services/save-copy.ts:2`, `services/share-files.ts:6-7` importan de `export/`; `export/export-project.ts:58` y `export/zip-writer.ts:2` importan de `services/` (`scoreboard-logos`, `crc32`). `services/live-cloud-client.ts:16` importa `parseCloudMatch` de `import/project-parser.ts`, que también usa la API (`server/live-api.ts:20`); `import/import-project.ts:3`, `import/import-live-match.ts:5` y `import/zip-reader.ts:3` importan de `services/`.
  - `services` → `components`: `services/share-files.ts:4` construye DOM con `components/element`.
  - `components` → `app`: `components/import-form.ts:1`, `library-link.ts:2`, `live-import-form.ts:1`, `player-panel.ts:2` (rutas `projectHash`, `SPONSORS_HASH`) y `components/queue-panel.ts:10` (`app/queue-panel-text`).
  - `components` → `storage` sin pasar por el contexto: `components/live-theme-toggle.ts:1` usa `localStorage` a través de `storage/live-theme.ts`.
  - `storage` → `services`: `storage/video-settings.ts:2` toma `LIMIT_MODES` y `QUALITIES` de `services/desktop.ts`.
- **Impacto:** no hay un orden claro entre `services`, `storage`, `import` y `export`, así que no se puede comprobar con una regla de lint y cada cambio de proveedor arrastra más ficheros. Utilidades genéricas (`crc32`, `base64`, `element`) y el formato compartido con la API (`parseCloudMatch`) viven en carpetas que no les corresponden: la API empaqueta un módulo de `import/` del navegador.
- **Recomendación:** fijar un orden (`domain` ← `format` (lectura y escritura del paquete y del formato en la nube) ← `storage`/`services` ← `components` ← `app`) y mover lo que lo incumple: `crc32` y `base64` a una carpeta de utilidades, `parseCloudMatch` a un módulo de formato que usen la API y el cliente, las constantes de calidad a `domain/`, `projectHash` y `SPONSORS_HASH` a un módulo de rutas sin dependencias de `app`, y `queue-panel-text` junto a `queue-panel`. Después, una regla `no-restricted-imports` por carpeta, como la que ya tiene `domain/`.
- **Relacionado:** AUD-WEB-001; el área 3 ve el lado de la API.

### AUD-WEB-003 · Apertura y transacciones de IndexedDB copiadas en tres repositorios

- **Severidad:** Baja
- **Categoría:** duplicidad
- **Esfuerzo:** S
- **Decisión propuesta:** corregir (agrupado con AUD-WEB-001)
- **Estado:** confirmado
- **Evidencia:** `jscpd` encuentra cinco clones de 13 a 18 líneas entre `storage/project-repository.ts:44-95`, `storage/live-match-repository.ts:52-99` y `storage/sponsor-repository.ts:46-76`: los métodos `#run` y `#open` (abrir, reintentar si falla, cerrar ante `versionchange`). En los tres, `eslint` estricto marca además `prefer-promise-reject-errors` (`reject(request.error)`, que puede ser `null`: `project-repository.ts:78`, `live-match-repository.ts:84`, `sponsor-repository.ts:61`) y `no-unsafe-return` (`IDBRequest<any>`).
- **Impacto:** una corrección en la apertura (por ejemplo, el rechazo con `null`) hay que hacerla tres veces; es la única duplicidad de código de cierto tamaño del estudio (0,75 % en total).
- **Recomendación:** una función `openDatabase(name, version, upgrade)` y otra `inTransaction(database, store, mode, operation)` compartidas por los tres adaptadores, que rechacen siempre con un `Error`.
- **Relacionado:** AUD-WEB-001.

### AUD-WEB-004 · Las pruebas de los servicios usan IndexedDB y no un almacén en memoria

- **Severidad:** Baja
- **Categoría:** pruebas
- **Esfuerzo:** S
- **Decisión propuesta:** aceptar el riesgo (o corregir junto a AUD-WEB-001)
- **Estado:** confirmado
- **Evidencia:** `services/project-store.test.ts:1-19`, `services/sponsor-store.test.ts`, `services/live-sync.test.ts` y `services/live-match-keeper.test.ts` importan `fake-indexeddb` y el adaptador real; no hay ningún `ProjectRepository`, `LiveMatchRepository` ni `SponsorRepository` en memoria (la API sí lo tiene: `server/memory-store.testing.ts`).
- **Impacto:** las pruebas de la lógica de guardado dependen del proveedor; al cambiarlo, habría que reescribirlas aunque la lógica no cambie. Funcionan bien hoy.
- **Recomendación:** un `memory-repositories.testing.ts` con las tres interfaces en memoria para las pruebas de `services/`, y dejar `fake-indexeddb` solo para las de `storage/`.
- **Relacionado:** AUD-WEB-001; área 8.

### AUD-WEB-005 · Vistas y dibujo del marcador muy largos

- **Severidad:** Baja
- **Categoría:** complejidad
- **Esfuerzo:** L (si se aborda todo; M por módulo)
- **Decisión propuesta:** aceptar el riesgo (partirlos cuando se toquen)
- **Estado:** confirmado
- **Evidencia:** `eslint` (sin pruebas): 40 funciones de más de 80 líneas y 18 con complejidad mayor de 15. Las mayores:
  - `app/scoreboard-view.ts:43` `createScoreboardView`, 464 líneas; su `showMatch` (`:439`) tiene complejidad 36.
  - `app/video-view.ts:62` `createGenerator`, 452 líneas; `renderLimit` (`:324`), complejidad 35.
  - `app/live-view.ts:125` `mount`, 420 líneas; `components/queue-panel.ts:26`, 331; `components/cover-panels.ts:165`, 355 (`sync`, `:480`, complejidad 28); `app/timeline-view.ts:46`, 334; `components/sponsor-preview.ts:88`, 309.
  - `domain/scoreboard-svg.ts`: 968 líneas, el único fichero por encima de 600 líneas de código; `buildBoard` (`:255`, 124 líneas, complejidad 23), `layOut` (`:657`, 179 líneas) y funciones de 7 y 8 parámetros posicionales (`drawResult` `:469`, `drawPairs` `:508`, `drawNotice` `:591`, `label` `:906`).
  - Funciones con 7 u 8 parámetros también en `domain/presentation-svg.ts:248` y `export/match-image.ts:215,274`.
- **Impacto:** las vistas son una sola función con el estado en variables de cierre, difíciles de leer y de probar por partes; en el dibujo del marcador es fácil cruzar dos argumentos del mismo tipo. No se ha encontrado ningún error causado por ello. No hay parámetros booleanos que escondan variantes: los que hay son datos (`withPlayAllSets`, `setVisible`…).
- **Recomendación:** al tocar cada vista, sacar sus partes en funciones con nombre (como ya hacen `teams-view.ts` o `previous-sets-fields.ts`) y su lógica de presentación pura a ficheros probables (como `set-start-text.ts`); en `scoreboard-svg.ts`, pasar objetos con nombre en lugar de parámetros posicionales y separar el cálculo de la colocación (`layOut`) del dibujo.

### AUD-WEB-006 · Aserciones de tipo evitables

- **Severidad:** Baja
- **Categoría:** tipos
- **Esfuerzo:** S
- **Decisión propuesta:** aceptar el riesgo
- **Estado:** confirmado
- **Evidencia:** fuera de pruebas no hay ningún `any` explícito ni `@ts-ignore`; hay un `eslint-disable` justificado (`domain/apply-scoreboard.ts:37`). Sí hay:
  - `domain/sponsor-edit.ts:73-75`: `rest as unknown as Project` para quitar una propiedad; se puede hacer con desestructuración sin aserción.
  - `components/sponsor-preview.ts:68`: `documentElement as unknown as SVGElement`.
  - 8 aserciones innecesarias (`no-unnecessary-type-assertion`: `app/timeline-view.ts:72,265`, `components/field.ts:159`, `domain/live-match.ts:544`…), 162 `!` de no nulo y 21 condiciones que el tipo hace imposibles (`no-unnecessary-condition`: `app/video-view.ts:482,486`, `domain/event-list.ts:111,147`…), muchas por compatibilidad con datos antiguos.
- **Impacto:** pequeño; una aserción esconde un cambio de tipo que el compilador ya no comprueba.
- **Recomendación:** quitar las dos dobles aserciones y las innecesarias; revisar las condiciones imposibles por si el tipo debería admitir el caso antiguo.

### AUD-WEB-007 · Exportaciones que solo se usan dentro de su módulo

- **Severidad:** Baja
- **Categoría:** código muerto
- **Esfuerzo:** S
- **Decisión propuesta:** corregir (opcional, de una vez)
- **Estado:** confirmado
- **Evidencia:** `knip` marca 30 exportaciones y 30 tipos exportados sin uso. Comprobados a mano los diez primeros (`setsToWin` en `domain/volleyball-rules.ts:103`, `hideUnderCover` en `domain/timeline.ts:146`, `changeElement` en `domain/cover-edit.ts:136`, `officialRules` en `app/format-rules.ts:24`…): **todos se usan dentro de su propio fichero** y ninguna prueba los importa; sobra el `export`, no la función. Además, `components/icons.ts:23` exporta `downloadIcon` como alias de `importIcon`. El único fichero sin uso, `web/svg-comparison/main.ts`, es una página de desarrollo (área 7), no código muerto. `devLiveApi` lo usa `vite.config.ts` (falso positivo).
- **Impacto:** ninguno en ejecución; la interfaz pública de los módulos parece mayor de lo que es.
- **Recomendación:** quitar el `export` de lo que solo se usa dentro y decidir si `downloadIcon` merece su propio icono o desaparecer.

### AUD-WEB-008 · Cuatro fórmulas para «vuelve a intentarlo»

- **Severidad:** Baja
- **Categoría:** textos
- **Esfuerzo:** S
- **Decisión propuesta:** corregir (opcional)
- **Estado:** confirmado
- **Evidencia:** los avisos de fallo son coherentes («No se ha podido…», 93 veces; ninguno «No se pudo», «Error» ni signos de exclamación), pero el final cambia: «Inténtalo más tarde.» (`services/live-match-remover.ts:29`), «Vuelve a intentarlo en un rato.» (`components/live-import-form.ts:26`), «Comprueba la conexión y vuelve a intentarlo.» (`components/live-import-form.ts:22`), «Comprueba la conexión e inténtalo de nuevo.» (`app/live-take-control.ts:66`) y «…e inténtalo de nuevo.» (`app/live-take-control.ts:51`).
- **Impacto:** inconsistencia menor de redacción.
- **Recomendación:** elegir una fórmula («inténtalo de nuevo») y una para cuando conviene esperar («inténtalo más tarde»).

### AUD-WEB-009 · La regla de lint de `domain/` no cubre todo el navegador

- **Severidad:** Baja
- **Categoría:** arquitectura
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado
- **Evidencia:** `web/eslint.config.js:21-45` prohíbe en `domain/` importar de otras carpetas y usar `document` y `window`, pero `domain/` recibe todos los globales del navegador (`:15-16`): `localStorage`, `indexedDB`, `fetch`, `navigator` o `setTimeout` no están vetados. Hoy no se usa ninguno (comprobado con `grep`). Sí usa `crypto.randomUUID()` y `crypto.getRandomValues()` (`domain/create-project.ts:36`, `domain/live-cloud.ts:62,73`, `domain/event-list.ts:11`…), que existen igual en Node, y `new Date()` como valor por defecto de un parámetro `now`, que las pruebas pueden sustituir.
- **Impacto:** nada impide que mañana `domain/` lea `localStorage` o llame a `fetch` sin que la CI lo note.
- **Recomendación:** en `domain/`, usar los globales de ES (`globals.es2024`) en lugar de `globals.browser`, o añadir `localStorage`, `sessionStorage`, `indexedDB`, `fetch`, `navigator` y `location` a `no-restricted-globals`.

### AUD-WEB-010 · Ciclos solo de tipos dentro de `domain`

- **Severidad:** Informativa
- **Categoría:** arquitectura
- **Esfuerzo:** S
- **Decisión propuesta:** descartar
- **Estado:** confirmado
- **Evidencia:** `madge` encuentra 4 ciclos, todos en `domain/`: `sponsor.ts` ↔ `project.ts` y `live-match.ts` → `live-cloud.ts` → `live-summary.ts` → `live-match.ts`. En cada ciclo al menos un lado es `import type` (`domain/sponsor.ts:3`, `domain/project.ts:3`, `domain/live-cloud.ts:3-4`), que desaparece al compilar: en ejecución no hay ciclo.
- **Impacto:** ninguno.
- **Recomendación:** ninguna; si `live-cloud.ts` crece, mover `newEditKey` a su propio módulo rompería el ciclo de tipos.

### AUD-WEB-011 · Promesas en manejadores de eventos: sin fallos sin capturar

- **Severidad:** Informativa
- **Categoría:** errores
- **Esfuerzo:** S
- **Decisión propuesta:** descartar
- **Estado:** confirmado
- **Evidencia:** `eslint` marca 34 manejadores `async` (`no-misused-promises`). Revisados uno a uno: o pasan por `attempt`/`act`, que capturan y avisan (`app/video-view.ts:490-515`, `components/queue-panel.ts:158-205`), o tienen su `try/catch`, o llaman a funciones que no rechazan porque devuelven un resultado (`services/live-cloud-client.ts` traduce los fallos de red a `{ kind: 'offline' | 'failed' … }`; `loadLogo` y `loadCoverImage` devuelven `{ ok, error }`). Los `catch` vacíos o `.catch(() => undefined)` (10) llevan un comentario que explica por qué (cancelar compartir, pantalla completa, precarga). Cada `catch` con fallo real escribe en `console.error` y muestra un aviso breve. No hay manejador global de `unhandledrejection`.
- **Impacto:** ninguno confirmado.
- **Recomendación:** opcional: un manejador de `unhandledrejection` que solo registre, para que un fallo futuro no pase desapercibido.

## Capas y proveedores

Dirección de las dependencias (importaciones fuera de pruebas, por carpeta de origen → destino):

| Origen | domain | services | storage | import | export | components | app |
|---|---:|---:|---:|---:|---:|---:|---:|
| `domain` | — | 0 | 0 | 0 | 0 | 0 | 0 |
| `services` | 24 | — | 6 | 1 | 4 | 1 | 0 |
| `storage` | 9 | 4 | — | 3 | 1 | 0 | 0 |
| `import` | 23 | 3 | 1 | — | 1 | 0 | 0 |
| `export` | 31 | 2 | 0 | 0 | — | 0 | 0 |
| `components` | 106 | 34 | 1 | 4 | 0 | — | 5 |
| `app` | 97 | 53 | 11 | 1 | 1 | 106 | — |

`domain` no depende de nada (regla de `web/eslint.config.js`); `app` y `components` no contienen reglas de voleibol: sets, puntos, saque, tiempos muertos y pausas se calculan solo en `domain/volleyball-rules.ts` y `domain/match-state.ts`, y `domain/live-match.ts` los reutiliza en lugar de repetirlos. Las celdas en ambos sentidos entre `services`, `storage`, `import` y `export` son AUD-WEB-002.

| Proveedor | Dónde se usa | Interfaz propia | Adaptador | Fugas fuera del adaptador | Simulacro «cambiarlo» | Esfuerzo |
|---|---|---|---|---|---|---|
| IndexedDB (proyectos) | `storage/project-repository.ts` | `ProjectRepository` | `IndexedDbProjectRepository`; en el ejecutable, `DesktopProjectRepository` | `UnreadableProjectError` y las migraciones viven en el adaptador (AUD-WEB-001) | Nuevo adaptador + `main.ts:39`; además mover el error (`import/import-project.ts`, `storage/desktop-project-repository.ts`) y reescribir las migraciones; pruebas de `services/project-store.test.ts` con `fake-indexeddb` (AUD-WEB-004) | M (S tras AUD-WEB-001) |
| IndexedDB (partidos en directo) | `storage/live-match-repository.ts` | `LiveMatchRepository` | `IndexedDbLiveMatchRepository` | `upgradeStoredMatch` en el adaptador (AUD-WEB-001) | Nuevo adaptador + `main.ts:48`; mover `upgradeStoredMatch` | S |
| IndexedDB (patrocinadores) | `storage/sponsor-repository.ts` | `SponsorRepository` | `IndexedDbSponsorRepository` | Ninguna | Nuevo adaptador + `main.ts:47` | S |
| `localStorage` | `storage/device-id.ts`, `storage/live-theme.ts`, `storage/shortcut-storage.ts` | `ShortcutStorage` (en `AppContext`); `deviceId(storage)` recibe el almacén; el tema no tiene interfaz | Los tres ficheros de `storage/` | `components/live-theme-toggle.ts:1` llama directamente a `storage/live-theme.ts` (AUD-WEB-002) | Cambiar los tres ficheros | S |
| `pywebview` (ventana del ejecutable) | `services/desktop.ts` | `Desktop` | `createDesktop` en `services/desktop.ts:226-240` (único que conoce `window.pywebview`) | Ninguna; `storage/video-settings.ts:2` toma constantes del módulo (AUD-WEB-002) | Cambiar `services/desktop.ts` | S |
| API de los marcadores en directo (HTTP) | `services/live-cloud-client.ts` | Los resultados (`SendResult`, `LogResult`…) del propio cliente; `fetch` inyectable (`:67`) | `LiveCloudClient` | Ninguna; ninguna vista hace `fetch` | Cambiar la URL base o el cliente; el formato lo valida `parseCloudMatch`, compartido con la API | S |
| Vercel y Upstash | No los usa el estudio: solo `web/src/server` y `api/` | — | — | — | Área 3 | — |

Ninguna capa sobra: cada interfaz aísla un proveedor o tiene dos implementaciones (`ProjectRepository`: IndexedDB y disco del ejecutable). `AppContext` (`app/app-context.ts`) es el único punto donde se elige qué adaptador usa la interfaz según dónde se ejecute (`main.ts:36-48`).

## Revisado sin hallazgos

- **Capas de `domain`:** sin importaciones de otras carpetas ni uso del DOM, del almacenamiento ni de la red (lint y `grep`); el reloj y los identificadores aleatorios se pueden sustituir en las pruebas.
- **Reglas de voleibol:** un único origen (`volleyball-rules.ts`, `match-state.ts`); `app/sets-check.ts` y `app/format-rules.ts` solo traducen formularios a esas reglas y reutilizan su validación. `officialRulesText` (`app/sets-check.ts:84-89`) repite en texto los valores oficiales (25, 15, 2): aceptable, es el texto de ayuda.
- **Duplicidades:** 0,75 % de líneas duplicadas en total (`jscpd`); fuera de AUD-WEB-003, los clones son de 6 a 13 líneas (dos diálogos, `event-dialog.ts:150` y `sync-dialog.ts:82`; dos selecciones, `project-stats-choice.ts:113` e `import-scoreboard-dialog.ts:70`) y reglas de CSS de 5 a 13 líneas en `styles/`, sin efecto. El dibujo del marcador está solo en `domain/scoreboard-svg.ts` (su relación con el `renderer` es del área 7). Utilidades de colores (`oklab.ts`, `hsv-color.ts`), fechas y textos, sin copias.
- **Modelo con un origen:** los tipos del proyecto están en `domain/project.ts` y los del paquete en `domain/package-format.ts`; `import/project-parser.ts` los valida sin redefinirlos.
- **Estado y eventos:** `ProjectStore`, `SponsorStore`, `VideoPlayer` y la cola son los dueños de sus datos; cada vista recibe un `AbortSignal` que se cancela al salir (`app/app.ts:123-149`) y lo usa para quitar suscripciones, temporizadores (`app/live-view.ts:509-510`, `app/follow-view.ts:141-144`) y escuchas de `document`/`window` (`app/live-view.ts:193-198`, `components/queue-panel.ts:371-391`, `services/live-follower.ts:82-91`). Las suscripciones de `app/app.ts:219-220` y `components/status-bar.ts` duran toda la sesión a propósito. Las vistas actualizan nodos concretos en lugar de repintar todo (por ejemplo, `app/timeline-view.ts:395-406`); la medida de rendimiento es del área 9.
- **Errores:** ver AUD-WEB-011.
- **Comentarios y nombres:** sin comentarios desactualizados evidentes en los módulos leídos; los nombres dicen lo que hacen.
- **Tipos:** sin `any` explícito ni `@ts-ignore` fuera de pruebas; ver AUD-WEB-006.
- **Textos y lenguaje inclusivo:** sin masculinos genéricos referidos a personas: se usa «quien anota», «quien sigue el partido», «nadie»; «ganador» se refiere siempre al equipo. Botones coherentes («Cancelar», «Cerrar», «Volver», «Guardar»), sin textos en inglés. Ver AUD-WEB-008.
- **`web/index.html` y `web/public/`:** sin código que revisar en esta área (cabeceras y seguridad: área 4; peso: área 9).
