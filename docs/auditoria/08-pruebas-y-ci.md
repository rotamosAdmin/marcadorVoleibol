# Pruebas, CI y publicación (`AUD-QA`)

- **Fecha:** 2026-12-23
- **Commit de `main` auditado:** `489311c`. Desde la línea base (`a6ad884`) el estudio ha pasado de 2051 a 2059 pruebas; el `renderer` sigue en 869 correctas y 3 omitidas.
- **Alcance:** las pruebas del estudio y de la API (91 ficheros en `web/src`, 16.021 líneas) y del `renderer` (22 ficheros de prueba en `renderer/tests`, 366 funciones de prueba, 872 con sus parámetros, 6.056 líneas con `conftest.py`), los tres workflows de `.github/workflows` (`ci.yml`, `openspec.yml`, `release.yml`), `renderer/build.ps1`, `fetch-ffmpeg.ps1`, `smoke-test.ps1` y la autoprueba `--self-test` (`self_test.py`). Se consultaron también, solo en lectura, los ajustes de Actions del repositorio, sus reglas de rama y etiqueta, sus secretos y el historial de ejecuciones (`gh api`, `gh run`, `gh release`).
  - Fuera: la firma del `.exe`, los hashes de las dependencias y la licencia de FFmpeg (área 6: `AUD-SEC-REN-004`, `-005`, `-006`); el tiempo y la memoria de una generación (área 9); la corrección de los límites y del script de Lua de la API (`AUD-API-005`).
  - **No se midió cobertura de ramas del `renderer` por módulo** (`pytest-cov` solo con líneas), ni se repitió el `renderer` con orden aleatorio de pruebas (no hay `pytest-randomly` y cada ejecución completa tarda entre 11 y 25 minutos): el orden en Python queda **por confirmar**.
- **Herramientas y órdenes** (tras cada una, `git status` solo mostraba `docs/auditoria/`; todo en una **copia temporal** o con ficheros de resultados fuera del repositorio):
  - Cobertura del estudio: `@vitest/coverage-v8` 5.1.2 (no está en `web/package.json`) en una copia de `web/` hecha con `git archive HEAD web fixtures renderer/src/volleyscore_renderer api`, con `npm ci` y `npm i --no-save @vitest/coverage-v8@5.1.2`: `npx vitest run --coverage --coverage.reportOnFailure=true --coverage.include="src/**/*.ts" --coverage.exclude="**/*.test.ts" --coverage.exclude="**/*.d.ts" --coverage.reporter=json-summary`. **El `include` es imprescindible**: sin él solo se cuentan los ficheros que alguna prueba carga (ver `AUD-QA-001`).
  - Cobertura del `renderer`: `pytest-cov` 7.1.0, en un entorno virtual temporal de Python 3.12.4 con `requirements-dev.txt` y FFmpeg 8.1.2 de `renderer/vendor` en el `PATH`: `python -m pytest -q -rs --durations=25 --cov=volleyscore_renderer --cov-report=term-missing -p no:cacheprovider`, con `COVERAGE_FILE=<carpeta temporal>/.coverage`.
  - Calidad: `TZ=Pacific/Auckland npx vitest run`, `TZ=America/Los_Angeles npx vitest run` y `npx vitest run --sequence.shuffle.tests --sequence.seed=7` (y `=2026`), en `web/`; `grep` de `performance.now`, `setTimeout`, `.only`, `.skip`, `toBeTruthy`/`toBeDefined`, instantáneas y `time.sleep`.
  - CI: `gh api repos/<repositorio>/actions/permissions`, `.../actions/permissions/workflow`, `.../actions/secrets`, `.../actions/variables`, `.../branches/main/protection`, `.../rulesets`; `gh run list`, `gh run view --json jobs` y `--log-failed`; `gh release list` y `gh release view v1.4.0`.
  - Lectura del código para todo lo demás.

## Resumen

| Severidad | Hallazgos |
|---|---:|
| Crítica | 0 |
| Alta | 0 |
| Media | 2 |
| Baja | 6 |
| Informativa | 2 |

