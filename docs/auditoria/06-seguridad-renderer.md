# Seguridad del `renderer` (`AUD-SEC-REN`)

- **Fecha:** 2026-12-23
- **Commit de `main` auditado:** `7399c19`. El código de `renderer/` no ha cambiado desde `a6ad884`, el de la línea base (`git diff --stat a6ad884 HEAD -- renderer` vacío).
- **Alcance:** los 11 ficheros del área 6 en `00-inventario.md` (`build.ps1`, `fetch-ffmpeg.ps1`, `requirements*.txt`, `pyproject.toml`, `bundle/`) y, desde el punto de vista de la seguridad, los módulos de `renderer/src` que tocan ficheros, procesos, red local o SVG de terceros: `project_package.py`, `safe_svg.py`, `rasterizer.py`, `ffmpeg_tools.py`, `video_info.py`, `composition.py`, `overlay.py`, `intro.py`, `sponsors.py`, `image_list.py`, `video_job.py`, `render_job.py`, `storage.py`, `local_server.py`, `bridge.py`, `desktop.py`, `webview2.py`, `app.py`, `unblock.py`, `single_instance.py` y `keep_awake.py`. Se leyó también el código de pywebview 6.2.1 instalado (`webview/platforms/edgechromium.py`), el otro lado del puente (`web/src/services/desktop.ts`, `web/src/main.ts`) y el último ejecutable generado en `renderer/dist/VolleyScore` (1.3.2), solo para ver qué licencias lleva. Fuera: `release.yml` y la CI (área 8), el tiempo y la memoria de un vídeo real (área 9) y la importación de proyectos en el estudio (área 4).
- **Modelo de amenazas:** el paquete que lee el `renderer` lo genera siempre la interfaz desde sus propios datos (`bridge.py:98-112`, `video_job.py:186-225`); un ZIP de proyecto que llegue de otra persona lo importa y valida el estudio (área 4), que después vuelve a dibujar los SVG. Por eso lo que valida `project_package.py` y `safe_svg.py` es una segunda barrera. Las otras entradas no fiables son el vídeo que elige la persona usuaria (cualquier fichero, con «Todos los archivos») y lo que pueda llegar a cargarse en la ventana.
- **Herramientas y órdenes** (entornos virtuales temporales con Python 3.12.4 en una carpeta de sesión, fuera del repositorio; tras cada una, `git status` solo mostraba `docs/auditoria/`):
  - `bandit` 1.9.4: `bandit -q -r src` (en `renderer/`).
  - `pip-audit` 2.10.1: `pip-audit -r requirements.txt --no-deps --disable-pip` y `pip-audit -r requirements-build.txt --no-deps --disable-pip` (en `renderer/`). Consulta la base de vulnerabilidades con los nombres y versiones de los paquetes; no envía código.
  - `semgrep` 1.190.0: `semgrep --config p/python --metrics off --disable-version-check --quiet renderer/src` (desde la raíz, con `PYTHONUTF8=1`).
  - Pruebas manuales: un script de la sesión crea, a partir de `fixtures/match.zip`, paquetes alterados (nombres `../` y absolutos, nombres repetidos, bombas de compresión, tamaños declarados falsos, 200 000 y 1 000 000 de entradas, JSON anidado, enteros enormes, bzip2) y SVG preparados (DOCTYPE y entidades, entidad externa, instrucciones de proceso, `xlink:href`, `href` externo, PNG que es un SVG, `script`, `foreignObject`, `use`, `style`, `url()` externas y grupos anidados), y llama a `read_package`, `check_svg` y `rasterize` del código de `main`. Los paquetes se escribieron en la carpeta de la sesión.
  - Lectura del código para todo lo demás: argumentos de FFmpeg, servidor local, puente, WebView2, empaquetado y licencias.

## Resumen

| Severidad | Hallazgos |
|---|---:|
| Crítica | 0 |
| Alta | 0 |
| Media | 0 |
| Baja | 7 |
| Informativa | 4 |

