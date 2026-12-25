# Design

## Context

`run_ffmpeg` lanza FFmpeg con `subprocess.Popen` y solo lo para en su `finally`, es decir, si Python sigue vivo. La generación trabaja en `tempfile.TemporaryDirectory(prefix="volleyscore-", ignore_cleanup_errors=True)`, que solo se borra al salir del `with`. `single_instance.py` garantiza una sola ventana a la vez.

## Goals / Non-Goals

**Goals:**
- Tras un cierre forzado o una caída, no queda ningún FFmpeg ni carpeta temporal la próxima vez que se abre.
- Cada aviso dice lo que ha fallado.

**Non-Goals:**
- Atender «Cancelar» mientras se preparan las imágenes (`AUD-REN-011`): por confirmar.
- Soporte fuera de Windows más allá de no fallar.

## Decisions

### D1. Un *Job Object* por programa

`ffmpeg_tools.py` crea, la primera vez que lo necesita, un *Job Object* con `JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE` (con `ctypes`, como `single_instance.py` y `keep_awake.py`) y asigna a él cada proceso nada más crearlo. Cuando el proceso de Marcador termina, Windows cierra el último manejador y para los hijos. Fuera de Windows, no hace nada. *Alternativa descartada*: un hilo vigilante en FFmpeg; no sirve si muere Python.

### D2. Limpieza al abrir la cola

`VideoJobs._restore`, que ya limpia `cola` y el `.partial.mp4`, borra también las carpetas `volleyscore-*` de `tempfile.gettempdir()`. Ninguna está en uso porque solo hay una ventana. Solo las que tienen el nombre exacto que pone `tempfile` (el prefijo y 8 letras, cifras o `_`): no la de `smoke-test.ps1` (`volleyscore-prueba-…`) ni la de la autoprueba del `.exe`, que usa el prefijo `volleyscore-selftest-`. Cuando `TemporaryDirectory` no puede borrar al terminar, se registra con su ruta.

### D3. Avisos

- `run_tool` recibe el texto del tiempo agotado de quien lo llama; `result_check` pasa «No se ha podido comprobar el vídeo generado».
- `app.py`: sin `log_file`, «No se ha podido abrir el programa.».
- `size_notice` captura `OSError` y no da el aviso.

## Risks / Trade-offs

- [Un *Job Object* anidado falla en versiones antiguas de Windows] → Windows 8 o posterior admite trabajos anidados; si `AssignProcessToJobObject` falla, se registra y se sigue como hoy.
- [Borrar una carpeta temporal de otra copia] → Solo una ventana a la vez; la autoprueba tiene su propio prefijo.
