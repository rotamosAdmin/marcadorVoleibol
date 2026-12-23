# `renderer`: arquitectura y calidad (`AUD-REN`)

- **Fecha:** 2026-12-23
- **Commit de `main` auditado:** `8ba0d47`. El código de `renderer/` no ha cambiado desde `a6ad884`, el de la línea base (`git diff --stat a6ad884 HEAD -- renderer` vacío).
- **Alcance:** los 29 módulos de `renderer/src/volleyscore_renderer` (4.533 líneas) asignados al área 5 en `00-inventario.md`, con atención especial a `video_job.py` (790) y `project_package.py` (529). Para seguir el flujo se leyeron también, sin auditarlos, `renderer/tests/conftest.py`, `renderer/build.ps1` (llamada a PyInstaller) y `web/src/services/desktop.ts` (el otro lado del puente). Lo que es de seguridad (ZIP, SVG, argumentos de FFmpeg, servidor local, `unblock.py`, empaquetado) se ha mirado solo en lo que toca a la arquitectura: lo revisa el área 6. La duración y el consumo de un vídeo de referencia son del área 9.
- **Herramientas y órdenes** (entorno virtual temporal con Python 3.12.4 en la carpeta de la sesión, fuera del repositorio; tras cada una, `git status` solo mostraba `docs/auditoria/`):
  - `radon` 6.0.1: `radon cc src -s -n C`, `radon cc src -a -s`, `radon mi src -s` y `radon raw` sobre los dos módulos grandes (en `renderer/`).
  - `vulture` 2.16: `vulture src --min-confidence 60`.
  - `mypy` 2.5.0: `mypy --ignore-missing-imports src`.
  - `ruff` 0.17.8: `ruff check --select ALL --statistics --no-cache src`.
  - `pylint` 4.2.1: `pylint --disable=all --enable=duplicate-code --min-similarity-lines=5 src/volleyscore_renderer`.
  - `jscpd` 5.4.4: `npx --yes jscpd@5.4.4 renderer/src --format python --reporters console --silent --min-lines 5 --min-tokens 40` (desde la raíz).
  - Prueba manual de `AUD-REN-002`: un script de la sesión lanza un proceso hijo con `subprocess.Popen` y `CREATE_NO_WINDOW`, como `run_ffmpeg`; se mata el padre con `Stop-Process -Force` y se comprueba si el hijo sigue vivo.
  - Lectura del código para todo lo demás: responsabilidades, dependencias, hilos, temporales, errores, registros y proveedores.

## Resumen

| Severidad | Hallazgos |
|---|---:|
| Crítica | 0 |
| Alta | 0 |
| Media | 3 |
| Baja | 9 |
| Informativa | 5 |

El `renderer` está bien hecho: sin ciclos, con el modelo del proyecto (`project_package.py`, `placement.py`) libre de proveedores, la ventana tras el protocolo `Host`, `resvg` en un solo módulo, la cola con un solo cerrojo bien documentado y la generación que, ante un error o una cancelación, no deja ningún fichero. Lo importante es lo que pasa **cuando el programa no se cierra bien**: si se mata o se cae, FFmpeg sigue generando por su cuenta (`AUD-REN-002`) y la carpeta temporal, que con «Lento» en 4K puede ocupar varios GB, se queda para siempre (`AUD-REN-003`). La otra decisión es de arquitectura: FFmpeg no está tras una interfaz, sino repartido en ocho módulos que mezclan cálculo puro con texto de filtros (`AUD-REN-001`); cambiarlo sería un esfuerzo L, pero se propone solo separar lo puro, no abstraer FFmpeg.

## Hallazgos

### AUD-REN-001 · FFmpeg repartido en ocho módulos, mezclado con cálculos puros

