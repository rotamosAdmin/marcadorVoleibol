# Desarrollo

## Qué hace falta

| | Para | Versión |
|---|---|---|
| Git | Todo | |
| Node.js | La interfaz y el ejecutable | 24 (mínimo 22.12) |
| Python | El programa de Windows | 3.12 |
| PowerShell | El programa y su ejecutable | 7 |
| FFmpeg y ffprobe | Probar y ejecutar el programa desde el código | Con `libx264` |

## La interfaz

Es la de la aplicación de Windows. En un navegador es la web del marcador en directo: anota y sigue partidos, pero no gestiona proyectos ni genera el vídeo.

Desde `web/`:

```bash
npm ci
npm run dev         # servidor local
npm run typecheck
npm run lint
npm test
npm run build       # resultado en web/dist y, las funciones de Vercel, en api/_lib
```

`npm run fixtures` regenera los ZIP de `fixtures/` a partir de `src/format/sample-project.testing.ts`; hay que hacerlo si cambia lo que se exporta. `match-v1.zip` y `match-web.zip`, exportados por versiones anteriores, no se regeneran. El formato del ZIP está en [`formato-proyecto.md`](formato-proyecto.md) y la publicación de la web y las funciones del marcador en directo (`src/server/`), en [`despliegue.md`](despliegue.md). `npm run dev` sirve las funciones de `api/` con una base de datos en memoria.

Las carpetas de `src/` dependen unas de otras en un solo sentido, y `npm run lint` lo comprueba (`layers` en `eslint.config.js`):

| Carpeta | Qué hay | Importa de |
|---|---|---|
| `domain/` | El modelo y las reglas, sin navegador | Nada |
| `util/` | `crc32`, `base64` y `element` | Nada |
| `format/` | Leer y escribir el paquete, los PDF, las imágenes y el partido de la nube | `domain`, `util` |
| `storage/` | Interfaces de los repositorios y sus adaptadores | `domain`, `util`, `format` |
| `services/` | Lo que usa las interfaces: proyectos, importar, la nube, el ejecutable | `domain`, `util`, `format`, `storage` |
| `server/` | La API del marcador en directo | `domain`, `util`, `format` |
| `routes/` | Las direcciones (`#…`) | `domain` |
| `components/` | Piezas de pantalla | Todas las anteriores salvo `server` |
| `app/` | Las vistas y el contexto (`AppContext`), que elige los adaptadores | Todas salvo `server` |

El ejecutable importa por código de la web publicada (`PUBLISHED_WEB_URL` en [`app-info.ts`](../web/src/domain/app-info.ts)). Para probarlo contra `npm run dev`, compila con `VITE_LIVE_CLOUD_URL=http://localhost:5173 npm run build` y vuelve a compilar sin ella al terminar. La política de contenido del programa (`CONTENT_POLICY` en [`local_server.py`](../renderer/src/volleyscore_renderer/local_server.py)) solo deja conectar con la web publicada y con `localhost`: para probar contra otra dirección, como una versión de prueba, añádela allí también.

### Componentes

Los componentes comunes (botones, campos, píldoras, listas agrupadas, interruptores, segmentados, barras y hojas) están en `web/src/styles/components.css`, con su marcado de ejemplo en los comentarios. Con `npm run dev`, <http://localhost:5173/svg-comparison/components.html> los muestra todos con el aspecto nuevo, sin `base.css`; sirve para revisarlos en claro y oscuro (con el tema del sistema) y a distintos anchos.

### Pruebas y aspecto

