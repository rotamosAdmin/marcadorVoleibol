# Seguridad del estudio y del despliegue (`AUD-SEC-WEB`)

- **Fecha:** 2026-12-23
- **Commit de `main` auditado:** `cd04403` (tras la #343; el código del estudio no ha cambiado desde `a6ad884`, el de la línea base, salvo `web/src/server`, que es del área 3).
- **Alcance:** los 3 ficheros del área 4 en `00-inventario.md` (`vercel.json`, `web/package.json`, `web/package-lock.json`) y, como entradas no fiables, lo que el estudio pinta, importa y guarda: `web/src/components` (`element.ts`, `icons.ts` y los cuatro sitios que insertan un SVG con `DOMParser`), `web/src/domain/{scoreboard,presentation,sponsor}-svg.ts`, `web/src/services/logo-loader.ts`, `web/src/domain/team-logo.ts`, todo `web/src/import/`, `web/src/storage/`, `web/src/app/{routes,live-share,live-take-control,live-match-list}.ts`, `web/src/domain/live-cloud.ts` y `live-import.ts`, `web/index.html` y `web/dist/index.html`. También `docs/despliegue.md` (variables y versiones de prueba) y las cabeceras de la web publicada. La API (`api/`, `web/src/server`) es del área 3 y el estudio dentro del `.exe` (servidor local, WebView2) del área 6: aquí solo se citan.
- **Herramientas y órdenes** (ninguna queda instalada; tras cada una, `git status` solo mostraba `docs/auditoria/`):
  - `gitleaks` 8.30.1, el binario de la línea base con su `sha256` comprobado de nuevo (`d29144de…afc4e` el ZIP, `17157e2e…fcb7c` el `.exe`): `gitleaks detect --source . --redact --no-banner --log-opts="--all" --report-format json --report-path <temporal>` (286 commits, ~4,9 MB, **sin fugas**) y `gitleaks dir . --redact --no-banner` sobre la carpeta de trabajo, con `node_modules`, `dist`, `api/_lib` y `renderer/vendor` (~65 MB, **sin fugas**). `git rev-list --all --count` da 489 y `--no-merges` 286: con `--all` se analizan todos los commits que no son fusiones, también los de ramas ya borradas que sigan en el repositorio local.
  - `npm audit` y `npm audit --omit=dev` (npm 12.2.2, en `web/`): **0 vulnerabilidades**. `npm outdated`: ver `AUD-SEC-WEB-005`. `npm ls --all`: sin errores (el `package-lock.json` cuadra con `package.json` y `node_modules`).
  - `license-checker` 25.0.1: `npx --yes license-checker@25.0.1 --summary`, `--production --csv` y `--onlyAllow "MIT;Apache-2.0;BSD-2-Clause;ISC;BlueOak-1.0.0;BSD-3-Clause"` (en `web/`). Ver `AUD-SEC-WEB-006`.
  - `semgrep` 1.190.0 (el entorno temporal de la línea base), con `PYTHONUTF8=1`: `semgrep --config <conjunto> --metrics off --disable-version-check --quiet --json web/src api vercel.json web/index.html` con `p/javascript`, `p/typescript`, `p/xss` y `p/secrets`. **0 resultados y 0 errores** en los cuatro (279 ficheros; 300 con `p/secrets`). Descarga las reglas del registro, pero no envía código (D8).
  - `curl -sI https://marcador.rotamos.es/` y `curl -sI https://volleyscore-studio.vercel.app/`: una petición normal a la portada, para ver las cabeceras. No se ha probado nada contra la web publicada.
  - `grep -rn "innerHTML\|outerHTML\|insertAdjacentHTML\|document.write\|DOMParser\|createContextualFragment\|srcdoc"` sobre `web/src`, y lectura del código para todo lo demás.

## Resumen

| Severidad | Hallazgos |
|---|---:|
| Crítica | 0 |
| Alta | 0 |
| Media | 1 |
| Baja | 3 |
| Informativa | 3 |

El estudio está bien protegido contra la inyección: todo el texto entra en el DOM como texto, el SVG se genera escapando atributos y contenido, los escudos y logotipos subidos (también los SVG) se convierten en PNG dentro de un `<img>` y la importación valida campo a campo, con un lector de ZIP que limita lo descomprimido y comprueba el CRC. No hay secretos en el historial ni vulnerabilidades en las dependencias. Lo único Medio es que la web no envía ninguna cabecera de seguridad salvo HSTS (`AUD-SEC-WEB-001`): hoy no hay una inyección que aprovechar, pero no hay una segunda barrera si aparece, y cualquier web puede enmarcar la aplicación. Toca decidir en el grupo 10 si se añaden en `vercel.json` (esfuerzo S).

## Hallazgos

### AUD-SEC-WEB-001 · La web no envía cabeceras de seguridad

- **Severidad:** Media
- **Categoría:** seguridad
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado
- **Evidencia:**
  - `vercel.json:1-17`: no tiene `headers`; solo la redirección `/v/:code` y la región.
  - `curl -sI https://marcador.rotamos.es/` (y lo mismo en `volleyscore-studio.vercel.app`): la única cabecera de seguridad es `Strict-Transport-Security: max-age=63072000`, que pone Vercel. No hay `Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options` ni `frame-ancestors`, `Referrer-Policy` ni `Permissions-Policy`.
  - `web/dist/index.html`: un único `<script type="module" src="./assets/…">` y una hoja de estilos, sin código en línea; las fuentes son locales (`web/src/styles/fonts.css`) y las imágenes son `data:` o `blob:` (`scoreboard-svg.ts:959-967`, `teams-view.ts:503`, `share-files.ts:70`). Una política estricta encaja sin tocar el código, salvo lo que haya que comprobar con estilos (ver «Recomendación»).
- **Impacto:** no hay hoy una inyección que aprovechar (ver «Revisado sin hallazgos»). Pero, si un cambio futuro la introdujera, un script inyectado podría leer todo lo del navegador, también los secretos de edición de los partidos en directo guardados en IndexedDB, y usarlos contra la API. Sin `frame-ancestors`, cualquier web puede mostrar la aplicación dentro de un `<iframe>` y engañar con clics (*clickjacking*); lo atenúa que las acciones destructivas piden confirmación en un diálogo (`live-match-list.ts:128`, `confirmDialog`). Sin `nosniff`, un fichero servido con un tipo equivocado podría interpretarse como otro.
- **Recomendación:** añadir en `vercel.json` un bloque `headers` para `/(.*)` con:
  - `Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`. Publicarla antes como `Content-Security-Policy-Report-Only` en una versión de prueba y recorrer las pantallas: los estilos que se ponen con `element.style` están permitidos, pero cualquier atributo `style` dentro de un SVG o de un HTML analizado se bloquearía.
  - `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` (el valor por defecto de los navegadores, ahora explícito) y `Permissions-Policy: camera=(), microphone=(), geolocation=()`.
  - El estudio dentro del `.exe` no pasa por Vercel: su servidor local tendría que enviar la misma política (área 6).
- **Relacionado:** área 6 (servidor local del `renderer`).

### AUD-SEC-WEB-002 · Las versiones de prueba escriben en la base de datos de producción

- **Severidad:** Baja
- **Categoría:** seguridad
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** por confirmar en el panel de Vercel (**Settings → Environment Variables**); está confirmado en la documentación del despliegue, pero no se ha visto el panel (no hay CLI de Vercel en este equipo).
- **Evidencia:** `docs/despliegue.md:47-52`: `KV_REST_API_URL` y `KV_REST_API_TOKEN` (con permiso de escritura) están en *Production* y en *Preview*. `docs/despliegue.md:93`: cada PR obtiene una versión de prueba, protegida con la autenticación de Vercel.
- **Impacto:** el código de un PR, aún sin revisar ni fusionar, se ejecuta en su versión de prueba con el token de escritura de producción; un error en él puede borrar o estropear partidos reales. Las pruebas a mano en una versión de prueba crean partidos reales y gastan la cuota mensual de Upstash (`AUD-API-001`). Solo pueden abrirla las cuentas del equipo `rotamos`, y Vercel no publica por defecto los PR que vienen de un *fork*: no lo puede aprovechar alguien de fuera.
- **Recomendación:** quitar las dos variables de *Preview* y crear otra base de datos de Upstash para las pruebas, o hacer que sin variables la API use el almacén en memoria, como en `npm run dev`. Actualizar `docs/despliegue.md`.
- **Relacionado:** `AUD-API-001`.

### AUD-SEC-WEB-003 · Los nombres de equipos y de jugadoras y jugadores no tienen longitud máxima al importar

- **Severidad:** Baja
- **Categoría:** seguridad
- **Esfuerzo:** S
- **Decisión propuesta:** corregir (agrupado con `AUD-SEC-WEB-004`)
- **Estado:** confirmado (lectura del código; no se ha preparado el paquete)
- **Evidencia:** `web/src/import/project-parser.ts:226` (`name: text` del jugador) y `:349-351` (`name`, `abbreviation` y `shortName` del equipo) aceptan cualquier texto. En cambio, los patrocinadores (`:450-451`), el título del cierre (`:534`) y el partido en directo (`:586`, 100 caracteres) sí tienen máximo. El paquete puede tener hasta 50 MB descomprimidos (`read-package.ts:19`).
- **Impacto:** quien abre un paquete preparado con un nombre de millones de caracteres puede ver su pestaña muy lenta o bloqueada al dibujar el marcador y la alineación, que miden el texto en cada pintado. No afecta a nadie más ni a los datos. En el formulario tampoco hay máximo para el nombre (`teams-view.ts:107` solo lo pone al nombre corto), así que el riesgo es pequeño.
- **Recomendación:** fijar un máximo razonable (por ejemplo, 100 caracteres, como en directo) en el formulario y en el analizador, con un error de importación claro.

### AUD-SEC-WEB-004 · La ruta del logo de un patrocinador no se comprueba al importar

- **Severidad:** Baja
- **Categoría:** contrato
- **Esfuerzo:** S
- **Decisión propuesta:** corregir (agrupado con `AUD-SEC-WEB-003`)
- **Estado:** confirmado
- **Evidencia:** `web/src/import/project-parser.ts:454`: `file` de un patrocinador acepta cualquier texto. El de los escudos es uno fijo por equipo (`:355`, `LOGO_FILES`) y el de las imágenes de la portada se deriva de su id (`:310`). Al escribir se usa siempre `sponsorImageFile(id)` (`domain/package-format.ts:67-71`, `assets/sponsors/<id>.png`).
- **Impacto:** ninguno hoy: en el estudio la ruta solo sirve para buscar una entrada del ZIP (`zip-reader.ts:38`) o una clave del proyecto en disco (`storage/desktop-project-repository.ts:93-95`), nunca para abrir un fichero. El `renderer` no la lee: solo lee `overlay/sponsors/NNNN.svg` con una expresión exacta (`renderer/src/volleyscore_renderer/project_package.py:34`). Es una incoherencia que podría convertirse en un riesgo si algún día se usa la ruta.
- **Recomendación:** exigir `sponsorImageFile(id)` en el analizador, como en los escudos y la portada.
- **Relacionado:** área 7 (formato del paquete).

### AUD-SEC-WEB-005 · Seis dependencias de desarrollo con versión nueva

- **Severidad:** Informativa
- **Categoría:** dependencias
- **Esfuerzo:** S
- **Decisión propuesta:** aceptar el riesgo
- **Estado:** confirmado
- **Evidencia:** `npm outdated` (en `web/`): `@types/node` 24.19.4 (última 26.6.12), `eslint` 10.16.0 → 10.17.0, `globals` 17.15.0 → 17.15.1, `typescript` 6.0.3 (última 7.1.2), `typescript-eslint` 8.75.0 → 8.77.0 y `vite` 8.4.1 → 8.4.5. Las dos dependencias de producción (`@upstash/ratelimit` 2.2.4 y `@upstash/redis` 1.41.1) están al día. `npm audit`: 0 vulnerabilidades. El *lock* (versión 3) tiene 191 paquetes, todos de `registry.npmjs.org` y con `integrity`.
- **Impacto:** ninguno: no hay vulnerabilidades conocidas y nada de esto llega al navegador salvo lo que genera `vite`.
- **Recomendación:** subir las versiones menores en un PR de mantenimiento; `typescript` 7 y `@types/node` 26 son saltos mayores que conviene probar aparte (Node 26 es el actual de Vercel).

### AUD-SEC-WEB-006 · Licencias compatibles; `MPL-2.0` solo en herramientas de compilación

- **Severidad:** Informativa
- **Categoría:** dependencias
- **Esfuerzo:** S
- **Decisión propuesta:** descartar
- **Estado:** confirmado
- **Evidencia:** `license-checker --summary`: MIT 125, Apache-2.0 17, BSD-2-Clause 8, ISC 7, BlueOak-1.0.0 3, BSD-3-Clause 3, MPL-2.0 2, UNLICENSED 1. Las dos `MPL-2.0` son `lightningcss` y su binario de Windows (`lightningcss-win32-x64-msvc@1.33.0`), que usa `vite` para compilar el CSS. `UNLICENSED` es el propio paquete privado (`volleyscore-web@0.0.0`). En producción (`--production`) solo hay MIT (`@upstash/*` y `uncrypto`). Las ocho fuentes TTF que sirve la web son OFL, con su licencia en `fonts/*/OFL.txt`.
- **Impacto:** ninguno: lo que llega al navegador y a la API es MIT u OFL; `lightningcss` no se distribuye.
- **Recomendación:** ninguna.

### AUD-SEC-WEB-007 · El secreto del enlace de edición queda en el historial de quien lo abre

- **Severidad:** Informativa
- **Categoría:** seguridad
- **Esfuerzo:** S
- **Decisión propuesta:** aceptar el riesgo
- **Estado:** confirmado
- **Evidencia:** el enlace de edición lleva el secreto tras el `#` (`web/src/app/routes.ts:110-111`, `#/anotar/<id>?k=<secreto>`), así que nunca llega al servidor ni a la cabecera `Referer`. Al tomar el control, la dirección se cambia por una sin secreto (`live-take-control.ts:57`, `history.replaceState`). Si la persona no lo toma (cancela o el enlace no sirve), la dirección con el secreto sigue en su historial. Los archivos que se descargan o comparten desde «Partidos anteriores» llevan solo el código de lectura, no el secreto (`domain/live-import.ts:96-101`).
- **Impacto:** solo quien ya tiene el dispositivo de quien recibió el enlace podría verlo, y ese enlace ya se le había pasado.
- **Recomendación:** ninguna; si se quiere, quitar `?k=` también al cancelar.

## Revisado sin hallazgos

- **Inyección en el DOM:** el único `innerHTML` es `components/icons.ts:4`, con trazados fijos escritos en el propio fichero; ninguna llamada a `icon()` recibe datos. Todos los elementos se crean con `element()` (`components/element.ts:1-9`), que asigna propiedades y añade el texto como nodos de texto («El texto nunca se interpreta como HTML»). No hay `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval`, `new Function` ni `srcdoc` en `web/src`. Los enlaces (`<a href>`) solo llevan direcciones `#/…` que construye la aplicación; no hay `target="_blank"` ni `window.open`. `semgrep` (`p/xss` incluido) no encuentra nada.
- **SVG generado:** el marcador, la portada, la alineación y los patrocinadores se escriben como texto y se insertan con `DOMParser` en cuatro sitios (`cover-preview.ts:185`, `presentation-preview.ts:82`, `scoreboard-picture.ts:24`, `sponsor-preview.ts:68`). Todos pasan por `tag()` (`domain/scoreboard-svg.ts:936-946`), que escapa los atributos, y `label()` (`:906-933`), que escapa el contenido (`escapeXml`, `:948-954`). Los textos del usuario (nombres de equipos, de jugadoras y jugadores, patrocinadores, lemas, títulos, sede, nota) pasan además por `cleanText` (`:878-883`), que quita los caracteres que XML no admite. Los colores solo pueden ser `#rrggbb` (`project-parser.ts:210`) y la fuente, una de la lista (`:253`, `:640`): ningún valor permite un `url(…)` ni salir del atributo.
- **SVG subidos:** escudos, logotipos de patrocinadores e imágenes de la portada se leen como mucho de 10 MB (`logo-loader.ts:37`), se identifica el tipo por el contenido y no por el nombre (`:41-42`, `team-logo.ts:14`), se decodifican en un `<img>` con una URL `data:`, donde un SVG no ejecuta código ni carga recursos externos, y solo se guarda el PNG redibujado (`:82-102`). En el SVG generado solo aparecen como `<image href="data:image/png;base64,…">` (`scoreboard-svg.ts:959-967`). Nunca se inserta en el DOM un SVG subido.
- **Importación de ZIP:** `import/zip-reader.ts` lee las entradas por nombre, sin cargar el ZIP entero; limita el índice a 16 MB (`:25`) y lo descomprimido a 50 MB por proyecto (`read-package.ts:19`) o 100 MB por biblioteca de patrocinadores (`read-sponsors.ts:14`, con 200 como mucho); deja de leer en cuanto una entrada supera su tamaño declarado (`:113-132`), lo que para las bombas de compresión; comprueba el CRC (`:108`), rechaza nombres repetidos (`:77-78`), cifrado (`:92`) y métodos que no sean *stored* o *deflate* (`:93`). Los nombres de las entradas nunca se usan como rutas del disco en el estudio, así que el *ZIP slip* no aplica (el del `renderer` es del área 6).
- **Datos importados:** `project-parser.ts` construye cada objeto solo con los campos que conoce (`object()`, `:127-135`, con `Object.fromEntries`), así que un campo de más, también `__proto__`, se descarta y no contamina prototipos. Los ids tienen la forma `[\w-]{1,64}` (`:209`), las fechas, la de ISO, y los números, sus rangos. El JSON se decodifica en UTF-8 estricto y un error da un aviso propio (`read-package.ts:85-92`). La versión del formato se comprueba antes que nada y una más nueva se rechaza (`:72-82`). Los PNG del paquete se comprueban por su firma y por que el ancho y el alto coincidan con los declarados y no pasen del máximo (`:136-152`). El proyecto en disco del `.exe` usa el mismo `buildProject` (`storage/desktop-project-repository.ts:87-104`).
- **Enlaces compartidos:** `/v/:code` redirige con un 307 a `/#/ver/:code` dentro del mismo sitio (`vercel.json:7-13`): no es una redirección abierta. El código se normaliza antes de usarlo (`domain/live-cloud.ts:33-36`, `:47-55`); los demás valores de la dirección se comprueban con expresiones exactas (`app/routes.ts:65-89`). Entropía y enumeración de los códigos, en el área 3 («Códigos de lectura»: unos 890 millones y el límite `miss`). El secreto de edición va tras el `#` (`AUD-SEC-WEB-007`).
- **HSTS:** Vercel lo envía con dos años en los dos dominios. No hace falta `includeSubDomains` ni `preload`: `rotamos.es` tiene otros servicios que no son de este proyecto.
- **Secretos:** `gitleaks` no encuentra nada en el historial ni en la carpeta de trabajo. Las credenciales de Upstash solo se leen en el servidor (`web/src/server/vercel.ts:12-13`); en el cliente solo hay `VITE_LIVE_CLOUD_URL`, una dirección pública (`domain/app-info.ts:31`). `.gitignore` excluye `.env` y `.env.*` (`:29-31`) y no hay ningún fichero de ese tipo versionado.
- **Dependencias:** 0 vulnerabilidades con y sin las de desarrollo; el *lock* cuadra (`npm ls --all`), todo viene del registro oficial con `integrity`. Solo dos dependencias de producción, ambas de la API.
- **Datos guardados en el navegador:** IndexedDB guarda los proyectos (con nombres y dorsales de jugadoras y jugadores, que no salen del dispositivo), los partidos en directo (con su secreto de edición) y la biblioteca de patrocinadores; `localStorage`, el id del dispositivo, el tema y los atajos (`storage/`). A la nube solo van los nombres y colores de los equipos y los eventos (`domain/live-cloud.ts:11-17`, `LiveTeam`), y se borran a los 30 días o al eliminar el partido, como dicen el documento funcional y la guía (`docs/guia-de-uso.md:43`). Los partidos que la nube ya no tiene se borran también del dispositivo (`services/live-match-pruner.ts`). Cada proyecto, partido y patrocinador se puede eliminar; no hay un «borrar todo», pero el navegador lo hace al borrar los datos del sitio.