- **Severidad:** Media. No Alta, aunque cambiar FFmpeg sea L (D5): el modelo del proyecto no depende de él, y lo acoplado es la composición del vídeo, que es precisamente lo que hace FFmpeg; una interfaz no bajaría ese esfuerzo, porque cambiar de herramienta obliga a reescribir la composición. El informe general puede subirla si lo considera.
- **Categoría:** arquitectura
- **Esfuerzo:** M (separar lo puro); L (sustituir FFmpeg)
- **Decisión propuesta:** corregir solo la separación de lo puro
- **Estado:** confirmado
- **Evidencia:**
  - Ejecutar FFmpeg está bien aislado en `ffmpeg_tools.py:53-136` (`run_tool`, `run_ffmpeg`), pero sus argumentos y filtros se escriben en `composition.py:81-164` (`Encoding.args`, `mp4_args`), `overlay.py:23-27,64,111-190` (`KEEP_TIMESTAMPS`, `composition_filter`), `intro.py:13,40,50,82-106`, `sponsors.py:42-43,74,85-87`, `image_list.py:12-19` (listas `ffconcat`), `video_info.py:14,115-135` (`LOCAL_ONLY`, `ffprobe`) y `result_check.py:38-40,64,108`.
  - `composition.py` junta el cálculo puro del peso máximo (`estimate_limit`, `_option`, `available_video_bps`, `analysis_bytes`, líneas 194-361) con `mp4_args`; por eso `video_job.py:19-28`, que solo quiere `QUALITIES` y `estimate_limit`, importa a través de `composition.py:12-13` `overlay` e `intro`, y con ellos `rasterizer` y `resvg_py`. Además, `original_bytes` (`composition.py:210-211`) lee el disco desde el cálculo.
  - `sponsors.py:138-170` (`frames_changes`, cuándo se ve cada logotipo y sus fundidos) es lógica pura en el mismo fichero que los filtros `overlay` del mismo patrocinador (`sponsors.py:42-43,85-87`).
  - `FFmpegTools` (`ffmpeg_tools.py:22-25`) es solo un par de rutas: no hay puerto ni implementación en memoria, y 10 ficheros de `renderer/tests` necesitan el FFmpeg real (`tests/conftest.py:14-16`). La línea base mide 11 min 24 s para `pytest`.
- **Impacto:** cambiar de herramienta de vídeo (PyAV, GStreamer, un codificador por hardware) obliga a tocar ocho módulos, unas 1.400 líneas. Más inmediato: las reglas que no dependen de FFmpeg (peso máximo, propuesta de tamaño, fundidos de patrocinadores) no se pueden probar ni reutilizar sin él, y cualquier prueba de esos módulos arrastra a `resvg` y FFmpeg.
- **Recomendación:** no crear una abstracción de FFmpeg (sería sobrecarga: solo hay uno). Sacar a módulos propios lo puro: el cálculo del peso de `composition.py` (por ejemplo, `size_limit.py`, que reciba el tamaño del original en vez de leerlo) y `frames_changes` de `sponsors.py`; dejar `composition`, `overlay`, `intro`, `sponsors`, `image_list`, `video_info` y `result_check` como la capa que habla con FFmpeg, nombrada así en el `README.md` del `renderer`, y que `video_job.py` no la importe para las calidades. Probar lo puro sin FFmpeg acorta la suite (área 8).
- **Relacionado:** pruebas lentas y sin dobles de FFmpeg, en el área 8 (`AUD-QA`); argumentos y textos de usuario en filtros, en el área 6 (`AUD-SEC-REN`).

### AUD-REN-002 · Si el programa se mata o se cae, FFmpeg sigue generando

- **Severidad:** Media
- **Categoría:** errores
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado (que el proceso hijo sobrevive, con la prueba manual; lo que hace después, leyendo el código)
- **Evidencia:**
  - `ffmpeg_tools.py:85-109`: `run_ffmpeg` lanza FFmpeg con `subprocess.Popen` y solo lo para en el `finally` (`process.kill()`), es decir, si Python sigue vivo. No se usa un *Job Object* de Windows con `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE`, ni hay nada equivalente.
  - Prueba manual: con `Popen` y `CREATE_NO_WINDOW`, tras `Stop-Process -Force` del padre, el hijo (`PING`) seguía vivo dos segundos después y hubo que pararlo a mano.
  - `video_job.py:495-496` y `668-672`: al volver a abrir, se intenta borrar el `.partial.mp4` que quedó en `cola.json`; si FFmpeg sigue escribiéndolo, Windows no deja borrarlo y solo queda en el registro (`_delete`, `video_job.py:675-679`). El mismo vídeo vuelve a la cola, el primero (`video_job.py:449-450`), y se genera otra vez mientras el FFmpeg huérfano sigue con el anterior.