Lo más importante: la cifra de cobertura que sale con la orden habitual (78 %) es engañosa, porque no cuenta los 52 ficheros que ninguna prueba carga (casi todos, pantallas y componentes); con todos los ficheros, el estudio está en **45,5 %**: el dominio, la importación, la exportación y el servidor están muy bien cubiertos (92-99 %) y la capa de pantallas, casi sin pruebas (8 %) (`AUD-QA-001`). Y la CI solo se ejecuta en las solicitudes de cambios: nada impide que `main` o una etiqueta `v*` lleguen sin pasar las pruebas (`AUD-QA-002`). Las decisiones que tocan: si se quieren pruebas de DOM para las pantallas con lógica, y si se protegen `main` y las etiquetas. Los workflows están bien en permisos y secretos; el resto son endurecimientos baratos.

## Hallazgos

### AUD-QA-001 · La cobertura real del estudio es del 45 %: las pantallas casi no tienen pruebas

- **Severidad:** Media
- **Categoría:** pruebas
- **Esfuerzo:** L
- **Decisión propuesta:** corregir (por partes: empezar por las pantallas con lógica de datos)
- **Estado:** confirmado
- **Evidencia:** cobertura con todos los ficheros de `src/` (orden de la cabecera): **líneas 45,47 % (4427 de 9734), ramas 53,3 %, funciones 48,5 %, sentencias 45,71 %**, en 183 ficheros. Por carpeta:

  | Carpeta | Ficheros (a 0 %) | Líneas | Ramas |
  |---|---:|---:|---:|
  | `src/main.ts` | 1 (1) | 0,0 % | 0,0 % |
  | `src/components` | 44 (29) | 7,6 % (202/2649) | 7,2 % |
  | `src/app` | 33 (24) | 8,2 % (226/2760) | 13,5 % |
  | `src/server` | 8 (3) | 73,3 % | 80,4 % |
  | `src/services` | 21 (2) | 76,7 % | 78,2 % |
  | `src/storage` | 9 (1) | 89,9 % | 87,6 % |
  | `src/export` | 7 (0) | 94,2 % | 85,2 % |
  | `src/import` | 8 (0) | 97,8 % | 91,8 % |
  | `src/domain` | 52 (0) | 99,7 % | 96,2 % |

  Los 26 ficheros con 60 líneas o más y menos del 30 % cubierto son todos de `app/` y `components/`: `app/video-view.ts` (321 líneas ejecutables, 0 %), `app/scoreboard-view.ts` (316, 0 %), `components/cover-panels.ts` (286, 0 %), `app/live-view.ts` (279, 0 %), `app/teams-view.ts` (228, 0 %), `components/queue-panel.ts` (222, 0,45 %), `components/sponsor-preview.ts` (219), `components/player-panel.ts` (212, 2,35 %), `app/timeline-view.ts` (188, 4,25 %), `components/live-import-form.ts` (83, 14,45 %), `components/event-dialog.ts` (81, 1,23 %). Solo hay una prueba con DOM (`web/src/app/disputed-view.test.ts`, `// @vitest-environment jsdom`), y no hay pruebas de extremo a extremo del estudio en un navegador (ni Playwright en el proyecto). La política está escrita (`docs/desarrollo.md`, «Pruebas y aspecto»: Node por defecto, DOM «la que lo necesite»).
- **Impacto:** el dominio —donde están las reglas del voleibol— está bien protegido, y eso es lo crítico. Pero la capa de pantallas contiene lógica con efecto en los datos: corregir eventos en la cronología y el diálogo de evento (`timeline-view.ts`, `event-dialog.ts`), la cola de vídeos y su orden (`queue-panel.ts`), los formularios de reglas y de estado inicial, el importador del marcador en directo (`live-import-form.ts`), el reproductor (`player-panel.ts`). Un error ahí (un evento que se edita mal, un orden de cola invertido) pasaría la CI y solo lo vería quien use la pantalla. Cualquier cambio de interfaz depende de la prueba manual (CLAUDE.md pide comprobarlo en local antes de subir).
- **Recomendación:** (1) priorizar por riesgo para los datos: `timeline-view` + `event-dialog`, `queue-panel`, `live-import-form`, `initial-state-form` y `format-rules-form`, con jsdom y los localizadores de rol y nombre accesible que ya fija `desarrollo.md`; (2) sacar a funciones puras (y probar en `domain/`) la lógica que hoy vive dentro de las vistas, en la línea de `AUD-WEB-005`; (3) valorar una prueba de humo en un navegador real (Playwright) que abra la portada, importe el ZIP de `fixtures/` y anote un punto: recorre `main.ts`, `app.ts` y el enrutado, que hoy están a 0 %. No fijar una cifra de cobertura global como objetivo: sirve más el listado de pantallas con lógica.
- **Relacionado:** `AUD-QA-003` (cómo medirlo), `AUD-WEB-005` (vistas muy largas), `AUD-WEB-004`, `AUD-API-005` (el almacén de Redis, los límites de Upstash y el script de Lua no se ejecutan en ninguna prueba: `redis-store.ts`, `vercel.ts` y `dev-api.ts` salen a 0 %, y `rate-limits.ts` a 70 %).

