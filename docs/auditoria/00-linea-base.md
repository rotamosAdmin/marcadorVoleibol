# Línea base y herramientas

- **Fecha:** 2026-12-22 (herramientas y `semgrep`/`gitleaks` repasados el 2026-12-23).
- **Commit de `main` auditado:** `a6ad884` (`a6ad884780d2ba8b06c5f094ac34dc91b6f0fc02`), árbol limpio.
- **Equipo:** Windows 11 Pro, Node 24.22.1, npm 12.2.2, Python 3.12.4 (entorno temporal; el sistema trae 3.11, 3.12, 3.14 y 3.15), FFmpeg 8.1.2 *essentials* de `renderer/vendor`.
- **Qué es esto:** el estado de las comprobaciones que ya tiene el proyecto, para saber si un cambio posterior las rompe, y qué herramientas de `design.md` (D3) funcionan aquí. Nada de lo que sigue es un hallazgo: las cifras de las herramientas son pistas sin confirmar.

Las áreas 2-9 parten de estos datos y no repiten la línea base: anotan su commit y, si `main` ha cambiado, solo lo que difiera.

## 1. Línea base de las comprobaciones actuales

Mismas órdenes que `.github/workflows/ci.yml`. Todas pasan en `main`.

### Estudio (`web/`)

| Comprobación | Orden (en `web/`) | Resultado | Tiempo |
|---|---|---|---:|
| Tipos | `npm run typecheck` (`tsc --noEmit`, TypeScript 6.0.3) | Correcto | 20 s |
| Lint | `npm run lint` (`eslint .`, ESLint 10.16.0, `typescript-eslint` 8.75.0) | Sin avisos | 18 s |
| Pruebas | `npm test` (`vitest run`, Vitest 5.1.2) | 91 ficheros, **2051 pruebas, todas correctas** | 30 s |
| Build | `npm run build` (`tsc` + `vite build` 8.4.1 + `build:api`) | Correcto | 11 s |

Tras ejecutarlo, `git status` queda limpio (`dist/` y `api/_lib/` están en `.gitignore`).

Tamaños del build (sin comprimir / gzip): `index-*.js` 349,22 kB / 122,20 kB; `index-*.css` 79,72 kB / 14,27 kB; `index.html` 0,52 kB; **8 fuentes TTF de 102 a 421 kB** (suman unos 2,0 MB); `api/_lib/server.mjs` (API empaquetada) 314,36 kB / 60,04 kB.

### `renderer`

| Comprobación | Orden (en `renderer/`, Python 3.12.4, dependencias de `requirements-dev.txt`) | Resultado | Tiempo |
|---|---|---|---:|
| Lint | `ruff check` (ruff 0.17.6) | `All checks passed!` | segundos |
| Pruebas | `python -m pytest -q` (pytest 9.2.0) | **869 correctas, 3 omitidas**, 0 fallos | 11 min 24 s |

Notas:

- Las pruebas del `renderer` tardan más de 11 minutos en este equipo (hay renderizados reales con FFmpeg). Es dato para el área 8 (tiempo de CI) y el 9.
- Las 3 omitidas: el código tiene dos `skip`, en `renderer/tests/test_end_to_end.py:244` («sin cubierta sobre la grabación») y `renderer/tests/test_video_queue.py:669` (`skipif` fuera de Windows, que aquí no aplica). No se repitió la ejecución con `-rs` para ver la causa exacta de las 3; queda **por confirmar** en el área 8.
- FFmpeg se puso en el `PATH` desde `renderer/vendor/ffmpeg-8.1.2-essentials_build/bin`, como hace la CI con `fetch-ffmpeg.ps1`. El `ffmpeg` global del equipo es una compilación *full* de la misma versión.

### Otros flujos de CI (no se ejecutan en local)

`openspec.yml` (validación estricta de OpenSpec) y `release.yml` (publicación) no se reproducen en la línea base; los revisa el área 8.

## 2. Herramientas de análisis (D3)

Criterio de D2: ninguna queda instalada en el proyecto. Las de npm se lanzan con `npx --yes <herramienta>@<versión>`; las de Python, desde dos entornos virtuales temporales fuera del repositorio (uno con las dependencias del `renderer`, otro solo con las herramientas) y las que no están en npm ni PyPI, descargadas a una carpeta temporal. `semgrep` se ejecuta con `--metrics off` (D8). Tras cada una, `git status` solo mostraba `docs/auditoria/`.

Leyenda: ✅ funciona · ⚠️ funciona con una salvedad · «Sin probar» y la tabla final dicen lo que falta.

### Estudio y API

