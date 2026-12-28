# Design

## Context

- Un partido se crea hoy desde el móvil con `POST /api/matches`, que recibe el registro entero en el formato interno. El enlace de edición es `#/anotar/<id>?k=<secreto>` y el servidor solo guarda el SHA-256 del secreto.
- Repetir la creación con el mismo id y el mismo secreto ya devuelve el mismo código.
- Los límites se cuentan por red de origen. Las peticiones de Rotamos salen de servidores de Vercel, con direcciones compartidas y cambiantes.
- Cada club tiene su propia instalación de Rotamos, con su base de datos y sus variables de entorno.
- En Rotamos puede anotar cualquier familia del equipo y sus entrenadores; lo siguen familias, deportistas y entrenadores del equipo. Los permisos los comprueba Rotamos: el marcador sigue sin cuentas.

## Goals / Non-Goals

**Goals:**
- Que Rotamos no dependa del formato interno del marcador ni de sus rutas.
- Que cada club se pueda activar y retirar por separado.
- Que ningún dato personal salga de Rotamos ni entre desde el marcador.

**Non-Goals:**
- Que el marcador sepa qué persona anota.
- Avisar a Rotamos de cada punto: es Rotamos quien consulta.

## Decisions

### D1. Dos rutas nuevas, solo para aplicaciones autorizadas

| Petición | Cuerpo | Respuesta |
|---|---|---|
| `POST /api/partner/matches` | `id`, `teams.A` y `teams.B` (`name`, `color` opcional), `bestOf` (3, 5 o `friendly`), `playAllSets` opcional | 201, o 200 si ya existía: `code`, `editUrl`, `followUrl` |
| `GET /api/partner/matches/<id>` | — | 200: `code`, `status` (`pending`, `playing`, `finished`), `updatedAt`, `setsWon`, `sets`, `winner`, `timeline` |

Las dos llevan `Authorization: Bearer <credencial>` y `X-Edit-Key`. 401 si falla la credencial; 403 si falla el secreto o no existe el partido. El equipo A es el local.

El registro inicial lo construye el servidor con `createLiveMatch`. Se descarta que Rotamos use `POST /api/matches`: tendría que copiar el formato interno y cambiar con él.

Rotamos genera el id y el secreto y los guarda **antes** de llamar. Así, si dos familias pulsan a la vez o se pierde la respuesta, la segunda petición devuelve el mismo partido.

### D2. Una credencial por club

`PARTNER_TOKENS`, variable *Sensitive* de Vercel, con `nombre:sha256` separados por comas. Se compara el resumen de la credencial recibida, en tiempo constante. La credencial en claro solo está en la instalación de Rotamos de ese club. Para retirar un club se quita de la lista y se publica de nuevo.

Sin la variable, las rutas responden 401 y lo demás no cambia.

### D3. «Sin empezar» es no tener dispositivo

En los partidos creados por D1, `deviceId` del registro de edición es `null` hasta que alguien toma el control. No se deduce de los eventos: quien ha pulsado **Empezar a anotar** y sigue a 0-0 ya lo está anotando.

`GET /api/matches/<id>` pasa de 204 a 200 con `{ started, match }`, donde `match` lleva equipos y formato y solo va si no ha empezado. La web publicada mira `response.ok`, así que un móvil con la versión anterior sigue funcionando.

### D4. Empezar es tomar el control solo si nadie lo tiene

`POST /api/matches/<id>/control` admite `onlyIfUnstarted: true`. Si ya hay dispositivo responde 409 y la web muestra «Tomar el control». Al ser una escritura condicionada, dos personas a la vez no se pisan.

Después, la web rehace el registro con lo elegido en el formulario, conservando id, secreto y código y subiendo la revisión, y lo envía como cualquier cambio.

Alternativa descartada: mostrar siempre «Tomar el control». Habla de otro dispositivo que no existe y no deja elegir quién saca.

### D5. La cronología, traducida y sin dorsales

`timeline` es una lista propia del contrato, no los eventos internos: `type` (`set_start`, `point`, `timeout`, `serve_change`, `correction`, `set_end`), `set`, `team`, `score`, `at` y `serviceError`. Se omiten `lineup` y `substitution`.

En el marcador un dorsal no identifica a nadie, pero dentro de Rotamos sí: allí está ligado a una persona, a menudo menor. Mientras Rotamos no tenga una pantalla que los use, no se le envían.

Un partido puede haberse empezado a anotar ya comenzado (cambio `empezar-partido-ya-comenzado`). Entonces la respuesta lleva `startedAt` (`set` y `score`), los sets anteriores van en `sets` con sus puntos o, si no se saben, con `score: null`, y `timeline` empieza en ese set.

Un cambio del contrato solo añade campos opcionales.

### D6. Límites

| Regla | Límite | Cuenta |
|---|---|---|
| `createAll` | 50 al día (antes 60) | Partidos nuevos del público |
| `partnerCreateAll` | 30 al día | Partidos nuevos de todos los clubes integrados |
| `partner` | 60 por minuto | Peticiones de un club |

En el peor caso, 80 partidos × 30 días × 96 KB son unos 236 MB, por debajo de los 250 MB. Un partido de cinco sets ocupa unos 45 KB, así que lo normal es menos de la mitad. Rotamos crea el partido al pulsar «Anotar», no por adelantado, para no gastar el tope en partidos que nadie anota.

### D7. Rotamos consulta; el marcador no avisa

Rotamos pregunta al abrir una pantalla del equipo, guardando la respuesta 30 segundos, y desde una tarea programada. Se descarta que el marcador llame a Rotamos: tendría que guardar direcciones y credenciales de cada club y reintentar los fallos.

## Risks / Trade-offs

- **Quien recibe el enlace de edición lo puede reenviar** fuera del equipo. Ya pasa hoy; el resultado es provisional y manda el de la federación.
- **Más consumo de la cuota mensual de Upstash.** Si se agota, fallan el directo y las consultas; anotar sigue funcionando en el móvil. Se revisa el consumo tras las primeras jornadas.
- **Rotamos no recoge el partido en 30 días.** Se pierde, como hoy. La tarea programada lo evita.
- **Un amistoso o un partido abandonado** puede no terminar nunca: Rotamos decide cuándo deja de esperar.

## Migration Plan

1. Publicar el marcador sin `PARTNER_TOKENS`: no cambia nada visible.
2. Dar de alta un club de prueba y publicar de nuevo.
3. Publicar Rotamos con el ajuste desactivado.
4. Activarlo en un club, probar una jornada y después ofrecerlo al resto.

Para volver atrás basta con desactivar el ajuste en el club o quitar su credencial.
