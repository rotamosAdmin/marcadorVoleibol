# Design

## Context

- `createDisputedView` (`web/src/app/disputed-view.ts`) pone en `.menu`, por este orden: «Nuevo proyecto», «N vídeos en cola» (oculto sin trabajos), el botón y el panel de «Importar proyecto», el botón y el panel de «Abrir proyecto existente», y el enlace «Patrocinadores» (oculto con la biblioteca vacía). La portada web (`home-view.ts`, `.menu.home`) usa la misma rejilla con dos: el enlace «Anotar un partido en directo» y el botón «Seguir un partido».
- En `web/src/styles/shell.css`, a partir de 48rem, `.menu` tiene `repeat(3, minmax(0, 1fr))`, los botones van en `grid-row: 1` y el panel en `grid-row: 2; grid-column: 1 / -1`. El enlace «Patrocinadores» va en la fila 3 (`sponsors.css`).
- El panel tiene todas las esquinas redondeadas y solo `.menu > .panel:last-child` cuadra la superior derecha. El último hijo es siempre el enlace «Patrocinadores», visible o no, así que la regla no se aplica nunca.
- En `web/src/styles/components.css`, la línea de reposo de los campos se apaga con `--field-line: none` en `.menu`, que abarca las dos portadas.
- El botón abierto ya cuadra sus esquinas inferiores y no se encoge al pulsarlo (`aria-expanded='true'`).

## Goals / Non-Goals

**Goals:**

- Botón abierto y panel, un solo bloque: el panel empieza bajo el botón, ocupa toda la fila y no deja ningún recorte en la esquina que comparten.
- Que siga siendo así cuando aparece o desaparece «N vídeos en cola».
- La línea fina en los campos de «Importar proyecto».

**Non-Goals:**

- Cambiar el aspecto en el móvil, el orden de los botones o lo que hay dentro de los paneles.
- Dar la línea al campo de «Seguir un partido» de la portada web.
- Que el panel quede solo bajo su botón en lugar de ocupar toda la fila: el requisito «Móvil y escritorio» pide que ocupe todo el ancho.

## Decisions

### D1. Tantas columnas como botones visibles

La rejilla usa `repeat(var(--menu-columns, 3), minmax(0, 1fr))`. `createDisputedView` pone `--menu-columns` en `.menu`: 3, o 4 mientras «N vídeos en cola» está visible, en la misma suscripción a la cola que ya lo muestra u oculta. La portada web sigue con sus dos columnas de `.menu.home`.

Así ningún botón cae en una columna implícita, y `grid-column: 1 / -1` cubre toda la fila.

Alternativa descartada: contar los botones visibles solo con CSS (`:has()` con `:nth-child(n of …)`). Funciona en WebView2, pero el selector depende del orden y de las clases de todos los hijos de `.menu`, incluido el enlace de la fila 3, y es difícil de leer. Alternativa descartada: `grid-auto-flow: column` sin columnas explícitas, porque entonces `1 / -1` no abarca las implícitas y el panel no ocupa la fila.

### D2. Esquina cuadrada según el botón, no según el panel

La esquina superior derecha del panel se cuadra cuando su botón es el último botón desplegable de la fila: `.menu > button[aria-expanded]:last-of-type + .panel`. Los botones son `button` y el enlace «Patrocinadores» y «Anotar un partido en directo» son `a`, así que el enlace del final no interfiere. Se quita la regla `.panel:last-child`.

Con las columnas de D1, «Importar proyecto» nunca queda en un extremo (detrás va siempre «Abrir proyecto existente»): su panel tiene el borde superior recto bajo el botón y las esquinas redondeadas lejos de él, sin recorte. Ningún botón desplegable va el primero, así que no hace falta cuadrar la superior izquierda; si alguna vez lo fuera, se añadiría la regla simétrica.

### D3. La línea, fuera solo de la portada web

La excepción de `components.css` pasa de `.menu` a `.menu.home`. Los campos de «Importar proyecto» toman la línea, el anillo de foco y la línea roja de error de los demás campos. El selector de archivo del ZIP sigue sin línea, como pide el requisito.

## Risks / Trade-offs

- [Si se añade otro botón a la fila, hay que actualizar `--menu-columns`] → Se calcula en un solo sitio de `createDisputedView`, junto al botón que puede aparecer.
- [El cambio de columnas al aparecer la cola mueve los botones] → Ya ocurría al aparecer el cuarto botón; ahora además el panel abierto sigue bajo el suyo.