### AUD-QA-002 · La CI solo se ejecuta en solicitudes de cambios: `main` y las etiquetas `v*` pueden llegar sin pruebas

- **Severidad:** Media
- **Categoría:** CI
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado
- **Evidencia:**
  - `.github/workflows/ci.yml:5-7`: solo `pull_request`, con `paths-ignore`; no hay `push` a `main`.
  - `.github/workflows/release.yml:5-9`: con una etiqueta `v*` solo se ejecutan `build.ps1`, `smoke-test.ps1` y la creación del borrador (`release.yml:37-39`, `51-68`). No corre `ruff`, `pytest` ni `vitest`, ni exige que `ci.yml` haya pasado en ese commit.
  - `gh api …/branches/main/protection` → «Branch not protected» (404); `gh api …/rulesets` → 0; `…/actions/permissions` → `allowed_actions: all`, `sha_pinning_required: false`. No hay comprobaciones obligatorias ni reglas de etiquetas.
  - Las fusiones son «merge commit» (`gh pr merge --merge`): el resultado puede diferir de la rama que pasó la CI si `main` avanzó después.
  - Historial (últimas 300 ejecuciones): 10 fallos (3 de `CI`, 1 de `Ejecutable de Windows`, 6 de `OpenSpec`); los que se miraron (los 4 primeros) y la lista de ramas de los demás son de ramas de trabajo, ninguno de `main` ni de una etiqueta; hoy el proceso (CLAUDE.md: «Fusionar solo si … CI está en verde») lo evita, pero solo por disciplina.
- **Impacto:** un cambio fusionado con la CI en rojo, o un `main` que no se probó tras fusionar, o una etiqueta puesta sobre un commit sin pasar, genera un borrador de release con un `.exe` cuyas pruebas no se ejecutaron. Lo atenúa que es un borrador que alguien publica a mano. Quien tenga permiso de escritura puede crear la etiqueta.
- **Recomendación:** (a) `on: push: branches: [main]` en `ci.yml` (y en `openspec.yml`, con su `paths`), para que un `main` roto se vea; (b) en `release.yml`, que la etiqueta compruebe que su commit está en `main` (`git merge-base --is-ancestor`) y que la CI de ese commit acabó bien (`gh run list --commit`), o que el propio workflow ejecute las pruebas antes de empaquetar; (c) si se activa la protección de `main` con comprobaciones obligatorias, tener en cuenta que `paths-ignore` deja las comprobaciones sin ejecutar y GitHub las muestra como «pendientes»: habría que convertirlas en un trabajo final que siempre se ejecute o quitar el `paths-ignore`; (d) una regla de etiquetas `v*` para que solo la persona propietaria pueda crearlas.
- **Relacionado:** `AUD-SEC-REN-004` y `AUD-SEC-REN-005` (lo que se publica).

### AUD-QA-003 · La cobertura no se mide en la CI, y la cifra que se obtiene con la orden habitual engaña

- **Severidad:** Baja
- **Categoría:** pruebas
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado
- **Evidencia:** `web/package.json` no incluye `@vitest/coverage-v8` y `pytest-cov` no está en `renderer/requirements-dev.txt`; `ci.yml` no mide cobertura. Con la orden de la línea base (`vitest run --coverage`) sale **77,99 % de líneas** (4427 de 5676) porque solo cuenta los 131 ficheros que alguna prueba carga (de 183); con `--coverage.include="src/**/*.ts"` el denominador sube a 9734 líneas y sale **45,47 %** (el mismo numerador). La línea base citó el 77,90 % sin esa salvedad. `pytest --cov` escribe `renderer/.coverage` en la carpeta de trabajo y `.gitignore` no lo ignora (`git check-ignore .coverage` no lo reconoce; `coverage/` del estudio sí está ignorado).
- **Impacto:** nadie ve la cobertura al revisar un cambio, y la cifra que se puede sacar sin pensar oculta el hueco de `AUD-QA-001`.
- **Recomendación:** añadir `@vitest/coverage-v8` y `pytest-cov` como dependencias de desarrollo, fijar `coverage.include`/`exclude` en `vite.config.ts`, un script `npm run coverage` y que la CI la imprima (resumen, sin umbral al principio). Añadir `.coverage` a `.gitignore`. Valorar un umbral por carpeta (por ejemplo `domain` ≥ 95 %) que evite regresiones donde hoy todo está cubierto.
- **Relacionado:** `AUD-QA-001`.