Sin Críticos, Altos ni Medios: el `renderer` se defiende bien. El paquete se lee en memoria sin extraer nada y con un presupuesto de bytes que para las bombas de compresión; `safe_svg.py` solo admite lo que dibuja la interfaz, y todos los SVG preparados se rechazan; FFmpeg recibe una lista de argumentos sin intérprete de órdenes, solo con el protocolo `file`, y ningún texto de la persona usuaria entra en los filtros; el servidor local solo escucha en `127.0.0.1`, exige un código de 256 bits y comprueba `Host`. Lo que queda son barreras que faltan por si otra falla: la ventana no limita adónde navega y pywebview da el puente completo a cualquier página (`AUD-SEC-REN-001`), un SVG con unos 60 grupos anidados tumba el programa entero (`AUD-SEC-REN-002`) y `unblock.py` quita la marca de Internet a todo lo que haya en la carpeta del programa (`AUD-SEC-REN-003`). Las tres son de esfuerzo S.

## Hallazgos

### AUD-SEC-REN-001 · La ventana puede navegar a cualquier sitio y pywebview le da el puente completo

- **Severidad:** Baja. Hoy no hay ningún camino para que la ventana cargue otra página: todos los enlaces de la interfaz son de `#` (`web/src/app/*.ts`), soltar un fichero o un enlace está anulado (`web/src/main.ts:62-65`) y las ventanas nuevas se abren en el navegador. Sería Alta si apareciera uno, por eso se propone corregirla.
- **Categoría:** seguridad
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado (que no se limita y que el puente llega a cualquier página); no se ha encontrado cómo aprovecharlo
- **Evidencia:**
  - `desktop.py:52-62` crea la ventana con `js_api=bridge` y no se suscribe a `NavigationStarting` ni comprueba la dirección en ningún sitio.
  - pywebview 6.2.1, `webview/platforms/edgechromium.py:385-389`: en cada `NavigationCompleted` inyecta `window.pywebview.api`, sea cual sea la dirección; `edgechromium.py:225-252` (`on_script_notify`) ejecuta la llamada sin mirar el origen del mensaje (`args.Source`). Las ventanas nuevas sí van al navegador (`edgechromium.py:255-261`, `OPEN_EXTERNAL_LINKS_IN_BROWSER`, activo por omisión).
  - El puente confía en la página: `bridge.py:86-89` (`play_video`) sirve **cualquier** fichero absoluto en `/<código>/video` (`local_server.py:44-48,60-61`) y devuelve su dirección con el código; `bridge.py:98-112` (`prepare_video`) acepta cualquier carpeta de destino sin preguntar; `list_projects`, `read_project`, `save_project` y `delete_project` (`bridge.py:50-60`) leen y borran todos los proyectos.
- **Impacto:** si algún día una página ajena llega a la ventana (un enlace externo sin `target`, una redirección, un fallo de inyección en el estudio), esa página podría leer y borrar los proyectos guardados (con nombres de jugadoras y jugadores), escribir vídeos en cualquier carpeta y averiguar si existe cualquier fichero del equipo. Necesita que antes falle otra cosa.
- **Recomendación:** en `desktop.py`, al arrancar, suscribirse a `CoreWebView2.NavigationStarting` (y `FrameNavigationStarting`) y cancelar toda dirección que no empiece por `http://<host>/<código>/`; o, si pywebview no lo deja hacer limpio, que `Bridge` compruebe `window.get_current_url()` antes de cada llamada. Una prueba que navegue a otra dirección y compruebe que se cancela.
- **Relacionado:** `AUD-SEC-WEB-001` (sin segunda barrera si aparece una inyección en el estudio; el área 4 no encontró ninguna). En el `.exe`, una inyección llegaría también al puente y, por él, al disco.

### AUD-SEC-REN-002 · Un SVG con grupos muy anidados hace que el programa se cierre de golpe

- **Severidad:** Baja: la interfaz solo dibuja SVG de 3 niveles (los de `fixtures/*.zip`), así que solo se alcanza con un paquete que no venga de ella.
- **Categoría:** seguridad
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado con pruebas manuales
- **Evidencia:**
  - `safe_svg.py:24-50` admite cualquier profundidad de `<g>`.
  - `rasterize` (`rasterizer.py:90-99`) con `<g>` anidados alrededor de un `<rect>`: en el hilo principal, 50 niveles se dibujan y con 100 el proceso termina con «Windows fatal exception: stack overflow» (código 127, sin excepción de Python). En un hilo como el de la cola (`video_job.py:524`), 50 niveles se dibujan y con 60 ya se cae. Es `resvg` (código nativo) quien desborda la pila.
  - Con 1000 niveles o más, antes de llegar a `resvg`, `ET.tostring` en `_resized` (`rasterizer.py:176-184`) lanza `RecursionError`, que no es `RendererError` y acaba en el aviso genérico de error inesperado (`video_job.py:552-554`).
  - No se probó en el `.exe`, cuya pila por hilo puede ser distinta.
