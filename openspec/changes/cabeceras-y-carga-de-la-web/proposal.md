# Proposal

## Why

La web publicada solo envía la cabecera HSTS que pone Vercel (`AUD-SEC-WEB-001`, Media, `docs/auditoria/04-seguridad-estudio.md`): no hay política de contenido que frene una inyección si algún día aparece, cualquier web puede enmarcar la aplicación y no hay `nosniff`. En el mismo `vercel.json`, los ficheros con huella en el nombre se sirven con `max-age=0` y cada visita pregunta por ellos (`AUD-PRF-004`, Baja). Y en Windows y Android la primera carga descarga dos fuentes TTF de 400 KB, dos tercios del total (`AUD-PRF-005`, Baja).

## What Changes

- **Cabeceras de seguridad** en `vercel.json` para todo el sitio: `Content-Security-Policy` estricta (solo el propio sitio, imágenes `data:` y `blob:`, sin marcos), `X-Content-Type-Options`, `Referrer-Policy` y `Permissions-Policy`.
- **Caché larga** para `/assets/*` (`immutable`, un año); `index.html` sigue revalidándose.
- **Fuentes ligeras**: las dos Inter de la web en `woff2` con subconjunto latino.

La misma política en el servidor local del `.exe` va en `endurecer-renderer`.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `app-home`: requisito nuevo «Protección y carga de la web».

## Impact

- `vercel.json` (`headers`).
- `web/src/styles/fonts.css` y `web/src/styles/fonts/` (Inter en `woff2`); comprobar que el `.exe` sigue cargando sus fuentes.
- Visible: ninguno, salvo que la web carga antes. `docs/despliegue.md` recoge las cabeceras y cómo comprobarlas.
- Hallazgos: `AUD-SEC-WEB-001`, `AUD-PRF-004`, `AUD-PRF-005`.
