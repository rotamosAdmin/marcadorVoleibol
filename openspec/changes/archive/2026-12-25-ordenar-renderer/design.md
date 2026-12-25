# Design

## Context

El `renderer` no tiene ciclos y su modelo (`project_package.py`, `placement.py`) no depende de ningún proveedor (`AUD-REN-013`). FFmpeg se ejecuta solo desde `ffmpeg_tools.py`, pero sus argumentos y filtros se escriben en `composition`, `overlay`, `intro`, `sponsors`, `image_list`, `video_info` y `result_check`.

## Goals / Non-Goals

**Goals:**
- Probar el peso máximo y los fundidos sin FFmpeg ni `resvg`.
- `video_job.py` legible por partes, sin cambiar lo que hace.
- Un solo módulo que conozca PyInstaller.

**Non-Goals:**
- Una interfaz de FFmpeg con otra implementación: solo hay una herramienta y sería sobrecarga.
- Añadir `mypy` a la CI (`AUD-REN-010`): no compensa con `pywebview` sin tipos útiles.

## Decisions

### D1. `size_limit.py`

`estimate_limit`, `_option`, `available_video_bps`, `analysis_bytes` y `QUALITIES` pasan de `composition.py` a `size_limit.py`, que recibe el tamaño del original como número en vez de leer el disco. `video_job.py` importa de ahí. `frames_changes` sale de `sponsors.py` a `sponsor_timing.py`. Ninguno de los dos importa `rasterizer`, `resvg_py` ni `ffmpeg_tools`; una prueba lo comprueba.

### D2. División de `video_job.py`

- `queue_file.py`: `_save`, `_read_saved`, `_restored` (como validador que devuelve el orden) y la forma de `cola.json`.
- `preflight.py`: `check_video`, `check_limit` y su caché. `Preflight.ready()` devuelve `(package, video, tools)` ya comprobados o lanza; sustituye al invariante «sin errores implica que no son `None`» y a `can_start`, que se quita.
- El nombre de salida (`output_name`, `_RESERVED`) va con los ficheros de Windows (D3).
- `VideoJobs` se queda con la cola y su hilo; la forma `camelCase` hacia JavaScript, en `bridge.py`.

### D3. `install.py` y `windows_files.py`

`install.py`: `program_folder()` y `bundled(name)`, el único que lee `sys.frozen` y `sys._MEIPASS`. `windows_files.py`: `retry_on_permission(operation, attempts, delay)`, `write_safely` y `is_reserved_name` con la lista de Windows (`CON`, `PRN`, `AUX`, `NUL`, `COM1-9`, `LPT1-9` y sus variantes `¹²³`), usados por `storage.py`, `render_job.py` y el nombre de salida.

## Risks / Trade-offs

- [Mover código rompe una importación que solo se usa en el `.exe`] → El grupo 3 se comprueba con `build.ps1` y `smoke-test.ps1`.
- [Dividir `video_job.py` cambia el orden de los cerrojos] → La cola y sus cerrojos no se tocan; solo salen funciones sin estado.