- **Impacto:** quien consiga que se genere un vídeo con un paquete así cierra el programa entero, ventana incluida, sin aviso. La cola se guarda en el disco y, al reabrir, el vídeo queda en pausa (`video_job.py:456`); si se reanuda, vuelve a caerse.
- **Recomendación:** limitar en `check_svg` la profundidad de los elementos (por ejemplo, 16) y rechazar con «contiene demasiados niveles»; añadir la prueba con 60 niveles. Así ni `resvg` ni `ElementTree` reciben árboles profundos.

### AUD-SEC-REN-003 · `unblock.py` quita la marca de Internet a todo lo que haya en la carpeta del programa

- **Severidad:** Baja: el ZIP publicado trae su propia carpeta `VolleyScore/` (`build.ps1:68-69`), y `LEEME.txt` pide no separar el programa de sus ficheros.
- **Categoría:** seguridad
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado leyendo el código
- **Evidencia:** `app.py:70` llama a `unblock(program_folder())` en cada arranque; `unblock.py:21-37` recorre con `os.walk` toda la carpeta del ejecutable y sus subcarpetas y borra el flujo `Zone.Identifier` de cada fichero, sea del programa o no.
- **Impacto:** si alguien copia el contenido del ZIP directamente en «Descargas» o en el escritorio, cada vez que abre Marcador desaparece la marca de Internet de todo lo descargado ahí (ejecutables, documentos de Office, scripts), y con ella el aviso de SmartScreen y la Vista protegida de Office. También alarga el arranque si la carpeta es grande.
- **Recomendación:** quitar la marca solo a los ficheros del programa: `VolleyScore.exe`, `ffmpeg.exe`, `ffprobe.exe` y lo que hay bajo `_internal/`, que son los que necesita .NET (`unblock.py:3-4`).

### AUD-SEC-REN-004 · Las dependencias de Python se instalan sin comprobar sus hashes

- **Severidad:** Baja
- **Categoría:** dependencias
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado
- **Evidencia:** `requirements.txt`, `requirements-build.txt` y `requirements-dev.txt` fijan versiones exactas, también de las indirectas, pero sin `--hash`; `build.ps1:33` instala con `pip install -r requirements-build.txt` y la CI con `pip install -r requirements-dev.txt` (`.github/workflows/ci.yml:54`). `pip-audit` lo avisa («users are encouraged to fully hash their pinned dependencies»). En cambio, FFmpeg sí se comprueba por `sha256` (`fetch-ffmpeg.ps1:7,15-17`) y npm usa `npm ci` con las sumas de `package-lock.json` (`build.ps1:16`).
- **Impacto:** PyPI no deja sustituir un fichero ya publicado, pero sí añadir ficheros nuevos a una versión existente; si una de las cuentas de esos paquetes se viera comprometida, el `.exe` publicado podría llevar código ajeno sin que nada lo detectara.
- **Recomendación:** generar los ficheros con hashes (`pip-compile --generate-hashes` o `pip hash`) e instalar con `--require-hashes` en `build.ps1` y en la CI. Encaja con el área 8 (reproducibilidad de `release.yml`).

### AUD-SEC-REN-005 · El ejecutable no está firmado

- **Severidad:** Baja
- **Categoría:** seguridad
- **Esfuerzo:** M (certificado, secreto en la CI y paso de firma)
- **Decisión propuesta:** aceptar el riesgo
- **Estado:** confirmado
- **Evidencia:** ni `build.ps1` ni `release.yml` firman (no hay `signtool`); `LEEME.txt` y `docs/problemas-frecuentes.md:3-7` explican cómo saltarse el aviso de SmartScreen y cómo comparar el `.sha256`, que se publica junto al ZIP en el mismo sitio.
- **Impacto:** quien reciba una copia alterada de Marcador por otra vía (un enlace en un grupo de mensajería) ve el mismo aviso que con la buena y ya sabe que hay que pulsar «Ejecutar de todas formas»; la suma solo protege si se descarga de GitHub y se comprueba.
- **Recomendación:** aceptar el riesgo mientras se distribuya solo desde la página de versiones (el coste del certificado lo justifica, `docs/problemas-frecuentes.md:5`). Si algún día se reparte de otra forma, firmar en `release.yml` (por ejemplo, con un servicio de firma para proyectos abiertos).

