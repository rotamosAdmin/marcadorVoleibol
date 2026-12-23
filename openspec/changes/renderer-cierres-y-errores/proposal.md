# Proposal

## Why

La auditoría del `renderer` (`docs/auditoria/05-renderer.md`) encuentra que el programa se porta mal cuando no se cierra bien:

- **FFmpeg sigue generando si Marcador se mata o se cae** (`AUD-REN-002`, Media, comprobado): usa toda la CPU sin ventana, deja un `.partial.mp4` de varios GB y, al reabrir y reanudar, compiten dos codificaciones.
- **Los temporales de una generación interrumpida no se borran nunca** (`AUD-REN-003`, Media): `%TEMP%/volleyscore-*`, hasta varios GB con «Lento» en 4K, se acumulan sin aviso.

Y tres avisos de error que confunden (Bajos): «FFmpeg tarda demasiado en leer el vídeo» también cuando lo que tarda es comprobar el resultado (`AUD-REN-007`), «Los detalles están en: None» si no se pudo crear el registro (`AUD-REN-008`) y un vídeo ya guardado marcado como fallido si no se puede leer su tamaño (`AUD-REN-009`).

## What Changes

- **FFmpeg muere con Marcador**: cada proceso de FFmpeg y ffprobe va en un *Job Object* de Windows que lo para cuando termina Marcador, de la forma que sea.
- **Limpieza al arrancar**: al abrir la cola se borran las carpetas `volleyscore-*` que queden en `%TEMP%`; si la limpieza normal falla, se registra.
- **Avisos precisos**: el tiempo agotado al comprobar el resultado dice «No se ha podido comprobar el vídeo generado»; sin registro, el aviso de arranque no cita ningún fichero; si no se puede leer el tamaño del resultado, el vídeo termina bien sin el aviso de tamaño.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `video-queue`: requisito nuevo «Cierre inesperado».
- `windows-desktop-app`: requisito nuevo «Avisos que dicen lo que ha fallado».

## Impact

- `renderer/src/volleyscore_renderer/ffmpeg_tools.py` (*Job Object* con `ctypes`), `video_job.py` (`_restore`), `render_job.py` (temporales y tamaño), `result_check.py`, `app.py`.
- Pruebas: proceso hijo que muere con el padre; carpetas viejas borradas al arrancar; los tres avisos.
- Visible: los avisos cambian. Documentación: `docs/documento-funcional.md` y `docs/problemas-frecuentes.md`.
- Hallazgos: `AUD-REN-002`, `AUD-REN-003`, `AUD-REN-007`, `AUD-REN-008`, `AUD-REN-009`.