| Propósito | Herramienta y versión | Estado | Orden exacta | Resultado en la línea base |
|---|---|---|---|---|
| Duplicidades | `jscpd` 5.4.4 | ✅ | `npx --yes jscpd@5.4.4 web/src api --reporters console --silent --ignore "**/*.test.ts"` (desde la raíz) | 26 clones exactos, 249 líneas (0,75 %) en 201 ficheros |
| Código muerto y exportaciones | `knip` 6.57.0 | ✅ | `npx --yes knip@6.57.0 --no-progress` (en `web/`; sale con código 1 si hay hallazgos) | 1 fichero sin uso, 30 exportaciones sin uso, 30 tipos exportados sin uso, 1 exportación duplicada (`importIcon\|downloadIcon` en `components/icons.ts`) |
| Reglas estrictas, complejidad y tamaño | `eslint` 10.16.0 + `typescript-eslint` 8.75.0 (`strictTypeChecked`, más `complexity` 15, `max-lines-per-function` 80, `max-lines` 600) | ⚠️ | `npx eslint -c <config-temporal> "src/**/*.ts" -f json` (en `web/`). La configuración temporal vive fuera del repositorio e importa `typescript-eslint` y `globals` desde `web/node_modules`; incluye los ficheros de prueba | 1409 avisos en 274 ficheros. Los mayores: `no-non-null-assertion` 504, `restrict-template-expressions` 343, `no-confusing-void-expression` 223, `max-lines-per-function` 85, `require-await` 70, `complexity` 19, `max-lines` 9. Mucho es ruido de estilo: el área 2 lo confirma leyendo el código |
| Vulnerabilidades de dependencias | `npm audit` (npm 12.2.2) | ✅ | `npm audit` (en `web/`) | 0 vulnerabilidades |
| Dependencias desactualizadas | `npm outdated` | ✅ | `npm outdated` (en `web/`) | 6 con versión nueva: `@types/node` (24.19.4, última 26.6.12), `eslint`, `globals`, `typescript` (6.0.3, última 7.1.2), `typescript-eslint`, `vite` (8.4.1, última 8.4.5) |
| Licencias | `license-checker` 25.0.1 | ✅ | `npx --yes license-checker@25.0.1 --summary` (en `web/`) | MIT 125, Apache-2.0 17, BSD-2-Clause 8, ISC 7, BlueOak-1.0.0 3, BSD-3-Clause 3, MPL-2.0 2, UNLICENSED 1 (el propio paquete privado, por confirmar) |
| Análisis de seguridad | `semgrep` 1.190.0 | ✅ | `semgrep --config p/javascript --metrics off --disable-version-check web/src api` y lo mismo con `p/typescript`; en Windows hace falta `PYTHONUTF8=1` | 0 hallazgos (74 reglas en 279 ficheros, por cada conjunto). Descarga las reglas del registro, pero no envía código |
| Secretos en el historial | `gitleaks` 8.30.1 | ✅ | `gitleaks detect --source . --redact --no-banner --report-format json --report-path <temporal>` | 281 commits analizados, **sin fugas**. Binario oficial de GitHub, descargado a una carpeta temporal con la suma `sha256` comprobada (`d29144de…afc4e`). `git rev-list --count HEAD` da 479: gitleaks no cuenta las fusiones; el área 4 lo confirma con `--log-opts="--all"` |
| Cobertura | `@vitest/coverage-v8` 5.1.2 | ⚠️ | En una **copia temporal** de `web/` (`git archive HEAD web fixtures renderer/src/volleyscore_renderer`) con `npm ci` y `npm i --no-save @vitest/coverage-v8@5.1.2`: `npx vitest run --coverage --coverage.reportOnFailure=true --coverage.reporter=text-summary`. No se instala en `web/` porque el paquete no está entre sus dependencias | Sentencias 77,24 %, ramas 79,64 %, funciones 77,63 %, líneas 77,90 % |
| Peso del paquete | `vite build` | ✅ | `npm run build` | Ver tamaños en la sección 1 |
| Accesibilidad y rendimiento | Lighthouse 13.9.1 (incluye reglas de `axe-core`) con Chrome del equipo | ✅ | `npx --yes lighthouse@latest http://localhost:4173/ --only-categories=accessibility,performance --chrome-flags="--headless=new" --output=json` contra `npx vite preview --port 4173` | Portada: rendimiento 0,98, accesibilidad 0,95 |

Salvedades:

- La **cobertura** necesita la copia temporal, y falla una prueba: `web/src/domain/logo-palette.test.ts:108` («calcula la paleta de un escudo de 1024 px en menos de 50 ms») mide 68 ms con la instrumentación. Es una prueba que depende del reloj y de la máquina: pista para el área 8 (calidad de las pruebas). Sin instrumentar, pasa.
- Las pruebas `web/src/export/safe-svg.test.ts` leen `renderer/src/volleyscore_renderer/safe_svg.py`: el estudio y el `renderer` comparten comportamiento a través de un fichero de pruebas (áreas 7 y 8). Por eso la copia temporal necesita esa carpeta.
- **`axe-core` por separado** (CLI o inyectado en un navegador controlado) no se probó: Lighthouse ya ejecuta sus reglas sobre la portada. El área 9 decide si necesita recorrer más pantallas (Anotar, Diseño, Vídeo) con Playwright o con un script propio de la sesión.
- Lighthouse analiza una página cada vez, y solo la portada es una URL directa; las demás pantallas hay que abrirlas dentro de la aplicación.

### `renderer`