- **Impacto:** quien cierra Marcador desde el Administrador de tareas, o si el programa se cae (pythonnet y WebView2 son código nativo), se queda con un FFmpeg invisible usando toda la CPU durante lo que dure el vídeo (hasta media hora o más por set) y con un `.partial.mp4` de varios GB en la carpeta de destino que nadie borra. Si vuelve a abrir Marcador y reanuda, compiten dos codificaciones. No hay pérdida de datos del proyecto.
- **Recomendación:** meter cada proceso de FFmpeg y ffprobe en un *Job Object* con `KILL_ON_JOB_CLOSE`, creado por `ffmpeg_tools.py` (con `ctypes`, como ya hacen `single_instance.py` y `keep_awake.py`), para que Windows lo pare cuando muere Marcador. Fuera de Windows, no hacer nada. Probarlo con un proceso hijo y matando al padre, como la prueba manual.
- **Relacionado:** `AUD-REN-003`.

### AUD-REN-003 · Los temporales de una generación interrumpida no se borran nunca

- **Severidad:** Media
- **Categoría:** errores
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado leyendo el código; el tamaño real de la carpeta lo medirá el área 9
- **Evidencia:**
  - `render_job.py:212`: cada vídeo trabaja en `tempfile.TemporaryDirectory(prefix="volleyscore-", ignore_cleanup_errors=True)`, en `%TEMP%`, con las imágenes del marcador y, con «Lento», el análisis de la primera pasada (`composition.py:49-56`: «Some GB for a set in 4K»; `render_job.py:270-274`).
  - Esa carpeta solo se borra al salir del `with`. Tras un corte de luz, un cierre forzado o un fallo nativo, se queda: el único sitio que limpia restos al abrir es `VideoJobs._restore` (`video_job.py:459-469`), que solo mira la carpeta `cola` y el `.partial.mp4`. `grep "volleyscore-"` no encuentra ninguna otra referencia a ese prefijo en `src/`.
  - Con `ignore_cleanup_errors=True`, si el antivirus o un FFmpeg todavía vivo (`AUD-REN-002`) bloquea un fichero, la carpeta también se queda, sin una línea en el registro.
- **Impacto:** cada interrupción puede dejar en el disco del sistema desde unos MB hasta varios GB, que se acumulan sin que la persona usuaria lo sepa; con el disco del sistema lleno, `space_shortage` (`render_job.py:112-138`) empieza a avisar de falta de espacio temporal sin que se entienda por qué.
- **Recomendación:** al arrancar la cola (en `_restore`, que ya limpia restos), borrar las carpetas `%TEMP%/volleyscore-*` que queden: solo hay una ventana a la vez (`single_instance.py`), así que ninguna está en uso; excluir el autotest si se lanza a la vez, o darle otro prefijo. Registrar cuando la limpieza de `TemporaryDirectory` falla en vez de callarlo.
- **Relacionado:** `AUD-REN-002`; disco temporal, en el área 9 (`AUD-PRF`).

### AUD-REN-004 · `video_job.py` hace de todo

