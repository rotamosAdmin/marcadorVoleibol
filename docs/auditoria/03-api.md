# API y servidor (`AUD-API`)

- **Fecha:** 2026-12-23 (`AUD-API-001` y `002`, revisados el mismo día con los datos del panel de Upstash y las cabeceras de la web publicada)
- **Commit de `main` auditado:** `b59d89d` (el código de `api/` y `web/src/server` no ha cambiado desde `a6ad884`, el de la línea base).
- **Alcance:** los 14 ficheros del área 3 en `00-inventario.md`: `api/live/[code].mjs`, `api/log/[code].mjs`, `api/matches.mjs`, `api/matches/[id].mjs`, `api/matches/[id]/control.mjs`, `web/src/server/{dev-api,live-api,live-router,live-store,memory-store.testing,rate-limits,redis-store,vercel}.ts` y `web/vite.server.config.ts`. Para seguir el flujo se leyeron también, sin auditarlos (son de las áreas 2, 4 y 8): `web/src/domain/live-cloud.ts` (códigos, secretos e ids), `parseCloudMatch` de `web/src/import/project-parser.ts`, los clientes `web/src/services/live-cloud-client.ts`, `live-follower.ts` y `live-match-pruner.ts`, `web/vite.config.ts` (servidor de desarrollo), `vercel.json` y `web/src/server/live-api.test.ts`. También el código de `@upstash/ratelimit` 2.2.4 y `@upstash/redis` 1.41.1 de `web/node_modules`, para confirmar su comportamiento ante fallos. `api/_lib/` es el paquete generado (no versionado) y queda fuera. No se ha hecho ninguna petición a la web publicada (`design.md`, «Non-Goals»).
- **Herramientas y órdenes** (ninguna queda instalada; tras cada una, `git status` solo mostraba `docs/auditoria/`):
  - `jscpd` 5.4.4: `npx --yes jscpd@5.4.4 src/server ../api --ignore "**/_lib/**,**/*.test.ts" --reporters console --min-lines 3 --min-tokens 30` (en `web/`). 4 clones, 21 líneas (3,38 %), todos dentro de `live-api.ts`.
  - `eslint` 10.16.0 con `typescript-eslint` 8.75.0 `strictTypeChecked`, más `complexity` 15, `max-lines-per-function` 80 y `max-params` 4: `npx eslint -c <temporal>/eslint.server.mjs --no-config-lookup src/server/*.ts` sin pruebas (en `web/`). 12 avisos; ninguno de complejidad.
  - `semgrep` 1.190.0 (`p/javascript`, `p/typescript`) y `knip` 6.57.0: los resultados de `00-linea-base.md` ya cubren `web/src` y `api` (0 hallazgos de `semgrep`; `knip` no señala nada de `server/`). No se repitieron.
  - `node -e "decodeURIComponent('%E0')"` para confirmar `AUD-API-007` (`URIError URI malformed`).
  - Lectura del código para todo lo demás: rutas, validación, autorización, Redis, límites, registros y proveedores.

## Resumen

| Severidad | Hallazgos |
|---|---:|
| Crítica | 1 |
| Alta | 0 |
| Media | 3 |
| Baja | 6 |
| Informativa | 5 |

La API está bien planteada: la lógica no conoce Vercel ni Upstash salvo por la IP del cliente, el almacén es una interfaz propia con escritura condicional atómica, el secreto solo se guarda como SHA-256 y un secreto falso recibe lo mismo que un partido que no existe. Lo importante es un hallazgo **Crítico** de los límites de uso (`AUD-API-001`): cualquiera puede agotar los 500 000 comandos al mes del plan Free de Upstash con envíos falsos sin límite, o llenar sus 250 MB creando partidos desde varias IP, y dejar el marcador en directo sin funcionar; tiene la incidencia #343. La sospecha sobre la caché de la CDN (`AUD-API-002`) se descartó mirando las cabeceras en la web publicada. Confirmado está que el estudio puede bloquearse a sí mismo las lecturas al limpiar partidos caducados (`AUD-API-003`).

## Hallazgos

