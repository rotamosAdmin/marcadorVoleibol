# Informe general de la auditoría

- **Fecha:** 2026-12-23
- **Commit de `main` revisado:** `327db91` (tras las ocho áreas). El código de `web/`, `api/`, `renderer/`, `.github/` y `vercel.json` no ha cambiado desde `c56ab5c` (#343).
- **Alcance:** los informes de las áreas 1 a 9 (`00-inventario.md` a `09-rendimiento-y-accesibilidad.md`). Este informe no añade hallazgos: los fusiona, decide cada uno según D5 y D7 de `openspec/changes/archive/2026-12-25-auditoria-del-codigo/design.md` y dice qué cambio e incidencia lo recoge.
- **Vigencia:** el área 3 se auditó en `b59d89d`, antes de la #343. Se comprobó en `main` que `AUD-API-003`, `004`, `006`, `007`, `008` y `009` siguen igual (`originOf` está ahora en `web/src/server/live-api.ts:283-289`, `readByCode` en `:91-98`); `AUD-API-011` ya está corregido por la #343 (`readBody`, `live-api.ts:258-272`, rechaza por `Content-Length` y por longitud). Las demás áreas se auditaron después de la #343 o sobre código que no tocó.

## Resumen

| Severidad | Estudio | API | Seg. estudio | `renderer` | Seg. `renderer` | Contrato | Pruebas y CI | Rend. y accesib. | Total |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| Crítica | 0 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | **1** |
| Alta | 0 | 0 | 0 | 0 | 0 | 0 | 0 | 0 | **0** |
| Media | 1 | 3 | 1 | 3 | 0 | 0 | 2 | 3 | **13** |
| Baja | 8 | 6 | 3 | 9 | 7 | 9 | 6 | 8 | **56** |
| Informativa | 2 | 5 | 3 | 5 | 4 | 5 | 2 | 2 | **28** |

98 hallazgos registrados; 96 distintos tras fusionar dos duplicados (ver «Duplicados y solapes»).

El código está sano: el dominio de los dos programas no depende de ningún proveedor, las reglas de voleibol están en un solo sitio, la importación y el paquete se defienden bien de ficheros preparados y las reglas del voleibol, la importación y el `renderer` tienen una cobertura muy alta. El único Crítico (`AUD-API-001`, agotar la cuota de Upstash) ya está corregido en la #343. No hay Altos.

**Decisión:** se corrigen los 13 Medios; ninguno se acepta. `AUD-REN-001` se corrige solo en parte, con motivo (ver su fila). De los Bajos se corrigen los que el área propuso corregir y caben en el mismo cambio que un Medio, o son baratos y del mismo tema; los demás se quedan en este informe. Los Informativos solo se anotan. Todo lo que se corrige queda en **11 cambios OpenSpec** y **24 incidencias** (#353 a #376), agrupados por tema y módulo (D7), no por área.

## Cambios e incidencias

| Cambio | Grupo | Incidencia | Modelo | Columna | Hallazgos |
|---|---|---|---|---|---|
| [`capas-del-estudio`](../../openspec/changes/archive/2026-12-25-capas-del-estudio/proposal.md) | 1. Repositorios tras su puerto | #353 | Opus | Ready | `AUD-WEB-001`, `003`, `004`, `009` |
| | 2. Orden de carpetas | #354 | Opus | Backlog (#353) | `AUD-WEB-002`, `007`, `AUD-API-010` |
| [`ordenar-api-en-directo`](../../openspec/changes/archive/2026-12-24-ordenar-api-en-directo/proposal.md) | 1. Adaptador de plataforma | #355 | Opus | Ready | `AUD-API-004`, `006`, `007`, `008`, `009` |
| | 2. Pruebas de contrato del almacén y los límites | #356 | Opus | Backlog (#355) | `AUD-API-005` |
| | 3. Envío y seguimiento que no se cuelgan | #357 | Sonnet | Ready | `AUD-PRF-001`, `011`, `AUD-WEB-008` |
| | 4. Partidos guardados y partido demasiado grande | #358 | Opus | Backlog (#355) | `AUD-API-003`, `AUD-PRF-010`, `007` |
| [`cabeceras-y-carga-de-la-web`](../../openspec/changes/archive/2026-12-25-cabeceras-y-carga-de-la-web/proposal.md) | 1. Cabeceras de seguridad y caché | #359 | Opus | Ready | `AUD-SEC-WEB-001`, `AUD-PRF-004` |
| | 2. Fuentes ligeras | #360 | Sonnet | Ready | `AUD-PRF-005` |
| [`web-sin-conexion`](../../openspec/changes/archive/2026-12-26-web-sin-conexion/proposal.md) | 1. Abrir la web sin conexión | #361 | Opus | Backlog (#359) | `AUD-PRF-002` |
| [`renderer-cierres-y-errores`](../../openspec/changes/archive/2026-12-25-renderer-cierres-y-errores/proposal.md) | 1. FFmpeg y temporales tras un cierre forzado | #362 | Opus | Ready | `AUD-REN-002`, `003` |
| | 2. Avisos de error precisos | #363 | Sonnet | Ready | `AUD-REN-007`, `008`, `009` |
| [`endurecer-renderer`](../../openspec/changes/archive/2026-12-25-endurecer-renderer/proposal.md) | 1. Barreras del `renderer` | #364 | Opus | Ready | `AUD-SEC-REN-001`, `002`, `003`, `AUD-SEC-WEB-001` (lado del `.exe`) |
| [`ordenar-renderer`](../../openspec/changes/archive/2026-12-25-ordenar-renderer/proposal.md) | 1. Cálculos puros fuera de la composición | #365 | Opus | Ready | `AUD-REN-001` |
| | 2. `video_job.py` por partes | #366 | Opus | Backlog (#365) | `AUD-REN-004`, `010`, `012` |
| | 3. Carpeta del programa y ficheros de Windows | #367 | Sonnet | Backlog (#366) | `AUD-REN-005`, `006` |
| [`ci-y-publicacion`](../../openspec/changes/archive/2026-12-26-ci-y-publicacion/proposal.md) | 1. CI en `main` y publicación comprobada | #368 | Opus | Ready | `AUD-QA-002`, `007`, `008` |
| | 2. Dependencias vigiladas y con hashes | #369 | Sonnet | Ready | `AUD-QA-006`, `AUD-SEC-REN-004` |
| | 3. Autoprueba del `.exe` por `data-testid` | #370 | Sonnet | Ready | `AUD-QA-005` |
| [`pruebas-de-pantallas`](../../openspec/changes/archive/2026-12-25-pruebas-de-pantallas/proposal.md) | 1. Cobertura y pruebas estables | #371 | Sonnet | Ready | `AUD-QA-003`, `004` |
| | 2. Cronología, diálogo de evento e importar en directo | #372 | Sonnet | Backlog (#371) | `AUD-QA-001` |
| | 3. Cola de vídeos y formularios de reglas y estado inicial | #373 | Sonnet | Backlog (#371) | `AUD-QA-001` |
| [`contraste-y-accesibilidad`](../../openspec/changes/archive/2026-12-25-contraste-y-accesibilidad/proposal.md) | 1. Contraste y nombres accesibles | #374 | Sonnet | Ready | `AUD-PRF-003`, `008`, `009` |
| [`coherencia-del-contrato`](../../openspec/changes/archive/2026-12-25-coherencia-del-contrato/proposal.md) | 1. Documentación y especificaciones al día | #375 | Sonnet | Ready | `AUD-CON-003` a `009` |
| | 2. Límites del formato comunes | #376 | Sonnet | Ready | `AUD-CON-001`, `002`, `AUD-SEC-WEB-003`, `004` |

Opus para arquitectura y seguridad; Sonnet para los cambios acotados (D7). Orden sugerido, por riesgo para quien usa el programa: #357 y #358 (el marcador en directo deja de enviarse o se bloquea), #362 (FFmpeg huérfano y disco lleno), #359 y #364 (segunda barrera), #368 (publicar sin pruebas) y #374; después, la arquitectura.

## Proveedores: coste de cambiar cada uno

| Proveedor | Interfaz propia | Esfuerzo hoy | Tras los cambios | Qué lo encarece | Hallazgos |
|---|---|---|---|---|---|
| Vercel (funciones) | Las funciones de la API reciben `Request` y devuelven `Response` | M | S-M | La IP se lee en la lógica; tres tablas de rutas. La caché del resumen en la CDN seguiría por resolver en otra plataforma | `AUD-API-004`, `008` → #355 |
| Vercel (sitio) | `vercel.json` | S | S | Redirección `/v/:code` y, tras #359, las cabeceras, que habría que trasladar | — |
| Upstash Redis | `LiveStore` (`get` y `commit` condicional) | M | M, con pruebas de contrato | Sin pruebas del adaptador real; Postgres o D1 necesitan reproducir la escritura condicional | `AUD-API-005` → #356 |
| `@upstash/ratelimit` | `RateLimits` | S-M | S | La interfaz vive con el SDK | `AUD-API-009` → #355 |
| IndexedDB | `ProjectRepository`, `LiveMatchRepository`, `SponsorRepository` | M | S | Interfaz, error y migraciones dentro del adaptador | `AUD-WEB-001` → #353 |
| `localStorage` | `ShortcutStorage`, `deviceId(storage)` | S | S | El tema se lee desde un componente | `AUD-WEB-002` → #354 |
| pywebview y WebView2 | `Host`, `Bridge`; en el estudio, `Desktop` | M | M | Es la ventana: cambiarla es otra vista web y otro empaquetado | — |
| FFmpeg y ffprobe | No (`ffmpeg_tools.py` solo ejecuta) | L | L, aceptado | La composición del vídeo es lo que hace FFmpeg; se separa solo lo puro | `AUD-REN-001` → #365 |
| PyInstaller | No | S (cinco módulos) | S (un módulo) | `sys._MEIPASS` repartido | `AUD-REN-005` → #367 |
| `resvg_py` | Funciones de `rasterizer.py` | S | S | — | — |

Ninguna capa sobra: cada interfaz aísla un proveedor o permite probar sin él.

## Duplicados y solapes

- **Duplicados fusionados en una fila:** `AUD-API-010` es parte de `AUD-WEB-002` (`parseCloudMatch` vive en la importación del estudio); `AUD-PRF-010` es parte de `AUD-API-003` (la lista de partidos consulta todos los códigos a la vez).
- **Solapes repartidos:** `AUD-SEC-WEB-001` se corrige en la web (#359) y en el servidor local del `.exe` (#364), como recomendaban las áreas 4 y 6. La falta de hashes de pip aparece en `AUD-SEC-REN-004` y en `AUD-QA-008`: se corrige con el primero (#369) y el resto de `AUD-QA-008` se acepta. El adaptador de Redis a 0 % de `AUD-QA-001` es `AUD-API-005` (#356). La firma del ejecutable de `AUD-QA-008` es `AUD-SEC-REN-005`, aceptado.
- **Ya corregidos:** `AUD-API-001` (Crítico) y `AUD-API-011`, en la #343 (`endurecer-api-en-directo`, pendiente de archivar en #375).

## Todos los hallazgos

Ordenados por severidad. «Corregir» lleva su cambio e incidencia; «aceptar» y «descartar», su motivo; «por confirmar», lo que falta.

### Crítica y Media

| Hallazgo | Título | Severidad | Decisión | Cambio · incidencia |
|---|---|---|---|---|
| `AUD-API-001` | Cualquiera puede agotar los comandos del mes o llenar la base de datos | Crítica | Corregido | `endurecer-api-en-directo` · #343 (cerrada) |
| `AUD-WEB-001` | El adaptador de IndexedDB guarda piezas que usan otros módulos | Media | Corregir | `capas-del-estudio` · #353 |
| `AUD-API-003` + `AUD-PRF-010` | Limpiar partidos caducados bloquea las lecturas; la lista consulta todos a la vez | Media | Corregir | `ordenar-api-en-directo` · #358 |
| `AUD-API-004` | La lógica de la API lee la IP de cabeceras propias de Vercel | Media | Corregir | `ordenar-api-en-directo` · #355 |
| `AUD-API-005` | El script de Lua y los límites de Upstash no tienen pruebas | Media | Corregir | `ordenar-api-en-directo` · #356 |
| `AUD-SEC-WEB-001` | La web no envía cabeceras de seguridad | Media | Corregir | `cabeceras-y-carga-de-la-web` · #359; lado del `.exe`, `endurecer-renderer` · #364 |
| `AUD-REN-001` | FFmpeg repartido en ocho módulos, mezclado con cálculos puros | Media | Corregir en parte: se separa lo puro; el esfuerzo L de sustituir FFmpeg se acepta, porque una interfaz no lo bajaría (la composición es lo que hace FFmpeg) y solo hay una herramienta | `ordenar-renderer` · #365 |
| `AUD-REN-002` | Si el programa se mata o se cae, FFmpeg sigue generando | Media | Corregir | `renderer-cierres-y-errores` · #362 |
| `AUD-REN-003` | Los temporales de una generación interrumpida no se borran nunca | Media | Corregir | `renderer-cierres-y-errores` · #362 |
| `AUD-QA-001` | La cobertura real del estudio es del 45 %: las pantallas casi no tienen pruebas | Media | Corregir por partes, empezando por las pantallas que cambian datos | `pruebas-de-pantallas` · #372 y #373 |
| `AUD-QA-002` | La CI solo se ejecuta en solicitudes de cambios | Media | Corregir | `ci-y-publicacion` · #368 |
| `AUD-PRF-001` | Una petición a la nube que nunca responde detiene el envío, sin aviso | Media | Corregir | `ordenar-api-en-directo` · #357 |
| `AUD-PRF-002` | No hay forma de abrir la web sin conexión | Media | Corregir: es una función nueva, pero el caso (pestaña descartada en un pabellón sin cobertura) es el más probable y deja un partido a medias; primero se confirma en un móvil | `web-sin-conexion` · #361 |
| `AUD-PRF-003` | Siete combinaciones de color no llegan al contraste 4,5:1 | Media | Corregir | `contraste-y-accesibilidad` · #374 |

### Baja

| Hallazgo | Título | Decisión | Cambio · incidencia o motivo |
|---|---|---|---|
| `AUD-WEB-002` + `AUD-API-010` | Dependencias cruzadas entre carpetas; la API valida con el analizador de importación | Corregir | `capas-del-estudio` · #354 |
| `AUD-WEB-003` | Apertura y transacciones de IndexedDB copiadas en tres repositorios | Corregir | `capas-del-estudio` · #353 |
| `AUD-WEB-004` | Las pruebas de los servicios usan IndexedDB | Corregir | `capas-del-estudio` · #353 |
| `AUD-WEB-005` | Vistas y dibujo del marcador muy largos | Aceptar | Sin errores atribuibles; se parten al tocarlas (lo empieza `pruebas-de-pantallas`) |
| `AUD-WEB-006` | Aserciones de tipo evitables | Aceptar | Impacto pequeño; se quitan al tocar cada fichero |
| `AUD-WEB-007` | Exportaciones que solo se usan dentro de su módulo | Corregir | `capas-del-estudio` · #354 |
| `AUD-WEB-008` | Cuatro fórmulas para «vuelve a intentarlo» | Corregir | `ordenar-api-en-directo` · #357 |
| `AUD-WEB-009` | La regla de lint de `domain/` no cubre todo el navegador | Corregir | `capas-del-estudio` · #353 |
| `AUD-API-006` | Un error de Upstash se registra con el comando entero | Corregir | `ordenar-api-en-directo` · #355 |
| `AUD-API-007` | Un `%` mal escrito en la ruta da 503 | Corregir | `ordenar-api-en-directo` · #355 |
| `AUD-API-008` | Rutas en tres sitios y desarrollo distinto de producción | Corregir | `ordenar-api-en-directo` · #355 |
| `AUD-API-009` | La interfaz de los límites vive con el adaptador de Upstash | Corregir | `ordenar-api-en-directo` · #355 |
| `AUD-API-011` | El cuerpo se lee entero antes de medirlo | Corregido | #343 (`readBody` rechaza por `Content-Length` y por longitud) |
| `AUD-SEC-WEB-002` | Las versiones de prueba escriben en la base de datos de producción | Por confirmar | Falta ver en Vercel, **Settings → Environment Variables**, si `KV_REST_API_URL` y `KV_REST_API_TOKEN` están en *Preview*. Si lo están, abrir una incidencia para quitarlas (con almacén en memoria sin variables) |
| `AUD-SEC-WEB-003` | Los nombres de equipos y de jugadoras y jugadores no tienen longitud máxima al importar | Corregir | `coherencia-del-contrato` · #376 |
| `AUD-SEC-WEB-004` | La ruta del logo de un patrocinador no se comprueba al importar | Corregir | `coherencia-del-contrato` · #376 |
| `AUD-REN-004` | `video_job.py` hace de todo | Corregir | `ordenar-renderer` · #366 |
| `AUD-REN-005` | La detección de PyInstaller está repetida en cinco módulos | Corregir | `ordenar-renderer` · #367 |
| `AUD-REN-006` | Reintentos ante el antivirus y nombres reservados, duplicados y distintos | Corregir | `ordenar-renderer` · #367 |
| `AUD-REN-007` | El mismo aviso «FFmpeg tarda demasiado» para cualquier herramienta y fase | Corregir | `renderer-cierres-y-errores` · #363 |
| `AUD-REN-008` | Si no se puede escribir el registro, el aviso dice «None» | Corregir | `renderer-cierres-y-errores` · #363 |
| `AUD-REN-009` | Un error al leer el tamaño marca como fallido un vídeo ya guardado | Corregir | `renderer-cierres-y-errores` · #363 |
| `AUD-REN-010` | Tipos que `mypy` no puede comprobar | Corregir en parte | El invariante de `video_job.py`, en `ordenar-renderer` · #366; `mypy` en la CI se acepta fuera: `pywebview` no tiene tipos útiles |
| `AUD-REN-011` | Cancelar o cerrar no se atiende mientras se preparan las imágenes | Por confirmar | Falta medir la fase «Preparando el marcador» con un partido largo, patrocinadores y 4K; si pasa de unos segundos, añadirlo a `renderer-cierres-y-errores` |
| `AUD-REN-012` | `Preflight.can_start` solo lo usan las pruebas | Corregir | `ordenar-renderer` · #366 |
| `AUD-SEC-REN-001` | La ventana puede navegar a cualquier sitio y pywebview le da el puente completo | Corregir | `endurecer-renderer` · #364 |
| `AUD-SEC-REN-002` | Un SVG con grupos muy anidados cierra el programa | Corregir | `endurecer-renderer` · #364 |
| `AUD-SEC-REN-003` | `unblock.py` quita la marca de Internet a todo lo de la carpeta | Corregir | `endurecer-renderer` · #364 |
| `AUD-SEC-REN-004` | Las dependencias de Python se instalan sin comprobar sus hashes | Corregir | `ci-y-publicacion` · #369 |
| `AUD-SEC-REN-005` | El ejecutable no está firmado | Aceptar | Se distribuye solo desde la página de versiones y el certificado no compensa; revisar si se reparte de otra forma |
| `AUD-SEC-REN-006` | Licencia de FFmpeg: no se enlaza el código de las bibliotecas GPL | Por confirmar | Falta decidir si el enlace del autor de la compilación basta para la GPL v3; si no, añadir a `LEEME.txt` dónde está el código de cada biblioteca |
| `AUD-SEC-REN-007` | FFmpeg lee guiones de AviSynth, y se puede elegir cualquier fichero como vídeo | Por confirmar | Falta probar con AviSynth+ instalado que FFmpeg 8.1.2 ejecuta un `.avs`; si lo hace, `-format_whitelist` en `endurecer-renderer` |
| `AUD-CON-001` | Con muchos patrocinadores, la pieza supera el ancho que admite el `renderer` | Corregir | `coherencia-del-contrato` · #376 |
| `AUD-CON-002` | Nada comprueba que los dos programas conozcan la misma versión del esquema | Corregir | `coherencia-del-contrato` · #376 |
| `AUD-CON-003` | `despliegue.md` no recoge el borrado ni los límites de la #343 | Corregir | `coherencia-del-contrato` · #375 |
| `AUD-CON-004` | La guía dice que el repositorio es privado y enlaza a la cuenta antigua | Corregir | `coherencia-del-contrato` · #375 |
| `AUD-CON-005` | `formato-proyecto.md` contradice a `desarrollo.md` | Corregir | `coherencia-del-contrato` · #375 |
| `AUD-CON-006` | «Versión de esquema» solo enumera las versiones 3, 4 y 5 | Corregir | `coherencia-del-contrato` · #375 |
| `AUD-CON-007` | `endurecer-api-en-directo` está terminado y sin archivar | Corregir | `coherencia-del-contrato` · #375 |
| `AUD-CON-008` | «Una sola ventana» no está especificado ni documentado | Corregir | `coherencia-del-contrato` · #375 |
| `AUD-CON-009` | `CLAUDE.md` y `despliegue.md` siguen nombrando la cuenta `oianer` | Corregir | `coherencia-del-contrato` · #375 |
| `AUD-QA-003` | La cobertura no se mide en la CI y la cifra habitual engaña | Corregir | `pruebas-de-pantallas` · #371 |
| `AUD-QA-004` | Pruebas que dependen del reloj o de la carga del equipo | Corregir | `pruebas-de-pantallas` · #371 |
| `AUD-QA-005` | La autoprueba del `.exe` busca los botones por su texto | Corregir | `ci-y-publicacion` · #370 |
| `AUD-QA-006` | Acciones por versión mayor, sin Dependabot ni auditoría de dependencias | Corregir | `ci-y-publicacion` · #369 |
| `AUD-QA-007` | Ningún trabajo tiene `timeout-minutes` | Corregir | `ci-y-publicacion` · #368 |
| `AUD-QA-008` | El `.exe` no se compila de forma reproducible | Aceptar, salvo la nota | Programa de uso interno; la nota de qué garantiza la suma va en `ci-y-publicacion` · #368, los hashes en #369 y la firma la decide `AUD-SEC-REN-005` |
| `AUD-PRF-004` | Los ficheros con huella no se guardan en caché | Corregir | `cabeceras-y-carga-de-la-web` · #359 |
| `AUD-PRF-005` | Dos fuentes de 400 KB, dos tercios de la primera carga | Corregir | `cabeceras-y-carga-de-la-web` · #360 |
| `AUD-PRF-006` | Cada punto envía el registro entero | Aceptar | Decisión de diseño L3 de `marcador-en-directo`; un partido normal sube 4-5 MB. Revisar si se usa con datos móviles caros |
| `AUD-PRF-007` | Pasado el límite de 96 KB, el envío se rechaza para siempre con un aviso engañoso | Corregir | `ordenar-api-en-directo` · #358 |
| `AUD-PRF-008` | El nombre accesible de «Saca X» no incluye «Saque» | Corregir | `contraste-y-accesibilidad` · #374 |
| `AUD-PRF-009` | La pantalla de un partido que no existe no tiene `h1` | Corregir | `contraste-y-accesibilidad` · #374 |
| `AUD-PRF-011` | Quien sigue un partido consulta cada 4 s con la pestaña oculta | Corregir | `ordenar-api-en-directo` · #357 |

### Informativa

Solo informe; ninguno abre trabajo.

| Hallazgo | Título | Nota |
|---|---|---|
| `AUD-WEB-010` | Ciclos solo de tipos dentro de `domain` | Descartar: desaparecen al compilar |
| `AUD-WEB-011` | Promesas en manejadores de eventos: sin fallos sin capturar | Descartar; un manejador de `unhandledrejection` es opcional |
| `AUD-API-002` | El estudio pide el resumen con `no-store`, pero la CDN lo sirve igual | Descartar: comprobado en la web publicada |
| `AUD-API-012` | El resumen del secreto no se compara en tiempo constante | Descartar: es un SHA-256 de un secreto de 128 bits |
| `AUD-API-013` | Si Redis tarda, los límites dejan pasar; si falla, todo da 503 | Aceptar: comportamiento de `@upstash/ratelimit` |
| `AUD-API-014` | Borrar dos veces da 403, y el resumen sigue unos segundos en la CDN | Aceptar |
| `AUD-API-015` | Pequeñas repeticiones y avisos de estilo | Descartar |
| `AUD-SEC-WEB-005` | Seis dependencias de desarrollo con versión nueva | Aceptar: las recogerá Dependabot (#369) |
| `AUD-SEC-WEB-006` | Licencias compatibles; `MPL-2.0` solo en herramientas de compilación | Descartar |
| `AUD-SEC-WEB-007` | El secreto del enlace de edición queda en el historial de quien lo abre | Aceptar |
| `AUD-REN-013` | Sin ciclos y con el modelo libre de proveedores | Buena práctica cumplida |
| `AUD-REN-014` | La cola y su hilo están bien sincronizados | Buena práctica cumplida |
| `AUD-REN-015` | Errores para la persona usuaria y para el programa, bien separados | Buena práctica cumplida |
| `AUD-REN-016` | El registro local guarda rutas y nombres, pero no el código del servidor | Aceptar: no sale del equipo |
| `AUD-REN-017` | Herramientas: ruido revisado | — |
| `AUD-SEC-REN-008` | El paquete se lee bien protegido contra ZIP preparados | Buena práctica cumplida |
| `AUD-SEC-REN-009` | `safe_svg.py` rechaza todo lo que no dibuja la interfaz | Buena práctica cumplida |
| `AUD-SEC-REN-010` | FFmpeg sin intérprete de órdenes y sin texto de la persona usuaria en los filtros | Buena práctica cumplida |
| `AUD-SEC-REN-011` | El servidor local solo atiende a la ventana | Buena práctica cumplida |
| `AUD-CON-010` | `compare_svg.py` da 144 de 144 iguales, pero solo cubre el marcador | Aceptar |
| `AUD-CON-011` | La colocación está repetida a propósito, con casos comunes | Buena práctica cumplida |
| `AUD-CON-012` | Lo que dibuja el estudio se comprueba con la lista de `safe_svg.py` | Buena práctica cumplida |
| `AUD-CON-013` | Un mensaje citado en `problemas-frecuentes.md` no es literal | Aceptar |
| `AUD-CON-014` | Capturas completas; el pie de algunas muestra versiones anteriores | Aceptar |
| `AUD-QA-009` | Reglas, importación y `renderer`: cobertura muy alta y pruebas de extremo a extremo reales | Buena práctica cumplida |
| `AUD-QA-010` | Las pruebas no dependen de la zona horaria, del orden ni de instantáneas grandes | Buena práctica cumplida |
| `AUD-PRF-012` | El reproductor repinta cada fotograma aunque no se reproduzca nada | Descartar: sin efecto medible |
| `AUD-PRF-013` | Tiempo, memoria y disco de una generación: lineales y acotados | Buena práctica cumplida |

## Pendiente de la persona usuaria

- Mirar en Vercel si las credenciales de Upstash están en *Preview* (`AUD-SEC-WEB-002`).
- Decidir sobre la licencia de las bibliotecas de FFmpeg (`AUD-SEC-REN-006`).
- Al implementar #368: activar la protección de `main` y la regla de etiquetas `v*` en GitHub.
