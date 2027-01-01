# Despliegue de VolleyScore Studio en Vercel

La web es una aplicación estática. Lo único que tiene servidor es el marcador en directo: unas funciones de Vercel en [`api/`](../api) que guardan los partidos en una base de datos Upstash Redis. Los proyectos son del programa de Windows: la web no los gestiona.

## Configuración

Está en [`vercel.json`](../vercel.json), en la raíz del repositorio:

| Ajuste | Valor |
|---|---|
| Framework | Ninguno (sitio estático y funciones en `api/`) |
| Instalación | `npm ci --prefix web` |
| Compilación | `npm run build --prefix web` |
| Resultado | `web/dist` |
| Región de las funciones | `fra1` (Frankfurt), junto a la base de datos |

El directorio raíz del proyecto en Vercel tiene que ser el del repositorio, no `web/`, porque la compilación toma las tipografías de [`fonts/`](../fonts) y las funciones están en `api/`.

No hacen falta reglas de reescritura: la navegación usa `#hash`.

## Funciones

El código está en [`web/src/server/`](../web/src/server) y usa las reglas de `web/src/domain/`. La compilación lo empaqueta, con sus dependencias, en `api/_lib/server.mjs` (`npm run build:api`, que forma parte de `npm run build`). Cada fichero de `api/` solo reexporta `handle` con los métodos de su ruta: Vercel exige un fichero por ruta, pero las rutas están solo en `live-router.ts`. Así Vercel no tiene que compilar TypeScript ni buscar `node_modules` fuera de `web/`. `api/_lib/` no se sube al repositorio.

