# Design

## Context

`createInstallPrompt` solo marca `available` cuando llega `beforeinstallprompt`, que iOS no lanza. `browserInstallHost` ya lee `navigator.standalone`, propio de iOS, para saber si se abre instalada. La aplicación instalada en iOS guarda sus datos aparte de Safari (`docs/problemas-frecuentes.md`).

## Goals / Non-Goals

**Goals:**
- Que en iPhone y iPad se descubra cómo instalar la web.

**Non-Goals:**
- Instalar con un toque: iOS no lo permite a una web.
- Pasar los partidos de Safari a la aplicación instalada.

## Decisions

### D1. Reconocer iOS por `navigator.standalone`

Vale `false` en un navegador de iOS y `true` en la aplicación instalada; en los demás no existe. `InstallHost` gana `isIos()`, y `InstallPrompt`, `manual`, que hace `available` cierto sin evento. *Alternativa descartada*: mirar el `userAgent`, que en iPad se hace pasar por Mac.

### D2. Diálogo con `choiceDialog`

Sin opciones y con `cancelLabel: 'Cerrar'`: es modal, se cierra con Escape y no hace falta un componente nuevo. `choiceDialog` recibe hoy un texto; se le permite recibir nodos para poner los dos pasos en una lista, con `shareUpIcon()` junto a «Compartir». Lo abre el botón, no el servicio, que sigue sin tocar la página.

### D3. El mismo botón

Mismo texto, icono y estilo: solo cambia lo que hace al pulsarlo.

## Risks / Trade-offs

- [Un navegador dentro de otra aplicación puede no ofrecer «Añadir a pantalla de inicio»] → Los pasos no le sirven; se abre en Safari. No se detecta.
- [En iOS no hay forma de saber desde Safari que ya está instalada] → El botón sigue saliendo en Safari.