### AUD-QA-004 · Pruebas que dependen del reloj o de la carga del equipo

- **Severidad:** Baja
- **Categoría:** pruebas
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado (estudio); por confirmar (orden de las pruebas de Python)
- **Evidencia:**
  - `web/src/domain/logo-palette.test.ts:108-115` («calcula la paleta de un escudo de 1024 px en menos de 50 ms») mide con `performance.now()` y falla con la instrumentación de cobertura: 53,0 ms y 68 ms en dos ejecuciones.
  - Con el equipo ocupado (la cobertura del `renderer` corría a la vez), seis pruebas más del estudio fallaron, al parecer por el tiempo de 5 s por defecto de Vitest (no hay `testTimeout` en `vite.config.ts`): `server/live-api.test.ts:660` («limita los envíos y relevos desde una red…», 1000 envíos falsos en un bucle; 2,8 s en reposo), `export/safe-svg.test.ts` (cuatro, 2,0-3,3 s en reposo y 6-11 s con carga; se leyeron los tiempos, no el mensaje del fallo) y, en cadena, `live-api.test.ts:681` («un envío falso gasta dos comandos…»: «expected 4 to be 2»; fallo en 48-98 ms: parece una consecuencia de que el bucle anterior seguía ejecutándose, **por confirmar**). Sin carga, el conjunto pasa entero (2058 de 2059 con cobertura; 2059 sin ella).
  - `renderer/tests`: esperas con `time.sleep` en `test_desktop.py:35,151`, `test_video_queue.py:30,699,775,915` y `test_video_job.py:26`. Las de sondeo con límite (`wait`) están bien; las de «no ha empezado» (`time.sleep(0.1)` y `0.5` antes de `assert render.started == []` en `test_video_queue.py:775,915` y de `assert not opened.window.closed` en `test_desktop.py:151`) pueden pasar por casualidad si el hilo tarda. El historial lo muestra: `test_video_queue.py` tiene tres arreglos de carreras (`67adf4f`, `f82c60b`, `2e203e5`) y la CI falló dos veces más por ellas (`test_bridge`, el 2026-12-15, y `test_resume_cleans_after_a_real_render`, el 2026-12-16, con `PermissionError` al leer `cola.json`).
  - Ninguna prueba usa `.only`, `.skip` ni `.todo`; las 3 omitidas de `pytest` son `test_end_to_end.py:244` con parámetros sin cubierta (`pytest.skip("Without a cover over the recording.")`, por diseño).
- **Impacto:** falsos fallos en un equipo cargado (como el de quien prueba mientras trabaja) y, con menos probabilidad, en la CI cuando el ejecutor va lento; en el sentido contrario, una espera fija puede dar por buena una condición que debía no cumplirse.
- **Recomendación:** la prueba de 50 ms, medirla de otra forma (contar operaciones, o quitar la aserción de tiempo y dejar la de resultado) o marcarla fuera de la cobertura; fijar `testTimeout` (por ejemplo 15 s) en `vite.config.ts` o repartir los bucles de 1000 envíos; en Python, sustituir las esperas negativas por un evento que confirme que el trabajo ya se ha evaluado, y valorar `pytest-randomly` en una ejecución puntual para confirmar el orden.
- **Relacionado:** —

### AUD-QA-005 · La autoprueba del `.exe` busca los botones por su texto

