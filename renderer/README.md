# Marcador para Windows

Abre en una ventana la interfaz de `web/` y genera el vídeo con el marcador.

## Requisitos

- Python 3.12.
- Node.js, para compilar la interfaz.
- WebView2, incluido en Windows 11.
- FFmpeg y ffprobe en el PATH, con `libx264` (por ejemplo, las compilaciones de <https://www.gyan.dev/ffmpeg/builds/>).

## Preparar y comprobar

Desde `renderer/`, en PowerShell:

```powershell
py -3.12 -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install --require-hashes -r requirements-dev.txt
ruff check
pytest
```

Las pruebas fallan, no se omiten, si falta FFmpeg. La ventana real se prueba con el ejecutable.

## Abrir el programa

Con el entorno anterior activado, desde `renderer/`:

```powershell
npm ci --prefix ../web
npm run build --prefix ../web
$env:PYTHONPATH = "src"
python -m volleyscore_renderer
```

Los proyectos, las preferencias y el registro técnico (`registro.txt`) se guardan en `%LOCALAPPDATA%\VolleyScore`.

## Generar el ejecutable

Con Python 3.12, Node.js, PowerShell 7 y conexión, desde `renderer/`:

```powershell
./build.ps1
./smoke-test.ps1
```

`build.ps1` compila la interfaz, descarga la compilación de FFmpeg fijada en `fetch-ffmpeg.ps1` (se comprueba su huella) y deja en `dist/` la carpeta del programa, con FFmpeg y las licencias, y su ZIP. `smoke-test.ps1` importa un proyecto y genera su vídeo con ese programa, sin Python ni FFmpeg en el PATH; con `-App <carpeta>` prueba otra copia y con `-Log <fichero>` copia ahí el registro del programa, pase o falle (la publicación lo sube como artefacto `autoprueba-registro` si falla). La autoprueba pulsa «Exportar ZIP», «Elegir vídeo…», «Cambiar carpeta…» y «Generar vídeo» por su `data-testid` (`export-zip`, `choose-video`, `choose-folder`, `generate-video`), no por su texto: se puede cambiar el texto, pero no esos atributos.

## Publicar una versión

1. Cambiar `__version__` en `src/volleyscore_renderer/__init__.py` y fusionar en `main`.
2. Esperar a que CI termine en verde en ese commit de `main`.
3. Crear y subir la etiqueta `v` seguida de esa versión (`git tag v1.0.0`, `git push origin v1.0.0`).
4. El flujo «Ejecutable de Windows» comprueba que el commit está en `main` y que CI ha pasado en él, empaqueta, prueba y deja una release en borrador. Descargar su ZIP, probarlo y publicarla desde GitHub.
5. Descomprimir en `renderer/dist` el ZIP publicado, en lugar de lo que hubiera (con el programa cerrado), para que el que se prueba en local sea el de la última versión. La etiqueta compila en GitHub y no cambia esa carpeta.

Qué garantiza la suma `.sha256` y por qué hay que esperar a CI: [`docs/desarrollo.md`](../docs/desarrollo.md#publicar-una-versión).

Un ZIP descargado de Internet hace que Windows marque como «de Internet» todos sus ficheros al descomprimirlos, y con esa marca `Python.Runtime.dll` no se carga. El programa la quita al arrancar (`unblock.py`), pero solo de sus ficheros (`VolleyScore.exe`, `ffmpeg.exe`, `ffprobe.exe` y `_internal/`): si el ZIP se descomprime en una carpeta con otras descargas, estas la conservan. `smoke-test.ps1` marca los ficheros antes de probarlo para que CI falle si deja de quitarla o si la quita de uno ajeno. Si hiciera falta a mano: clic derecho en el ZIP → Propiedades → Desbloquear, antes de descomprimir (o `Get-ChildItem -Recurse <carpeta> | Unblock-File`).

## Estructura

- `src/volleyscore_renderer/`: el programa.
  - `app.py`: arranque y registro.
  - `desktop.py`, `bridge.py` y `local_server.py`: la ventana, lo que la interfaz puede pedir a Python y el servidor que la sirve.
  - `storage.py`: proyectos y preferencias en el disco.
  - `single_instance.py` y `webview2.py`: una sola ventana y aviso si falta WebView2.
  - `unblock.py`: quita la marca de descarga de Windows a los ficheros del programa al arrancar.
  - `video_job.py`: la cola de vídeos y el hilo que los genera, uno tras otro.
  - `queue_file.py`: `cola.json`, lo que queda en la cola al cerrar; lo lee, lo escribe y comprueba cada entrada.
  - `self_test.py`: `--self-test ZIP VIDEO CARPETA`, para probar el ejecutable sin pulsar nada; busca los botones por `data-testid`.
  - `preflight.py`: errores y advertencias antes de empezar; es la entrada a los demás. `Preflight.ready()` da el proyecto, el vídeo y FFmpeg ya comprobados o lanza el primer error. También lo que se muestra del vídeo y del peso máximo mientras se eligen.
  - `project_package.py` y `safe_svg.py`: lectura segura del ZIP.
  - `ffmpeg_tools.py` y `video_info.py`: localización de FFmpeg y análisis del vídeo.
  - `placement.py` y `rasterizer.py`: posición y dibujo del marcador.
  - `overlay.py`: imágenes y lista temporal para FFmpeg y filtro de composición.
  - `image_adjustments.py`: brillo, contraste, sombras, saturación y temperatura de la grabación: validación, fórmula y su tabla para FFmpeg. `fixtures/image-adjustments.json` tiene los casos que comparte con la web; si la fórmula cambia a propósito, se regenera con `python tests/image_adjustment_cases.py`.
  - `video_frame.py`: una imagen de la grabación, sin ajustes, para la pantalla.
  - `video_measure.py` y `auto_adjust.py`: el ajuste automático: el primero mide 24 momentos de la grabación y el segundo decide los valores a partir de esas medidas.
  - `preview.py` y `preview_job.py`: la previsualización de 30 segundos y el hilo que la genera, fuera de la cola; solo hay una a la vez, en una carpeta temporal.
  - `composition.py`: MP4 final, compresión y audio.
  - `size_limit.py`: calidades, peso estimado y, con peso máximo, cuánto se notará y qué tamaño menor proponer. Recibe el peso del original como número: no lee el disco.
  - `intro.py`: pantallas antes y después de la grabación, en la misma codificación.
  - `sponsors.py`: piezas de patrocinio: imágenes con sus fundidos y barra de desplazamiento.
  - `sponsor_timing.py`: cuándo se ve cada imagen de una pieza fija, con sus fundidos.
  - `image_list.py`: listas de imágenes con su duración para FFmpeg.
  - `render_job.py`: proceso completo, con progreso, cancelación y archivo parcial.
  - `result_check.py`: comprobación del archivo generado.
- `tests/`: pruebas con `pytest`.

### Capa que habla con FFmpeg

Solo `ffmpeg_tools.py` ejecuta FFmpeg, pero sus argumentos y filtros se escriben en `video_info.py`, `overlay.py`, `intro.py`, `sponsors.py`, `image_list.py`, `composition.py`, `result_check.py`, `video_frame.py`, `video_measure.py`, `preview.py`, `render_job.py` y, solo la tabla de los ajustes, `image_adjustments.py`; esos módulos forman la capa de FFmpeg. `rasterizer.py` es el único que usa `resvg`.

Las reglas que no dependen de la herramienta quedan fuera de esa capa y se prueban sin FFmpeg ni `resvg`: `image_adjustments.py` (con su tabla para FFmpeg, que es la misma fórmula), `auto_adjust.py`, `size_limit.py`, `sponsor_timing.py`, `placement.py` y `project_package.py`. `tests/test_pure_rules.py` comprueba que `auto_adjust.py`, `image_adjustments.py`, `size_limit.py` y `sponsor_timing.py` no cargan ninguna de las dos herramientas.

### Carpeta del programa y ficheros de Windows

`install.py` es el único módulo que sabe si el programa va empaquetado con PyInstaller (`sys.frozen`, `sys._MEIPASS`): da la carpeta del ejecutable (`program_folder()`) y los datos incluidos en él (`bundled(nombre)`). `windows_files.py` reúne lo que Windows exige a los ficheros: el reintento cuando un antivirus tiene el fichero abierto (`retry_on_permission`), la escritura segura (`write_safely`) y los nombres reservados (`is_reserved_name`, `output_name`).
- `requirements*.in` y `requirements*.txt`: las directas, y todas con versión exacta y huellas (ver «Subir una dependencia de Python» en `docs/desarrollo.md`).
- `bundle/`: licencias y aviso que acompañan al programa y notas de la release.
