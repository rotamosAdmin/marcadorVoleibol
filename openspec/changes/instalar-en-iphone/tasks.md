# Tasks

Un grupo, una incidencia y un PR. No depende de nada abierto.

Incidencia: #426.

## 1. «Instalar» en iPhone y iPad

- [x] 1.1 `isIos()` en `InstallHost` y `manual` en `InstallPrompt` (D1), con pruebas en `install-prompt.test.ts`: iOS sin instalar, iOS instalada y sin iOS
- [x] 1.2 Diálogo con los pasos al pulsar «Instalar» cuando es manual (D2, D3), con pruebas en `install-button.test.ts`: se abre, «Cerrar» lo cierra y el botón sigue
- [x] 1.3 Comprobar con `npm run dev` y `navigator.standalone` simulado, en claro y en oscuro, a 375 px: portada y diálogo, sin infracciones de `axe-core`
- [x] 1.4 Documentación: `docs/documento-funcional.md` (con la captura del diálogo), `docs/guia-de-uso.md` y `docs/problemas-frecuentes.md`, que hoy dicen que en iPhone no hay botón
- [x] 1.5 `npm test`, `npm run lint` y `npm run build` en `web/`
- [ ] 1.6 Comprobación en un iPhone, en la versión de prueba del PR: sale «Instalar», los pasos sirven y, instalada, el botón no aparece
