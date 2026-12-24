# Design

## Context

La web es una sola página servida desde la raíz de `marcador.rotamos.es`, con `base: './'` para el `.exe`. Ya tiene `favicon.png` (64 px) y `apple-touch-icon.png` (180 px). La fuente del icono es `IconoRotamos.png` (296×327, en el archivo de `portada-rotamos-marcador`). `web-sin-conexion` añade el `service worker`; sin él, Chrome ya permite instalar, pero la aplicación no abriría sin red.

## Goals / Non-Goals

**Goals:**
- Instalar la web con su nombre e icono y abrirla sin la barra del navegador.
- Que el navegador conserve los partidos y el histórico.

**Non-Goals:**
- Abrir sin conexión (`web-sin-conexion`), notificaciones o tiendas de aplicaciones.
- Mostrar instrucciones de instalación en la pantalla para iPhone: van en la guía de uso (textos de ayuda breves).

## Decisions

### D1. Manifiesto

`web/public/manifest.webmanifest`: `name` y `short_name` «Marcador», `lang: es`, `start_url: "/"`, `scope: "/"`, `display: standalone`, `background_color` y `theme_color` del fondo claro de `tokens.css`, e iconos de 192 y 512 px (`purpose: any`) y uno de 512 px `maskable`. `index.html` lo enlaza con `<link rel="manifest">` y añade `<meta name="theme-color">`. El `.exe` lo sirve también, pero su ventana no lo usa.

### D2. Iconos sin ampliar el logotipo

El logotipo no tiene más resolución que 296×327: los iconos se componen centrando el logotipo, sin ampliarlo, sobre el color de fondo del manifiesto. En el de 512 px ocupa menos del 80 % central, la zona que respeta la máscara de Android, así que sirve también de `maskable`. El de 192 px lo reduce. Se generan una vez con un script en `scripts/` y se guardan en `web/public/`.

### D3. Botón «Instalar»

La portada escucha `beforeinstallprompt`, guarda el evento y muestra «Instalar» en el pie, junto a «Marcador v…»; al pulsarlo llama a `prompt()`. Con `appinstalled`, o si `matchMedia('(display-mode: standalone)')` es cierto, no aparece. En el `.exe` no se escucha (la misma comprobación que elige el adaptador de escritorio). Safari no emite el evento: en iPhone no hay botón. *Alternativa descartada*: un aviso emergente que invite a instalar; molesta y repite lo que ya ofrece el navegador.

### D4. Almacenamiento persistente

Al crear un partido, si `navigator.storage?.persisted()` es falso, se llama una vez a `navigator.storage.persist()`, sin esperar el resultado para crear el partido ni avisar si se rechaza. Chrome lo concede casi siempre a una web instalada o muy usada; Firefox puede preguntar, y por eso se pide al crear el partido, justo después de un toque.

## Risks / Trade-offs

- [En iPhone, la aplicación instalada no ve los partidos de Safari] → Se documenta en la guía y en problemas frecuentes: instalarla antes de anotar, o descargar y no depender de Safari.
- [Un manifiesto con `start_url` absoluto en el `.exe`] → El `.exe` no instala nada; el manifiesto no le afecta.
- [Icono pequeño en pantallas densas] → Si se ve borroso, pedir el logotipo en SVG o a más resolución y regenerar con el mismo script.
