# Proposal

## Why

La auditoría de la API (`docs/auditoria/03-api.md`, `AUD-API-001`, Crítico, incidencia #343) muestra que cualquiera, sin conocer ningún partido, puede dejar el marcador en directo sin funcionar para todo el mundo. El plan Free de Upstash da 500 000 comandos al mes y 250 MB de datos:

- Enviar (`PUT /api/matches/<id>`) y relevar (`POST …/control`) no tienen límite: cada envío falso gasta comandos aunque se rechace, y con unos 4 por segundo desde una sola IP se agota lo que queda del mes en un día. Además validan el cuerpo (hasta 256 KB) antes de comprobar el secreto.
- Crear solo está limitado a 10 partidos por hora y por IP, sin tope global, y con IPv6 una conexión tiene millones de direcciones. Un partido puede ocupar 256 KB durante 30 días: con unas pocas IP se llenan los 250 MB en horas.
- Cada lectura cuesta 3 comandos, también cuando se rechaza por el límite.

## What Changes

- **Límite de envíos y relevos por red**: 900 por hora desde una misma red, contando también los rechazados.
- **Tope global de partidos nuevos**: 60 al día para toda la web, además de los 10 por hora de cada red. Repetir una creación que ya se hizo no cuenta.
- **IPv6 por `/64`**: todas las direcciones de una misma red `/64` cuentan como un solo origen.
- **Partido más pequeño**: el cuerpo de crear y enviar pasa de 256 KB a 96 KB (un partido de cinco sets con 300 eventos ocupa unos 45 KB). Con el tope global, lo guardado no pasa de unos 170 MB.
- **De barato a caro**: forma del secreto y del id → límite → secreto en la base de datos → contenido del cuerpo. Un envío falso gasta dos comandos y no se analiza su contenido. Un cuerpo que anuncia ser demasiado grande se rechaza sin leerlo (`AUD-API-011`).
- **Rechazos gratis**: cuando un límite rechaza, el servidor lo recuerda hasta que acaba su ventana y no vuelve a la base de datos.
- **Lecturas con un comando menos**: 2 por lectura (3 si el código no existe) en lugar de 3 (4), y ninguno si el origen ya está bloqueado en ese servidor.

Fuera de esta propuesta:
- Caducidad corta para lo que se crea y no se vuelve a enviar: quien abusa la evita con un solo envío, y un partido creado con antelación se perdería antes de empezar. El tope global ya acota lo que se puede guardar.
- Límites en el Firewall de Vercel y el aviso de uso de Upstash: se configuran en sus paneles (tarea de la persona usuaria). La expulsión de claves de Upstash sigue desactivada.
- Leer la IP en el adaptador de Vercel (`AUD-API-004`) y la comprobación de la lista de partidos (`AUD-API-003`): tienen sus propios hallazgos.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `live-sharing`: el requisito «Abuso» pasa a limitar también los envíos y relevos, a tener un tope global de partidos nuevos y a contar las IPv6 por red.

## Impact

- `web/src/server/live-api.ts`: orden de las comprobaciones, límites `write` y `createAll`, `MAX_BODY_BYTES` y lectura del cuerpo.
- `web/src/server/rate-limits.ts`: reglas nuevas, `blocked` en lugar de `allowed`, `networkOf`.
- `web/src/server/memory-store.testing.ts` y `web/src/server/live-api.test.ts`.
- Visible: si se llega a un límite al crear o enviar, la pantalla de anotar muestra «Sin conexión» y reintenta sola, como con un fallo de red. Documentación: `docs/documento-funcional.md` y `docs/problemas-frecuentes.md`. Sin capturas nuevas.
- Comandos: un envío o relevo legítimo gasta uno más (el límite); las lecturas, uno menos.
