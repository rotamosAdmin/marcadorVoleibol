# Tasks

Cada grupo es una incidencia y un PR. El 2 depende del 1. Antes que el 1 va el grupo 1 de `empezar-partido-ya-comenzado`, y antes que el 2, su grupo 2. El 3 necesita, además, las incidencias de Rotamos.

## 1. API para las aplicaciones de los clubes

- [x] 1.1 Credenciales de `PARTNER_TOKENS` en el adaptador de la plataforma y comprobación en `live-api.ts` (D2); pruebas sin variable, con una credencial falsa y con dos clubes
- [x] 1.2 `POST /api/partner/matches` (D1), con el registro creado por el dominio y sin dispositivo (D3); pruebas de repetición, dos peticiones a la vez, sin color y datos no válidos
- [x] 1.3 Traducción del registro a `status`, resultado y `timeline` (D5), como función pura; pruebas con correcciones, amistoso empatado, todos los sets y partido con dorsales
- [x] 1.4 `GET /api/partner/matches/<id>`, sin renovar la caducidad; pruebas de sin empezar, en juego, terminado y borrado
- [x] 1.5 `GET /api/matches/<id>` con `started` y `match`, y `onlyIfUnstarted` en el relevo (D3, D4); prueba de que el cliente anterior sigue funcionando
- [x] 1.6 Límites de D6 y sus pruebas de contrato
- [x] 1.7 Rutas en `api/` y en `npm run dev`
- [x] 1.8 `docs/despliegue.md`: contrato, variable, límites y cómo dar de alta y retirar un club; tope diario en `documento-funcional.md`

## 2. Web: abrir un partido preparado

- [x] 2.1 Al abrir el enlace de edición, distinguir partido sin empezar, empezado y ya anotado en este dispositivo
- [x] 2.2 Formulario con los datos puestos; **Empezar a anotar** toma el control y envía lo elegido, incluidos saque y rotación (D4)
- [x] 2.3 Alguien se adelanta, sin conexión, enlace incorrecto y volver sin empezar; pruebas de la pantalla
- [ ] 2.4 Comprobar modo claro y oscuro, móvil en vertical y horizontal, y teclado
- [x] 2.5 `documento-funcional.md`, `guia-de-uso.md`, `problemas-frecuentes.md` y capturas

## 3. Prueba con Rotamos

- [ ] 3.1 Crear la credencial del club de prueba, darla de alta en Vercel y publicar
- [ ] 3.2 A mano, con dos móviles: anotar desde Rotamos, seguirlo, relevo y resultado guardado al terminar
- [ ] 3.3 A mano, en un iPhone con Rotamos instalada como app: el enlace se abre y se puede anotar
- [ ] 3.4 Con el ajuste desactivado, Rotamos no muestra nada del marcador
- [ ] 3.5 Revisar el consumo de Upstash tras una jornada
