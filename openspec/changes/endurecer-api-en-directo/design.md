# Design

## Context

`AUD-API-001` (`docs/auditoria/03-api.md`). Los límites usan `@upstash/ratelimit` con ventana deslizante sobre la misma base de datos (L9 de `marcador-en-directo`): cada `limit()` es un comando, y `getRemaining()` otro.

## Decisions

### D1. Los rechazos no vuelven a la base de datos
`@upstash/ratelimit` guarda en memoria, por servidor, hasta cuándo está bloqueado un origen tras rechazarlo (`ephemeralCache`), y no va a Redis mientras dure. Se le pasa un `Map` propio por regla para poder consultarlo sin gastar comandos (`RateLimits.blocked`). En un servidor nuevo, el primer intento de un origen bloqueado gasta un comando y los demás, ninguno.

### D2. El límite `miss` se consulta en memoria
Antes, cada lectura consultaba `miss` con `getRemaining()` (un comando). Ahora se consulta `blocked('miss')`, y la lectura que lleva al límite responde 429 en lugar de 404. En un servidor que aún no lo sabe, quien prueba códigos consigue como mucho una respuesta más por servidor y ventana; el límite de lectura (60 por minuto) sigue frenándolo.

### D3. Límites y tamaño
- `write`: 900 por hora y red, para envíos y relevos. Un dispositivo envía como mucho uno por punto y agrupa los cambios mientras espera (unos 130 por hora), así que caben varias pistas en la misma wifi. Un envío rechazado se reintenta solo con todo lo pendiente: no se pierde nada.
- `createAll`: 60 partidos nuevos al día en toda la web. Con 96 KB por partido y 30 días, unos 170 MB de los 250 MB. Quien abuse puede impedir crear partidos durante un día, pero no llenar la base de datos (que lo impediría todo durante 30 días). Se cuenta solo cuando el partido no existía.
- `MAX_BODY_BYTES`: 96 KB, el doble de un partido largo de cinco sets.

### D4. Orden de las comprobaciones
Forma del secreto y del id (gratis) → límite (un comando, o ninguno si ya está bloqueado) → secreto en Redis (un comando) → contenido del cuerpo (solo para quien tiene el secreto). Por eso un cuerpo inválido con un secreto falso da 403, como un partido que no existe.

### D5. IPv6 por `/64`
`networkOf` reduce una IPv6 a su `/64` y una IPv4 mapeada (`::ffff:a.b.c.d`) a la IPv4. Lo que no entiende lo deja igual.

## Risks / Trade-offs

- Un ataque desde muchas redes sigue pudiendo gastar comandos: solo lo frenaría un límite delante de las funciones (Firewall de Vercel) o un plan con más cuota. Queda como recomendación.
- Un envío legítimo gasta un comando más (el límite). Con el uso de diciembre (127 000 comandos en 23 días) sigue lejos del tope.
