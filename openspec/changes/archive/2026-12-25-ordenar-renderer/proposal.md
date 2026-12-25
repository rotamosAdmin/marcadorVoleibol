# Proposal

## Why

FFmpeg no está tras una interfaz, sino repartido en ocho módulos que mezclan cálculo puro con texto de filtros (`AUD-REN-001`, Media, `docs/auditoria/05-renderer.md`). Cambiar de herramienta de vídeo sería un esfuerzo L, pero abstraer FFmpeg no lo bajaría: lo acoplado es la composición, que es lo que hace FFmpeg. Se acepta ese L y se corrige lo que sí tiene coste hoy: las reglas que no dependen de FFmpeg (peso máximo, fundidos de patrocinadores) no se pueden probar sin él, y cualquier prueba de esos módulos arrastra a `resvg` y FFmpeg (la suite tarda 11 min).

Del mismo tema, Bajos: `video_job.py` junta cinco responsabilidades y es el único módulo con mantenibilidad C (`AUD-REN-004`), con un invariante que `mypy` no puede comprobar (`AUD-REN-010`) y `Preflight.can_start`, que solo usan las pruebas (`AUD-REN-012`); la detección de PyInstaller está en cinco módulos (`AUD-REN-005`), y los reintentos ante el antivirus y los nombres reservados de Windows están duplicados y son distintos (`AUD-REN-006`).

## What Changes

- **Cálculos puros en sus módulos**: el peso máximo (`size_limit.py`, que recibe el tamaño del original) y los cambios de patrocinador (`frames_changes`), probados sin FFmpeg. La capa que habla con FFmpeg queda nombrada en el `README.md` del `renderer`.
- **`video_job.py` dividido sin cambiar el comportamiento**: `queue_file.py` (leer y escribir `cola.json`), las comprobaciones del puente en `preflight.py`, y `Preflight` devuelve los valores ya comprobados en lugar del invariante.
- **Un solo sitio** para la carpeta del programa (`install.py`) y para los ficheros de Windows (reintento, escritura segura y nombres reservados).

Sin cambios visibles.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `video-composition`: requisito nuevo «Reglas del vídeo comprobables sin FFmpeg».

## Impact

- `renderer/src/volleyscore_renderer/`: `composition.py`, `sponsors.py`, `size_limit.py` nuevo, `video_job.py`, `queue_file.py` nuevo, `preflight.py`, `install.py` nuevo, `build_info.py`, `desktop.py`, `ffmpeg_tools.py`, `rasterizer.py`, `unblock.py`, `storage.py`, `render_job.py`, `README.md`.
- Pruebas nuevas sin FFmpeg para lo puro; las existentes no cambian de comportamiento.
- Hallazgos: `AUD-REN-001`, `AUD-REN-004`, `AUD-REN-005`, `AUD-REN-006`, `AUD-REN-010`, `AUD-REN-012`.