### AUD-SEC-REN-006 · Licencia de FFmpeg: solo se enlaza el código de FFmpeg, no el de las bibliotecas GPL que lleva

- **Severidad:** Baja
- **Categoría:** dependencias
- **Esfuerzo:** S
- **Decisión propuesta:** corregir si se confirma
- **Estado:** por confirmar: falta comprobar si el enlace del autor de la compilación basta para la GPL v3, o si hay que ofrecer también el código de las bibliotecas
- **Evidencia:** `LEEME.txt` (sección «Licencias») enlaza `https://ffmpeg.org/releases/ffmpeg-8.1.2.tar.xz`, y `licencias/FFmpeg-compilacion.txt` (el `README.txt` de gyan.dev, copiado por `build.ps1:51-52`) dice «License: GPL v3» y enlaza un commit de FFmpeg; pero la compilación *essentials* incluye bibliotecas externas GPL o LGPL como `libx264`, `libx265`, `libxvid`, `librubberband`, `libvpx` o `libass`, cuyo código no se enlaza. El resto de licencias sí están: las 11 dependencias de `requirements.txt` (`build.ps1:55-62`, con las que faltan en `bundle/licencias/`), Python, WebView2 y las cuatro tipografías.
- **Impacto:** riesgo legal, no técnico: la GPL v3 (sección 6) pide ofrecer el «código fuente correspondiente» de todo el binario que se distribuye.
- **Recomendación:** añadir a `LEEME.txt` dónde está el código de cada biblioteca de la compilación (gyan.dev publica sus versiones) o guardar una copia junto a la versión publicada.

### AUD-SEC-REN-007 · La compilación de FFmpeg lee guiones de AviSynth, y se puede elegir cualquier fichero como vídeo

- **Severidad:** Baja
- **Categoría:** seguridad
- **Esfuerzo:** S
- **Decisión propuesta:** corregir si se confirma
- **Estado:** por confirmar: AviSynth no está instalado en este equipo, así que no se ha probado que FFmpeg 8.1.2 ejecute un `.avs`
- **Evidencia:** `licencias/FFmpeg-compilacion.txt` lista `avisynth` entre las bibliotecas externas; `desktop.py:28-31` ofrece «Todos los archivos (*.*)» al elegir el vídeo; `video_info.py:14,117,129` y `composition.py:160` pasan la ruta a `ffprobe` y `ffmpeg` sin limitar el formato (`-protocol_whitelist file` limita los protocolos, no los formatos).
- **Impacto:** quien tenga AviSynth+ instalado y elija como vídeo un `.avs` recibido de otra persona ejecutaría ese guion, que puede cargar bibliotecas propias. Necesita AviSynth en el equipo y que se elija a propósito un fichero que no es un vídeo.
- **Recomendación:** limitar los formatos de entrada de `ffprobe` y `ffmpeg` con `-format_whitelist` (los de vídeo que admite la interfaz: `mov,mp4,m4a,3gp,3g2,mj2`, `matroska,webm`, `mpegts`, `avi`), junto a `LOCAL_ONLY`.

### AUD-SEC-REN-008 · El paquete se lee bien protegido contra ZIP preparados

- **Severidad:** Informativa
- **Categoría:** seguridad
- **Esfuerzo:** —
- **Decisión propuesta:** —
- **Estado:** confirmado con pruebas manuales
- **Evidencia:** `project_package.py:177-224` lee las entradas por nombre en memoria y no extrae nada, así que nombres como `../../evil.txt`, `C:/Windows/evil.txt` o `/abs/evil.txt` no tienen efecto (el paquete se acepta y ninguna ruta se usa); los nombres repetidos se rechazan (`project_package.py:198-200`); un fotograma que se descomprime en 600 MiB se rechaza por el presupuesto de 500 MiB (`project_package.py:211-213`) antes de leerlo, y una entrada enorme que no se lee no cuesta nada; un tamaño declarado falso se rechaza (`project_package.py:215-223`); bzip2 también, y el cifrado se rechaza en el código (`project_package.py:206-207`, sin probar a mano); JSON con 100 000 niveles y enteros de 5000 cifras se rechazan como «no válido» (`RecursionError` y `ValueError` capturados, `project_package.py:240-244`). Las rutas de los fotogramas solo pueden ser las de las expresiones `_FRAME_NAME` y similares (`project_package.py:31-34`).
- **Impacto:** ninguno. Única nota: no hay límite de número de entradas; un ZIP de 87 MiB con 1 000 000 de entradas vacías tarda 10 s en abrirse (200 000, 2 s). Solo llega por el puente y no merece un límite propio.
- **Recomendación:** mantenerlo.