### AUD-API-001 · Cualquiera puede agotar los comandos del mes o llenar la base de datos

- **Severidad:** Crítica
- **Categoría:** seguridad
- **Esfuerzo:** M
- **Decisión propuesta:** corregir
- **Estado:** confirmado (lectura del código y límites del plan Free de Upstash vistos en su panel el 2026-12-23: **500 000 comandos al mes**, 10 000 por segundo, **250 MB de datos** y 10 GB de tráfico al mes; uso de diciembre hasta el día 23: 127 000 comandos, 255 KB de datos y 22 MB de tráfico). No se ha probado contra la web publicada. La expulsión de claves (*eviction*) está **desactivada** (pestaña Settings del panel, comprobado el mismo día): al llenarse, Upstash rechaza las escrituras y no borra partidos.
- **Evidencia:**
  - `web/src/server/live-api.ts:27`: un partido puede ocupar hasta 256 KB, y `parseCloudMatch` no limita el número de eventos (`web/src/import/project-parser.ts:612`, `events: listById(event)`), solo la longitud de los nombres.
  - `live-api.ts:61-75`: cada partido guarda el registro entero (`live:log:<código>`) y el resumen, durante 30 días (`MATCH_TTL_SECONDS`, `:25`).
  - `web/src/server/rate-limits.ts:10`: el único freno para crear es 10 partidos por hora **y por IP**; no hay un tope global ni por red. Con IPv6, una sola conexión doméstica tiene millones de direcciones.
  - Cuenta: 250 MB / 256 KB ≈ 1 000 partidos. Con 10 IP basta con unas 10 horas; con direcciones IPv6 distintas, minutos. Lo ocupado no se libera hasta 30 días después.
  - `live-api.ts:130-153` (`sendMatch`) y `:156-177` (`takeControl`) no llaman a `limits`: cada `PUT /api/matches/<uuid>` o `POST …/control` con un secreto con forma válida (`isEditKey`, `web/src/domain/live-cloud.ts:29`) y un UUID cualquiera gasta un `GET` en Redis (`authorize`, `live-api.ts:78-82`) antes de responder 403. Además, el cuerpo se analiza (`parseCloudMatch` y `summarizeLiveMatch`, `:239`) antes de comprobar el secreto; en `createMatch`, también antes del límite (`:101-107`).
  - `live-api.ts:85-95`: las lecturas por código gastan dos comandos de límites (`hit('read')` y `allowed('miss')`) **también cuando se rechazan**: el límite de lectura frena a quien lee, pero no protege la cuota.
  - Coste por petición (lectura del código): crear 3 comandos; enviar 2; relevo 3; borrar 3; leer por código 3, o 4 si no existe (cada `limit()` y `getRemaining()` de `@upstash/ratelimit` es un `EVALSHA`).
  - Cuenta: los 373 000 comandos que quedaban en diciembre se gastan con unos 4 envíos falsos por segundo durante un día, desde una sola IP y sin ningún límite que lo frene.
- **Impacto:** cualquiera en internet, sin conocer ningún partido, deja el marcador en directo sin funcionar para todo el mundo. Con envíos falsos agota los comandos del mes: todas las rutas responden 503 (`web/src/server/vercel.ts:28-33`) hasta que empiece el mes siguiente. Creando partidos desde varias IP llena los 250 MB, y lo ocupado dura 30 días. Con la base de datos llena, como la expulsión está desactivada, Upstash rechaza las escrituras: nadie puede crear ni enviar partidos, aunque no se pierde lo ya guardado. Si algún día se activa la expulsión, Redis borraría claves para hacer sitio y se perderían en silencio partidos reales, o solo una de sus tres claves. Todo ello es Crítico según D5. Aparte del abuso, el uso normal ya gastó el 25 % de los comandos en diciembre: un mes con muchos partidos seguidos podría acercarse al tope sin ataque.
- **Recomendación:**
  - Un tope global de partidos nuevos (por ejemplo, unos cientos al día para toda la web) además del de por IP, y agrupar IPv6 por `/64` al contar.
  - Acotar el tamaño real de un partido (número máximo de eventos según las reglas, o bajar `MAX_BODY_BYTES`) y dar una caducidad corta a lo que se crea y no se vuelve a enviar.
  - Contar `sendMatch` y `takeControl` en un límite por IP (por ejemplo, `write`, generoso: un dispositivo envía como mucho un registro por punto) y ordenar las comprobaciones de barato a caro: forma del secreto y del id → límite → secreto en Redis → validar el cuerpo.
  - Bajar los comandos por lectura (por ejemplo, un solo script que compruebe los dos límites y lea el resumen en un comando, o llevar los límites de lectura al Firewall de Vercel) y vigilar el consumo mensual: con el uso real, el tope de 500 000 está a un factor 4.
  - Mantener desactivada la expulsión de claves en Upstash (lo está), y activar el aviso de uso si el plan lo permite.
  - Valorar una regla de límite en el Firewall de Vercel para `/api/*`.
