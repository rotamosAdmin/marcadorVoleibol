# Contrato y coherencia (`AUD-CON`)

- **Fecha:** 2026-12-23
- **Commit de `main` auditado:** `ae13aad`. `web/`, `renderer/` y `fixtures/` no han cambiado desde él.
- **Alcance:** los 50 ficheros del área 7 en `00-inventario.md`: `fixtures/`, `docs/*.md`, `README.md`, `CLAUDE.md`, `renderer/README.md`, `openspec/specs`, `openspec/config.yaml`, `scripts/compare_svg.py` y `web/svg-comparison/`. Para comparar se leyeron también los dos lados del contrato: lo que escribe el estudio (`web/src/export/export-project.ts`, `web/src/domain/package-format.ts`, `sponsor-svg.ts`, `sponsor-pieces.ts`, `timeline.ts`, `presentation.ts`) y lo que lee el `renderer` (`project_package.py`, `safe_svg.py`, `placement.py`, `sponsors.py`, `rasterizer.py`, `storage.py`), el puente (`web/src/services/desktop.ts` frente a `bridge.py`), la API en directo (`web/src/server/live-api.ts`, `rate-limits.ts`) y las pruebas que unen los dos programas (`web/src/export/fixtures.test.ts`, `safe-svg.test.ts`, `web/src/domain/scoreboard-placement.test.ts`, `renderer/tests/test_project_package.py`, `test_placement.py`, `test_end_to_end.py`).
  - Fuera: los cambios archivados de `openspec/changes/archive/` (solo se miró cuál está sin archivar), la calidad de las pruebas (área 8) y la medida del producto en ejecución (área 9).
  - **`openspec/specs` y `docs/` se revisaron por muestreo.** Son 22 especificaciones con 284 requisitos y unas 4.700 líneas, y 2.000 líneas de documentación. Se comprobaron de forma mecánica todos los mensajes citados entre «» y todas las capturas citadas. A mano, los valores numéricos y los límites de `project-import-export`, `renderer-project-reader`, `sponsor-overlays`, `sponsor-library`, `live-sharing`, `volleyball-rules` (formato, reglas, estado inicial, versión del paquete) y `match-presentation`, y cada afirmación de `formato-proyecto.md`, `despliegue.md`, `desarrollo.md`, `README.md` y el principio de `guia-de-uso.md`. El resto de requisitos de interfaz (`scoreboard-designer`, `cover-editor`, `interface-design`, `app-home`, `live-scoring`…) no se recorrió escenario por escenario.
- **Herramientas y órdenes** (tras cada una, `git status` solo mostraba `docs/auditoria/`):
  - `scripts/compare_svg.py`, del repositorio, en un entorno virtual temporal de la sesión con Python 3.12.4, `resvg_py` 0.5.0 (la de `renderer/requirements.txt`), `pillow` 13.0.0 y `numpy` 2.5.5, Node 24.22.1 y el navegador Chromium instalado: `python scripts/compare_svg.py <carpeta de la sesión>`, desde la raíz.
  - Comparaciones con la consola: nombres de los métodos de `Bridge` (`bridge.py`) frente a los de `PythonApi` (`desktop.ts`); capturas citadas en `docs/*.md` frente a las de `docs/capturas/`; mensajes entre «» de `problemas-frecuentes.md`, `guia-de-uso.md` y `documento-funcional.md` buscados en `web/src` y `renderer/src`; `metadata/version.json` de cada ZIP de `fixtures/`; `git log` de cada captura.
  - `gh repo view oianer/marcadorVoleibol --json nameWithOwner,visibility`, para comprobar adónde lleva la dirección antigua.
  - Lectura del código para todo lo demás.

## Resumen

| Severidad | Hallazgos |
|---|---:|
| Crítica | 0 |
| Alta | 0 |
| Media | 0 |
| Baja | 9 |
| Informativa | 5 |