### AUD-SEC-REN-009 · `safe_svg.py` rechaza todo lo que no dibuja la interfaz

- **Severidad:** Informativa
- **Categoría:** seguridad
- **Esfuerzo:** —
- **Decisión propuesta:** —
- **Estado:** confirmado con pruebas manuales
- **Evidencia:** `safe_svg.py:27-28` rechaza `<!` y `<?`, así que no hay DOCTYPE, entidades (ni «billion laughs» ni XXE) ni instrucciones de proceso; lista cerrada de elementos y atributos (`safe_svg.py:10-16,35-43`), que deja fuera `script`, `foreignObject`, `use`, `style`, `xlink:href` y todo lo que tenga otro espacio de nombres; el único `url()` es el de un degradado del mismo dibujo en el `fill` de un `rect` (`safe_svg.py:44-55`); las imágenes solo pueden ser `data:image/png;base64`, con la firma PNG comprobada (un SVG que dice ser PNG se rechaza) y de 1920 px como mucho (`safe_svg.py:58-71`). `resvg` se llama sin tipografías del sistema (`rasterizer.py:95`). Los avisos de `bandit` B405/B314 sobre `xml.etree` (`rasterizer.py:6,36,61,107`, `safe_svg.py:6,30`) son falsos positivos por esa comprobación previa; además, el expat de Python 3.12 ya limita la expansión de entidades.
- **Impacto:** ninguno.
- **Recomendación:** mantenerlo; ver `AUD-SEC-REN-002` para la profundidad.

### AUD-SEC-REN-010 · FFmpeg se ejecuta sin intérprete de órdenes y sin texto de la persona usuaria en los filtros

- **Severidad:** Informativa
- **Categoría:** seguridad
- **Esfuerzo:** —
- **Decisión propuesta:** —
- **Estado:** confirmado
- **Evidencia:** `ffmpeg_tools.py:59-68,87-96` usa listas de argumentos sin `shell=True`; FFmpeg se busca junto al programa y luego en carpetas absolutas del `PATH`, nunca en la carpeta actual (`ffmpeg_tools.py:28-51`); todas las entradas llevan `-protocol_whitelist file` (`video_info.py:14`, `image_list.py:12`), así que un vídeo preparado no puede abrir direcciones de red ni protocolos como `subfile` o `data`; las listas `ffconcat` solo contienen nombres generados por el programa (`intro.py:53-57`, `image_list.py:19-24`, `sponsors.py:184-192`), y FFmpeg se ejecuta en su carpeta temporal (`render_job.py:274,278`) para que las rutas no se interpreten; los filtros (`overlay.py`, `sponsors.py`, `composition.py`) solo llevan números y etiquetas propias; la ruta del vídeo es absoluta (`bridge.py:169-172`), así que no puede parecer una opción; el nombre del resultado se limpia de lo que Windows no admite y de nombres reservados (`video_job.py:779-791`). El aviso B603 de `bandit` es un falso positivo.
- **Impacto:** ninguno, salvo `AUD-SEC-REN-007`.
- **Recomendación:** mantenerlo.

### AUD-SEC-REN-011 · El servidor local solo atiende a la ventana