- **Incidencia:** #343.

### AUD-API-003 · Limpiar partidos caducados cuenta como «códigos que no existen» y bloquea las lecturas

- **Severidad:** Media
- **Categoría:** errores
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado (lectura del código)
- **Evidencia:**
  - `web/src/services/live-match-pruner.ts:16-18`: al abrir la lista de partidos en directo (`web/src/app/live-match-list.ts:13`) se consulta el resumen de **todos** los partidos guardados a la vez (`Promise.all`).
  - `web/src/server/live-api.ts:87-94`: cada código que no está en la nube suma al límite `miss` (10 en 10 minutos, `rate-limits.ts:16`), y mientras se pase de él se rechaza **cualquier** lectura de esa IP con 429, también la de códigos que existen.
  - Las lecturas de la lista también cuentan para el límite de 60 por minuto: una lista larga lo gasta de golpe.
- **Impacto:** quien tenga 10 o más partidos que han caducado (30 días sin cambios: por ejemplo, tras el parón de una temporada) y abra la lista, queda 10 minutos sin poder seguir partidos ni importar el registro desde ese dispositivo, y lo mismo quienes compartan su IP. El mensaje que ve es el de «no disponible», sin relación con lo que ha hecho.
- **Recomendación:** que la comprobación de la lista no cuente como sondeo: una ruta que compruebe varios códigos de una vez con su propio límite, o consultas de una en una con un tope. Revisar también que el límite `miss` no bloquee códigos que sí existen a quien está en una IP compartida.

### AUD-API-004 · La lógica de la API lee la IP de cabeceras propias de Vercel

- **Severidad:** Media
- **Categoría:** arquitectura
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado
- **Evidencia:** `web/src/server/live-api.ts:264-271` (`clientIp`): lee `x-real-ip` y, si falta, el primer valor de `x-forwarded-for`. El comentario («Vercel pone la IP de quien llama; no se puede falsear desde fuera») solo es cierto en Vercel. Es la única fuga de proveedor fuera de `vercel.ts` (`grep` de `x-real-ip`, `process.env` y `@upstash` en `web/src` fuera de pruebas).
- **Impacto:** en otra plataforma (por ejemplo, Cloudflare Workers, que da la IP en `CF-Connecting-IP` y añade la suya a un `X-Forwarded-For` que trae quien llama) el primer valor lo elige el cliente: cada petición podría inventarse una IP y saltarse todos los límites, sin que ninguna prueba falle. En `npm run dev` todas las peticiones comparten la IP `unknown`.
- **Recomendación:** que el adaptador (`vercel.ts`, o el de la plataforma que toque) obtenga la IP y se la pase a las funciones de `liveApi`, que dejan de mirar cabeceras de proxy.

### AUD-API-005 · El script de Lua y los límites de Upstash no tienen pruebas

