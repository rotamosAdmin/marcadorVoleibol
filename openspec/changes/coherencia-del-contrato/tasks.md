# Tasks

Dos grupos, dos incidencias y dos PR independientes.

## 1. Documentación y especificaciones al día

Incidencia: #375. Hallazgos: `AUD-CON-003`, `AUD-CON-004`, `AUD-CON-005`, `AUD-CON-006`, `AUD-CON-007`, `AUD-CON-008`, `AUD-CON-009`.

- [x] 1.1 `docs/guia-de-uso.md`: enlace a `rotamosAdmin/marcadorVoleibol/releases` y sin la frase del repositorio privado
- [x] 1.2 `docs/despliegue.md`: `DELETE`, los códigos de cada ruta, los límites de `LIMITS` contados por red con el tope global, y la cuenta nueva
- [x] 1.3 `docs/formato-proyecto.md`: qué se conserva en el navegador y la línea de la primera web en pasado
- [x] 1.4 `CLAUDE.md`: `-R rotamosAdmin/marcadorVoleibol` y de quién es el token
- [x] 1.5 Archivar `endurecer-api-en-directo` (D1)
- [x] 1.6 Aplicar los deltas de «Versión de esquema» y «Una sola ventana»; una línea de «una sola ventana» en el apartado 4.1 de `docs/documento-funcional.md`
- [x] 1.7 `openspec validate --all --strict`

## 2. Límites del formato comunes

Incidencia: #376. Hallazgos: `AUD-CON-001`, `AUD-CON-002`, `AUD-SEC-WEB-003`, `AUD-SEC-WEB-004`.

- [ ] 2.1 `renderer-contract.test.ts` (D2)
- [ ] 2.2 Aviso de pieza demasiado ancha en `sponsor-pieces.ts` (D3), con pruebas de la barra y del logo fijo
- [ ] 2.3 Límites de nombres y ruta del logo en `project-parser.ts` y máximo en el formulario (D4), con pruebas
- [ ] 2.4 Documentación: aviso en `docs/documento-funcional.md` y `docs/problemas-frecuentes.md`, límites en `docs/formato-proyecto.md`
- [ ] 2.5 `npm test`, `npm run lint` y `npm run build` en `web/`