- **Severidad:** Baja (no hay errores ni retrasos atribuibles a su tamaño: 9 commits, todos de funciones nuevas)
- **Categoría:** complejidad
- **Esfuerzo:** M
- **Decisión propuesta:** corregir (agrupado con `AUD-REN-001` si se hace un cambio del `renderer`)
- **Estado:** confirmado
- **Evidencia:**
  - `radon mi`: `video_job.py` es el único módulo con mantenibilidad **C (0,00)**; los otros 28, A. Tiene 646 líneas de código y 5 de los 14 bloques con complejidad C o peor: `_restored` 19, `_prepare` 16, `_restore` 14, `_queue_warnings` 12, `_reorder` 11.
  - Junta cinco responsabilidades: la cola y su hilo (`VideoJobs`, `video_job.py:167-617`); la persistencia de `cola.json` con su validación (`_Job.saved`, `_save`, `_restore`, `_restored`, `_read_saved`, líneas 139-157, 432-507, 652-665); la forma de los datos para JavaScript, con nombres `camelCase` (`_Job.details`, `_limit_details`, `_option_details`, líneas 115-137, 757-776); comprobaciones sueltas que usa el puente y no la cola, con una caché global propia (`check_video`, `check_limit`, `_probe_cached`, `_probed`, líneas 682-754); y el nombre del fichero de salida (`output_name`, `_file_name`, `_RESERVED`, líneas 60, 779-790).
- **Impacto:** cualquier cambio de la cola (por ejemplo, otro formato de `cola.json`) obliga a leer 790 líneas; las piezas puras (nombre de salida, validación de `cola.json`) solo se prueban a través de `VideoJobs`.
- **Recomendación:** dividirlo sin cambiar el comportamiento: `queue_file.py` (leer y escribir `cola.json`, con `_restored` como validador que devuelva un `_Order`), `output_name.py` (o junto a `storage.py`, ver `AUD-REN-006`), y llevar `check_video`, `check_limit` y la caché a `preflight.py` o a un módulo del puente. La forma `camelCase` puede quedarse en `bridge.py`, que es el adaptador hacia JavaScript.
- **Relacionado:** `AUD-REN-001`.

### AUD-REN-005 · La detección de PyInstaller está repetida en cinco módulos

- **Severidad:** Baja
- **Categoría:** arquitectura
- **Esfuerzo:** S
- **Decisión propuesta:** corregir (agrupado)
- **Estado:** confirmado
- **Evidencia:** `getattr(sys, "frozen", False)` o `sys._MEIPASS` en `build_info.py:22-24`, `desktop.py:36-37`, `ffmpeg_tools.py:30-31`, `rasterizer.py:118-120` y `unblock.py:18`. Cada uno resuelve a su manera la carpeta del programa o la de sus datos (`interface`, `fonts`, `build-info.json`, `ffmpeg.exe`); `mypy` marca `desktop.py:37` (`Module has no attribute "_MEIPASS"`).
- **Impacto:** cambiar de empaquetador (Nuitka no tiene `_MEIPASS`) o de estructura de carpetas obliga a tocar cinco módulos y es fácil olvidar uno: las fuentes, por ejemplo, fallarían solo en el `.exe`. Esfuerzo del simulacro: S.
- **Recomendación:** un módulo `install.py` con dos funciones, `program_folder()` y `bundled(name)`, que sea el único que conozca PyInstaller.

### AUD-REN-006 · Reintentos ante el antivirus y nombres reservados de Windows, duplicados y distintos

- **Severidad:** Baja
- **Categoría:** duplicidad
- **Esfuerzo:** S
- **Decisión propuesta:** corregir (agrupado)
- **Estado:** confirmado
- **Evidencia:**
  - Reintentos por `PermissionError`: `render_job.py:35-36,327-335` (10 intentos de 0,2 s) y `storage.py:16-17,109-117` (5 de 0,1 s), con el mismo motivo escrito en los dos («an antivirus»).
  - Nombres reservados: `video_job.py:59-60` (`CON|PRN|AUX|NUL|(COM|LPT)[1-9¹²³]`, con extensión) y `storage.py:14` (`con|prn|aux|nul|com\d|lpt\d`, que acepta `COM0`, que Windows no reserva, y no tiene `¹²³`). Hoy no fallan, porque los identificadores de `storage.py` solo admiten `[\w-]` (ASCII), pero son dos listas de lo mismo.
  - `jscpd` y `pylint --enable=duplicate-code` no encuentran ningún otro clon en `renderer/src`.
