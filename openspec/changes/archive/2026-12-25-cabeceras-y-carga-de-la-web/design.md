# Design

## Context

`web/dist/index.html` carga un único módulo y una hoja de estilos, sin código en línea; las fuentes son locales y las imágenes, `data:` o `blob:`. Una política estricta encaja sin tocar el código, salvo atributos `style` dentro de SVG o HTML analizado, que habría que encontrar recorriendo las pantallas.

## Goals / Non-Goals

**Goals:**
- Una segunda barrera ante una inyección y sin enmarcado.
- Visitas repetidas sin viajes de ida y vuelta por ficheros que no cambian.

**Non-Goals:**
- Funcionar sin conexión (`web-sin-conexion`).
- Cambiar HSTS: Vercel ya lo envía y `rotamos.es` tiene otros servicios.

## Decisions

### D1. La política

`default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'`, más `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` y `Permissions-Policy: camera=(), microphone=(), geolocation=()`, para `/(.*)`.

Se comprueba en la versión de prueba del PR recorriendo portada, anotar, seguir, partidos disputados y patrocinadores con la consola abierta: ninguna violación. Si aparece un `style` en un SVG analizado, se cambia por atributos de presentación antes de relajar la política. *Alternativa descartada*: publicar antes en `Report-Only`; sin un punto de recogida, solo sirve mirando la consola, que es lo mismo que hacerlo en la versión de prueba.

### D2. Caché de `/assets/*`

`Cache-Control: public, max-age=31536000, immutable`. Vite pone la huella en todos los nombres de `assets/`.

### D3. Fuentes

`Inter-Regular` e `Inter-Bold` en `woff2` con subconjunto latino (incluidos `ñ`, `º`, `ª`, `¿`, `¡` y las vocales acentuadas), generadas una vez y versionadas junto a las TTF, con la licencia OFL. `fonts.css` las declara primero con `format('woff2')` y deja la TTF detrás.

## Risks / Trade-offs

- [Un estilo bloqueado rompe una pantalla en producción] → D1 recorre todas en la versión de prueba antes de fusionar.
- [Un carácter fuera del subconjunto sale en otra fuente] → Subconjunto latino amplio; la TTF queda como respaldo.