- **Severidad:** Baja
- **Categoría:** pruebas
- **Esfuerzo:** S
- **Decisión propuesta:** corregir (cuando se toque `self_test.py`)
- **Estado:** confirmado
- **Evidencia:** `self_test.py:41-48` encuentra el botón con `[...document.querySelectorAll('button')].find(item => item.textContent === %s)` y lo usa con «Exportar ZIP», «Elegir vídeo…», «Cambiar carpeta…» y «Generar vídeo» (`self_test.py:146-153`); `_CHOOSE_QUALITY` usa `input[name=quality][value=…]` y `_RENAME` usa `main form input` junto con `location.hash.endsWith('/partido')`. El propio proyecto fija lo contrario (`docs/desarrollo.md`, «Pruebas y aspecto»: localizar por rol, nombre accesible, `aria-*` o `data-testid`, «nunca por clase»). La autoprueba es la única comprobación del `.exe` real (`__main__.py` y 74 de las 120 sentencias de `self_test.py` solo se ejecutan ahí, por eso salen a 0 % y 38 % en `pytest`). El fallo del 2026-12-15 en `smoke-test.ps1` (`'NoneType' object has no attribute 'open'`, `self_test.py:172`) llegó a la CI como una única línea con códigos de color dentro del mensaje de la excepción; el registro no se sube como artefacto.
- **Impacto:** un cambio de texto de un botón, que `CLAUDE.md` pide documentar y es habitual, rompe la CI del `.exe` con un registro difícil de leer y obliga a tocar `self_test.py` aunque el comportamiento sea el mismo.
- **Recomendación:** que esos cuatro controles lleven `data-testid` (o un rol y nombre accesibles fijos) y que la autoprueba los use; subir el registro de la autoprueba como artefacto cuando falle (`if: failure()`).
- **Relacionado:** `AUD-CON-010` (otra comprobación que cubre solo parte).

### AUD-QA-006 · Las acciones se fijan por versión mayor, no hay Dependabot y la CI no audita dependencias

- **Severidad:** Baja
- **Categoría:** CI
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado
- **Evidencia:** `actions/checkout@v7`, `setup-node@v7`, `setup-python@v7`, `upload-artifact@v7` y `download-artifact@v8` (`ci.yml:24,25,43,44`; `openspec.yml:19,20`; `release.yml:19,20,23,41,56,57`): etiquetas móviles, no SHA (`sha_pinning_required: false`). Todas son acciones oficiales de `actions/`. `.github/` solo contiene `workflows/`: no hay `dependabot.yml`. `ci.yml` no ejecuta `npm audit` ni `pip-audit`; la línea base los pasó a mano (0 vulnerabilidades). Node (`24`) y Python (`"3.12"`) sin versión de parche; los ejecutores son `ubuntu-latest` y `windows-latest`.
- **Impacto:** una etiqueta movida (o un `windows-latest` nuevo) cambia lo que se ejecuta sin que lo muestre ningún commit; una dependencia con un fallo conocido solo se detecta si alguien lo comprueba. Riesgo bajo: acciones oficiales y repositorio de una sola persona; el efecto más probable es una CI que se rompe sola, no un ataque.
- **Recomendación:** `dependabot.yml` para `github-actions`, `npm` (`/web`) y `pip` (`/renderer`), con las acciones fijadas por SHA (Dependabot las actualiza con el comentario de la versión); un trabajo `npm audit --omit=dev` y `pip-audit -r requirements.txt` que avise sin bloquear.
- **Relacionado:** `AUD-SEC-WEB-005`, `AUD-SEC-REN-004`.

### AUD-QA-007 · Ningún trabajo tiene `timeout-minutes`

- **Severidad:** Baja
- **Categoría:** CI
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado
- **Evidencia:** ni `ci.yml` ni `release.yml` ni `openspec.yml` definen `timeout-minutes` (por defecto, 360). Duraciones reales de la última CI (2026-12-23): Web 41 s, Renderer 8 min 5 s (de ellos, `pytest` 7 min 24 s), Ejecutable de Windows 2 min, OpenSpec 17-20 s. La suite del `renderer` tarda 11 min 24 s en un equipo local sin carga (y 25 min 55 s con carga) por los renderizados reales con FFmpeg; las más lentas son `test_end_to_end.py` y las de `overlay` e `intro` (hasta 32 s por prueba, según `--durations=25`).
- **Impacto:** si un FFmpeg o una prueba se cuelga, el ejecutor de Windows consume hasta 6 horas de minutos de Actions antes de fallar; el repositorio es público (minutos gratuitos) pero ocupa el ejecutor y retrasa la fusión.
- **Recomendación:** `timeout-minutes: 15` en `web`, `25` en `renderer` y `20` en el empaquetado. Si la suite de Python crece, `pytest-xdist` para repartirla (los renderizados son independientes).
- **Relacionado:** —

### AUD-QA-008 · El `.exe` no se compila de forma reproducible y su suma `sha256` viaja junto al ZIP