- **Impacto:** un ajuste para un antivirus lento o un nombre reservado nuevo se hace en un sitio y no en el otro.
- **Recomendación:** un pequeño módulo de ficheros de Windows (`write_safely`, el reintento y `is_reserved_name`) que usen `storage.py`, `render_job.py` y `video_job.py`.

### AUD-REN-007 · El mismo aviso «FFmpeg tarda demasiado en leer el vídeo» para cualquier herramienta y fase

- **Severidad:** Baja
- **Categoría:** errores
- **Esfuerzo:** S
- **Decisión propuesta:** corregir (agrupado)
- **Estado:** confirmado
- **Evidencia:** `ffmpeg_tools.py:69-70` lo devuelve ante cualquier `TimeoutExpired` de `run_tool`, que también usa `result_check.py:38,64,108` para **comprobar el vídeo generado**. Si esa comprobación tarda, la persona usuaria lee que falla la lectura de su vídeo cuando lo que ha fallado es la del resultado.
- **Impacto:** un aviso que lleva a buscar el problema en el vídeo original.
- **Recomendación:** que `run_tool` reciba el texto del error de quien lo llama, o que `result_check` traduzca el error a «No se ha podido comprobar el vídeo generado».

### AUD-REN-008 · Si no se puede escribir el registro, el aviso de error dice «None»

- **Severidad:** Baja
- **Categoría:** errores
- **Esfuerzo:** S
- **Decisión propuesta:** corregir (agrupado)
- **Estado:** confirmado
- **Evidencia:** `app.py:29-36` devuelve `None` si no puede crear `registro.txt`, y `app.py:77-78` muestra igualmente «No se ha podido abrir el programa. Los detalles están en:\n{log_file}», que entonces termina en `None`.
- **Impacto:** justo en el caso en que el disco o los permisos fallan, el aviso no ayuda.
- **Recomendación:** sin registro, mostrar solo «No se ha podido abrir el programa.».

### AUD-REN-009 · Un error al leer el tamaño del resultado marca como fallido un vídeo ya guardado

- **Severidad:** Baja
- **Categoría:** errores
- **Esfuerzo:** S
- **Decisión propuesta:** corregir (agrupado)
- **Estado:** confirmado leyendo el código; no reproducido (hace falta que el fichero desaparezca o se bloquee justo tras renombrarlo)
- **Evidencia:** `render_job.py:224-230`: después de `_publish`, que ya ha dejado el MP4 con su nombre final, `size_notice` hace `file.stat()` (`render_job.py:182`) sin capturar `OSError`. La excepción sale de `render` y `VideoJobs._run` la trata como error inesperado (`video_job.py:577-579`): el trabajo queda «fallido», con «Se ha producido un error inesperado.», aunque el vídeo esté en la carpeta.
- **Impacto:** raro (un antivirus que pone el fichero en cuarentena o una unidad de red que se desconecta en ese instante), pero contradice lo que promete `render` («si falla, no deja ningún fichero»).
- **Recomendación:** que el aviso de tamaño sea opcional: si `stat` falla, no darlo y terminar bien.

### AUD-REN-010 · Tipos que `mypy` no puede comprobar

- **Severidad:** Baja
- **Categoría:** tipos
- **Esfuerzo:** S
- **Decisión propuesta:** aceptar el riesgo (o corregir solo los de `video_job.py`)
- **Estado:** confirmado
- **Evidencia:** `mypy --ignore-missing-imports src`: 34 errores en 11 de 29 ficheros. La mayoría son de `pywebview`, que tipa `window` como `Window | None` (`desktop.py:63,75,94,115,126`, `self_test.py:116-166`), y de funciones que acaban en un bucle infinito (`render_job.py:239,303`). Los que esconden algo son los de un invariante implícito: `video_job.py:262-267` crea `RenderJob` con `checks.package`, `checks.video` y `checks.tools`, que pueden ser `None`, confiando en que «sin errores» implica que no lo son (lo mismo en `self_test.py:183`); y `video_job.py:282` mete un `dict` en una variable inferida como `list[str] | str | None`. `mypy` no está en la CI ni en `requirements-dev.txt`.
- **Impacto:** si `check_inputs` cambiara y dejara de garantizarlo, el fallo aparecería en el hilo de generación como «error inesperado» y no al preparar.
- **Recomendación:** que `Preflight` ofrezca un método que devuelva los tres valores ya comprobados (o lance), en lugar del invariante; anotar `result` de `_prepare` como `dict[str, object]`. Añadir `mypy` a la CI no compensa por ahora con `pywebview` sin tipos útiles.

