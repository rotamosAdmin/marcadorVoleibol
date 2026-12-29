# Design

## Context

- Rotamos crea el partido con `POST /api/partner/matches` (`integrar-con-rotamos`, D1): nombres, color opcional y número de sets.
- El móvil envía el registro entero en cada cambio y sustituye el que hay. Lo que el móvil no conozca y vaya dentro se pierde.
- El registro de edición (`live:edit:<id>`) solo lo escribe el servidor y se conserva en cada envío.
- El programa de Windows importa con `GET /api/log/<código>`, y su política de contenido solo le deja conectarse a `marcador.rotamos.es`.
- Cada club tiene su instalación de Rotamos y su almacenamiento en Supabase, con los escudos en contenedores públicos: el del club, hasta 512 px, y los de los rivales, hasta 128 px.
- `loadLogo` ya valida una imagen por su contenido y la convierte en un PNG seguro.

## Goals / Non-Goals

**Goals:**
- No buscar escudos a mano en un partido que viene de Rotamos.
- Que un fallo con un escudo nunca impida anotar ni importar.
- Que el servidor no se pueda usar para descargar direcciones cualesquiera.

**Non-Goals:**
- Guardar imágenes en la base de datos.
- Cambiar el formato de los proyectos.

## Decisions

### D1. `logoUrl` opcional en cada equipo

`teams.A` y `teams.B` admiten `logoUrl`, una dirección `https` de 500 caracteres como máximo. Es opcional, como exige el contrato. La API publicada descarta los campos que no conoce, así que Rotamos y el marcador se pueden publicar en cualquier orden.

Una dirección no admitida (D3) o mal escrita se descarta y el partido se crea sin ese escudo: es un adorno y no debe impedir anotar.

Repetir la creación devuelve el partido que ya existe, con los escudos de la primera vez.

### D2. Las direcciones, en el registro de edición y en el que se importa

`EditRecord` lleva `logos?: { A?: string, B?: string }`. Cada vez que se guarda el partido, el servidor lo copia junto al registro: `live:log:<código>` pasa de `{ code, match }` a `{ code, match, logos }`.

No va dentro de `match`: el móvil lo borraría con el primer punto. El programa y las webs anteriores solo leen `match`, así que lo ignoran. Un partido sin escudos se guarda igual que antes.

Son unos cientos de bytes por partido: no cambia el cálculo de espacio.

### D3. Solo del almacenamiento de cada club

`PARTNER_LOGO_URLS`, variable de Vercel con `nombre=prefijo` separados por comas, donde el prefijo es la parte pública del almacenamiento del club: `https://<proyecto>.supabase.co/storage/v1/object/public/`. El nombre es el de `PARTNER_TOKENS`.

Al crear el partido, la dirección se normaliza y debe empezar por el prefijo del club que la envía. Sin la variable, o sin entrada para ese club, no hay escudos y lo demás no cambia. Un prefijo que no sea `https` o no acabe en `/` se descarta y se avisa, como en `PARTNER_TOKENS`.

Alternativa descartada: aceptar cualquier `https`. Convertiría el servidor en un intermediario para descargar lo que se quiera, también de redes internas.

### D4. La imagen la sirve el marcador

`GET /api/logo/<código>/<A|B>` busca la dirección en el registro, descarga la imagen y la devuelve.

- Descarga sin seguir redirecciones, 5 segundos y 1 MB como máximo. Un escudo del club pesa como mucho 450 KB.
- Solo PNG, JPEG o WebP, comprobados por su contenido. SVG no: Rotamos guarda siempre PNG, y así nunca se sirve código desde el dominio del marcador. Con `X-Content-Type-Options: nosniff`.
- 404 si no hay partido o escudo, y 502 si no se puede descargar o no es una imagen.
- Cuenta en los límites de lectura por código (`read` y `miss`). La CDN la guarda un día.
- Lleva `Access-Control-Allow-Origin: *`, como las demás lecturas del programa.

Alternativas descartadas:
- **Que el programa descargue de Supabase**: habría que abrir su política de contenido a cualquier proyecto de Supabase.
- **Guardar la imagen en Upstash**: dos escudos pueden pesar más que el partido entero, y el espacio es el límite del plan gratuito.

### D5. Al importar, como si se cargaran a mano

Al pulsar **Importar**, el programa pide a la vez los escudos que tenga el registro y los pasa por `loadLogo`. Espera 8 segundos como mucho; los que no lleguen se quedan sin poner, sin aviso: el equipo se ve sin escudo en «Equipos» y se puede cargar allí. Con varios sets, se descargan una vez y van en todos los proyectos.

Al reemplazar un proyecto ya importado se sustituye entero, como ahora, con los escudos que lleguen.

### D6. En un proyecto abierto, solo los que faltan

«Importar marcador» conserva hoy los escudos. Ahora, si se marca usar los datos importados, un equipo **sin** escudo toma el importado; uno que ya lo tiene lo conserva siempre. La casilla dice «Usar los nombres, colores y escudos del partido importado» cuando lo importado trae alguno, y si no, el texto actual. Al intercambiar los equipos se intercambian también los escudos.

Vale igual para lo importado desde un ZIP: es la misma operación y la misma casilla.

### D7. Colores

Rotamos envía el color del club para el equipo propio y ninguno para el rival, que recibe el color por defecto de su lado. Al importar por código:

- Si el color del equipo sigue siendo el de por defecto de su lado y hay escudo, se usa `suggestTeamColors` con la paleta del escudo y el principal del otro equipo, para que se distingan.
- Si no, se conserva el que trae, sea del club o elegido al anotar.

No hace falta guardar si el color se eligió. Quien elija a propósito el de por defecto verá el del escudo, y puede cambiarlo.

## Risks / Trade-offs

- **El escudo del rival mide 128 px**: se ve bien en el marcador y puede verse borroso en la portada → se avisa en la guía, con la salida de cargar otro. Guardarlo más grande sería otra incidencia de Rotamos.
- **Quien anota cambia los nombres de los equipos** en el formulario y el escudo ya no corresponde → se quita o se cambia en «Equipos».
- **Se borra o cambia el escudo en Rotamos** antes de importar → si la imagen ya no existe, se importa sin ella. Un escudo cambiado vale para los partidos que se creen después.
- **El código permite ver los escudos** a quien lo tenga → son imágenes ya públicas y no identifican a ninguna persona.
- **Una dirección admitida que redirige fuera** → no se siguen redirecciones.

## Migration Plan

1. Publicar la web con la API. Sin `PARTNER_LOGO_URLS` no cambia nada.
2. Añadir el prefijo del club de prueba en Vercel y publicar de nuevo.
3. Publicar Rotamos con el envío de los escudos.
4. Publicar el programa de Windows. Los partidos creados desde el paso 3 traen sus escudos; el programa anterior los importa sin ellos.

Para volver atrás basta con quitar la variable: los partidos nuevos se crean sin escudos.