- **Severidad:** Baja
- **Categoría:** CI
- **Esfuerzo:** M
- **Decisión propuesta:** aceptar el riesgo (salvo la firma, que decide `AUD-SEC-REN-005`)
- **Estado:** confirmado en lo que no está fijado; por confirmar que dos compilaciones den ZIP distintos
- **Evidencia:** lo que sí está fijado: FFmpeg por versión y `sha256` (`fetch-ffmpeg.ps1:7-9,20-22`), el estudio con `npm ci` y `package-lock.json` (`build.ps1:16`), las dependencias de Python por versión exacta (`requirements*.txt`) y la etiqueta contra `__version__` (`release.yml:27-36`). Lo que no: `pip install -r requirements-build.txt` sin hashes (`build.ps1:33`; `AUD-SEC-REN-004`), `windows-latest` y `python-version: "3.12"` sin parche, la fecha de la versión sale del commit (bien), pero PyInstaller y `Compress-Archive` (`build.ps1:69`) no garantizan un resultado idéntico entre dos compilaciones. **No se compiló dos veces para comprobarlo: la no reproducibilidad está por confirmar.** `release.yml:41-47` y la release v1.4.0 publican `VolleyScore-1.4.0-windows-x64.zip` (93 MB) y `.zip.sha256`; quien puede cambiar uno puede cambiar el otro. Quién publica: la etiqueta la crea quien tenga escritura (ver `AUD-QA-002`) y el workflow solo crea un borrador (`--draft`, `release.yml:67`); la v1.4.0 está publicada por una persona. Secretos usados: ninguno propio; `GH_TOKEN: ${{ github.token }}` con `contents: write` solo en el trabajo `release` (`release.yml:53-54`); `gh api …/actions/secrets` → 0.
- **Impacto:** dos compilaciones del mismo commit no dan el mismo ZIP, así que nadie puede verificar de forma independiente que el `.exe` publicado sale del código; la suma publicada solo detecta una descarga dañada, no una sustitución. Para un programa de uso interno de una persona, riesgo bajo.
- **Recomendación:** documentar en `docs/desarrollo.md` que la suma detecta corrupción y no manipulación; la firma (`AUD-SEC-REN-005`) y una atestación de procedencia de GitHub (`actions/attest-build-provenance`, con `id-token: write` y `attestations: write` solo en el empaquetado) resolverían lo segundo sin cambiar PyInstaller.
- **Relacionado:** `AUD-SEC-REN-004`, `AUD-SEC-REN-005`, `AUD-QA-002`.

### AUD-QA-009 · Reglas del voleibol, importación y `renderer`: cobertura muy alta y pruebas de extremo a extremo reales

- **Severidad:** Informativa
- **Categoría:** pruebas
- **Esfuerzo:** S
- **Decisión propuesta:** descartar (buena práctica ya cumplida)
- **Estado:** confirmado
- **Evidencia:** `renderer`: **94 %** de sentencias (2772, 167 sin cubrir) con 869 pruebas; solo `self_test.py` (38 %, lo recorre el `.exe`) y `__main__.py` (0 %) quedan bajos; `video_job.py` 97 %, `render_job.py` 95 %, `project_package.py` 99 %, `composition.py`, `overlay.py`, `sponsors.py`, `placement.py` y `preflight.py` al 100 %. Estudio: `domain` 99,7 % de líneas y 96,2 % de ramas, `import` 97,8 %, `export` 94,2 %, `storage` 89,9 %. `test_end_to_end.py` y `test_sponsors_end_to_end.py` generan vídeos con FFmpeg real y comprueban fotogramas, instantes y audio; `test_project_package.py::test_truncated_or_altered_at_any_point_never_crashes` recorre el ZIP alterado en cada punto. Las pruebas del estudio leen los mismos `fixtures/` que el `renderer` y `safe-svg.test.ts` lee `safe_svg.py` (contrato entre los dos programas). `smoke-test.ps1` prueba el `.exe` empaquetado sin Python ni FFmpeg en el `PATH`, con una ruta con espacios, tildes y eñes, con la marca de descarga y con un vídeo de 60 s.
- **Impacto:** lo que más importa (marcador, reglas, importación y vídeo) está bien protegido.
- **Recomendación:** mantenerlo; `AUD-QA-003` propone un umbral para `domain` que lo conserve.
- **Relacionado:** `AUD-QA-001`.