### AUD-REN-011 · Cancelar o cerrar no se atiende mientras se preparan las imágenes

- **Severidad:** Baja
- **Categoría:** errores
- **Esfuerzo:** S
- **Decisión propuesta:** corregir si se confirma
- **Estado:** por confirmar: falta medir cuánto tarda la fase «Preparando el marcador» con un partido largo, patrocinadores y salida en 4K (área 9)
- **Evidencia:** `render_job.py:213-219`: `prepare_overlay`, `prepare_intro` y `prepare_closing` rasterizan todos los marcos (`overlay.py:87-88`, uno por estado distinto del marcador, más los de patrocinadores y capas) y solo después se mira `cancel`. `VideoJobs.close` espera al hilo sin límite (`video_job.py:420-421`), y `DesktopWindow.run` lo llama tras cerrarse la ventana (`desktop.py:65-71`).
- **Impacto:** si la preparación tarda decenas de segundos, «Cancelar» no responde en ese tiempo y, al cerrar, la ventana desaparece pero el proceso sigue; si se abre Marcador otra vez en ese intervalo, la segunda instancia llama a la primera (`app.py:51-53`), que ya no tiene ventana, y no se abre nada.
- **Recomendación:** pasar `cancel` a las funciones de preparación y comprobarlo entre imagen e imagen.

### AUD-REN-012 · `Preflight.can_start` solo lo usan las pruebas

- **Severidad:** Baja
- **Categoría:** código muerto
- **Esfuerzo:** S
- **Decisión propuesta:** descartar o corregir (agrupado)
- **Estado:** confirmado
- **Evidencia:** `preflight.py:24-25`; `grep -rn can_start` solo lo encuentra en `tests/test_preflight.py:39-82`. La decisión real de si se puede empezar está en `video_job.py:256` (`if not errors`). Es el único hallazgo de `vulture` que no es un falso positivo.
- **Impacto:** las pruebas comprueban una regla que el programa no usa.
- **Recomendación:** quitarlo y comprobar en las pruebas `errors` y `warnings`, o usarlo en `_prepare`.

### AUD-REN-013 · Sin ciclos y con el modelo libre de proveedores

- **Severidad:** Informativa
- **Categoría:** arquitectura
- **Esfuerzo:** —
- **Decisión propuesta:** —
- **Estado:** confirmado
- **Evidencia:** grafo de importaciones de los 29 módulos (todas relativas, sin ciclos): entrada (`app`, `desktop`, `bridge`, `local_server`), casos de uso (`video_job`, `render_job`, `preflight`), composición con FFmpeg (`AUD-REN-001`) y modelo (`project_package`, `placement`, `safe_svg`), que solo importan `errors` y `safe_svg`. `placement.py:12` usa un `Protocol` para colocar igual el marcador y los patrocinadores; `VideoJobs` recibe `render` por parámetro (`video_job.py:170`), lo que permite probar la cola con un generador falso (`tests/test_video_queue.py`).

### AUD-REN-014 · La cola y su hilo están bien sincronizados

- **Severidad:** Informativa
- **Categoría:** errores
- **Esfuerzo:** —
- **Decisión propuesta:** —
- **Estado:** confirmado
- **Evidencia:** un solo cerrojo para el estado (`video_job.py:173`) y otro para el fichero, siempre en el mismo orden (`video_job.py:174-175,434-435`); el hilo no es *daemon* para poder parar FFmpeg y borrar sus ficheros (`video_job.py:523-525`); `_next` pasa a «en curso» bajo el mismo cerrojo que `move` (`video_job.py:535-546`); al cerrar, el trabajo en curso vuelve el primero a la cola (`video_job.py:595-602`); `_save` nunca lanza (`video_job.py:432-446`) y `_run` captura todo (`video_job.py:550-583`), así que el hilo no se queda bloqueado con `_working` a `True`. La única escritura fuera del cerrojo, `job.job` en `_problem` (`video_job.py:638`), la hace el propio hilo y otro hilo solo la lee: segura en CPython.

