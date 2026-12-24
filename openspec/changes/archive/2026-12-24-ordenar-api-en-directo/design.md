# Design

## Context

La API (`web/src/server`) ya recibe `Request` y devuelve `Response` estándar, guarda tras `LiveStore` y limita tras `RateLimits`. La #343 (`endurecer-api-en-directo`) añadió los límites de escritura, el tope global y `originOf` con IPv6 por `/64`. Quedan la IP leída dentro de la lógica, tres tablas de rutas, el adaptador de límites junto a su interfaz y ninguna prueba del adaptador de Upstash. En el cliente, ninguna petición tiene tiempo límite y la lista de partidos guardados consulta cada código como lo haría quien prueba códigos.

## Goals / Non-Goals

**Goals:**
- Pasar a otra plataforma solo obliga a escribir su adaptador (simulacro: S).
- Lo que se ejecuta en producción (script de Lua, límites de Upstash) se prueba en la CI.
- Una red colgada se trata como una red caída, en quien anota y en quien sigue.

**Non-Goals:**
- Enviar solo los eventos nuevos (`AUD-PRF-006`, aceptado: decisión L3 de `marcador-en-directo`).
- Cambiar la caché de la CDN del resumen.

## Decisions

### D1. El origen como parámetro

Cada función de `liveApi` recibe `(request, client)` con `client = { origin: string }`. `vercel.ts` calcula el origen con `x-real-ip` y `networkOf`; `dev-api.ts`, con la dirección del socket. `live-api.ts` ya no lee cabeceras de proxy y sus pruebas pasan el origen explícitamente.

### D2. Una tabla de rutas

`routeLiveApi` (`live-router.ts`) es la única tabla. `vercel.ts` y `dev-api.ts` la llaman dentro del mismo envoltorio `route`, que convierte una excepción en 503 `unavailable` y registra `error.name` y el mensaje cortado antes de `, command was:`. Un método no permitido da 405 en los dos. Los ficheros de `api/` siguen siendo uno por ruta porque Vercel lo exige, y solo delegan.

### D3. Decodificar sin lanzar

`safeDecode(segment)` devuelve `null` ante un `URIError`; la ruta responde como a un código o id sin forma válida (404 en las lecturas, 403 en las de edición).

### D4. Pruebas de contrato

`live-store.contract.ts` y `rate-limits.contract.ts` describen el comportamiento (condiciones, escrituras, renovación, borrado, caducidad; ventana, bloqueo y `blocked`) y se ejecutan contra `MemoryStore` y `MemoryLimits` siempre, y contra `redisStore` y `upstashLimits` si están `TEST_KV_REST_API_URL` y `TEST_KV_REST_API_TOKEN`. En la CI, el trabajo `web` levanta `redis` y `hiett/serverless-redis-http` como servicios, que dan la misma API HTTP que Upstash. *Alternativa descartada*: una base de datos de Upstash de pruebas; gasta cuota y necesita un secreto en la CI.

### D5. Tiempo límite en el cliente

`#request` y `#read` de `LiveCloudClient` usan `AbortSignal.timeout(10_000)`; un aborto se traduce a `{ kind: 'offline' }`, así `LiveSync` y `LiveFollower` reintentan con su espera escalonada y el indicador muestra «Sin conexión». `LiveFollower.refresh` no pide con la pestaña oculta y espera a `visibilitychange`.

### D6. Comprobar los partidos guardados

`GET /api/matches/<id>` con la cabecera del secreto de edición responde 204 si el secreto es el del partido y 403 si no o si no existe (como el resto de rutas de edición). Cuenta en el límite `write`, no en `read` ni en `miss`: dos comandos (límite y registro de edición). `availableMatches` usa esta ruta, de 4 en 4, y solo borra del dispositivo los que reciben 403; sin conexión o con 429, los da todos. *Alternativa descartada*: una ruta que compruebe varios códigos de lectura a la vez; abriría una forma barata de probar códigos.

### D7. Partido demasiado grande

Crear y enviar responden `413` con `{ error: 'too-large' }` cuando el cuerpo pasa de `MAX_BODY_BYTES`. El cliente lo traduce a `{ kind: 'rejected', reason: 'too-large' }`, no reintenta, y la pantalla de anotar avisa «El partido es demasiado grande para enviarlo». El partido sigue guardado en el dispositivo.

### D8. Fórmulas de reintento

«Inténtalo de nuevo.» cuando se puede repetir enseguida y «Inténtalo más tarde.» cuando conviene esperar (límites, servicio no disponible). «Comprueba la conexión e inténtalo de nuevo.» para los fallos de red.

## Risks / Trade-offs

- [Los servicios de la CI alargan el trabajo `web`] → Arrancan en segundos; las pruebas de contrato son pocas.
- [El emulador no es Upstash] → Ejecuta el mismo Lua en un Redis real; las diferencias de Upstash (límites de tamaño) ya están cubiertas por `MAX_BODY_BYTES`.
- [Comprobar con el secreto gasta del límite `write`] → 900 por hora y red; una lista de 20 partidos usa 20.
