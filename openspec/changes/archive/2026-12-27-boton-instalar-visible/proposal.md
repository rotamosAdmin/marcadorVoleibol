# Proposal

## Why

En la prueba de `instalar-como-app` en Android, el «Instalar» del pie de la portada se confundía con una etiqueta: es un botón de texto plano (`button--plain`), sin borde, junto a la versión en letra pequeña, y no parece que se pueda pulsar. Instalar la web conserva mejor los datos del móvil (los partidos y el histórico), así que conviene que se vea como lo que es.

## What Changes

- «Instalar» pasa a ser un botón pequeño con borde del color de acento, texto de acento e icono de descarga delante, en el mismo sitio: el pie de la portada, junto a «Marcador v…».
- Sigue siendo discreto: no crece ni sube de sitio, no rellena de color y no añade ningún texto explicativo.
- Cuándo aparece no cambia: solo mientras el navegador ofrece instalar, nunca instalada, en Safari de iPhone ni en el `.exe`.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `app-home`: el requisito «Instalar como aplicación» dice cómo se ve «Instalar» en el pie (botón con borde de acento e icono de descarga), para que se reconozca como un botón.

## Impact

- `web/src/components/install-button.ts`: el icono de descarga delante del texto.
- `web/src/styles/shell.css`: el aspecto de `.home-footer .install` (borde, color y tamaño de texto).
- `web/src/components/install-button.test.ts`: el icono y el nombre accesible.
- Documentación: `docs/documento-funcional.md` y su captura `docs/capturas/web-38-instalar.png`; `docs/guia-de-uso.md` si nombra su aspecto.
- Sin cambios en la API, el `.exe` ni las dependencias.
