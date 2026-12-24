# Proposal

## Why

El histórico de partidos (`historico-en-el-movil`) y los partidos a medias viven en el almacenamiento del navegador, que el propio navegador puede vaciar: Safari borra lo que guarda una web si pasan unos 7 días sin abrirla, y cualquier navegador lo hace con poco espacio. Instalada como aplicación, la web conserva mejor sus datos, se abre siempre en una ventana normal (nunca en incógnito) y se encuentra en la pantalla de inicio el día del partido.

## What Changes

- **Instalable**: un manifiesto web con el nombre «Marcador», el icono de Rotamos y apertura a pantalla completa, sin barra del navegador.
- **Botón «Instalar»** en el pie de la portada, junto a la versión, solo cuando el navegador ofrece instalarla (Chrome y Edge en Android y en el ordenador); desaparece una vez instalada. En iPhone se instala con «Compartir» → «Añadir a pantalla de inicio», que se explica en la guía de uso.
- **Almacenamiento persistente**: al crear el primer partido, la web pide al navegador que no borre sus datos (`navigator.storage.persist()`), sin avisos si lo rechaza.
- Solo en la web: el `.exe` no muestra el botón ni pide nada.

Fuera del alcance: abrir sin conexión, que es `web-sin-conexion`; notificaciones; publicar en las tiendas de aplicaciones.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `app-home`: requisitos nuevos «Instalar como aplicación» y «Conservar los datos del dispositivo».

## Impact

- `web/public/manifest.webmanifest` e iconos de 192 y 512 px (también «maskable») a partir de `IconoRotamos.png`; `web/index.html` con el enlace al manifiesto y `theme-color`.
- `web/src/app/`: el botón «Instalar» en el pie de la portada; la petición de almacenamiento persistente al crear un partido.
- Depende de `web-sin-conexion` (#361): una aplicación instalada que no abre sin red sería peor que la web.
- iPhone: la aplicación instalada tiene su propio almacenamiento, separado de Safari; los partidos anotados en Safari no aparecen en ella. Se documenta.
- Visible: el botón y la aplicación instalada. `docs/documento-funcional.md` (con captura), `docs/guia-de-uso.md` y `docs/problemas-frecuentes.md`.
