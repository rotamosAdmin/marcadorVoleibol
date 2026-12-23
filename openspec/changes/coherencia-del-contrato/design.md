# Design

## Context

El estudio y el `renderer` comparten un formato de paquete con dos constantes de versión independientes (`package-format.ts` y `project_package.py`) y un límite de tamaño de pieza (`_MAX_PIECE_SIDE = 100_000`) que solo conoce el `renderer`. `safe-svg.test.ts` ya lee `safe_svg.py` para comprobar que lo que dibuja el estudio pasa el filtro del `renderer`: es el modelo para unir los dos programas.

## Goals / Non-Goals

**Goals:**
- Que la documentación diga lo que hace el programa hoy.
- Que un desacuerdo entre el estudio y el `renderer` rompa una prueba, no un vídeo.

**Non-Goals:**
- Quitar el repositorio de proyectos del navegador: solo se documenta.
- Ampliar `compare_svg.py` (`AUD-CON-010`, aceptado).

## Decisions

### D1. Archivar en el grupo 1

`openspec archive endurecer-api-en-directo` en el PR del grupo 1, que ya toca `openspec/specs/`.

### D2. Pruebas que leen el `renderer`

`renderer-contract.test.ts` lee `project_package.py` con una expresión y comprueba que `SCHEMA_VERSION` es la del estudio, que `MIN_SCHEMA_VERSION` es `VERSION_OF.base` y que `_MAX_PIECE_SIDE` es la constante que usa el aviso de D3.

### D3. Aviso de pieza demasiado ancha

`sponsor-pieces.ts` calcula el tamaño de cada pieza con `sponsorPieceSize` o la tira, y si pasa de `MAX_PIECE_SIDE` (100 000) da un aviso que impide generar, como los solapes: «Demasiados patrocinadores en la barra: quita alguno o sus lemas» (o «en el logo fijo»).

### D4. Límites al importar

`project-parser.ts`: `name`, `abbreviation` y `shortName` de equipo y `name` de jugador con 100 caracteres como mucho (el mismo máximo que en directo); `file` de patrocinador igual a `sponsorImageFile(id)`. El formulario de equipos limita el nombre a 100.

## Risks / Trade-offs

- [Un paquete antiguo con un nombre de más de 100 caracteres deja de importarse] → Es improbable; el error lo dice y se puede acortar en el estudio que lo creó.
