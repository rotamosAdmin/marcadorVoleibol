# Proposal

## Why

`axe-core` encuentra siete combinaciones de color por debajo del contraste 4,5:1 de WCAG AA (`AUD-PRF-003`, Media, `docs/auditoria/09-rendimiento-y-accesibilidad.md`): el texto secundario gris, los rótulos del resultado de un set, los botones azules sobre fondo tintado, el botón destructivo, «Volver» y «Compartir» en el tema oscuro y el indicador «Saque» del equipo que no saca. A quien tiene baja visión o anota al sol le cuesta leer el estado de envío y los botones secundarios. Del mismo tema, dos Bajos: el nombre accesible del botón «Saque» no contiene «Saque» (`AUD-PRF-008`) y la pantalla de un partido que no existe no tiene encabezado de primer nivel (`AUD-PRF-009`).

## What Changes

- **Contraste de 4,5:1 o más** en todo el texto: `--text-secondary` más oscuro, un color de acento para texto pequeño sobre fondo tintado en los dos temas, el rojo destructivo ajustado y el indicador «Saque» sin la opacidad de 0,55, con su color calculado por `readable-color.ts`.
- **«Saque de <equipo>»** como principio del nombre accesible del botón de saque.
- **Encabezado de primer nivel** en las pantallas de seguir un partido, también cuando no existe o aún no ha empezado.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `interface-design`: requisitos nuevos «Contraste del texto» y «Nombres accesibles».

## Impact

- `web/src/styles/tokens.css`, `web/src/styles/live.css` y los estilos que usen los colores nuevos.
- `web/src/app/live-view.ts` (nombre del botón de saque), `web/src/app/follow-view.ts` (encabezado).
- Visible: colores algo más oscuros. Documentación: capturas afectadas de `docs/capturas/` y `docs/documento-funcional.md` si describe los colores.
- Hallazgos: `AUD-PRF-003`, `AUD-PRF-008`, `AUD-PRF-009`.
