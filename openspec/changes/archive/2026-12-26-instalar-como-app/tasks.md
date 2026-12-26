# Tasks

Un grupo, una incidencia y un PR. Depende de `web-sin-conexion` (#361). El PR actualiza `docs/documento-funcional.md` (con captura), `docs/guia-de-uso.md` y `docs/problemas-frecuentes.md`.

Incidencia: #391.

## 1. Instalar como aplicación

- [x] 1.1 Script en `scripts/` que compone los iconos de 192 y 512 px y el `maskable` desde `IconoRotamos.png`, sin ampliarlo (D2); iconos en `web/public/`
- [x] 1.2 `manifest.webmanifest` y su enlace y `theme-color` en `index.html` (D1); prueba: el manifiesto de `dist/` es JSON válido con los campos de D1 y los iconos existen
- [x] 1.3 «Instalar» en el pie de la portada con `beforeinstallprompt`, oculto en `standalone`, tras `appinstalled` y en el `.exe` (D3); pruebas con el evento simulado
- [x] 1.4 `navigator.storage.persist()` al crear un partido, sin esperar ni avisar (D4); pruebas: se pide una vez, el partido se crea aunque se rechace o no exista la API, y no se pide en el `.exe`
- [x] 1.5 Comprobación en la versión de prueba del PR: instalar en Android y en iPhone, abrir a pantalla completa y anotar un partido (comprobado en Android el 2026-12-26; en iPhone queda sin probar, por no haber uno a mano)
- [x] 1.6 Documentación: el botón en `docs/documento-funcional.md` con su captura; cómo instalarla en Android e iPhone en `docs/guia-de-uso.md`; en `docs/problemas-frecuentes.md`, que en iPhone la aplicación instalada no ve los partidos de Safari
- [x] 1.7 `npm test`, `npm run lint` y `npm run build` en `web/`