- **Severidad:** Media
- **Categoría:** pruebas
- **Esfuerzo:** M
- **Decisión propuesta:** corregir
- **Estado:** confirmado
- **Evidencia:** ningún fichero de pruebas importa `redis-store` ni `upstashLimits` (`grep -rln "redis-store\|upstashLimits\|redisStore" web/src` solo da el propio código). `web/src/server/live-api.test.ts` (43 pruebas, buenas) usa `MemoryStore` y `MemoryLimits` (`memory-store.testing.ts`), que reimplementan la semántica: `MemoryLimits` es una ventana deslizante exacta y la de Upstash es aproximada; la condición «la clave no existe» se codifica como `''` en el script (`redis-store.ts:14-15`) y como `null` en memoria.
- **Impacto:** la pieza que garantiza que un envío y un relevo no se pisen (`web/src/server/redis-store.ts:9-30`) solo se ejecuta en producción. Un error en los índices de `KEYS`/`ARGV` al tocarla pasaría la CI.
- **Recomendación:** una batería de pruebas de contrato de `LiveStore` (condiciones, escrituras, renovación, borrado, caducidad) que se ejecute contra `MemoryStore` siempre y contra `redisStore` con un Redis local o de pruebas cuando esté disponible. Se cruza con el área 8.
- **Relacionado:** área 8 (cobertura de partes críticas).

### AUD-API-006 · Un error de Upstash se registra con el comando entero

- **Severidad:** Baja
- **Categoría:** seguridad
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado (lectura del código de la dependencia)
- **Evidencia:** `web/src/server/vercel.ts:29` hace `console.error(error)` de cualquier excepción. `@upstash/redis` 1.41.1 lanza `UpstashError` con el mensaje `` `${body.error}, command was: ${JSON.stringify(req.body)}` `` (`web/node_modules/@upstash/redis/chunk-HJPPKKDO.mjs:226`). En un `commit`, el comando lleva el registro del partido (hasta 256 KB, con nombres de equipos) y el registro de edición, con el resumen SHA-256 del secreto y el id del dispositivo.
- **Impacto:** cuando Upstash rechaza un comando (por ejemplo, cuota agotada) los registros de Vercel guardan datos del partido y el resumen del secreto. Solo los ve quien tiene acceso al proyecto de Vercel, el resumen no sirve para anotar (habría que invertir SHA-256 de un secreto de 128 bits) y el partido ya es público por su código: el riesgo es bajo, pero son datos que no hacen falta en un registro.
- **Recomendación:** registrar solo el nombre del error y el mensaje recortado (sin `command was:`), y la ruta.

### AUD-API-007 · Un `%` mal escrito en la ruta da 503 y un error en el registro

- **Severidad:** Baja
- **Categoría:** errores
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado en el código; en Vercel, por confirmar que la URL llega a la función sin decodificar
- **Evidencia:** `web/src/server/vercel.ts:39-41` y `web/src/server/live-router.ts:32` llaman a `decodeURIComponent` sin capturar el error; `decodeURIComponent('%E0')` lanza `URIError`. En Vercel lo captura `route` (`vercel.ts:26-33`): responde **503 `unavailable`** y lo escribe como error. En desarrollo, el middleware lo pasa a Vite (`dev-api.ts:13`): 500.
- **Impacto:** cualquiera puede llenar los registros de errores falsos con `GET /api/live/%E0`, y un enlace mal copiado da «servicio no disponible» en vez de «no existe».
- **Recomendación:** decodificar con captura y responder como a un código o id que no tiene forma válida (404 o 403, según la ruta).

### AUD-API-008 · Rutas en tres sitios y desarrollo distinto de producción

- **Severidad:** Baja
- **Categoría:** duplicidad
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado
- **Evidencia:**
  - Las rutas están en los nombres de fichero de `api/` (5 ficheros), en las expresiones de `web/src/server/vercel.ts:44-58` y en la tabla de `web/src/server/live-router.ts:4-24`, que repite las mismas expresiones.
  - Diferencias de `npm run dev` (`dev-api.ts`, `live-router.ts`) con Vercel: un método no permitido da 404 en vez del 405 de Vercel; un fallo sale como 500 de Vite en vez del 503 `unavailable` de `route`; los límites usan la ventana exacta de `MemoryLimits` y no la aproximada de Upstash; la IP es siempre `unknown` (`AUD-API-004`); las cabeceras con varios valores se descartan (`dev-api.ts:22-24`).
