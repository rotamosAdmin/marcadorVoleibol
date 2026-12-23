# Tasks

Un solo grupo, la incidencia #343 y un PR. El PR actualiza en el mismo cambio `docs/documento-funcional.md` y `docs/problemas-frecuentes.md`.

## 1. Límites de la API en directo

- [x] 1.1 Reglas `write` (900 por hora y red) y `createAll` (60 al día en toda la web) en `rate-limits.ts`; `blocked` consulta en memoria el bloqueo que deja un rechazo (D1); prueba: tras el límite, mil envíos más no gastan comandos
- [x] 1.2 `sendMatch` y `takeControl` cuentan en `write` y comprueban de barato a caro (D4); pruebas: el límite por red, que no afecta a otras redes, y un envío falso con un cuerpo inválido da 403 y gasta dos comandos
- [x] 1.3 `createMatch` y `deleteMatch` con el mismo orden; el tope global solo cuenta lo que se crea de verdad; pruebas: 61 partidos desde redes distintas y una creación repetida tras el tope
- [x] 1.4 IPv6 por `/64` (`networkOf`, D5); pruebas: formas abreviadas, IPv4 mapeada y límite de crear compartido en una `/64`
- [x] 1.5 `MAX_BODY_BYTES` a 96 KB y rechazo por `Content-Length` o por longitud antes de codificar; pruebas: un partido de cinco sets con sets de 35-33 cabe en menos de la mitad, y uno mayor (también con letras de 2 bytes) se rechaza
- [x] 1.6 Lecturas con `blocked('miss')` en lugar de `getRemaining` (D2); prueba: dos comandos por lectura y ninguno desde un origen bloqueado; la de probar códigos sigue igual
- [x] 1.7 Documentación: límites en `docs/documento-funcional.md` y «Sin conexión» con red en `docs/problemas-frecuentes.md`
- [x] 1.8 `npm test`, `npm run lint`, `npm run build` y `npm run build:api` en `web/`