El contrato entre los dos programas está bien cuidado. Los paquetes de `fixtures/` los generan las pruebas del estudio y los leen las del `renderer`: cada versión del esquema, de la 3 a la 7, tiene el suyo. La lista de elementos y atributos SVG admitidos se lee de `safe_svg.py` en una prueba del estudio. La colocación tiene casos compartidos. Y el marcador que dibuja resvg es igual al del navegador en los 144 casos de `compare_svg.py`. Los límites del `renderer` están por encima de lo que el estudio deja configurar, con una excepción: con muchos patrocinadores, la barra o el logo fijo pasan del ancho máximo y el vídeo no se genera, con un mensaje que no lo explica (`AUD-CON-001`). Además, nada comprueba que los dos programas conozcan la misma versión del esquema (`AUD-CON-002`).

En la documentación, lo importante es lo que lee la persona usuaria. La guía dice que el repositorio es privado, pero es público, y enlaza a la cuenta antigua (`AUD-CON-004`). `despliegue.md` no recoge lo cambiado en la #343 (`AUD-CON-003`). `formato-proyecto.md` contradice a `desarrollo.md` sobre qué hace la web con los proyectos (`AUD-CON-005`). En las especificaciones, el cambio de la #343 está terminado sin archivar (`AUD-CON-007`) y la versión del esquema está repartida en tres requisitos (`AUD-CON-006`). Todos los hallazgos son de esfuerzo S.

## Hallazgos

### AUD-CON-001 · Con muchos patrocinadores, la barra o el logo fijo superan el ancho que admite el `renderer`, sin aviso

- **Severidad:** Baja. Hacen falta decenas de patrocinadores en una misma pieza, y lo normal son unos pocos. Pero, si pasa, el vídeo no se genera y el mensaje no dice por qué.
- **Categoría:** contrato
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado leyendo el código de los dos lados. El ancho se calculó con las constantes de `sponsor-svg.ts`; no se generó un proyecto así.
- **Evidencia:**
  - `renderer/src/volleyscore_renderer/project_package.py:41` fija `_MAX_PIECE_SIDE = 100_000`, y `:419-420` y `:433` rechazan una pieza de imágenes o una tira más anchas. El error es el genérico «El archivo overlay/timeline.json del proyecto no es válido. Vuelve a intentarlo.» (`_invalid`).
  - `web/src/domain/sponsor-svg.ts:197-219` (`drawTickerStrip`) suma, por patrocinador, el logo (hasta 3 × 0,7 × alto), el hueco del lema (0,35 × alto), el lema y el hueco final (1 × alto), con `TICKER` en `:41`. Con la barra a 200 de alto (el máximo, `sponsor-pieces.ts:29`) y lemas de 80 caracteres (el máximo), cada patrocinador ocupa unas 3.900 unidades: a partir de unos 26 se pasa de 100.000. Sin lemas, unos 160. El logo fijo en fila (`sponsor-svg.ts:126-141`) a 400 de alto pasa con unos 85 logos apaisados.
  - Ni el estudio ni la importación limitan los patrocinadores de un proyecto (`web/src/import/project-parser.ts:579`; solo la biblioteca, 200, en `read-sponsors.ts:15`), y en `web/src` nada conoce ese límite: `grep 100_000|100000|MAX_PIECE` no da resultados fuera de las pruebas.
- **Impacto:** el proyecto se exporta y se encola, pero el vídeo falla con un mensaje que manda «volver a intentarlo», y volver a intentarlo no sirve.
- **Recomendación:** llevar el límite al estudio: en `sponsor-pieces.ts`, un aviso de la pieza que impida generar (como los solapes) cuando su tamaño, calculado con `sponsorPieceSize` o la tira, supera 100.000 unidades, con el texto «Demasiados patrocinadores en la barra: quita alguno o sus lemas». Una prueba del estudio que lea `_MAX_PIECE_SIDE` de `project_package.py`, como hace `safe-svg.test.ts` con `safe_svg.py`.
- **Relacionado:** —

### AUD-CON-002 · Nada comprueba que el estudio y el `renderer` conozcan la misma versión del esquema