Cambiar el aspecto no puede obligar a cambiar pruebas. Las pruebas de Vitest se ejecutan en Node; la que necesite DOM (las de las pantallas: `disputed-view`, `timeline-view`, `event-dialog`, `live-import-form`, `queue-panel`, `format-rules-form`, `initial-state-form`…) lo pide con `// @vitest-environment jsdom` en su primera línea. Las que recorran el DOM deben localizar los elementos por su rol y nombre accesible, por atributos `aria-*` o, si no hay otro modo, por `data-testid`. Nunca por clase: las clases son de presentación y pueden cambiar en cualquier momento. `web/src/util/dom.testing.ts` tiene lo común: `installDialogs()` (jsdom no implementa `<dialog>.showModal()`), `labelled`, `groupOf`, `named` y `buttonNamed` para localizar controles, y `type`, `setChecked` y `submit` para usarlos. `web/src/services/desktop.testing.ts` es un escritorio falso con la cola de vídeos en memoria (`FakeVideoDesktop`) para probar el panel «Trabajos pendientes» sin el `.exe`. Cada prueba monta la vista con un `ProjectStore` sobre `MemoryProjectRepository` y comprueba lo que queda guardado, no el DOM por dentro. Por lo mismo, cada control conserva su semántica aunque cambie de aspecto (`role="switch"`, `<fieldset>` con `<legend>`, `aria-current`).

### Cobertura

- **Estudio (`web/`)**: `npm run coverage` ejecuta las pruebas y muestra un resumen (líneas, sentencias, funciones y ramas) de **todos** los ficheros de `src/`, también los que ninguna prueba carga; quedan fuera las pruebas, los `*.testing.ts` y los `*.contract.ts`. `src/domain/` tiene un umbral del 95 % de líneas: si baja, el comando falla. No hay umbral global: la cifra del total es informativa. El detalle por fichero está en `web/coverage/coverage-summary.json`.
- **Renderer (`renderer/`)**: `pytest --cov` (con `pytest-cov`; en `pyproject.toml`, `[tool.coverage]`) muestra la cobertura de `volleyscore_renderer`. Para verla fichero a fichero: `pytest --cov --cov-report=term-missing`.
- **En la CI** el trabajo de la web ejecuta `npm run coverage` en lugar de `npm test`, y los dos trabajos escriben su cobertura en el resumen del flujo (pestaña *Summary* de la ejecución).
- **Pruebas estables**: una prueba no puede depender del reloj ni de esperas fijas. Para medir tiempos no se usa una aserción de milisegundos; para comprobar que algo «no ha empezado» se mira el estado del objeto o se espera a un evento, no a un `sleep`. `vite.config.ts` fija `testTimeout: 15_000` para los equipos cargados.

### Pruebas contra Redis

