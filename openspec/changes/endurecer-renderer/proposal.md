# Proposal

## Why

La seguridad del `renderer` es buena (`docs/auditoria/06-seguridad-renderer.md`: sin Críticos, Altos ni Medios), pero faltan barreras por si otra falla:

- **La ventana puede navegar a cualquier sitio y pywebview le da el puente completo** (`AUD-SEC-REN-001`, Baja; sería Alta si apareciera un camino): una página ajena podría leer y borrar los proyectos y escribir vídeos en cualquier carpeta.
- **Un SVG con unos 60 grupos anidados cierra el programa de golpe** (`AUD-SEC-REN-002`, Baja, probado): `resvg` desborda la pila.
- **`unblock.py` quita la marca de Internet a todo lo que haya en la carpeta del programa** (`AUD-SEC-REN-003`, Baja), no solo a sus ficheros.
- **El servidor local no envía política de contenido** (parte de `AUD-SEC-WEB-001`): en el `.exe`, una inyección en el estudio llegaría al puente y, por él, al disco.

## What Changes

- **La ventana solo navega por el programa**: toda dirección que no sea la del servidor local con su código se cancela.
- **El servidor local envía la misma política de contenido** que la web, adaptada a lo que sirve.
- **SVG con profundidad máxima**: `safe_svg.py` rechaza los que tienen más de 16 niveles, con un aviso claro.
- **`unblock.py` solo toca los ficheros del programa**: `VolleyScore.exe`, `ffmpeg.exe`, `ffprobe.exe` y `_internal/`.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `windows-desktop-app`: requisito nuevo «Ventana limitada al programa».
- `renderer-project-reader`: requisito nuevo «SVG demasiado anidado».

## Impact

- `renderer/src/volleyscore_renderer/desktop.py` (navegación), `local_server.py` (cabeceras), `safe_svg.py` (profundidad), `unblock.py`.
- Pruebas: navegación cancelada, cabeceras del servidor local, SVG de 60 niveles, ficheros ajenos con su marca intacta.
- Visible: solo el aviso del SVG demasiado anidado, que la interfaz no puede provocar. Documentación: `docs/problemas-frecuentes.md` si cambia algún aviso.
- Hallazgos: `AUD-SEC-REN-001`, `AUD-SEC-REN-002`, `AUD-SEC-REN-003`, `AUD-SEC-WEB-001` (lado del `.exe`).