- **Severidad:** Baja. Hasta hoy, cada versión nueva ha venido con su paquete en `fixtures/` y una prueba del `renderer` que lo lee (`friendly.zip` la 4, `cover-over.zip` la 5, `sponsors.zip` la 6, `all-sets.zip` la 7), así que el olvido se habría notado. Es una costumbre, no una comprobación.
- **Categoría:** contrato
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado
- **Evidencia:** `web/src/domain/package-format.ts:18` (`SCHEMA_VERSION = 7`) y `renderer/src/volleyscore_renderer/project_package.py:24` (`SCHEMA_VERSION = 7`) son dos constantes independientes. `grep SCHEMA_VERSION` en las pruebas solo encuentra `web/src/import/import-project.test.ts:302`, que prueba la versión siguiente en el estudio. La prueba del ejecutable publicado (`self_test.py`, en `release.yml`) usa `fixtures/match.zip`, de la versión 3.
- **Impacto:** si una función nueva sube el estudio a la 8 y no se añade su paquete de prueba, el ejecutable rechaza los vídeos de los proyectos que la usen («El paquete se creó con una versión posterior de Marcador»), aunque el estudio y el `renderer` vayan en el mismo `.exe`.
- **Recomendación:** una prueba del estudio que lea `SCHEMA_VERSION` y `MIN_SCHEMA_VERSION` de `project_package.py`, como `safe-svg.test.ts` con `safe_svg.py`, y compruebe que la del `renderer` es la del estudio y que la mínima es la 3 (`VERSION_OF.base`).
- **Relacionado:** —

### AUD-CON-003 · `despliegue.md` no recoge el borrado ni los límites de la #343

- **Severidad:** Baja. Es documentación para quien mantiene el servicio, pero es la que se consulta cuando algo falla.
- **Categoría:** documentación
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado
- **Evidencia:**
  - La tabla de `docs/despliegue.md:25-31` no tiene `DELETE /api/matches/<id>`, que existe en `web/src/server/live-router.ts:12-14` y `live-api.ts:194-215` (204, 403, 429). Tampoco recoge el 429 y el 503 que dan `PUT /api/matches/<id>` y el relevo (`live-api.ts:139`, `:162`, `:169`, `:187`, `:314`; `despliegue.md:28-29` solo dice 200, 400, 403 y 409).
  - `despliegue.md:41` dice «Por IP […]: 10 partidos creados por hora; 60 lecturas por minuto» y los códigos que no existen. `web/src/server/rate-limits.ts:13-32` cuenta por red (IPv6 por `/64`, D5 de `endurecer-api-en-directo`) y tiene además `createAll` (60 partidos al día en toda la web), `write` (900 envíos o relevos por hora y red) y `delete` (30 por hora). La #343 actualizó `documento-funcional.md:277`, pero no `despliegue.md` (su `tasks.md`, tarea 1.7).