- **Impacto:** una ruta nueva hay que darla de alta en tres sitios, y algunos errores solo aparecen en producción.
- **Recomendación:** que `vercel.ts` delegue en `routeLiveApi` (una sola tabla de rutas) dentro de `route`, y que `dev-api.ts` use también el envoltorio de `route` para responder igual ante fallos.

### AUD-API-009 · La interfaz de los límites vive con el adaptador de Upstash

- **Severidad:** Baja
- **Categoría:** arquitectura
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado
- **Evidencia:** `web/src/server/rate-limits.ts:3` importa `@upstash/ratelimit` en el mismo fichero que define `LIMITS` y la interfaz `RateLimits` (`:8-26`). `memory-store.testing.ts:3` y, a través de él, el servidor de desarrollo (`dev-api.ts:6`) cargan ese módulo y con él el SDK de Upstash. Además, `memory-store.testing.ts` se llama «de pruebas» pero lo usa `npm run dev`.
- **Impacto:** cambiar de proveedor de límites obliga a tocar el fichero que define la interfaz; el servidor de desarrollo depende del SDK sin usarlo.
- **Recomendación:** separar `rate-limits.ts` (límites e interfaz) de `upstash-limits.ts` (adaptador), igual que `live-store.ts` y `redis-store.ts`, y dar a `memory-store.testing.ts` un nombre que diga que también es el almacén de desarrollo.

### AUD-API-010 · La API valida con el analizador de importación del estudio

- **Severidad:** Baja
- **Categoría:** arquitectura
- **Esfuerzo:** M
- **Decisión propuesta:** aceptar el riesgo o agrupar con `AUD-WEB-002`
- **Estado:** confirmado
- **Evidencia:** `web/src/server/live-api.ts:20` importa `parseCloudMatch` de `web/src/import/project-parser.ts`, un módulo de la carpeta de importación del estudio que valida también proyectos completos, portadas y patrocinadores. El paquete de la API (`api/_lib/server.mjs`) ocupa 314 kB, unos 60 kB con gzip (`00-linea-base.md`), y el SDK de Upstash es solo una parte.
- **Impacto:** que la nube y el estudio validen lo mismo es bueno (un único origen), pero el servidor depende de una capa de entrada del estudio: un cambio en la importación de proyectos puede afectar a la API.
- **Recomendación:** llevar la validación del partido en directo (`parseCloudMatch` y sus piezas) a un módulo propio que usen la API, el cliente y la importación. Es el mismo arreglo que `AUD-WEB-002`.
- **Relacionado:** `AUD-WEB-002`.

### AUD-API-011 · El cuerpo se lee entero antes de medirlo

- **Severidad:** Baja
- **Categoría:** rendimiento
- **Esfuerzo:** S
- **Decisión propuesta:** aceptar el riesgo
- **Estado:** confirmado
- **Evidencia:** `web/src/server/live-api.ts:246-254`: `request.text()` lee todo el cuerpo y después se copia a bytes para comparar con `MAX_BODY_BYTES` (256 KB). No se mira `Content-Length`.
- **Impacto:** Vercel corta los cuerpos en 4,5 MB, así que el gasto máximo es acotado; en otra plataforma o en desarrollo no hay ese tope.
- **Recomendación:** rechazar antes por `Content-Length` y medir con `text.length * 3` como cota antes de codificar. Si se corrige `AUD-API-001`, agruparlo.

### AUD-API-002 · El estudio pide el resumen con `cache: 'no-store'`, pero la CDN lo sirve igual