- **Severidad:** Informativa
- **Categoría:** seguridad
- **Esfuerzo:** —
- **Decisión propuesta:** —
- **Estado:** confirmado
- **Evidencia:** escucha solo en `127.0.0.1` con puerto aleatorio y sin `allow_reuse_address` (`local_server.py:76-84`); cada dirección empieza por un código de 256 bits (`secrets.token_urlsafe(32)`, `local_server.py:38`) comparado en tiempo constante (`local_server.py:57`); exige que `Host` sea exactamente `127.0.0.1:<puerto>`, contra el *DNS rebinding* (`local_server.py:106-107`); solo `GET` y `HEAD`; sin CORS y con `Cross-Origin-Resource-Policy: same-origin`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` y `Cache-Control: no-store` (`local_server.py:146-151`); dentro de la interfaz no deja salir de su carpeta (`local_server.py:62-73`); no escribe las direcciones en el registro, porque llevan el código (`local_server.py:100-101`). WebView2 se abre sin herramientas de desarrollo, menú contextual ni descargas (pywebview sin `debug`, `desktop.py:68`). El aviso B104 de `bandit` en `webview2.py:30` es la versión `"0.0.0.0"` del registro de Windows, no una dirección.
- **Impacto:** ninguno: otra página del navegador o del equipo no puede leer nada sin el código.
- **Recomendación:** mantenerlo.

## Revisado sin hallazgos

- **Paquete del proyecto (6.1):** ZIP slip, rutas absolutas, enlaces (no se extrae nada), bombas de compresión, tamaños falsos, nombres repetidos, cifrado y compresiones no admitidas, JSON malformado y versiones de formato (`project_package.py:309-319`). Ver `AUD-SEC-REN-008`. La copia del paquete en `cola/<id>.zip` usa un identificador de 32 cifras hexadecimales propio (`video_job.py:213-214,477`).
- **SVG y XML (6.2):** `safe_svg.py` y `rasterizer.py`, con 16 SVG preparados: todos los peligrosos se rechazan y los dos legítimos (degradado propio, entidad numérica) pasan. Ver `AUD-SEC-REN-009` y `AUD-SEC-REN-002`.
- **FFmpeg (6.3):** argumentos, rutas, protocolos, listas y filtros. Ver `AUD-SEC-REN-010` y `AUD-SEC-REN-007`.
- **Servidor local, puente y WebView2 (6.4):** ver `AUD-SEC-REN-011` y `AUD-SEC-REN-001`. El puente valida tipos y rutas absolutas sin `\0` (`bridge.py:163-172`); `save_file` solo escribe donde la persona usuaria elige en el diálogo (`bridge.py:68-75`); los identificadores de proyecto son `[\w-]{1,64}` sin nombres reservados de Windows y sin confundir mayúsculas (`storage.py:77-88,120-126`), con tamaños máximos (`storage.py:12-13,129-133`). `open_video_folder` solo abre la carpeta de un vídeo terminado (`bridge.py:147-151`).
- **Efectos en el sistema:** `single_instance.py` usa un evento `Local\VolleyScore` de la sesión, sin datos; `keep_awake.py` solo pide no suspender mientras se genera y lo devuelve al terminar; `_delete_partial` (`video_job.py:668-672`) solo borra rutas absolutas `.mp4` con `.partial` en el nombre, aunque vengan de un fichero editable, que solo puede tocar quien ya tiene la cuenta. `unblock.py`: ver `AUD-SEC-REN-003`.
- **Temporales:** `tempfile.TemporaryDirectory` (`render_job.py:212`) crea la carpeta con permisos solo para la cuenta; que se queden al matar el programa es `AUD-REN-003`.
- **Registro:** `registro.txt` en `%LOCALAPPDATA%\VolleyScore` guarda rutas y nombres, nunca el código del servidor ni contenidos; no sale del equipo. Ya está en `AUD-REN-016`.
- **Empaquetado y descarga de FFmpeg (6.5):** `fetch-ffmpeg.ps1` comprueba el `sha256` del ZIP antes de usarlo y lo vuelve a descomprimir siempre desde el ZIP comprobado; `build.ps1` crea un entorno nuevo para que no entre nada no fijado, usa `npm ci` y publica la suma del ZIP. PyInstaller en modo `--onedir`, sin cifrado de módulos (no aporta seguridad). Hashes de Python, firma y licencias: `AUD-SEC-REN-004`, `005` y `006`.
- **Dependencias de Python:** `pip-audit` sin vulnerabilidades conocidas en `requirements.txt` ni en `requirements-build.txt` (PyInstaller 6.22.3 y sus dependencias); todas las versiones fijadas con `==`, también las indirectas.
- **Herramientas:** `bandit`, 11 avisos (6 bajos, 5 medios): B404/B603 (`subprocess`) y B405/B314 (`xml.etree`), falsos positivos explicados arriba; B104, la cadena `"0.0.0.0"`; B101, el `assert` de `video_job.py:560`, que solo comprueba un invariante y no protege nada (con `-O` desaparecería y fallaría la línea siguiente igual). `semgrep` `p/python`, 0 hallazgos.
