# Tasks

Un grupo, una incidencia y un PR. Depende de `cabeceras-y-carga-de-la-web`, grupo 1. El PR actualiza `docs/documento-funcional.md`, `docs/guia-de-uso.md` y `docs/problemas-frecuentes.md`.

## 1. Abrir la web sin conexión

Incidencia: #361. Hallazgos: `AUD-PRF-002`.

- [x] 1.1 Reproducir en un móvil Android y en un iPhone qué pasa al reabrir sin red (D1); si ya abre, documentarlo y cerrar aquí (no se reprodujo antes de añadir el `service worker`; ya publicado, no se puede repetir. Se da por cubierta con la 1.5)
- [x] 1.2 `sw.js` con la lista de `assets/` generada en la compilación y las reglas de D2; pruebas de la elección entre red y caché
- [x] 1.3 Registro solo en la web y en producción (D4); `sw.js` sin caché en `vercel.json`
- [x] 1.4 Aviso «Hay una versión nueva» con «Actualizar», que no aparece en la pantalla de anotar (D3)
- [x] 1.5 En la versión de prueba del PR: abrir un partido, cortar la red, cerrar y reabrir, anotar y comprobar el envío al volver la red (comprobado en Android, Chrome, el 2026-12-26 en producción; en iPhone queda sin probar)
- [x] 1.6 Documentación y capturas del aviso
- [x] 1.7 `npm test`, `npm run lint` y `npm run build` en `web/`