El almacén y los límites del marcador en directo tienen pruebas de contrato (`live-store.contract.ts` y `rate-limits.contract.ts` en `src/server/`): lo que la API espera de ellos, igual en memoria que en Upstash. `npm test` las ejecuta siempre contra la memoria y, si están `TEST_KV_REST_API_URL` y `TEST_KV_REST_API_TOKEN`, también contra Redis; sin ellas, esas se omiten. En la CI se ejecutan contra un Redis con [`serverless-redis-http`](https://github.com/hiett/serverless-redis-http), que da la misma API HTTP que Upstash.

Para ejecutarlas en local hace falta Docker:

```bash
docker network create volleyscore-test
docker run -d --rm --name volleyscore-redis --network volleyscore-test redis:7
docker run -d --rm --name volleyscore-srh --network volleyscore-test -p 8079:80 \
  -e SRH_MODE=env -e SRH_TOKEN=test_token -e SRH_CONNECTION_STRING=redis://volleyscore-redis:6379 \
  hiett/serverless-redis-http:latest
TEST_KV_REST_API_URL=http://localhost:8079 TEST_KV_REST_API_TOKEN=test_token npm test
```

Y al terminar, `docker stop volleyscore-srh volleyscore-redis` y `docker network rm volleyscore-test`. No hay que usar las credenciales de la base de datos de Upstash de verdad: las pruebas escriben en ella y gastan cuota.

## Capturas del documento funcional

[`documento-funcional.md`](documento-funcional.md) describe cada pantalla con sus capturas, en `capturas/`. Al repetir una, conserva su nombre de archivo.

- **Datos inventados**, nunca los proyectos reales. El programa se arranca desde el código creando `DesktopWindow(carpeta)` (`desktop.py`) con una carpeta temporal; así tampoco choca con la ventana que ya esté abierta.
- **Programa**, a 1264 × 821: con `webview.settings["REMOTE_DEBUGGING_PORT"]` se puede manejar y capturar con Playwright. Para importar por código contra `npm run dev`, compila la interfaz con `VITE_LIVE_CLOUD_URL`.
- **Web**, con `npm run dev`, a 390 × 800 y escala 2.
- En las capturas de página completa, quita antes el `position: sticky` de `.player` y `.preview-screen`: tapa parte del contenido.
- Revisa que no se vean rutas ni nombres personales. Los diálogos de Windows muestran las carpetas del equipo: tápalas.

## Accesibilidad de la web

Para repetir la comprobación de contraste, nombres accesibles y encabezados: con `npm run dev` en marcha, `axe-core` (`npm i puppeteer-core@24 axe-core@4`, en una carpeta aparte) inyectado en Chrome con `axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice'] } })`, en claro y en oscuro (`prefers-color-scheme` y `localStorage['volleyscore.live-theme']`), sobre la portada, `#/anotar`, un partido en directo, `#/patrocinadores`, `#/disputado` y `#/ver/<código>` (que existe y que no). No debe haber infracciones de `color-contrast`, `label-content-name-mismatch` ni `page-has-heading-one`.

## El programa de Windows

Preparación, pruebas, ejecución, estructura, ejecutable y publicación de versiones: [`renderer/README.md`](../renderer/README.md).

## FFmpeg

Se ejecuta como programa aparte. Se busca junto al ejecutable y, si no está, en el PATH.

CI y el ejecutable usan la misma compilación, la `essentials` de <https://www.gyan.dev/ffmpeg/builds/> (GPL 3), fijada con su huella en [`renderer/fetch-ffmpeg.ps1`](../renderer/fetch-ffmpeg.ps1). Para usarla también en local, desde `renderer/`:

```powershell
$ffmpeg = ./fetch-ffmpeg.ps1
$env:PATH = "$ffmpeg\bin;$env:PATH"
```

Para cambiar de versión:

1. Actualizar `$version` y `$sha256` en `fetch-ffmpeg.ps1` (la huella, con `Get-FileHash`).
2. Actualizar la dirección del código fuente en `renderer/bundle/LEEME.txt`.
3. Comprobar que pasan CI y el flujo «Ejecutable de Windows».

Los binarios no se guardan en Git.

## Aviso de uso de Upstash

El plan Free de Upstash tiene 500 000 comandos al mes y 250 MB de datos. Si se agotan, el marcador en directo deja de funcionar (503) hasta el mes siguiente. El flujo `.github/workflows/uso-upstash.yml` (`scripts/aviso-uso-upstash.sh`) consulta cada día las estadísticas de la base con la API de gestión de Upstash (`GET /v2/redis/stats/{id}`: `total_monthly_requests` y `current_storage`) y, si los comandos del mes o el espacio pasan del 60 %, abre una incidencia de aviso con las cifras (o comenta en la que ya esté abierta). GitHub avisa por correo. No gasta comandos de Redis ni hace peticiones a la web publicada.

Secretos del repositorio (Settings → Secrets and variables → Actions). No son los `KV_REST_API_*`:

- `UPSTASH_EMAIL`: el correo de la cuenta de Upstash.
- `UPSTASH_API_KEY`: una clave de la API de gestión (consola de Upstash → Account → Management API → Create API Key).
- `UPSTASH_DB_ID`: el id de la base (consola → la base → Details → Database ID).

Si falta alguno, el flujo falla con un mensaje que lo dice.

Cómo probarlo: Actions → «Aviso de uso de Upstash» → Run workflow. Con el umbral por defecto (60) solo imprime las cifras en el registro. Con un umbral bajo (por ejemplo, 1) abre la incidencia de aviso; ejecutarlo otra vez comenta en esa misma. Se cierra a mano cuando ya no haga falta. Para probarlo en local, sin incidencia: `SOLO_MOSTRAR=1 UPSTASH_EMAIL=… UPSTASH_API_KEY=… UPSTASH_DB_ID=… bash scripts/aviso-uso-upstash.sh` (necesita `curl` y `jq`).

## Cómo se trabaja

Los requisitos y las decisiones de diseño están en `openspec/`, y las tareas, en las incidencias y el tablero de GitHub Projects. Cada incidencia se hace en una rama `feature/N-descripcion` y entra en `main` con un PR que la cierra, con las comprobaciones en verde.

Las comprobaciones dependen de lo que cambie el PR: CI (web y renderer) se omite si solo toca `openspec/`, `docs/`, `scripts/`, `.gitignore` o archivos `.md`; OpenSpec solo se valida si toca `openspec/`; y el ejecutable solo se empaqueta si toca el programa. CI se ejecuta siempre, aunque se salte las pruebas, y termina con el trabajo `ok`, que falla si algo falló y pasa si todo pasó o se omitió: es la comprobación obligatoria para fusionar en `main`.

Al fusionar, CI y OpenSpec se repiten en `main`, con todas las pruebas, para ver un `main` roto en cuanto ocurre. En `main` no se cancela una ejecución por llegar otra: cada commit fusionado necesita su CI en verde para poder publicarse. Las acciones de los flujos están fijadas por SHA y las dependencias se vigilan (ver «Dependencias vigiladas»). Todos los trabajos tienen un tiempo máximo (`timeout-minutes`): 15 minutos la web, 25 el renderer, 20 el empaquetado y 10 OpenSpec.

### Configuración de GitHub

La activa la persona propietaria del repositorio, en Settings. Está activa desde el 26 de diciembre de 2026:

- **Rama `main`** (Branches, protección clásica): la comprobación `ok` de GitHub Actions es obligatoria, también para quien administra el repositorio; no se puede forzar una subida ni borrar la rama, y no se exige revisión. Sin `ok` en verde no se fusiona nada, tampoco un PR de Dependabot, y una subida directa a `main` se rechaza. Si alguna vez hiciera falta fusionar con `ok` en rojo, se desactiva un momento «Do not allow bypassing the above settings» y se vuelve a activar.
- **Etiquetas `v*`** (Rules → Rulesets, «Etiquetas de versión»): solo el rol de administración puede crearlas, moverlas y borrarlas.

Para comprobarlo:

```bash
gh api repos/rotamosAdmin/marcadorVoleibol/branches/main/protection --jq .required_status_checks.contexts
gh api repos/rotamosAdmin/marcadorVoleibol/rulesets --jq '.[] | [.name, .target, .enforcement] | @tsv'
```

El primero da `["ok"]` si la protección es de rama clásica; si se hizo con un ruleset, aparece en el segundo con destino `branch`, y la regla de etiquetas, con destino `tag`.

### Dependencias vigiladas

- **Dependabot** (`.github/dependabot.yml`) revisa cada semana las acciones de GitHub, `web/` (npm) y `renderer/` (pip), y abre un PR por ecosistema con las actualizaciones menores y de parche juntas. Esos PR no son incidencias del tablero: se revisan, se comprueba que CI pasa y se fusionan o se cierran.
- **Acciones fijadas por SHA**: en los flujos, cada `uses:` lleva el commit completo y la versión en un comentario (`actions/checkout@3d3c… # v7`). Dependabot actualiza las dos cosas. Para fijar una nueva a mano: `gh api repos/<dueño>/<acción>/commits/<etiqueta> --jq .sha`.
- **Auditoría**: el trabajo `audit` de CI ejecuta `npm audit --omit=dev` y `pip-audit -r renderer/requirements.txt`. Avisa (anotación amarilla en el resumen del flujo) pero no bloquea ni cuenta para `ok`.

### Subir una dependencia de Python

`renderer/requirements.in`, `requirements-dev.in` y `requirements-build.in` tienen solo las dependencias directas; los `requirements*.txt` se generan de ellos con todas las indirectas y la huella SHA-256 de cada fichero. Cada instalación (`build.ps1`, CI) usa `pip install --require-hashes`: si un paquete descargado no coincide con su huella, la instalación falla.

Para subir una versión (o cuando Dependabot proponga una), cambia la versión en el `.in` y regenera, desde `renderer/` y con Python 3.12 en Windows (los `.txt` dependen de la plataforma: `colorama`, `pywin32-ctypes`…). El orden importa, porque los otros dos usan `requirements.txt` como restricción:

```powershell
py -3.12 -m venv $env:TEMP\pip-tools; & $env:TEMP\pip-tools\Scripts\pip install pip-tools
foreach ($n in "", "-dev", "-build") {
    & $env:TEMP\pip-tools\Scripts\pip-compile --generate-hashes --strip-extras --allow-unsafe --no-header `
        --annotation-style=line --output-file "requirements$n.txt" "requirements$n.in"
}
```

Después, `ruff check`, `pytest` y `./build.ps1` deben pasar. Si Dependabot abre un PR que cambia solo un `.in` (o un `.txt` sin huellas coherentes), regenera los tres `.txt` con la orden anterior en la misma rama.

### Publicar una versión

Los pasos están en [`renderer/README.md`](../renderer/README.md#publicar-una-versión). El flujo «Ejecutable de Windows», con una etiqueta `v*`, empieza comprobando que el commit de la etiqueta está en `main` y que CI ha pasado en él; si no, falla sin empaquetar ni crear la release. Por eso hay que esperar a que CI termine en verde en `main` antes de crear la etiqueta. Si se creó antes de tiempo, basta con volver a ejecutar el flujo fallido desde Actions (Re-run jobs) cuando CI esté en verde.

Junto al ZIP se publica `VolleyScore-…-windows-x64.zip.sha256`, con su suma SHA-256. Garantiza que el ZIP descargado es el mismo que subió el flujo, sin cortes ni cambios por el camino, siempre que la suma se lea de la release (y no de la misma copia que se quiere comprobar). No garantiza quién lo hizo: el ejecutable no está firmado, y la suma está en el mismo sitio que el ZIP. Tampoco que dos compilaciones del mismo commit den el mismo ZIP: no son reproducibles (fechas, orden de los ficheros), así que la suma cambia en cada compilación. Para comprobarla en Windows:

```powershell
(Get-FileHash VolleyScore-1.4.0-windows-x64.zip -Algorithm SHA256).Hash.ToLower()
Get-Content VolleyScore-1.4.0-windows-x64.zip.sha256
```

### Recorrido automático del tablero

`bash scripts/recorrer-tablero.sh [N]`, desde la raíz en Git Bash, hace hasta `N` incidencias de Ready (5 por defecto), una tras otra. Cada una va en una sesión nueva de Claude Code con el modelo de su título (`[OPUS]` u `[SONNET]`). La sesión deja el trabajo en commits y la descripción del PR en `.recorrido/pr-N.md`. El script sube la rama, abre el PR, espera a la CI y, si pasa, fusiona, mueve la incidencia a Done y pasa a Ready lo que quede desbloqueado.

- Si la CI falla, hay un intento para arreglarla. Si vuelve a fallar, el PR se cierra (la rama se puede restaurar desde él).
- Las tareas que solo se comprueban a mano no paran la incidencia: se fusiona igual, quedan sin marcar en `tasks.md` y en el PR, y la incidencia lleva la etiqueta `prueba-manual`. Para ver lo que queda por probar, filtrar las incidencias cerradas por esa etiqueta.
- Un requisito previo que se pueda hacer en el repositorio (archivar un cambio de OpenSpec, por ejemplo) se hace en el mismo PR.
- Solo lo que necesita una decisión, algo externo o un secreto queda con la etiqueta `necesita-persona` y un comentario, y el recorrido sigue con la siguiente. Para que vuelva a entrar, quitar la etiqueta.
- Si se acaba el límite de uso de Claude, el recorrido se para. Si se acaba la cuota de la API de GitHub, espera a que se renueve.
- Cada sesión tiene como mucho 150 turnos (`MAX_TURNS=… bash scripts/recorrer-tablero.sh` lo cambia).
- Si el script borra una rama sin fusionar, apunta su commit en `.recorrido/ramas-borradas.txt`, para poder recuperarla con `git branch <rama> <commit>`.
- El resumen, con el coste de cada incidencia, está en `.recorrido/registro.tsv`, y la salida de cada sesión, en `.recorrido/`.
