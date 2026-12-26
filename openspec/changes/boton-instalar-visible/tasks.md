# Tasks

Un grupo, una incidencia y un PR. No depende de nada abierto. El PR actualiza `docs/documento-funcional.md` y su captura `docs/capturas/web-38-instalar.png`.

Incidencia: #422.

## 1. «Instalar» con aspecto de botón

- [ ] 1.1 `downloadIcon()` delante de «Instalar» en `install-button.ts` (D2); prueba en `install-button.test.ts`: el botón tiene el icono con `aria-hidden` y su nombre accesible sigue siendo «Instalar»
- [ ] 1.2 `.home-footer .install` en `shell.css` con borde `--accent`, texto `--accent-text` en 600, `--font-note` e icono de `1em` (D1); se comprueba con `npm run dev` y `beforeinstallprompt` simulado, en claro y en oscuro, a 375 px y en el ordenador
- [ ] 1.3 `axe-core` sobre la portada con «Instalar» visible, en claro y en oscuro, sin infracciones de `color-contrast` ni `label-content-name-mismatch` (D3; cómo, en `docs/desarrollo.md`)
- [ ] 1.4 Documentación: en `docs/documento-funcional.md`, el aspecto de **Instalar** en el pie, y la captura `web-38-instalar.png` repetida con el mismo nombre; `docs/guia-de-uso.md` solo si hace falta (hoy no describe su aspecto)
- [ ] 1.5 `npm test`, `npm run lint` y `npm run build` en `web/`
- [ ] 1.6 Comprobación en el móvil Android, en la versión de prueba del PR: «Instalar» se reconoce como botón junto a la versión y al pulsarlo se instala como antes