### AUD-REN-015 · Errores para la persona usuaria y para el programa, bien separados

- **Severidad:** Informativa
- **Categoría:** errores
- **Esfuerzo:** —
- **Decisión propuesta:** —
- **Estado:** confirmado
- **Evidencia:** `errors.py`: `RendererError` lleva un mensaje en español que se muestra; los datos inválidos que llegan de JavaScript lanzan `ValueError` en inglés (`bridge.py:103-108,163-172`), que solo rechazan la promesa. Los 8 `except Exception` que señala `ruff` (`BLE001`) están todos en bordes de hilo o de programa y registran la excepción (`app.py:77`, `ffmpeg_tools.py:120`, `self_test.py:96,112`, `single_instance.py:47`, `unblock.py:38`, `video_job.py:552,577`). `check_inputs` reúne todos los problemas a la vez (`preflight.py:28-57`).

### AUD-REN-016 · El registro local guarda rutas y nombres, pero no el código del servidor

- **Severidad:** Informativa
- **Categoría:** errores
- **Esfuerzo:** —
- **Decisión propuesta:** —
- **Estado:** confirmado
- **Evidencia:** `registro.txt` en `%LOCALAPPDATA%\VolleyScore`, de 1 MB con 2 copias (`app.py:20,29-41`). Guarda la orden completa de FFmpeg (`ffmpeg_tools.py:83`), con las rutas del vídeo y de la carpeta, que suelen llevar el nombre de usuario de Windows y el de los equipos, y las entradas no válidas de `cola.json` enteras (`video_job.py:493`). No sale del equipo. El servidor local no registra las direcciones, que llevan el código (`local_server.py:100-101`).

### AUD-REN-017 · Herramientas: ruido revisado

- **Severidad:** Informativa
- **Categoría:** calidad
- **Esfuerzo:** —
- **Decisión propuesta:** —
- **Estado:** confirmado
- **Evidencia:**
  - `radon cc`: media A (3,22) en 359 bloques; los de complejidad D son `probe_video` (`video_info.py:52`, 24) y `composition_filter` (`overlay.py:111`, 21), que leen sin dificultad: muchas comprobaciones seguidas, sin anidar.
  - `vulture` (confianza 60): 28 avisos, todos falsos salvo `AUD-REN-012`: los métodos públicos de `Bridge` los llama JavaScript, y los de `_Handler` y `_Server` los exige `http.server`.
  - `ruff --select ALL`: 552 avisos, casi todos de estilo y documentación (`TRY003`, `EM101`, `D401`, `D102`, `ANN001`, `COM812`, `CPY001`). Los de seguridad (`S314`, `S603`, `S104`, `S101`) son del área 6. `PLR0913` (demasiados parámetros) señala `VideoJobs.prepare` y `Bridge.prepare_video`, que reflejan las opciones de la pantalla «Vídeo»: no compensa agruparlos solo por eso.
  - `jscpd` y `pylint` (`duplicate-code`): 0 clones.

## Capas y proveedores

