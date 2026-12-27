# Design

## Context

`createInstallButton` crea `<button class="button button--plain install">Instalar</button>` dentro de `.home-footer`, que centra la versión y el botón en una fila. `button--plain` no tiene fondo ni borde, y el texto queda en peso normal: al lado de la versión, en `--font-note`, se lee como una etiqueta más. `icons.ts` ya tiene `downloadIcon()`, que toma el color del texto y lleva `aria-hidden`. Los colores salen de `tokens.css` (`--accent` para trazos y rellenos, `--accent-text` para texto), con valores para claro y oscuro.

## Goals / Non-Goals

**Goals:**
- Que «Instalar» se reconozca como botón sin cambiar su sitio ni su peso en la portada.

**Non-Goals:**
- Una variante de botón nueva para toda la aplicación.
- Cambiar cuándo aparece o qué hace al pulsarlo.

## Decisions

### D1. Estilo local del pie, sobre `button--plain`

Se mantiene `button--plain` (sin fondo, texto `--accent-text`, el efecto al pulsar) y `.home-footer .install` añade `border: 1px solid var(--accent)`, `font-weight: 600`, `font-size: var(--font-note)` y un `padding` horizontal menor. La altura sigue en `--tap-min`, que ya da `button--plain`. *Alternativa descartada*: una variante `button--outlined` en `components.css`; hoy solo la usaría este botón, y un estilo nuevo en el sistema de componentes se decide cuando haya un segundo uso.

### D2. Icono delante del texto

`createInstallButton` añade `downloadIcon()` antes de «Instalar». El hueco entre los dos lo da el `gap` de `button--plain`. El icono va al tamaño del texto (`1em`) para que el botón siga siendo pequeño. Como el icono tiene `aria-hidden`, el nombre accesible sigue siendo «Instalar», y la comprobación de `label-content-name-mismatch` no cambia.

### D3. Contraste

El texto usa `--accent-text`, que ya cumple 4,5:1 sobre el fondo de la portada en claro y en oscuro (requisito de contraste de `interface-design`). El borde usa `--accent`. Como borde de un control necesita 3:1, que el azul de acento cumple en los dos temas. Se comprueba con `axe-core` en la portada, en claro y en oscuro, como en `docs/desarrollo.md`.

## Risks / Trade-offs

- [En pantallas estrechas, versión y botón no caben en una fila] → `.home-footer` ya tiene `flex-wrap`: el botón pasa debajo, centrado.
- [Un botón con borde llama más la atención en el ordenador, donde instalar importa menos] → Solo aparece cuando el navegador lo ofrece, y desaparece al instalar.
