# Design

## Context

`desktop.py` crea la ventana con `js_api=bridge`; pywebview 6.2.1 inyecta `window.pywebview.api` en cada `NavigationCompleted`, sea cual sea la dirección. Hoy no hay ningún camino para salir de `http://127.0.0.1:<puerto>/<código>/`: los enlaces son de `#`, soltar ficheros está anulado y las ventanas nuevas van al navegador.

## Goals / Non-Goals

**Goals:**
- Que ninguna página ajena llegue a tener el puente.
- Que ningún paquete tumbe el programa entero.
- Que el programa no cambie nada fuera de sus ficheros.

**Non-Goals:**
- Firmar el ejecutable (`AUD-SEC-REN-005`, aceptado).
- Limitar los formatos de entrada de FFmpeg (`AUD-SEC-REN-007`, por confirmar).

## Decisions

### D1. Cancelar la navegación

Tras crear la ventana, `desktop.py` se suscribe a `CoreWebView2.NavigationStarting` y `FrameNavigationStarting` (a través del objeto nativo que expone pywebview en Windows) y cancela toda dirección que no empiece por `http://<host>/<código>/`. Si pywebview no deja hacerlo limpio, `Bridge` comprueba `window.get_current_url()` antes de cada llamada y la rechaza fuera del programa. Las dos opciones se prueban con una ventana falsa; la manual, en el `.exe`, con `location.href = 'https://example.com'` desde la consola de depuración.

### D2. Política del servidor local

`local_server.py` añade a cada respuesta HTML `Content-Security-Policy` con `default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'`, más `X-Content-Type-Options: nosniff`. La política lleva también `connect-src 'self' https://marcador.rotamos.es http://localhost:*` y `form-action 'self'`: el ejecutable importa por código de la web publicada (`PUBLISHED_WEB_URL`), y `localhost` deja probarlo contra `npm run dev`. Se comprueba recorriendo las pantallas del `.exe` sin violaciones en la consola.

### D3. Profundidad máxima

`check_svg` lleva la cuenta de la profundidad al recorrer el árbol y rechaza más de 16 niveles (contando la raíz) con el aviso de los demás dibujos no válidos: «La imagen … del proyecto tiene demasiados niveles. Vuelve a intentarlo.». La interfaz dibuja como mucho 3, y así ni `resvg` ni `ElementTree` reciben árboles profundos.

### D4. Ficheros del programa

`unblock` recorre solo `VolleyScore.exe`, `ffmpeg.exe`, `ffprobe.exe` y `_internal/` (los que necesita .NET y los que lanza el programa), no la carpeta entera.

## Risks / Trade-offs

- [El acceso a los eventos nativos cambia entre versiones de pywebview] → La versión está fijada; la prueba con la ventana falsa y la manual lo detectan al subirla.
- [Un SVG legítimo con más de 16 niveles] → La interfaz no los genera; los escudos y logotipos subidos se guardan como PNG.
