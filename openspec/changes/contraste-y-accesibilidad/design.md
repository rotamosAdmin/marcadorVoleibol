# Design

## Context

Los colores salen de `web/src/styles/tokens.css` (temas claro y oscuro). El color de cada equipo lo elige la persona usuaria; `readable-color.ts` ya calcula el texto legible sobre un fondo.

## Goals / Non-Goals

**Goals:**
- Ninguna infracción de `color-contrast` ni de `label-content-name-mismatch` ni de `page-has-heading-one` en las pantallas de la web.

**Non-Goals:**
- Cambiar el aspecto general aprobado (acento azul, acabado televisivo).
- Revisar con lectores de pantalla reales: queda por confirmar en un teléfono.

## Decisions

### D1. Tokens

- `--text-secondary`: `rgba(60, 60, 67, 0.75)` en claro (≥ 4,5:1 sobre `#f2f2f7`) y el equivalente en oscuro.
- `--accent-text`: un azul más oscuro que `--accent` para texto de menos de 18 px sobre fondo tintado, en los dos temas; `--accent` sigue para rellenos.
- Rojo destructivo con ≥ 4,5:1 sobre su fondo.
- `.live-result-label` con `--text-secondary`.

### D2. Indicador «Saque»

Sin `opacity`; el equipo que no saca usa el color que devuelve `readable-color.ts` mezclado hacia el fondo hasta el contraste mínimo, con cualquier color de equipo.

### D3. Comprobación

`axe-core` sobre portada, `#/anotar`, partido en directo en los dos temas, `#/patrocinadores`, `#/disputado` y `#/ver/<código>` (que existe y que no), con la orden del informe del área 9. Una prueba de `readable-color.ts` con colores de equipo extremos.

## Risks / Trade-offs

- [Las capturas cambian] → Se repiten las afectadas en el mismo PR (`docs/desarrollo.md`).