- **Severidad:** Informativa
- **Categoría:** rendimiento
- **Esfuerzo:** S
- **Decisión propuesta:** descartar
- **Estado:** descartado tras comprobarlo en la web publicada (2026-12-23, `GET /api/live/<código>` de un partido real, desde las herramientas de desarrollo del navegador): la petición lleva `Cache-Control: no-cache` y `Pragma: no-cache`, y la respuesta trae `X-Vercel-Cache: STALE` y `Age: 4`. La CDN de Vercel no obedece a esas cabeceras de la petición.
- **Evidencia:**
  - `web/src/services/live-cloud-client.ts:132`: las lecturas por código usan `fetch(…, { cache: 'no-store' })`, que según la especificación Fetch añade esas dos cabeceras.
  - `web/src/server/live-api.ts:30`: el resumen se sirve con `s-maxage=2, stale-while-revalidate=8` (L5); la CDN lo respeta.
  - `web/src/server/live-api.test.ts:626-640` («cincuenta familias en la misma wifi…») simula una CDN que ignora las cabeceras de la petición: coincide con lo observado.
- **Impacto:** ninguno en Vercel. Si se cambia de plataforma, hay que volver a comprobarlo (ver «Pasar a Cloudflare Workers»).
- **Recomendación:** ninguna.

### AUD-API-012 · El resumen del secreto no se compara en tiempo constante

- **Severidad:** Informativa
- **Categoría:** seguridad
- **Esfuerzo:** S
- **Decisión propuesta:** descartar
- **Estado:** confirmado
- **Evidencia:** `web/src/server/live-api.ts:81` y `:113` comparan con `===` el SHA-256 en hexadecimal del secreto recibido con el guardado.
- **Impacto:** ninguno práctico: lo que se compara es un resumen, no el secreto, y averiguar el resumen guardado por tiempos no permite obtener un secreto de 128 bits que lo produzca. La lista de D4 pedía comprobarlo.
- **Recomendación:** ninguna obligatoria; si se toca el código, `crypto.subtle` no tiene comparación constante, pero se puede comparar con un bucle XOR sobre los bytes.

### AUD-API-013 · Si Redis tarda, los límites dejan pasar; si falla, todo da 503

- **Severidad:** Informativa
- **Categoría:** errores
- **Esfuerzo:** S
- **Decisión propuesta:** aceptar el riesgo
- **Estado:** confirmado (código de la dependencia)
- **Evidencia:** `@upstash/ratelimit` 2.2.4 tiene un tiempo máximo de 5 s por defecto y, al agotarlo, responde `success: true` (`web/node_modules/@upstash/ratelimit/dist/index.mjs:822` y `:995-1011`); `upstashLimits` (`rate-limits.ts:32-36`) no lo cambia. Si Redis falla con error, `route` responde 503 `unavailable` en todas las rutas (`vercel.ts:23-35`) y el resumen deja de servirse cuando caduca en la CDN (como mucho, 10 s).
- **Impacto:** un Redis lento deja pasar peticiones sin límite, pero esas mismas peticiones dependen de Redis para el almacén, así que el efecto es pequeño. No se queda ninguna petición colgada.
- **Recomendación:** ninguna; dejarlo escrito por si se cambia de almacén o de límites.

### AUD-API-014 · Borrar dos veces da 403, y el resumen sigue unos segundos en la CDN

- **Severidad:** Informativa
- **Categoría:** contrato
- **Esfuerzo:** S
- **Decisión propuesta:** aceptar el riesgo
- **Estado:** confirmado
- **Evidencia:** `web/src/server/live-api.ts:183-203`: un segundo `DELETE` no encuentra el registro y responde 403, como un secreto falso (D7: no revelar si existe). El resumen ya servido por la CDN sigue hasta 10 s (`SUMMARY_CACHE`, `:30`). El cliente lo tiene en cuenta: tras un fallo, `web/src/services/live-match-remover.ts:53` consulta el resumen para saber si ya no está.
- **Impacto:** ninguno con el cliente actual. Es la consecuencia buscada de no revelar si un partido existe.
- **Recomendación:** ninguna; documentarlo si se publica la API para terceros.

### AUD-API-015 · Pequeñas repeticiones y avisos de estilo

