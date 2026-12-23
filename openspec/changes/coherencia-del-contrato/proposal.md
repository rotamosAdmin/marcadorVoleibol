# Proposal

## Why

La auditoría del contrato y la coherencia (`docs/auditoria/07-contrato-y-coherencia.md`) y la de seguridad del estudio (`docs/auditoria/04-seguridad-estudio.md`) dejan solo Bajos, pero varios los lee la persona usuaria o quien mantiene el servicio:

- **Documentación y especificaciones**: la guía dice que el repositorio es privado y enlaza a la cuenta antigua (`AUD-CON-004`); `despliegue.md` no recoge el borrado ni los límites de la #343 (`AUD-CON-003`); `formato-proyecto.md` contradice a `desarrollo.md` (`AUD-CON-005`); «Versión de esquema» solo enumera la 3, la 4 y la 5 (`AUD-CON-006`); `endurecer-api-en-directo` está terminado sin archivar (`AUD-CON-007`); «una sola ventana» no está especificado (`AUD-CON-008`); `CLAUDE.md` y `despliegue.md` nombran la cuenta `oianer` (`AUD-CON-009`).
- **Límites del formato**: con muchos patrocinadores, la barra o el logo fijo superan el ancho que admite el `renderer` y el vídeo falla con un mensaje que no lo explica (`AUD-CON-001`); nada comprueba que el estudio y el `renderer` conozcan la misma versión del esquema (`AUD-CON-002`); los nombres de equipos y de jugadoras y jugadores no tienen longitud máxima al importar (`AUD-SEC-WEB-003`), y la ruta del logo de un patrocinador no se comprueba (`AUD-SEC-WEB-004`).

## What Changes

- **Documentación al día**: enlaces y visibilidad del repositorio, rutas, códigos y límites de la API, proyectos en el navegador y la cuenta `rotamosAdmin`.
- **Especificaciones al día**: archivar `endurecer-api-en-directo`, la lista completa de versiones del esquema y el requisito «Una sola ventana».
- **Aviso de demasiados patrocinadores** en una pieza, antes de generar el vídeo.
- **Pruebas que unen los dos programas**: la versión del esquema y el ancho máximo de una pieza se leen del `renderer` en una prueba del estudio.
- **Límites al importar**: nombres de 100 caracteres como mucho y la ruta del logo de cada patrocinador, la que le corresponde por su id.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `project-import-export`: «Versión de esquema» con la lista completa; requisito nuevo «Límites al importar».
- `windows-desktop-app`: requisito nuevo «Una sola ventana».
- `sponsor-overlays`: requisito nuevo «Demasiados patrocinadores en una pieza».

## Impact

- `docs/guia-de-uso.md`, `docs/despliegue.md`, `docs/formato-proyecto.md`, `docs/documento-funcional.md`, `CLAUDE.md`.
- `openspec/specs/` (archivo de `endurecer-api-en-directo` y los deltas de este cambio).
- `web/src/domain/sponsor-pieces.ts` (aviso), `web/src/import/project-parser.ts` (límites), `web/src/app/teams-view.ts` (máximo del nombre), pruebas nuevas que leen `renderer/src/volleyscore_renderer/project_package.py`.
- Visible: aviso de demasiados patrocinadores y nombres con máximo. Documentación en el mismo PR.
- Hallazgos: `AUD-CON-001` a `AUD-CON-009`, `AUD-SEC-WEB-003`, `AUD-SEC-WEB-004`.