- **Impacto:** quien investigue un 429 o un 503 desde `despliegue.md` no encontrará las reglas que los producen, ni el tope global que puede dejar sin partidos nuevos a toda la web.
- **Recomendación:** añadir `DELETE` a la tabla, poner los códigos que da cada ruta y sustituir la línea de límites por la lista de `LIMITS`, contados por red, con el tope global y su motivo (no llenar los 250 MB de la base de datos).
- **Relacionado:** `AUD-API-001` (#343), `AUD-CON-007`

### AUD-CON-004 · La guía dice que el repositorio es privado y enlaza a la cuenta antigua

- **Severidad:** Baja. El enlace funciona porque GitHub redirige, pero lo que se dice ya no es cierto.
- **Categoría:** documentación
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado
- **Evidencia:** `docs/guia-de-uso.md:13`: «En la [página de versiones](https://github.com/oianer/marcadorVoleibol/releases) […]. El repositorio es privado: hace falta una cuenta de GitHub con acceso, o que alguien que lo tenga te pase el ZIP». `gh repo view oianer/marcadorVoleibol --json nameWithOwner,visibility` devuelve `{"nameWithOwner":"rotamosAdmin/marcadorVoleibol","visibility":"PUBLIC"}`.
- **Impacto:** quien quiere descargar el programa cree que necesita una cuenta o que alguien le pase el ZIP. Si alguien ocupa un día el nombre `oianer` en GitHub, el enlace deja de llevar a las versiones.
- **Recomendación:** enlazar a `https://github.com/rotamosAdmin/marcadorVoleibol/releases` y quitar la frase del repositorio privado. Si el repositorio público no es intencionado, decidirlo aparte, porque no es una cuestión de documentación.
- **Relacionado:** `AUD-CON-009`

### AUD-CON-005 · `formato-proyecto.md` contradice a `desarrollo.md` sobre los proyectos en el navegador

- **Severidad:** Baja
- **Categoría:** documentación
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado
- **Evidencia:**
  - `docs/formato-proyecto.md:130-132` («En el navegador») describe el almacén de proyectos de IndexedDB como si se usara, y `:190` dice que «La web publicada se quedó en la versión 2: no abre paquetes de la 3».
  - `docs/desarrollo.md:15` y `docs/despliegue.md:3` dicen que la web «no gestiona proyectos». En el código, la portada de la web es la del directo (`web/src/app/app.ts:81-83`) y no hay forma de crear ni importar un proyecto. Pero el navegador sigue abriendo con `IndexedDbProjectRepository` (`web/src/main.ts:39`) los que ya estaban guardados, si se llega a `#/proyecto/<id>` (`app.ts:186`).
  - La «web publicada» de la línea 190 es la de diciembre que exportó `fixtures/match-web.zip` (`published-web.test.ts:6`), no la de <https://marcador.rotamos.es>, que se publica con cada fusión en `main`.
- **Impacto:** quien lea el formato cree que la web actual guarda proyectos y que se quedó en la versión 2. Lo cierto es que no gestiona proyectos y que solo los conserva y migra si quedaron de antes.
- **Recomendación:** en `formato-proyecto.md`, decir que «En el navegador» solo se conserva lo que se guardó con las versiones anteriores, y reescribir la línea 190 en pasado («la primera web publicada, de la que viene `match-web.zip`, usaba la versión 2»). Si no hace falta conservar esos proyectos, que el área 2 decida si se quita el repositorio de IndexedDB del navegador.
- **Relacionado:** —

### AUD-CON-006 · El requisito «Versión de esquema» solo enumera las versiones 3, 4 y 5

- **Severidad:** Baja. No hay contradicción: las versiones 6 y 7 están en otros requisitos.
- **Categoría:** documentación
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado
- **Evidencia:** `openspec/specs/project-import-export/spec.md:34-35` dice «la 3 si no usa nada posterior, la 4 si es un amistoso y la siguiente libre si tiene una portada personalizada». La 6 (piezas de patrocinio) está en `sponsor-overlays/spec.md:134-143` y la 7 (todos los sets), en `volleyball-rules/spec.md:265-275`. El código (`package-format.ts:21-55`) y `formato-proyecto.md:3` tienen la lista completa.
- **Impacto:** quien añada la versión 8 a partir de la especificación de importar y exportar no ve que ya hay una 6 y una 7.
- **Recomendación:** que el requisito de `project-import-export` tenga la lista completa, de la 3 a la 7, con el motivo de cada una, y que los otros dos lo citen. Se puede hacer como delta en el próximo cambio que toque el formato.
- **Relacionado:** `AUD-CON-002`

### AUD-CON-007 · El cambio `endurecer-api-en-directo` está terminado y sin archivar

- **Severidad:** Baja
- **Categoría:** documentación
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado
- **Evidencia:** `openspec/changes/archive/2026-12-24-endurecer-api-en-directo/tasks.md` tiene sus ocho tareas marcadas y la #343 está cerrada. Su delta (`specs/live-sharing/spec.md`, «Abuso» con los escenarios «Envíos falsos», «Varias pistas en la misma wifi», «Muchos partidos nuevos» y «Partido demasiado grande») no está en `openspec/specs/live-sharing/spec.md`, cuyo «Abuso» solo tiene «Probar códigos» y «Seguimiento normal».
- **Impacto:** la especificación principal no dice que haya límites de escritura ni un tope global de partidos nuevos, que hoy sí existen.
- **Recomendación:** archivarlo (`openspec archive endurecer-api-en-directo`) en un PR propio, o junto al del informe general.
- **Relacionado:** `AUD-CON-003`

### AUD-CON-008 · «Una sola ventana» del programa no está especificado ni documentado

- **Severidad:** Baja
- **Categoría:** documentación
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado
- **Evidencia:** `renderer/src/volleyscore_renderer/single_instance.py` (usado en `app.py:49`) hace que abrir el programa por segunda vez traiga al frente la ventana que ya estaba abierta, porque dos podrían sobrescribir el mismo proyecto (G4). Ni `openspec/specs/windows-desktop-app/spec.md` ni `documento-funcional.md` ni `problemas-frecuentes.md` lo dicen (se buscó «una sola», «ya está abierta», «otra copia», «segunda»).
- **Impacto:** es un comportamiento visible (al hacer doble clic otra vez no se abre nada nuevo) sin requisito que lo proteja de que un cambio lo quite.
- **Recomendación:** un requisito en `windows-desktop-app` («Una sola ventana», con el escenario de abrirlo dos veces) y una línea en el apartado 4.1 de `documento-funcional.md`.
- **Relacionado:** —

### AUD-CON-009 · `CLAUDE.md` y `despliegue.md` siguen nombrando la cuenta `oianer`

- **Severidad:** Baja. Funciona porque GitHub redirige y porque `gh auth token --user oianer` es el nombre de la sesión de `gh`, no el del dueño del repositorio.
- **Categoría:** documentación
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado
- **Evidencia:** `CLAUDE.md:9` (`gh issue view N -R oianer/marcadorVoleibol`) y `:28` («El repositorio es de la cuenta `oianer`»); `docs/despliegue.md:95` («Si la aplicación de Vercel pierde el acceso a `oianer/marcadorVoleibol`»). El repositorio es `rotamosAdmin/marcadorVoleibol` (orden de `AUD-CON-004`), y `scripts/estado.sh` ya usa `--owner rotamosAdmin`.
- **Impacto:** las órdenes que siguen `CLAUDE.md` dependen de la redirección, y crear un PR con `-R oianer/marcadorVoleibol` falla.
- **Recomendación:** en `CLAUDE.md`, `-R rotamosAdmin/marcadorVoleibol` y «El repositorio es de `rotamosAdmin`; el token, el de la sesión `oianer` de `gh`»; en `despliegue.md:95`, el nombre nuevo.
- **Relacionado:** `AUD-CON-004`

### AUD-CON-010 · `compare_svg.py` da 144 de 144 iguales, pero solo cubre el marcador y no se cita en la documentación

- **Severidad:** Informativa
- **Categoría:** contrato
- **Esfuerzo:** S
- **Decisión propuesta:** aceptar el riesgo
- **Estado:** confirmado
- **Evidencia:** la orden de arriba termina con «144 de 144 iguales»: 4 tipografías × marcador horizontal y apilado × 6 variantes (normal, plano, adornado, tiempo muerto, sets y final) × 720, 1080 y 2160, todos por debajo del 0,5 % de píxeles fuera de tolerancia que admite el script. `web/svg-comparison/main.ts` solo dibuja el marcador: no la portada, la alineación, las piezas de patrocinio ni la pantalla final. `docs/desarrollo.md` cita `svg-comparison/components.html`, pero no el script ni cuándo ejecutarlo. No lo ejecuta la CI, porque necesita un navegador y `numpy`.
- **Impacto:** que la portada o una pieza se vean distintas en el vídeo que en la vista previa solo lo descubriría quien mire el vídeo. Lo que sí está protegido es que el `renderer` acepte esos SVG (`safe-svg.test.ts`).
- **Recomendación:** una línea en `desarrollo.md` («si cambia el dibujo del marcador o una tipografía, `python scripts/compare_svg.py <carpeta>`») con sus dependencias. Ampliarlo a la portada y a las piezas solo si llega a verse alguna diferencia.
- **Relacionado:** —

### AUD-CON-011 · La colocación está repetida a propósito, con casos comunes

- **Severidad:** Informativa (buena práctica que ya se cumple)
- **Categoría:** duplicidad
- **Esfuerzo:** S
- **Decisión propuesta:** aceptar el riesgo
- **Estado:** confirmado
- **Evidencia:** `renderer/src/volleyscore_renderer/placement.py` repite el cálculo de `web/src/domain/scoreboard-placement.ts` (lo dice su primera línea), y los 23 casos de `fixtures/placement.json` los comprueban `scoreboard-placement.test.ts` y `renderer/tests/test_placement.py`, también el redondeo de las mitades hacia arriba. Es la única lógica repetida entre los dos programas. El resto (reglas, estados, fundidos de las piezas, pantallas) solo existe en un lado: el estudio calcula y el `renderer` lee la línea de tiempo (`formato-proyecto.md`, «sin aplicar reglas de voleibol»). Los fundidos de `sponsors.py:138-170` solo los tiene el `renderer`: la vista previa del estudio no los anima.
- **Impacto:** ninguno mientras se añadan casos al fichero común cuando cambie la colocación.
- **Recomendación:** ninguna.
- **Relacionado:** —

### AUD-CON-012 · Lo que dibuja el estudio para el vídeo se comprueba con la lista de `safe_svg.py`

- **Severidad:** Informativa (buena práctica que ya se cumple)
- **Categoría:** contrato
- **Esfuerzo:** S
- **Decisión propuesta:** aceptar el riesgo
- **Estado:** confirmado
- **Evidencia:** `web/src/export/safe-svg.test.ts:18-30` lee `_ELEMENTS`, `_ATTRIBUTES` y `_PNG_MAX_SIDE` de `safe_svg.py`, y prueba el marcador con los dos acabados, la portada con cada plantilla y cada fondo, la alineación, las seis piezas, la tira y la pantalla final. La función `rejections` (`:41-75`) vuelve a escribir en TypeScript las reglas de `check_svg` (raíz, tamaño, `url(#…)` solo en el relleno de un `rect`, cabecera del PNG): es una segunda copia, aunque las listas no se dupliquen. Los demás límites que lee el `renderer` están por encima de los del estudio: pantallas y portada encima hasta 30 s (`project_package.py:37`; en el estudio, de 3 a 30 s), fundido de la portada de 500 ms, el de las piezas de 500, por debajo de 5.000 (`:44`), la barra hasta 1080 de alto (el estudio, 200), escala de 0,01 a 100 y estados en orden estricto (`timeline.ts:136` quita los posteriores a `endMs`). El puente coincide: `PythonApi` (`desktop.ts:182`) usa los 24 métodos públicos de `Bridge`, ni uno más ni uno menos.
- **Impacto:** si cambia una regla de `check_svg` que no es una lista, hay que cambiar también `rejections`.
- **Recomendación:** ninguna.
- **Relacionado:** `AUD-CON-001`, `AUD-CON-002`

### AUD-CON-013 · Un mensaje citado en `problemas-frecuentes.md` no es literal

- **Severidad:** Informativa
- **Categoría:** documentación
- **Esfuerzo:** S
- **Decisión propuesta:** aceptar el riesgo
- **Estado:** confirmado
- **Evidencia:** `docs/problemas-frecuentes.md:157` cita «Hace falta conexión a internet», y el mensaje es «Para importar por código hace falta conexión a internet. Comprueba la conexión y vuelve a intentarlo.» (`web/src/components/live-import-form.ts:22`). Los demás mensajes entre «» de `problemas-frecuentes.md`, `guia-de-uso.md` y `documento-funcional.md` están en el código, salvo los que son plantillas con datos («¿Cerrar el set 18-15?», «Vídeo · 3 en pausa») y el aviso de pantalla completa, que es de Chrome.
- **Impacto:** quien busque el texto exacto en la página no lo encuentra al principio de la frase.
- **Recomendación:** citar el principio real la próxima vez que se toque esa página.
- **Relacionado:** —

### AUD-CON-014 · Capturas completas; el pie de algunas muestra versiones anteriores

- **Severidad:** Informativa
- **Categoría:** documentación
- **Esfuerzo:** S
- **Decisión propuesta:** aceptar el riesgo
- **Estado:** confirmado
- **Evidencia:** las 119 capturas citadas en `docs/*.md` existen y no hay ninguna sin citar. Las más antiguas, `exe-51` a `exe-55` (diálogos de Windows, 2026-12-10) y `web-26`, `web-27` y `web-31` (2026-12-15 y 16), siguen correspondiendo a lo que describe el documento: las tres de la web tienen ya el aspecto del rediseño, comparadas con `web-06` y `web-28`. Las de la portada del programa que cambió la #320 se repitieron en ese PR, y `exe-01-inicio.png`, que no se repitió, sigue valiendo. El pie, en cambio, muestra «v1.3.0» en `exe-01` y «v1.3.2» en `exe-38`, mientras que el documento describe la 1.4.0 (`documento-funcional.md:3`).
- **Impacto:** ninguno en lo que se explica.
- **Recomendación:** ninguna. Al repetir una captura, se actualizará sola.
- **Relacionado:** —

## Revisado sin hallazgos

- **Formato del paquete, campo a campo.** `TimelineFile` (`package-format.ts:107-135`) frente a `_read` (`project_package.py:251-299`): nombres y patrones de archivo (`overlay/frames` de 4 a 6 cifras, el estudio usa 4 y crece si hace falta; `intro`, `layers` y `sponsors` de 4), campos opcionales (`layers`, `sponsors` y `closing` faltan si no hay; `transparent` solo si es `true`), `sources` con SHA-256 de los dos archivos de origen, `renderable` y `problems` con el mensaje para la persona usuaria, y `match.name` obligatorio en los dos lados.
- **Versiones y compatibilidad hacia atrás.** El estudio escribe la más baja que sirve (`packageVersion`) y lee de la 1 a la 7 con `migrations.ts`; el `renderer` admite de la 3 a la 7. `metadata/version.json` de `fixtures/`: `match-v1` 1, `match-web` 2, `match`, `incomplete`, `last-set` y `presentation` 3, `friendly` 4, `cover-over` 5, `sponsors` 6 y `all-sets` 7. Así lo describen `formato-proyecto.md` y los requisitos.
- **`fixtures/`.** `fixtures.test.ts` comprueba que los ocho paquetes generados tienen el mismo contenido que los guardados y que se vuelven a importar igual. El `renderer` lee `match`, `incomplete`, `last-set`, `presentation`, `friendly`, `cover-over`, `sponsors`, `all-sets` y `match-v1` (para rechazarlo); `match-web` lo importa el estudio. `placement.json` lo leen los dos.
- **Proyectos en el disco.** `storage.py` guarda el JSON tal cual y la interfaz lo valida y migra, como dice «En el disco» de `formato-proyecto.md`.
- **Tipografías.** El estudio mide con las de `fonts/` y el `renderer` dibuja con esas mismas, sin las del sistema (`rasterizer.py:24`, `:117-125`); sin ellas, el `renderer` se niega a dibujar.
- **`openspec/specs`, en lo muestreado.** `renderer-project-reader` (validación, lectura sin extraer nada, que es más estricta que el escenario de la ruta maliciosa, y avisos del vídeo); límites y valores por defecto de `sponsor-overlays` frente a `PIECE_LIMITS` y `createSponsorPiece` (`sponsor-pieces.ts:17-35`, `:51-115`); `sponsor-library` (200 patrocinadores, lema de 80); `live-sharing` («Eliminar de la nube», «Borrado automático» con su mensaje en `follow-view.ts:63-67`, «Datos publicados» frente a `despliegue.md:37`); `volleyball-rules` (formato, 25/15 y 2, de 0 a 5 tiempos muertos, versión del paquete con todos los sets); `match-presentation` (14 deportistas, de 3 a 30 s). No se encontraron requisitos que el código incumpla ni especificaciones que se contradigan, salvo lo que no se ha archivado (`AUD-CON-007`).
- **`README.md`, `renderer/README.md` y `desarrollo.md`.** Las órdenes de `npm` coinciden con `web/package.json`; las condiciones de las comprobaciones (CI se omite con solo `openspec/`, `docs/` o `.md`; el ejecutable solo si cambia el programa) coinciden con `ci.yml` y `release.yml`; la abreviatura al importar del directo son las tres primeras letras sin espacios, en mayúsculas (`live-import.ts:149`), como dice la guía.
- **`documento-funcional.md`, `guia-de-uso.md` y `problemas-frecuentes.md`, en lo muestreado.** Mensajes y capturas (`AUD-CON-013`, `AUD-CON-014`); límites de la API en directo en `documento-funcional.md:277`, ya actualizados por la #343.