| Propósito | Herramienta y versión | Estado | Orden exacta | Resultado en la línea base |
|---|---|---|---|---|
| Lint ya existente | `ruff` 0.17.6 | ✅ | `ruff check` (en `renderer/`) | Sin avisos |
| Reglas más estrictas | `ruff check --select ALL` | ✅ | `ruff check --select ALL --statistics --no-cache renderer/src` | 552 avisos (57 con corrección automática); mucho es estilo y documentación: el área 5 filtra el ruido |
| Tipado informativo | `mypy` 2.5.0 | ✅ | `mypy --ignore-missing-imports src` (en `renderer/`) | 24 errores en 11 de 29 ficheros (por ejemplo `self_test.py:183`, argumentos que pueden ser `None`) |
| Código muerto | `vulture` 2.16 | ✅ | `vulture src --min-confidence 80` | 3 pistas, todas en `local_server.py` (parámetros que exige la firma de `BaseHTTPRequestHandler`: probables falsos positivos) |
| Complejidad y mantenibilidad | `radon` 6.0.1 | ✅ | `radon cc src -a` y `radon mi src` | 359 bloques, complejidad media A (3,22); 14 con complejidad C o peor, 2 de ellos D (`probe_video` en `video_info.py`, 24, y `composition_filter` en `overlay.py`, 21) y 5 métodos de `VideoJobs` (`_restored` 19, `_prepare` 16, `_restore` 14, `_queue_warnings` 12, `_reorder` 11); `video_job.py` es el único módulo con mantenibilidad C (el resto, A) |
| Dependencias vulnerables | `pip-audit` 2.10.1 | ⚠️ | `pip-audit -r requirements.txt --no-deps --disable-pip` | Sin vulnerabilidades conocidas. Con `--no-deps` porque `requirements.txt` ya fija también las indirectas; avisa de que no hay hashes. `requirements-build.txt` (PyInstaller) no se pasó: lo hace el área 6 |
| Licencias | `pip-licenses` 6.0.2 | ⚠️ | `pip-licenses --python <entorno-del-renderer> --format=csv` | Funciona. `--summary` imprime textos de licencia enteros (no sirve); varios paquetes salen como `UNKNOWN` (por ejemplo `clr_loader`), a revisar a mano en el área 6 |
| Análisis de seguridad | `bandit` 1.9.4 | ✅ | `bandit -q -r src` (en `renderer/`) | 11 avisos (6 bajos, 5 medios, 0 altos). Pistas sin confirmar para el área 6: `subprocess` en `ffmpeg_tools.py:5,59,87` (B404/B603), análisis de XML con `xml.etree` en `rasterizer.py:6,36,61,107` y `safe_svg.py:6,30` (B405/B314), `assert` en `video_job.py:560` (B101) y una dirección de enlace en `webview2.py:30` (B104) |
| Análisis de seguridad | `semgrep` 1.190.0 | ✅ | `semgrep --config p/python --metrics off --disable-version-check renderer/src` | 0 hallazgos (151 reglas en 29 ficheros) |
| Cobertura | `pytest-cov` 7.1.0 | ⚠️ | `python -m pytest --cov=volleyscore_renderer --cov-report=term` (en `renderer/`, con el entorno temporal). **Escribe `renderer/.coverage` en la carpeta de trabajo**: ejecutar con `COVERAGE_FILE=<carpeta temporal>/.coverage` o borrarlo después | Probado con 2 ficheros de pruebas (44 correctas, 58 s): funciona. La cobertura completa no se ejecutó (11 min); la lanzará el área 8 |
| Duplicidades | `jscpd` o `pylint` | Sin probar | — | `jscpd` ya está validado sobre TypeScript; el área 5 lo ejecutará sobre `renderer/src` (`--format python`) o usará `pylint --disable=all --enable=duplicate-code` |

### No disponibles o no probadas

| Herramienta | Motivo |
|---|---|
| Docker (`gitleaks` en contenedor) | Docker Desktop está instalado, pero su motor no estaba en marcha; no hizo falta, se usó el binario. |
| `axe-core` suelto, Playwright | No se probó (ver salvedades). No hay Playwright en el proyecto ni se instaló. |
| WebView2 | Las mismas páginas servidas por el `renderer` se auditarán con Lighthouse en el área 9; la ventana nativa no se automatiza. |

## 3. Cómo repetirlo

1. Entorno del `renderer`: `py -3.12 -m venv <temporal>/venv-renderer`, `pip install -r renderer/requirements-dev.txt`.
2. Entorno de herramientas: `py -3.12 -m venv <temporal>/venv-tools`, `pip install pip-audit bandit vulture radon pip-licenses mypy semgrep`.
3. `gitleaks`: binario de <https://github.com/gitleaks/gitleaks/releases> en una carpeta temporal, con su `sha256` comprobado contra `checksums.txt`.
4. Las herramientas de npm, con `npx --yes <herramienta>@<versión>` (versiones de la tabla).
5. Después de cada ejecución, `git status` solo puede mostrar `docs/auditoria/` (y, en el grupo 10, `openspec/changes/`).