### AUD-QA-010 · Las pruebas del estudio no dependen de la zona horaria, del orden ni de instantáneas grandes

- **Severidad:** Informativa
- **Categoría:** pruebas
- **Esfuerzo:** S
- **Decisión propuesta:** descartar (buena práctica ya cumplida)
- **Estado:** confirmado
- **Evidencia:** `TZ=Pacific/Auckland` y `TZ=America/Los_Angeles`: 91 ficheros y 2059 pruebas correctas en ambos. Orden aleatorio (`--sequence.shuffle.tests`, semillas 7 y 2026): 2059 correctas. Una sola instantánea (`published-web.test.ts`), sin `__snapshots__`. Ningún fichero de prueba tiene menos `expect(` que pruebas. `toBeTruthy`/`toBeDefined`/`not.toBeNull` suman 15 usos en los 8 ficheros que más los tienen; los de `presentation-svg.test.ts` comprueban que un texto existe en el SVG (`textOf(…)`), que es lo que se quiere probar; los demás no se revisaron uno a uno. Sin `try/catch` en pruebas, ni `new Date()`, `Date.now()`, `Math.random()` o `randomUUID` sin controlar (`grep`).
- **Impacto:** las pruebas no se rompen solas por la hora, el orden o el entorno.
- **Recomendación:** ninguna.
- **Relacionado:** `AUD-QA-004`.

## Revisado sin hallazgos

- **Permisos de los workflows.** `permissions: contents: read` a nivel de workflow en los tres (`ci.yml:9-10`, `openspec.yml:7-8`, `release.yml:11-12`); `contents: write` solo en el trabajo `release` (`release.yml:53-54`), que solo se ejecuta con etiqueta (`if: github.ref_type == 'tag'`). El permiso por defecto del repositorio es `read` y `can_approve_pull_request_reviews: false`.
- **Secretos y disparadores.** `gh api …/actions/secrets` y `…/variables` → 0. No se usa `pull_request_target`, ni `workflow_run`, ni se interpola contenido de la solicitud de cambios en una orden (`GITHUB_REF_NAME` se usa solo en comparaciones y entre comillas). `npx -y @fission-ai/openspec@2.1.1` está fijado (`openspec.yml:23`).
- **`paths-ignore`.** `openspec/**`, `docs/**` y `**/*.md` (`ci.yml:7`): ninguna prueba lee esas rutas (se comprobó con `grep`: las pruebas leen `renderer/src/.../__init__.py`, `safe_svg.py` y `fixtures/`, que no se ignoran). `release.yml:7` cubre `web/**`, `renderer/**`, `fonts/**` y `fixtures/match.zip`, que es lo que entra en el `.exe`. Matiz: un cambio que solo toque `docs/` u `openspec/` (como este) no ejecuta ni `CI` ni `Ejecutable de Windows`, y `OpenSpec` solo corre si cambia `openspec/**`; «comprobaciones en verde» no significa nada en esos casos. `renderer/bundle/notas.md` (notas de la release) cae en `**/*.md` y no se valida, sin consecuencias.
- **Caché y concurrencia.** `setup-node` con `cache: npm` y `setup-python` con `cache: pip` sobre sus ficheros de dependencias; `concurrency` con `cancel-in-progress` en `ci.yml` y `openspec.yml`. `release.yml` no la tiene y no la necesita.
- **`release.yml`.** La etiqueta se comprueba contra `__version__` y admite sufijo de versión previa; `--verify-tag`, `--draft` y `--prerelease` si hay guion; los artefactos se conservan 7 días y el borrador conserva los ficheros; `if-no-files-found: error`.
- **Pruebas vacías.** No hay pruebas de Vitest sin `expect`, ni `.only`/`.skip`/`.todo`; las 3 omisiones de `pytest` son por diseño (ver `AUD-QA-004`); `test_video_queue.py:669` lleva `skipif(os.name != "nt")`, que no se aplica en Windows ni en la CI.
- **Duplicación de datos de prueba.** No se vio un patrón problemático: `createLiveMatch(` se repite 6 veces en `live-api.test.ts`, pero a través de `newMatch()`; las demás pruebas usan `sample-project.testing.ts` y los ZIP de `fixtures/`.
- **`docs/desarrollo.md`.** Describe las pruebas y la forma de regenerar los ZIP, y es coherente con lo que ejecuta la CI.
