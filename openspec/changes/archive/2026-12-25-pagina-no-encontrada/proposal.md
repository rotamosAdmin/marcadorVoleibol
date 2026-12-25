# Proposal

## Why

Una dirección que no existe en `https://marcador.rotamos.es/` (un enlace mal copiado, una ruta antigua, `/v/` sin código) muestra la página genérica de Vercel, en inglés y sin la marca: «This page doesn’t exist. It may have been moved, removed, or never existed. 404 NOT_FOUND» y un identificador interno. Quien llega ahí no sabe que está en Marcador ni cómo volver.

## What Changes

- **Página «no encontrada» propia**: con el logotipo de Rotamos y «Marcador», los colores y la tipografía de la web, en claro u oscuro según el sistema, y en español.
- **Vuelta a la portada**: un botón «Ir a la portada» y, pasados unos segundos, la redirección automática a `https://marcador.rotamos.es/`, también sin JavaScript.
- La respuesta sigue siendo un 404, para que los buscadores no la indexen como una página más.

Fuera del alcance: las rutas con `#` dentro de la aplicación (`#/…` que no existe), que ya resuelve la propia aplicación; las respuestas de `/api/`, que siguen en JSON; y el `.exe`, que no sirve direcciones públicas.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `app-home`: requisito nuevo «Página no encontrada».

## Impact

- `web/404.html`, nuevo; `web/public/` con su hoja de estilos; `web/vite.config.ts` (segunda entrada de la compilación).
- `vercel.json`: sin cambios; Vercel sirve `404.html` de la carpeta publicada con estado 404.
- Compatible con la política de contenido prevista en `cabeceras-y-carga-de-la-web` (sin scripts ni estilos en línea).
- Visible: la página nueva. `docs/documento-funcional.md` (con captura), `docs/despliegue.md` y `docs/problemas-frecuentes.md`.
