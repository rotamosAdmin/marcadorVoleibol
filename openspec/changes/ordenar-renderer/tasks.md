# Tasks

Tres grupos, tres incidencias y tres PR. El 2 depende del 1 y el 3 del 2. Sin cambios visibles.

## 1. Cálculos puros fuera de la composición

Incidencia: #365. Hallazgos: `AUD-REN-001`.

- [x] 1.1 `size_limit.py` con el cálculo del peso, que recibe el tamaño del original (D1); `video_job.py` y `composition.py` importan de ahí
- [x] 1.2 `sponsor_timing.py` con `frames_changes`
- [x] 1.3 Pruebas de los dos sin FFmpeg ni `resvg`, y una que compruebe que no los importan
- [x] 1.4 `renderer/README.md`: qué módulos forman la capa que habla con FFmpeg
- [x] 1.5 `ruff check` y `pytest` en `renderer/`

## 2. `video_job.py` por partes

Incidencia: #366. Hallazgos: `AUD-REN-004`, `AUD-REN-010`, `AUD-REN-012`. Depende del grupo 1.

- [x] 2.1 `queue_file.py` con la lectura y escritura de `cola.json` (D2), con sus pruebas directas
- [x] 2.2 `check_video`, `check_limit` y su caché a `preflight.py`
- [x] 2.3 `Preflight.ready()` en lugar del invariante; quitar `can_start` y ajustar sus pruebas
- [x] 2.4 `radon mi`: `video_job.py` deja de estar en C
- [x] 2.5 `ruff check` y `pytest` en `renderer/`

## 3. Carpeta del programa y ficheros de Windows

Incidencia: #367. Hallazgos: `AUD-REN-005`, `AUD-REN-006`. Depende del grupo 2.

- [x] 3.1 `install.py` (D3) y los cinco módulos que hoy detectan PyInstaller lo usan
- [x] 3.2 `windows_files.py` con el reintento, `write_safely` y `is_reserved_name`; `storage.py`, `render_job.py` y el nombre de salida lo usan; pruebas de los nombres reservados
- [ ] 3.3 `build.ps1` y `smoke-test.ps1`: el `.exe` arranca y genera
- [x] 3.4 `ruff check` y `pytest` en `renderer/`
