# Proposal

## Why

Tras la #343 (`AUD-API-001`), la auditoría de la API (`docs/auditoria/03-api.md`) y la de rendimiento (`docs/auditoria/09-rendimiento-y-accesibilidad.md`) dejan tres Medios y varios Bajos del marcador en directo:

- **La lógica de la API lee la IP de cabeceras de Vercel** (`AUD-API-004`, Media): en otra plataforma, cada petición podría inventarse su IP y saltarse los límites.
- **El script de Lua y los límites de Upstash no tienen pruebas** (`AUD-API-005`, Media): la pieza que impide que un envío y un relevo se pisen solo se ejecuta en producción.
- **Una petición que nunca responde detiene el envío del marcador sin avisar** (`AUD-PRF-001`, Media), y lo mismo le pasa a quien sigue el partido.
- **Abrir la lista de partidos bloquea las lecturas** de quien tiene 10 o más caducados (`AUD-API-003`, Media), porque cada uno cuenta como un código que no existe; y la lista consulta todos a la vez (`AUD-PRF-010`).
- Bajos del mismo módulo: el comando entero de Upstash en el registro (`AUD-API-006`), un `%` mal escrito da 503 (`AUD-API-007`), rutas en tres sitios y desarrollo distinto de producción (`AUD-API-008`), la interfaz de los límites junto al SDK (`AUD-API-009`), un partido de más de 96 KB se rechaza para siempre con un aviso engañoso (`AUD-PRF-007`), quien sigue consulta con la pestaña oculta (`AUD-PRF-011`) y cuatro fórmulas para «vuelve a intentarlo» (`AUD-WEB-008`).

## What Changes

- **El adaptador da la IP**: `vercel.ts` (o el de la plataforma que toque) obtiene el origen y se lo pasa a la API, que deja de mirar cabeceras de proxy.
- **Una sola tabla de rutas** para Vercel y para `npm run dev`, con el mismo envoltorio de errores; una ruta mal codificada responde como una que no existe; los errores se registran sin el comando de Upstash.
- **Límites separados de su adaptador**: `rate-limits.ts` (reglas e interfaz) y `upstash-limits.ts`.
- **Pruebas de contrato** del almacén y los límites, contra la memoria siempre y contra Upstash (emulado en la CI) cuando hay credenciales de prueba.
- **Tiempo límite de 10 s** en cada petición del cliente: si no responde, cuenta como sin conexión y entra el reintento que ya existe. Quien sigue un partido no consulta con la pestaña oculta.
- **Comprobar los partidos guardados con su enlace de edición**, no por su código: no cuenta como sondeo de códigos ni bloquea las lecturas; como mucho 4 a la vez.
- **Partido demasiado grande**: la API lo dice con un error propio y el estudio avisa con un texto que lo explica.
- **Una fórmula** para «inténtalo de nuevo» y otra para «inténtalo más tarde».

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `live-sharing`: requisitos nuevos «Comprobar los partidos guardados» y «Plataforma intercambiable».
- `live-scoring`: requisitos nuevos «Envío que no responde» y «Partido demasiado grande para enviar».

## Impact

- `web/src/server/` (`live-api.ts`, `vercel.ts`, `dev-api.ts`, `live-router.ts`, `rate-limits.ts`, `upstash-limits.ts` nuevo, `memory-store.testing.ts`), `api/matches/[id].mjs` (método nuevo).
- `web/src/services/` (`live-cloud-client.ts`, `live-sync.ts`, `live-follower.ts`, `live-match-pruner.ts`) y los avisos de `web/src/app/` y `web/src/components/`.
- `.github/workflows/ci.yml`: servicio de Redis con su emulador HTTP para las pruebas de contrato.
- Visible: aviso de partido demasiado grande, «Sin conexión» cuando la red se cuelga y textos de reintento. Documentación: `docs/documento-funcional.md`, `docs/problemas-frecuentes.md` y `docs/despliegue.md` (ruta nueva).
- Hallazgos: `AUD-API-003`, `AUD-API-004`, `AUD-API-005`, `AUD-API-006`, `AUD-API-007`, `AUD-API-008`, `AUD-API-009`, `AUD-PRF-001`, `AUD-PRF-007`, `AUD-PRF-010`, `AUD-PRF-011`, `AUD-WEB-008`.