- **Severidad:** Informativa
- **Categoría:** duplicidad
- **Esfuerzo:** S
- **Decisión propuesta:** descartar
- **Estado:** confirmado
- **Evidencia:** `jscpd`: 4 clones de 4 a 7 líneas dentro de `live-api.ts` (el preámbulo de `sendMatch`, `takeControl` y `deleteMatch`, `:132-138`/`:159-165`/`:183-188`, y el final de `readSummary` y `readLog`, `:207-210`/`:215-218`). `eslint` estricto: 12 avisos de estilo (`require-await` en los métodos en memoria, dos `!`, un parámetro de tipo innecesario en `json<T>`, `liveApi` con 163 líneas por ser la fábrica que reúne las seis funciones).
- **Impacto:** ninguno; el código se lee bien y cada función es corta.
- **Recomendación:** si se toca `live-api.ts` por `AUD-API-001`, sacar el preámbulo común (cuerpo → secreto → id) a una función.

## Capas y proveedores

| Proveedor | Dónde se usa | Interfaz propia | Adaptador | Fugas fuera del adaptador | Simulacro «cambiarlo» | Esfuerzo |
|---|---|---|---|---|---|---|
| Vercel (funciones y CDN) | `api/*.mjs` (5), `web/src/server/vercel.ts`, `web/vite.server.config.ts`, `vercel.json` | Las funciones de `liveApi` reciben un `Request` y devuelven un `Response` estándar | `vercel.ts` | IP del cliente en `live-api.ts:264-271` (`AUD-API-004`); el diseño de la caché (`SUMMARY_CACHE`) supone una CDN que guarda respuestas de funciones con `s-maxage` | Ver «Pasar a Cloudflare Workers» | M |
| Upstash Redis | `web/src/server/redis-store.ts`, `vercel.ts` (creación y variables de entorno) | `LiveStore` (`live-store.ts`): `get` y `commit` condicional | `redis-store.ts` | Ninguna | Ver «Cambiar Redis por otra base de datos» | M |
| `@upstash/ratelimit` | `web/src/server/rate-limits.ts` | `RateLimits` | `upstashLimits`, en el mismo fichero que la interfaz (`AUD-API-009`) | El fichero de la interfaz importa el SDK | Junto con Redis | S-M |

### Simulacro «pasar la API de Vercel a Cloudflare Workers»

Ficheros afectados:

1. **Nuevo `web/src/server/worker.ts`** con `export default { fetch(request, env) }`: puede llamar directamente a `routeLiveApi` (`live-router.ts`), que ya reúne todas las rutas en una función. Credenciales de `env` en vez de `process.env` (`vercel.ts:12-13`), y `@upstash/redis/cloudflare`.
2. **`web/src/server/live-api.ts`**: `clientIp` (`AUD-API-004`); con la IP como parámetro, ya no se toca.
3. **Caché del resumen**: Workers no guarda en la CDN las respuestas de la función por su `Cache-Control`; habría que usar la Cache API en el adaptador o una regla de caché. Sin eso, la prueba «cincuenta familias en la misma wifi» deja de describir la realidad.
4. **`web/vite.server.config.ts`** (destino y salida), **`vercel.json`** → `wrangler.toml` (región, redirección `/v/:code`, ficheros estáticos de `web/dist`), y se borran los 5 ficheros de `api/`.
5. Sin cambios: `live-store.ts`, `redis-store.ts`, `rate-limits.ts` (Upstash funciona por HTTP en Workers), el dominio y el cliente. `crypto.subtle`, `Request` y `Response` son estándar.

Esfuerzo: **M** (S si antes se corrige `AUD-API-004`; la caché es lo que más cuesta).

### Simulacro «cambiar Redis por otra base de datos»

La API solo usa `LiveStore` (`get` y `commit` con condiciones, escrituras, renovaciones, borrados y caducidad) y `RateLimits`; ninguna orden de Redis sale de `redis-store.ts` y `rate-limits.ts`. Las 43 pruebas de `live-api.test.ts` pasan con el almacén en memoria.

