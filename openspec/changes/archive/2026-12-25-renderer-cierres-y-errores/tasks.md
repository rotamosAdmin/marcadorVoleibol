# Tasks

Dos grupos, dos incidencias y dos PR independientes. Cada PR actualiza `docs/documento-funcional.md` y `docs/problemas-frecuentes.md` si cambia lo que se ve.

## 1. FFmpeg y temporales tras un cierre forzado

Incidencia: #362. Hallazgos: `AUD-REN-002`, `AUD-REN-003`.

- [x] 1.1 *Job Object* con `KILL_ON_JOB_CLOSE` en `ffmpeg_tools.py` para FFmpeg y ffprobe (D1)
- [x] 1.2 Prueba: un proceso hijo lanzado así muere cuando se mata al padre
- [x] 1.3 Limpieza de `volleyscore-*` en `_restore` y prefijo propio de la autoprueba (D2); prueba con carpetas viejas
- [x] 1.4 Registrar cuando la carpeta temporal no se puede borrar
- [x] 1.5 Prueba manual en el `.exe`: matar Marcador desde el Administrador de tareas durante una generación; no queda FFmpeg ni carpeta tras reabrir
- [x] 1.6 `ruff check` y `pytest` en `renderer/`

## 2. Avisos de error precisos

Incidencia: #363. Hallazgos: `AUD-REN-007`, `AUD-REN-008`, `AUD-REN-009`.

- [x] 2.1 Texto del tiempo agotado según quien llama a `run_tool` (D3); prueba de `result_check`
- [x] 2.2 Aviso de arranque sin fichero cuando no hay registro; prueba
- [x] 2.3 `size_notice` sin aviso si `stat` falla; prueba: el trabajo termina bien
- [x] 2.4 Documentación de los avisos
- [x] 2.5 `ruff check` y `pytest` en `renderer/`
