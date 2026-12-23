# Proposal

## Why

Anotar sigue funcionando si se corta la red con la página abierta, pero si el móvil descarta la pestaña o se recarga sin cobertura, la web no se abre y el partido en curso, guardado en el dispositivo, no se puede continuar hasta que vuelva la red (`AUD-PRF-002`, Media, `docs/auditoria/09-rendimiento-y-accesibilidad.md`). En un pabellón es el caso más probable. Se decide corregirlo: es una función nueva, pero el riesgo es perder la anotación de un partido.

## What Changes

- **La web se abre sin conexión**: un `service worker` guarda la página y sus ficheros con huella y sirve la portada, «Anotar» y la pantalla de anotar sin red.
- **Aviso de versión nueva**: cuando hay una versión publicada más reciente, se avisa con un botón para recargar; nunca se recarga sola en mitad de un partido.
- Solo en la web: el `.exe` sirve la interfaz desde su propio servidor local y no lo necesita.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `live-scoring`: requisito nuevo «Abrir sin conexión».

## Impact

- `web/public/sw.js` (o generado en la compilación con la lista de `assets/`), registro en `web/src/main.ts` solo fuera del `.exe`, aviso de versión nueva.
- `vercel.json`: `sw.js` sin caché. Depende de `cabeceras-y-carga-de-la-web` (grupo 1), que añade `headers` y la política de contenido.
- Visible: aviso de versión nueva. Documentación: `docs/documento-funcional.md`, `docs/guia-de-uso.md` y `docs/problemas-frecuentes.md`.
- Hallazgos: `AUD-PRF-002`.