- **Postgres** (Neon, Supabase…): un `postgres-store.ts` con una tabla `(key, value, expires_at)`; `commit` en una transacción (`SELECT … FOR UPDATE` de las claves de las condiciones, comparar, `UPSERT` y `DELETE`); `get` filtra por `expires_at`. Falta lo que Redis hace solo: borrar lo caducado (una tarea programada) para cumplir «Borrado automático». Los límites: una ventana deslizante en SQL o seguir con Redis solo para ellos. Ficheros: dos adaptadores nuevos y `vercel.ts`. Esfuerzo **M**.
- **Cloudflare D1**: igual que Postgres en SQL, pero D1 no permite abortar un lote según una lectura; la escritura condicional de varias claves necesita una sola sentencia condicionada o un Durable Object. Esfuerzo **M-L**.
- **Cloudflare KV**: consistencia eventual y sin escritura condicional: no puede implementar `commit` sin un Durable Object delante. No es viable por sí solo.

Esfuerzo: **M**. Lo que falta para hacerlo con garantías es una batería de contrato de `LiveStore` (`AUD-API-005`).

## Revisado sin hallazgos

- **Rutas, métodos y códigos:** 6 rutas con métodos que encajan con la acción (`POST` crear, `PUT` registro entero, `POST …/control` relevo, `DELETE`, `GET` lecturas, `OPTIONS` solo en las lecturas). Códigos coherentes: 201/200, 204, 400 `invalid`, 403 `forbidden`, 404 `not_found`, 409 con `{ reason, revision }`, 429 con `Retry-After`, 503 `busy`/`unavailable`. Los errores tienen la forma `{ error }`, salvo el 409, que lleva el motivo para el cliente (`MatchConflict`).
- **Idempotencia:** crear con el mismo id y secreto devuelve el mismo código (`live-api.ts:109-115`); reenviar la misma revisión no cambia nada (`:147`); un envío de una revisión anterior da 409. Probado en `live-api.test.ts:180`, `:372`, `:385`.
- **Concurrencia:** toda escritura es condicional sobre el valor exacto del registro de edición, atómica en un script de Lua y con 3 reintentos (`ATTEMPTS`); un código repetido se evita con la condición sobre `live:log:<código>`. Probados el cruce de un envío con un relevo y con un borrado (`live-api.test.ts:449`, `:524`).
- **Validación:** ids y dispositivos son UUID en minúsculas (`isCloudId`), el secreto tiene 22 caracteres base64url (128 bits), el código pasa por `normalizeReadCode` antes de formar la clave de Redis: no se puede inyectar ninguna clave. El cuerpo tiene un máximo de 256 KB y se valida con `parseCloudMatch` y calculando el marcador; los campos que no son del partido no se guardan (`live-api.test.ts:224`).
- **Autorización y secretos:** el secreto viaja en la cabecera `X-Edit-Key`, nunca en la URL ni en el cuerpo, y solo se guarda su SHA-256 (`live-api.test.ts:172`). Un secreto falso, un partido inexistente o un dispositivo sin el control reciben la misma respuesta (`:403`, `:486`). Las credenciales de Upstash solo se leen en `vercel.ts`, de variables de entorno.
- **CORS y CSRF:** solo las lecturas llevan `Access-Control-Allow-Origin: *`; las escrituras no tienen `OPTIONS` y exigen una cabecera propia, así que otra web no puede hacerlas desde el navegador de nadie.
- **Códigos de lectura:** 6 caracteres de un alfabeto de 31 (unos 890 millones), generados sin sesgo (`live-cloud.ts:57-69`) y con el límite `miss` contra quien los vaya probando.
- **Caducidad:** las tres claves de un partido se escriben juntas con 30 días, se renuevan en cada envío y en el relevo, y se borran juntas.
- **Registros:** el único `console.error` del servidor es el de `route` (`AUD-API-006` aparte); no se registran secretos, IP ni cuerpos de forma explícita.
- **Dirección de las dependencias:** `live-api.ts` solo importa del dominio, de `import/` (`AUD-API-010`) y de las interfaces `live-store.ts` y `rate-limits.ts` (solo tipos); el dominio no importa nada de `server/`.
- **Capas sin sobrecarga:** `LiveStore` y `RateLimits` tienen dos implementaciones cada una (Upstash y memoria) y las usan las pruebas y el servidor de desarrollo: aíslan al proveedor y ayudan a probar.