| Proveedor | Dónde se usa | Interfaz propia | Adaptador | Fugas fuera del adaptador | Simulacro «cambiarlo» | Esfuerzo |
|---|---|---|---|---|---|---|
| FFmpeg y ffprobe | `ffmpeg_tools.py` (procesos); argumentos y filtros en `composition`, `overlay`, `intro`, `sponsors`, `image_list`, `video_info`, `result_check`; `render_job.py` llama a `run_ffmpeg` | No (`FFmpegTools` es un par de rutas) | `ffmpeg_tools.py`, solo para ejecutar | Siete módulos escriben su sintaxis; lógica pura mezclada (`AUD-REN-001`); pruebas sin doble | Pasar a PyAV o GStreamer: reescribir los ocho módulos (~1.400 líneas) y la mitad de las pruebas | **L** (`AUD-REN-001`) |
| pywebview y WebView2 | `desktop.py` (`webview`), `webview2.py` (registro de Windows), `app.py:45-47`, `self_test.py` (`evaluate_js`); en el estudio, solo `web/src/services/desktop.ts` (`window.pywebview.api`) | Sí: `Host` (`bridge.py:17-25`) para la ventana; `Bridge` es la API hacia JavaScript | `desktop.py` | `self_test.py` usa la ventana de `pywebview` directamente, pero es la prueba del propio `.exe` | Otra vista web (Qt WebEngine, CEF): `desktop.py`, `webview2.py`, `self_test.py`, `app.py`, `build.ps1` y `desktop.ts`; `Bridge` y la cola no cambian | M |
| PyInstaller | `build.ps1:35-43`; `sys.frozen`/`sys._MEIPASS` en cinco módulos | No | — | Cinco módulos (`AUD-REN-005`) | Pasar a Nuitka: los cinco módulos y `build.ps1` | S |
| `resvg_py` | `rasterizer.py:11` | Funciones `rasterize*` del módulo | `rasterizer.py` | Ninguna | Otra biblioteca de SVG: solo `rasterizer.py` | S |
| API de Windows (`ctypes`, `winreg`, `os.startfile`) | `keep_awake.py`, `single_instance.py`, `webview2.py`, `unblock.py`, `app.py:88` (`MessageBoxW`), `bridge.py:35` | Un módulo por función; `open_path` inyectable en `Bridge` | Cada módulo | Ninguna | No aplica (el programa es para Windows); `keep_awake` ya no hace nada fuera de Windows | — |

## Revisado sin hallazgos

- **Responsabilidades y acoplamiento (5.1):** cada módulo tiene una sola tarea, salvo `video_job.py` (`AUD-REN-004`) y la mezcla de `composition.py` (`AUD-REN-001`). Sin ciclos (`AUD-REN-013`). `bridge.py` solo valida y delega; `storage.py` no interpreta el contenido de los proyectos, que es del estudio.
- **`project_package.py` (5.2):** 380 líneas de código con mantenibilidad A (25,88); solo `_read` llega a C (13). `_Object` da acceso con tipos a todo el JSON y cualquier cosa inesperada invalida el fichero; las entradas se leen en memoria por nombre y con tope de tamaño, sin extraer nada. No hay estado compartido. Su seguridad la revisa el área 6.
- **Hilos y procesos (5.3):** la cola (`AUD-REN-014`); `run_ffmpeg` lee el progreso en otro hilo y deja los mensajes en un fichero temporal para que FFmpeg no se pare con la tubería llena (`ffmpeg_tools.py:85-109`), y al cancelar lo para y espera (`process.kill()`, `process.wait()`); el servidor local y la espera de la segunda instancia son hilos *daemon* que no escriben nada. Lo que falla está en `AUD-REN-002`, `003` y `011`.
- **Temporales (5.3):** fuera de lo de `AUD-REN-003`, la generación crea siempre un `.partial` nuevo sin pisar nada (`render_job.py:239-250`), lo publica sin reemplazar ningún fichero (`render_job.py:303-317`) y lo borra si algo falla; `write_safely` (`storage.py:91-106`) escribe con `fsync` y renombrado; `cola.json` guarda la ruta del `.partial` para borrarlo tras un corte de luz, y solo borra lo que tiene forma de resultado sin terminar (`video_job.py:668-672`).
- **Errores y registros (5.3):** `AUD-REN-015` y `AUD-REN-016`. Textos de los avisos en español, breves y sin dar por hecho el género.
- **Capas y proveedores (5.4):** tabla anterior. No hay capas de más: `Host` y la inyección de `render` existen para probar sin ventana y sin FFmpeg; `Storage` es una clase concreta sin interfaz, y no hace falta otra.