| Petición | Qué hace | Respuestas |
|---|---|---|
| `POST /api/matches` | Crea el partido con el registro y da su código de lectura. Repetirla con el mismo secreto devuelve el mismo código. | 201, 200, 400, 403, 413, 429, 503 |
| `GET /api/matches/<id>` | Comprueba con el secreto que el partido sigue en la nube: la usa la lista de partidos para anotar. Da `started` y, si nadie ha empezado a anotarlo, `match` con los equipos y el formato. Cuenta en el límite de envíos, no en el de lecturas. | 200, 403, 429, 503 |
| `PUT /api/matches/<id>` | Guarda el registro entero si viene del dispositivo que anota y su revisión es mayor (L3). La misma revisión es un reenvío y no cambia nada. | 200, 400, 403, 409, 413, 429, 503 |
| `POST /api/matches/<id>/control` | Relevo: el dispositivo pasa a ser el que anota. Devuelve lo que tiene la nube. Con `onlyIfUnstarted: true` en el cuerpo, solo si no lo anota ya otro dispositivo. | 200, 400, 403, 409, 429, 503 |
| `DELETE /api/matches/<id>` | Borra el partido de la nube (sus tres claves), solo si el dispositivo del cuerpo es el que tiene el control. Un secreto falso, un dispositivo sin el control y un partido que no existe dan lo mismo: 403. | 204, 400, 403, 429, 503 |
| `GET /api/live/<código>` | Resumen público para seguir el partido (L5). | 200, 404, 429, 503 |
| `GET /api/log/<código>` | Registro completo, para importarlo en el escritorio (L7). | 200, 404, 429, 503 |
| `GET /api/logo/<código>/<A o B>` | Imagen del escudo de un equipo, si el partido lo ha creado un club que lo ha dado. Ver [Escudos](#escudos). | 200, 404, 429, 502, 503 |
| `POST /api/partner/matches` | La aplicación de un club crea un partido preparado. Ver [Aplicaciones de los clubes](#aplicaciones-de-los-clubes). | 201, 200, 400, 401, 403, 413, 429, 503 |
| `GET /api/partner/matches/<id>` | La aplicación de un club consulta cómo va. | 200, 401, 403, 429, 503 |

Los tipos de las peticiones y respuestas están en [`web/src/domain/live-cloud.ts`](../web/src/domain/live-cloud.ts).

Una ruta que existe con un método que no admite da 405 con la cabecera `Allow`. Un `%` que no forma un carácter válido (`/api/live/%E0`) se trata como un código o id que no existe: 404 en las lecturas y 403 en las de edición. Un 429 es `{"error":"rate_limited"}` con `Retry-After: 60`. Un fallo inesperado (sin credenciales, cuota agotada) da 503 `{"error":"unavailable"}`, y `{"error":"busy"}` si, tras varios intentos, otro envío ganaba siempre la escritura y deja en los registros de Vercel una línea con el método, la ruta, el nombre del error y su mensaje; de los errores de Upstash se quita el comando (`, command was: …`), que lleva el partido.

- **Credenciales (L4).** Crear, enviar, tomar el control y borrar llevan el secreto del enlace de edición en la cabecera `X-Edit-Key` y el id del dispositivo en el cuerpo. El servidor guarda solo el SHA-256 del secreto. Un secreto incorrecto y un partido que no existe dan el mismo 403.
- **413.** `{"error":"too-large"}`: el cuerpo pasa de 96 KB (`MAX_BODY_BYTES`). Al enviar, solo lo recibe quien tiene el secreto; el cliente no lo reintenta.
- **Comprobar partidos guardados.** Al abrir la lista de partidos para anotar, el dispositivo comprueba los suyos con `GET /api/matches/<id>`, de 4 en 4, y solo quita los que reciben 403. Usa el enlace de edición y no el código para que no cuente como probar códigos: muchos partidos caducados no bloquean las lecturas.
- **409.** `{"reason":"device"}` si anota otro dispositivo o, al enviar, si nadie ha empezado a anotarlo; `{"reason":"revision"}` si la nube tiene una revisión más reciente. Las dos llevan la revisión guardada.
- **Datos guardados.** Solo nombres y colores de los equipos, formato y reglas, pausas si se han cambiado, saque inicial, punto de partida si se empezó a anotar ya comenzado, cronología con la hora real y revisión. El servidor descarta todo lo demás (también el id del partido, que forma parte del enlace de edición), rechaza los eventos con tiempo de vídeo y calcula él mismo el resumen público.
- **Partido ya comenzado.** Lleva `initialState`: set, sets anteriores, tanteo, saque y tiempos muertos con los que se empezó a anotar. Falta si se anota desde el set 1 a 0-0. Da 400 si no se puede dar con las reglas del partido o no coincide con el primer `set_start` y `firstServe`. También si falta y el primer `set_start` no es el del set 1 a 0-0: es lo que enviaría una versión anterior de la web que tomase el control, y la nube conserva lo que tenía.
- **Caducidad.** Cada partido son tres claves (`live:edit:<id>`, `live:summary:<código>` y `live:log:<código>`) que caducan 30 días después de la última modificación. Cada envío y cada relevo renuevan la caducidad.
- **Caché (L5).** El resumen se envía con `Cache-Control: public, max-age=0, s-maxage=2, stale-while-revalidate=8`: la CDN de Vercel lo sirve 2 s sin llamar a la función. El navegador recibe `public, max-age=0` y la cabecera `X-Vercel-Cache` dice si vino de la caché (`HIT`, `STALE`) o no (`MISS`). La CDN guarda cada escudo un día (`s-maxage=86400`). Lo demás va con `no-store`.
- **CORS.** Las lecturas por código admiten cualquier origen, para que el ejecutable, que se sirve desde `127.0.0.1`, pueda importar.
- **Límites (L9).** Con ventana deslizante, en la misma base de datos con `@upstash/ratelimit`, y contados por red de origen (la IPv4, o el `/64` de una IPv6), salvo los topes globales y el de cada club. Son los de `LIMITS` en [`rate-limits.ts`](../web/src/server/rate-limits.ts); al pasarlos, la respuesta es 429:

  | Regla | Límite | Qué cuenta |
  |---|---|---|
  | `create` | 10 por hora | Partidos creados desde una red (`POST /api/matches`) |
  | `createAll` | 50 por día, **en toda la web** | Partidos nuevos del público, de cualquier red. Con los de los clubes, 96 KB por partido y 30 días de caducidad, ocupan como mucho unos 236 MB: así no se llenan los 250 MB de la base de datos. Pasado el tope, el público no crea partidos hasta que acaba la ventana; los clubes sí |
  | `partnerCreateAll` | 30 por día, **entre todos los clubes** | Partidos nuevos de las aplicaciones de los clubes (`POST /api/partner/matches`). No afecta al público |
  | `partner` | 60 por minuto y club | Peticiones de la aplicación de un club, por el nombre de su credencial: salen de servidores con direcciones compartidas. Las que no llevan una credencial válida dan 401 sin consultar la base de datos |
  | `write` | 900 por hora | Envíos, relevos y comprobaciones de partidos guardados (`PUT`, `POST …/control`, `GET /api/matches/<id>`): un dispositivo envía unos 130 por hora, así que caben varias pistas en la misma wifi |
  | `read` | 60 por minuto | Lecturas del resumen, del registro y de los escudos por código |
  | `delete` | 30 por hora | Borrados (`DELETE /api/matches/<id>`) |
  | `miss` | 10 cada 10 minutos | Códigos que no existen. Al llegar, se rechazan todas las lecturas (429) hasta que pasa la ventana |

  Lo que sirve la caché no cuenta.

### Aplicaciones de los clubes

La aplicación de un club (Rotamos) crea partidos y consulta cómo van con dos rutas propias, sin conocer el formato interno. Cada club tiene su credencial. Sin ninguna dada de alta, las dos rutas responden 401 y lo demás no cambia.

Las dos llevan `Authorization: Bearer <credencial>` y `X-Edit-Key: <secreto>`. No admiten CORS: se llaman desde el servidor del club, nunca desde el navegador, porque llevan la credencial.

#### Crear: `POST /api/partner/matches`

La aplicación genera el id (un UUID en minúsculas) y el secreto (16 bytes aleatorios en base64url sin relleno, 22 caracteres) y los guarda **antes** de llamar. Así, si dos personas piden el partido a la vez o se pierde la respuesta, repetir la petición da los mismos enlaces.

```json
{
  "id": "0b9d7c2e-5a1f-4a0e-9a3b-2c5d6e7f8a9b",
  "teams": {
    "A": {
      "name": "CV Marea",
      "color": "#0f766e",
      "logoUrl": "https://<proyecto>.supabase.co/storage/v1/object/public/club/escudo.png"
    },
    "B": { "name": "CV Norte" }
  },
  "bestOf": 5,
  "playAllSets": false
}
```

| Campo | Valor |
|---|---|
| `teams.A`, `teams.B` | El local y el visitante. `name`, de 1 a 100 caracteres; `color`, opcional, `#rrggbb` (si falta, el de por defecto); `logoUrl`, opcional, la dirección del escudo ([Escudos](#escudos)) |
| `bestOf` | `3`, `5` o `"friendly"` |
| `playAllSets` | Opcional: jugar todos los sets. En un amistoso no puede ser `true` |

Responde 201, o 200 si ya existía; entonces no cambia nada, aunque los datos sean otros:

```json
{
  "code": "K7M3QX",
  "editUrl": "https://marcador.rotamos.es/#/anotar/0b9d7c2e-5a1f-4a0e-9a3b-2c5d6e7f8a9b?k=<secreto>",
  "followUrl": "https://marcador.rotamos.es/v/K7M3QX"
}
```

El partido queda sin empezar: ningún dispositivo lo anota hasta que alguien abre `editUrl`, que muestra el formulario con estos datos, y pulsa **Empezar a anotar**. En una versión de prueba, los enlaces llevan la dirección de esa versión.

#### Escudos

`logoUrl` es una dirección `https` de 500 caracteres como máximo, también con los caracteres especiales codificados, y tiene que estar en el almacenamiento registrado para ese club en `PARTNER_LOGO_URLS`. Si no es así, o está mal escrita, **el partido se crea igual, sin ese escudo**, y la respuesta no lo dice: para saber si se ha admitido, mirar `logos` en `GET /api/log/<código>`. Repetir la creación no cambia los escudos de la primera vez.

Solo se guarda la dirección, junto al partido y no dentro de él, así que se conserva aunque el móvil que anota no la conozca. `GET /api/log/<código>` la da en `logos` (`{ "A": "https://…", "B": "https://…" }`, solo con los equipos que tienen; sin ninguno, falta).

`GET /api/logo/<código>/A` (o `B`) descarga la imagen y la devuelve:

- Solo PNG, JPEG o WebP, comprobados por su contenido, no por lo que diga el almacenamiento. SVG no.
- 1 MB y 5 segundos como máximo, y sin seguir redirecciones.
- 404 si el partido no existe o el equipo no tiene escudo, y 502 `{"error":"logo_unavailable"}` si no se puede descargar o no es una imagen admitida.

#### Consultar: `GET /api/partner/matches/<id>`

```json
{
  "code": "K7M3QX",
  "status": "playing",
  "updatedAt": "2026-12-28T18:05:12.000Z",
  "setsWon": { "A": 1, "B": 0 },
  "sets": [{ "set": 1, "score": { "A": 25, "B": 21 }, "winner": "A" }],
  "winner": null,
  "timeline": [
    { "type": "set_start", "set": 1, "team": "A", "score": { "A": 0, "B": 0 }, "at": "2026-12-28T17:30:00.000Z" },
    { "type": "point", "set": 1, "team": "B", "score": { "A": 0, "B": 1 }, "at": "2026-12-28T17:30:21.000Z", "serviceError": true }
  ]
}
```

| Campo | Valor |
|---|---|
| `status` | `pending` (nadie ha empezado a anotarlo), `playing` o `finished` |
| `updatedAt` | Hora del último cambio |
| `setsWon`, `sets` | Solo los sets cerrados. En `sets`, `score` es `null` si el set se jugó antes de empezar a anotar y no se saben sus puntos; `winner` es `null` entonces y en un set empatado de un amistoso |
| `winner` | `A`, `B` o `null` si no ha terminado o si un amistoso acaba en empate |
| `startedAt` | Solo si se empezó a anotar ya comenzado: `set` y `score` de partida |
| `timeline` | Vacía si no ha empezado. `type`: `set_start`, `point`, `timeout`, `serve_change`, `correction` o `set_end`. `score` es el tanteo tras el evento y `at`, su hora real. `team` es quien anota, pide el tiempo muerto o pasa a sacar y, en `set_start`, quien saca; falta en `correction` y `set_end`. `serviceError: true` si el punto fue por fallo de saque del rival |

Nunca lleva dorsales, rotaciones ni cambios. La consulta no cambia quién anota ni renueva la caducidad.

Los tipos están en [`web/src/domain/partner-match.ts`](../web/src/domain/partner-match.ts). Un cambio de este contrato solo puede añadir campos opcionales.

#### Errores

| Estado | Cuándo |
|---|---|
| 400 | Los datos no son válidos |
| 401 | Falta la credencial o no está dada de alta. No dice si el partido existe |
| 403 | El secreto no es el del partido, o el partido no existe, se ha borrado o ha caducado |
| 429 | Más de 60 peticiones del club en un minuto o, al crear, 30 partidos nuevos en el día entre todos los clubes |

#### Dar de alta un club

1. Crear la credencial y su resumen:

   ```bash
   TOKEN=$(openssl rand -hex 32); echo "credencial: $TOKEN"
   printf %s "$TOKEN" | openssl dgst -sha256 -r | cut -d' ' -f1
   ```

2. Guardar la credencial, en claro, solo en la instalación de Rotamos de ese club. No se guarda en ningún otro sitio.
3. En **Settings** → **Environment Variables** del proyecto en Vercel, añadir `nombre:resumen` a `PARTNER_TOKENS`, separado por una coma de los que haya. El nombre lleva letras sin tilde, números, `-` y `_`. La variable es *Sensitive* y no se puede leer después: hay que escribir la lista entera, así que conviene guardar aparte los resúmenes, que no sirven para entrar.
4. Para que sus partidos lleven los escudos, añadir `nombre=prefijo` a `PARTNER_LOGO_URLS`, también separado por comas. El nombre es el mismo de `PARTNER_TOKENS` y el prefijo, la parte pública del almacenamiento de su Supabase, con la barra final: `https://<proyecto>.supabase.co/storage/v1/object/public/`. Sin esta entrada, sus partidos se crean sin escudos.
5. Publicar de nuevo.

Para **cambiar** una credencial sin cortes, añadir otra entrada con el mismo nombre, publicar, cambiarla en Rotamos y quitar la antigua. Para **retirar** un club, quitar su entrada y publicar de nuevo: sus peticiones dan 401, los demás clubes siguen igual y los partidos que ya creó se pueden seguir anotando y viendo con sus enlaces.

Una entrada mal escrita de cualquiera de las dos variables se descarta, sin afectar a las demás, y deja en los registros de Vercel una línea con su posición.

Para dejar de recibir escudos, de un club o de todos, quitar su entrada o la variable y publicar de nuevo: los partidos ya creados conservan los suyos.

Para probar en local, `npm run dev` lee las mismas variables:

```bash
PARTNER_TOKENS="prueba:$(printf %s secreto | openssl dgst -sha256 -r | cut -d' ' -f1)" \
PARTNER_LOGO_URLS="prueba=https://<proyecto>.supabase.co/storage/v1/object/public/" npm run dev
```

### De dónde sale la IP

La lógica de la API (`live-api.ts`) no lee cabeceras de proxy: recibe el origen de quien llama del adaptador de la plataforma.

- **Vercel** (`web/src/server/vercel.ts`): la cabecera `x-real-ip`, que pone Vercel con la IP de la conexión y que sustituye a la que traiga la petición. `x-forwarded-for` no se usa. Sin la cabecera, todo cuenta como el origen `unknown`.
- **`npm run dev`** (`web/src/server/dev-api.ts`): la dirección de la conexión.

### Pasar a otra plataforma

Basta con un adaptador nuevo, como `vercel.ts`, que:

1. Saque la IP de lo que garantice esa plataforma, nunca de una cabecera que pueda poner quien llama (en Cloudflare Workers, `CF-Connecting-IP`, no el primer valor de `X-Forwarded-For`), y la pase por `networkOf`.
2. Cree el almacén y los límites con las credenciales de la plataforma (`redisStore` y `upstashLimits` funcionan por HTTP en cualquier sitio), y le pase los clubes de `PARTNER_TOKENS` (`parsePartners`), su almacenamiento de `PARTNER_LOGO_URLS` (`parseLogoSources`) y la dirección de la web.
3. Llame a `route` (`live-router.ts`) con la petición y el origen. `route` ya responde 405, 404 y 503 y registra los fallos sin datos.

Después, cambiar `web/vite.server.config.ts` (destino y salida), sustituir `api/` y `vercel.json`, y resolver la caché del resumen y de los escudos, que hoy guarda la CDN de Vercel por su `s-maxage`. `live-api.ts`, `live-router.ts`, el almacén, los límites y el cliente no cambian.

## Base de datos

Upstash Redis, instalada desde el Marketplace de Vercel en el proyecto `volleyscore-studio`, con el plan gratuito, sin pago por uso y en Frankfurt (`eu-central-1`). Si se agota la cuota del mes, fallan el directo y la importación por código hasta el mes siguiente (las funciones responden 503); anotar en el móvil sigue funcionando.

Se llama `volleyscore-directo` y está en **Storage**, pero **no está conectada** al proyecto: la conexión crea las variables como *Config*, visibles en el panel, y no se pueden editar ni convertir en Secret. En su lugar, el proyecto tiene dos variables propias, de tipo **Sensitive** y solo en *Production* y *Preview* (otras dos, `PARTNER_TOKENS` y `PARTNER_LOGO_URLS`, son opcionales y están en [Dar de alta un club](#dar-de-alta-un-club)):

| Variable | Valor |
|---|---|
| `KV_REST_API_URL` | REST URL de la base de datos |
| `KV_REST_API_TOKEN` | REST token **con permiso de escritura** |

No hay valores para *Development*, porque Vercel no admite variables Sensitive en ese entorno. En local no hacen falta: las pruebas usan una base de datos simulada, y `npm run dev` sirve `/api/` con el mismo código y una base de datos en memoria, que se vacía al parar el servidor.

Para comprobar que están:

```bash
npx vercel env ls --scope rotamos
```

Las variables se leen al publicar: tras cambiarlas, hay que publicar de nuevo.

### Rotar las credenciales

1. En **Storage** → `volleyscore-directo` → **Open in Upstash**, restablecer las credenciales.
2. Copiar la URL y el token de la consola de Upstash, pestaña **REST** (`UPSTASH_REDIS_REST_URL` y `UPSTASH_REDIS_REST_TOKEN`): ese token permite leer y escribir. **No** tomarlo de la página de la base de datos en Vercel, que da el de solo lectura. Con el de solo lectura, las funciones responden 503 y en los registros aparece `NOPERM this user has no permissions to run the 'evalsha' command`.
3. Cambiar `KV_REST_API_TOKEN` (y la URL, si cambia) en **Settings** → **Environment Variables**, en *Production* y *Preview*, y publicar de nuevo.

### Instalarla de nuevo

En Vercel, **Storage** → **Create Database** → **Upstash for Redis**, plan **Free**, región **Frankfurt**. Si se conecta al proyecto, desconectarlo después para quitar sus variables:

```bash
npx vercel integration resource disconnect <base de datos> volleyscore-studio --scope rotamos --yes
```

y crear las dos variables como se indica arriba.

## Dónde está publicada

<https://marcador.rotamos.es>, proyecto `volleyscore-studio` del equipo `rotamos`.

El DNS de `rotamos.es` se gestiona en DonDominio: `marcador` es un registro CNAME con el valor que indica Vercel en *Settings → Domains*. La dirección anterior, <https://volleyscore-studio.vercel.app>, se mantiene sin redirigir, para los enlaces ya compartidos y las versiones del programa que la llevan. Lo guardado en el navegador (los partidos a medio anotar) no pasa de una dirección a la otra.

El ejecutable importa de esa dirección los partidos anotados en directo (`PUBLISHED_WEB_URL`, en [`web/src/domain/app-info.ts`](../web/src/domain/app-info.ts)).

## Página «no encontrada»

Vercel sirve `404.html`, de la carpeta publicada, con estado 404 para cualquier dirección que no exista, a cualquier profundidad (`/a/b/c`). Es [`web/404.html`](../web/404.html), una segunda entrada de `vite.config.ts`: la compilación la deja en `web/dist/404.html`, con sus rutas absolutas (`/404.css`, `/favicon.png`…), porque `base: './'` las dejaría relativas y fallarían en una ruta profunda. Sus estilos están en [`web/public/404.css`](../web/public/404.css), con los valores de `tokens.css` (una prueba comprueba que coinciden), y sin estilos ni scripts en línea. A los 5 segundos lleva a `/` con `<meta http-equiv="refresh">`, que no necesita JavaScript. No afecta a `/api/` ni a `/v/<código>`. Con `npm run dev` se ve en `/404.html`.

## Cabeceras

`headers`, en `vercel.json`, añade a todas las respuestas (`/(.*)`):

| Cabecera | Valor | Para qué |
|---|---|---|
| `Content-Security-Policy` | `default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'` | Solo se cargan recursos del propio sitio (y las imágenes `data:` o `blob:` que genera la aplicación); ninguna otra web puede mostrarla en un marco |
| `X-Content-Type-Options` | `nosniff` | El navegador no adivina el tipo de un fichero |
| `Referrer-Policy` | `strict-origin-when-cross-origin` | A otros sitios solo llega el dominio, no la ruta (que lleva el código del partido) |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` | La página no puede pedir cámara, micrófono ni ubicación |

Y a `/assets/*`, `Cache-Control: public, max-age=31536000, immutable`: Vite pone una huella en el nombre de todo lo que deja en `assets/`, así que un fichero con el mismo nombre no cambia nunca y el navegador lo toma de su caché sin preguntar. `index.html`, `404.html` y lo de `public/` siguen con la caché de Vercel, que pregunta cada vez.

La política no admite código ni estilos en línea: ni `<script>` ni `<style>` en el HTML, ni atributos `style` en un SVG que se analice con `DOMParser` (se usan atributos de presentación, como `fill`). Los estilos que pone el código con `elemento.style` sí se permiten. HSTS no está aquí: ya lo envía Vercel. La política no se aplica al ejecutable, que sirve la web desde su propio servidor.

Para comprobarlas en una versión de prueba (ver [Las funciones](#las-funciones) para `vercel curl`):

```bash
MSYS_NO_PATHCONV=1 npx vercel curl / --deployment <url de la versión de prueba> --scope rotamos -- -sI
MSYS_NO_PATHCONV=1 npx vercel curl /assets/<fichero de dist/assets> --deployment <url> --scope rotamos -- -sI
```

En producción basta con `curl -sI https://marcador.rotamos.es/`. Si una pantalla deja de verse bien, la consola del navegador muestra qué ha bloqueado la política (`Refused to …`).

## Publicar

El proyecto está conectado al repositorio en GitHub (**Settings** → **Git**, rama de producción `main`):

- Cada fusión en `main` publica en producción. Fusionar un PR es, por tanto, publicar la web: la web y el ejecutable de una versión salen del mismo `main`.
- Cada PR obtiene una versión de prueba, cuyo enlace pone Vercel en el propio PR. Está protegida con la autenticación de Vercel: para abrirla, hay que iniciar sesión con una cuenta del equipo `rotamos`.

Si la aplicación de Vercel pierde el acceso a `rotamosAdmin/marcadorVoleibol` en GitHub, deja de publicar; hay que volver a darle acceso desde **Settings** → **Git**.

### A mano

No suele hacer falta. Sirve para publicar algo que no está en `main` o si falla la conexión con GitHub. Con la sesión iniciada (`npx vercel login`), desde la raíz del repositorio:

```bash
npx vercel link --project volleyscore-studio --scope rotamos   # solo la primera vez
npx vercel deploy --scope rotamos                              # versión de prueba
npx vercel deploy --prod --scope rotamos                       # producción
```

Se sube la carpeta local, también lo que esté sin confirmar; `api/_lib/` se genera en Vercel. `link` crea un `.env.local` que no hace falta. La siguiente fusión en `main` sustituye lo publicado a mano.

## Comprobar

### La web

Abrir la URL pública y:

1. **Anotar un partido en directo** y sumar unos puntos.
2. En **Compartir**, abrir en otro dispositivo el enlace para seguirlo: se ve el marcador.
3. Recargar la pantalla de anotar: el partido sigue ahí.

Cada dirección guarda sus propios partidos: los de una vista previa o de `localhost` no aparecen en producción.

### Las funciones

Las versiones de prueba están protegidas con la autenticación de Vercel. `vercel curl` la salta con el secreto de *Protection Bypass for Automation* del proyecto (lo crea la primera vez; se revoca en **Settings** → **Deployment Protection**). En Git Bash hay que evitar que convierta la ruta: `MSYS_NO_PATHCONV=1`.

```bash
MSYS_NO_PATHCONV=1 npx vercel curl /api/live/ABCDEF --deployment <url de la versión de prueba> --scope rotamos -- -si
```

Un código que no existe da `404` con `X-Vercel-Id: cdg1::fra1::…`: la segunda parte es la región donde se ha ejecutado la función. Con un partido creado, la primera lectura da `X-Vercel-Cache: MISS` y las siguientes, `HIT` si llegan en menos de 2 s o `STALE` si llegan en los 8 s siguientes: vienen de la caché. `vercel curl` tarda unos segundos en cada llamada, así que suele salir `STALE`.

Para probar crear, enviar y el relevo hacen falta un secreto, un id de dispositivo y un registro válido; las pruebas de [`live-api.test.ts`](../web/src/server/live-api.test.ts) muestran cada caso con una base de datos simulada.

## Volver atrás

En Vercel, **Deployments** → el despliegue anterior → **⋯** → **Promote to Production** (o **Instant Rollback**). Los partidos de la nube caducan solos.
