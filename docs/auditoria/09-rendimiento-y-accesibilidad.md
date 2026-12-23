# Rendimiento, robustez y accesibilidad (`AUD-PRF`)

- **Fecha:** 2026-12-23
- **Commit de `main` auditado:** `47247cd`.
- **Alcance:** lo que se ve y se mide en ejecución, no el estilo del código (eso lo cubren las áreas 2, 3 y 5):
  - Estudio en el navegador (portada, `#/anotar`, partido en directo, `#/patrocinadores`, `#/disputado`, `#/ver/<código>` de un código inexistente), construido con `npm run build` y servido con `vite preview`, en móvil (390×844, táctil) y en escritorio (1280×800).
  - Lecturas de código: `web/src/services/live-sync.ts`, `live-follower.ts`, `live-cloud-client.ts`, `live-match-keeper.ts`, `live-match-pruner.ts`, `web/src/storage/*-repository.ts`, `web/src/app/live-view.ts`, `web/src/components/player-panel.ts`, `web/src/styles/`, `web/index.html`, `vercel.json`.
  - `renderer`: una generación de vídeo de referencia, con el código del propio `renderer` y FFmpeg 8.1.2 de `renderer/vendor`.
  - **Fuera, por qué:**
    - Las pantallas del estudio con un proyecto (Partido, Equipos, Marcador, Cronología, Diseño, Vídeo) solo existen en el `.exe`: en el navegador no hay forma de abrirlas, y la ventana de WebView2 no se automatiza (ver `00-linea-base.md`). Se revisaron solo por lectura (re-pintados del reproductor) y quedan **sin medir en ejecución ni sin pasar por `axe-core`**.
    - La pantalla de seguir un partido que existe (`#/ver/<código>` con datos) no se pasó por `axe-core`: `vite preview` no sirve `api/` y no se montó el servidor de desarrollo con la base en memoria. Sí se leyó su código.
    - Dispositivos reales (móvil con lector de pantalla, TalkBack/VoiceOver) no se probaron: la revisión «en móvil» es una ventana de Chrome con el tamaño y el modo táctil de un móvil. **Por confirmar** en un teléfono.
- **Herramientas y órdenes** (todas fuera del repositorio, en la carpeta temporal de la sesión; tras cada una, `git status` solo mostraba `docs/auditoria/`):
  - `axe-core` 4.14.1 inyectado en Chrome 159.0.8154.107 del equipo con `puppeteer-core` 24.43.1 (`npm i puppeteer-core@24 axe-core@4`): `axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa','best-practice'] } })`.
  - Memoria y latencia: `Performance.getMetrics` y `HeapProfiler.collectGarbage` de Chrome (CDP), tras 700 toques en un mismo set; latencia = tiempo de un `click()` hasta dos fotogramas pintados.
  - Tamaño de un registro: `tsx` 4 con `createLiveMatch`, `scorePoint`, `toCloudMatch` del estudio.
  - `renderer`: Python 3.12.4 en un entorno virtual temporal con `requirements-dev.txt` y `psutil`; vídeo de origen con `ffmpeg -f lavfi -i testsrc2=size=1920x1080:rate=30000/1001` más ruido rosa de audio (H.264 `ultrafast`, `crf 23`) y el paquete `fixtures/match.zip`; `render(RenderJob(...))` sondeando cada 250 ms la memoria del proceso y de sus hijos (FFmpeg) y el tamaño de la carpeta temporal.
  - Producción: `curl -sI -H "Accept-Encoding: br"` contra `https://marcador.rotamos.es/` (solo lectura).
- **Equipo de medida:** Windows 11, 8 hilos lógicos. Las cifras de tiempo dependen de la máquina; valen para comparar, no como garantía.

## Resumen

| Severidad | Hallazgos |
|---|---:|
| Crítica | 0 |
| Alta | 0 |
| Media | 3 |
| Baja | 8 |
| Informativa | 2 |

Nada pone en riesgo datos ni deja la web sin servicio. Lo que conviene corregir es: una petición a la nube que no responde puede dejar de enviar el marcador público sin avisar (`AUD-PRF-001`), la web no puede abrirse sin conexión aunque el partido esté guardado en el móvil (`AUD-PRF-002`) y hay siete combinaciones de color por debajo del 4,5:1 de WCAG AA (`AUD-PRF-003`). El resto son mejoras pequeñas. La memoria de «Anotar», IndexedDB, la reanudación tras un corte de red y el `renderer` están bien: ver «Revisado sin hallazgos».

## Hallazgos

### AUD-PRF-001 · Una petición a la nube que nunca responde detiene el envío del marcador, sin aviso

- **Severidad:** Media
- **Categoría:** rendimiento
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado (prueba en el navegador; falta repetirlo con una red real que se cuelga)
- **Evidencia:**
  - `web/src/services/live-cloud-client.ts:158`: `fetch(…)` sin `AbortSignal` ni tiempo límite; `:132` igual para las lecturas.
  - `web/src/services/live-sync.ts:91`: `this.#running ??= this.#drain()…`; mientras esa promesa no termine, `flush()` y `check()` devuelven la misma y no lanzan otra petición (`live-sync.ts:147-148` espera la respuesta).
  - `web/src/services/live-follower.ts:98,105`: `#polling` queda a `true` mientras `readSummary` no responde, y `refresh()` sale al principio.
  - Prueba: con la petición `POST /api/matches` interceptada y sin respuesta, se anotaron 5 puntos, se esperaron 70 s (el `check` de 30 s se disparó dos veces) y se anotaron 5 más: **una sola petición en total (`seen = 1`)**, con 10 cambios sin enviar. El indicador de estado (`web/src/app/live-share.ts:11`) solo muestra «Sin conexión» con el estado `offline`; con `sending` el texto queda vacío.
- **Impacto:** quien anota con una red que se queda «colgada» (la wifi de un pabellón con portal cautivo, o cobertura muy débil: la petición ni falla ni responde) no ve ningún aviso, y quien sigue el partido con el código deja de ver cambios, hasta que el navegador corta la conexión (puede tardar minutos). Los datos no se pierden: están en IndexedDB y se envían después. El mismo problema afecta a quien sigue: su pantalla queda congelada sin el aviso de «sin conexión».
- **Recomendación:** un tiempo límite por petición (`AbortSignal.timeout(10_000)` en `#request` y `#read`), tratando el aborto como `failed`/`offline` para que entre el reintento escalonado que ya existe. Con una prueba en `live-cloud-client.test.ts` o `live-sync.test.ts` con un `fetch` que no resuelve.
- **Relacionado:** `AUD-WEB-008` (cuatro fórmulas de «vuelve a intentarlo»: conviene corregirlo en el mismo cambio).

### AUD-PRF-002 · No hay forma de abrir la web sin conexión, aunque el partido esté guardado en el móvil

- **Severidad:** Media
- **Categoría:** rendimiento
- **Esfuerzo:** M
- **Decisión propuesta:** corregir o aceptar el riesgo (decide la persona usuaria: es una función nueva, no un fallo)
- **Estado:** confirmado que no hay `service worker` ni manifiesto; **por confirmar** en un móvil cómo reacciona exactamente el navegador al recargar sin red (la prueba con `vite preview` no vale: sirve con otras cabeceras de caché)
- **Evidencia:**
  - Ningún fichero de `web/src` ni `web/index.html` usa `serviceWorker` ni `manifest` (`Grep` sin resultados); `web/index.html:1-14` no declara `manifest`, `theme-color` ni nada de instalación.
  - Producción: `curl -sI https://marcador.rotamos.es/` → `Cache-Control: public, max-age=0, must-revalidate` (ver `AUD-PRF-004`): el navegador debe preguntar al servidor antes de reutilizar la página.
  - Prueba (con las peticiones a la nube interceptadas): con la red cortada tras abrir el partido, **anotar sigue funcionando** (`Sin conexión` en el indicador, 0 peticiones, 4 puntos guardados) y al volver la red se envía todo (`PUT rev 5`).
- **Impacto:** si la página ya está abierta, un corte de red no molesta (bien resuelto). Pero si el navegador se cierra o se recarga con el pabellón sin cobertura (el móvil se bloquea y el sistema descarta la pestaña, algo habitual en móviles con poca memoria), el partido en curso sigue en IndexedDB pero **no se puede abrir la aplicación para continuarlo** hasta que vuelva la red. Es el escenario más probable en un pabellón.
- **Recomendación:** un `service worker` pequeño que guarde en caché la página y sus ficheros con nombre con huella (`/assets/*`) y sirva la portada y `#/anotar/…` sin red, con aviso de actualización cuando haya una versión nueva; o decidir y documentar que se necesita red para abrir. Antes, comprobarlo en un móvil real (por confirmar).
- **Relacionado:** `AUD-PRF-004` (la caché de los ficheros con huella es parte de lo mismo).

### AUD-PRF-003 · Siete combinaciones de color no llegan al contraste 4,5:1 de WCAG AA

- **Severidad:** Media
- **Categoría:** accesibilidad
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado (`axe-core`, regla `color-contrast`, «serious»; mismas cifras en móvil y en escritorio)
- **Evidencia:** (cifras de `axe-core`; color de texto sobre fondo)
  - `.muted` en la portada y en `#/disputado`, `.empty` en `#/patrocinadores` y `.live-status`: gris `#85858b` sobre `#f2f2f7` = **3,28:1** (`--text-secondary` es `rgba(60, 60, 67, 0.6)`, `web/src/styles/tokens.css:14,84`).
  - `.live-result-label` (rótulo del resultado de un set, 11 px): `#8a8a8e` sobre `#fff` = **3,43:1** (`web/src/styles/live.css:154-158`).
  - Botones «Volver» y «Compartir» del partido, `button[aria-controls]` de «Seguir un partido» y los números de tiempos muertos (`.live-timeout`): azul `--accent` `#2c6bc9` sobre fondos tintados `#e5e5ea`, `#dfe9f7` y `#d6e0f2` = **3,89 a 4,22:1** (`tokens.css:19,88`).
  - `.button--destructive` (rojo `#b32922` sobre `#f5cbcc`) = **4,38:1**.
  - Tema oscuro: «Volver» y «Compartir», `#4a8be0` sobre `#2c2c2e` = **4,02:1** (`tokens.css:62,109`).
  - Indicador «Saque» (`.live-serve-pill`, texto de 13 px con `opacity: 0.55` cuando el equipo no saca, `web/src/styles/live.css:337-348`): `#99afed` sobre `#1d4ed8` = **3,09:1**; el color del equipo lo elige la persona usuaria, así que el resultado cambia con cada color.
- **Impacto:** a quien tiene baja visión o usa el móvil al sol (el caso de un pabellón con luz de ventanal) le cuesta leer el estado de envío, los rótulos de resultados y los botones secundarios. No impide anotar: los botones grandes de punto sí tienen contraste suficiente (no se detectaron fallos en ellos).
- **Recomendación:** oscurecer `--text-secondary` (por ejemplo `rgba(60, 60, 67, 0.75)`, ≥ 4,5:1 sobre `#f2f2f7`) y un `--accent-text` algo más oscuro para texto pequeño sobre fondo tintado; quitar la opacidad 0,55 del indicador «Saque» o calcularla con `readable-color.ts`, que ya existe. Después volver a pasar `axe-core` (el informe de esta área da el comando).
- **Relacionado:** ninguno.

### AUD-PRF-004 · Los ficheros con huella en el nombre no se guardan en caché

- **Severidad:** Baja
- **Categoría:** rendimiento
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado
- **Evidencia:**
  - `vercel.json:1-17`: sin sección `headers`.
  - `curl -sI https://marcador.rotamos.es/assets/index-40VDGRK4.js` y `…/assets/Inter-Regular-BOoJxjxf.ttf` → `Cache-Control: public, max-age=0, must-revalidate`, con `Content-Encoding: br`.
- **Impacto:** cada visita pregunta al servidor por 7 ficheros que, por llevar la huella en el nombre, nunca cambian (en el mejor caso, 7 respuestas `304`; en una red mala, 7 viajes de ida y vuelta antes de pintar). No cuesta dinero (Vercel no cobra por `304`) pero sí tiempo de carga en el pabellón.
- **Recomendación:** en `vercel.json`, `"headers": [{ "source": "/assets/(.*)", "headers": [{ "key": "Cache-Control", "value": "public, max-age=31536000, immutable" }] }]`. `index.html` se queda como está.
- **Relacionado:** `AUD-SEC-WEB-001` (también añade `headers` a `vercel.json`: se corrige en el mismo cambio); `AUD-PRF-002`.

### AUD-PRF-005 · Dos fuentes de 400 KB, dos tercios de la primera carga, para quien no usa un dispositivo Apple

- **Severidad:** Baja
- **Categoría:** rendimiento
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado
- **Evidencia:**
  - `web/src/styles/tokens.css:29`: `--font-ui: -apple-system, BlinkMacSystemFont, 'SF Pro Display', 'Inter', system-ui, sans-serif`. En Windows y Android no hay fuente del sistema con ese nombre y se descarga `Inter`.
  - `web/src/styles/fonts.css:11,18`: dos TTF (`Inter-Regular` 411.640 bytes y `Inter-Bold` 420.428 bytes sin comprimir).
  - Descarga de la portada en Chrome: HTML 0,5 KB + CSS 79,7 KB + JS 349,2 KB + 2 fuentes 832 KB + iconos 49,5 KB. En producción con Brotli: CSS 16,5 KB, JS 121,3 KB, `Inter-Regular` 198,3 KB, `Inter-Bold` 204,1 KB, iconos 49,5 KB: **unos 590 KB, de los que 402 KB (68 %) son las fuentes**.
  - `dist/assets/` incluye además Oswald, Rajdhani y Barlow Condensed (1,2 MB sin comprimir) que solo usa el marcador del vídeo; el navegador no las pide en la portada (comprobado), así que no pesan en la carga, solo en el despliegue.
- **Impacto:** unos 400 KB más en la primera visita a través de datos móviles (Android, que es el móvil más probable de quien anota en un pabellón); los iPhone no los descargan. Con `font-display: swap` no bloquean la pintura.
- **Recomendación:** convertir las dos Inter a `woff2` con subconjunto latino (suelen quedarse en unos 25-30 KB cada una) o dejar solo la fuente del sistema en la web (`system-ui`) y reservar Inter para el `.exe`. `fonts.css` se comparte con el `renderer`: comprobar que el `.exe` sigue sirviendo las suyas.
- **Relacionado:** ninguno.

### AUD-PRF-006 · Cada punto envía el registro entero: lo subido crece con el cuadrado de los eventos

- **Severidad:** Baja
- **Categoría:** rendimiento
- **Esfuerzo:** M
- **Decisión propuesta:** aceptar el riesgo (decisión de diseño L3: «siempre el registro entero»; revisar solo si se usa con datos móviles caros)
- **Estado:** confirmado
- **Evidencia:**
  - `web/src/services/live-cloud-client.ts:79-82`: `send` manda `toCloudMatch(match)` completo; `web/src/app/live-view.ts:303-307` llama a `sync.flush()` en cada cambio.
  - Medido en el navegador (un set sin cerrar, alternando puntos, 1 petición por toque): 100 toques → 0,8 MB subidos (15 KB por registro); 250 → 4,6 MB; 400 → 11,6 MB; 600 → 25,9 MB; 700 → 35,1 MB. Cada evento ocupa unos 145 bytes.
- **Impacto:** un partido de cinco sets de unos 250 eventos sube unos 4-5 MB, y uno de 600 eventos, 26 MB, en subidas de 40-80 KB cada una. En tarifa de datos es poco; en una red débil, cada subida más grande tarda más y, con `AUD-PRF-001`, es la que se cuelga primero. En el servidor, cada `PUT` es un cuerpo entero que `readBody` lee y valida (`AUD-API-011`).
- **Recomendación:** si se quiere reducir, enviar solo los eventos nuevos y la revisión («añadir desde el evento N») con el registro entero como respaldo cuando el servidor lo pida. Es un cambio de contrato con la API (`AUD-CON`) y de las pruebas de `live-sync`: no merece la pena mientras los partidos sean los actuales.
- **Relacionado:** `AUD-API-011`, `AUD-API-001`.

### AUD-PRF-007 · Pasado el límite de 96 KB, el envío se rechaza para siempre con un aviso engañoso

- **Severidad:** Baja
- **Categoría:** errores
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado por lectura y por tamaño medido; **por confirmar** en un partido real de ese tamaño (no se llegó a enviar uno)
- **Evidencia:**
  - `web/src/server/live-api.ts:30`: `MAX_BODY_BYTES = 96 * 1024`; `:257-266` devuelve `undefined` y `:309` responde `400 invalid`.
  - `web/src/services/live-cloud-client.ts:170-173` (`rejection`): `400` → `{ kind: 'rejected', reason: 'invalid' }`; `web/src/services/live-sync.ts:129,169-171`: `rejected` no se reintenta.
  - `web/src/app/live-view.ts:319-324`: el aviso para `rejected` es «Enlace no válido, o partido caducado».
  - Medido: 601 eventos = 87.303 bytes de registro; el límite se alcanza hacia los 660 eventos.
- **Impacto:** no ocurre en partidos normales (un cinco sets largo ronda los 250-330 eventos, 40-50 KB). Un partido anotado con muchas correcciones, o un amistoso largo, que pase de unos 650 eventos deja de enviarse de golpe, sin reintento, con un mensaje que habla de un enlace que sí es válido. Quien sigue ve el marcador congelado.
- **Recomendación:** distinguir en el cliente `400` de «registro demasiado grande» (por ejemplo, un código de error propio de la API) y avisar con el texto adecuado; o medir el registro antes de enviar. Si se baja `MAX_BODY_BYTES` como propone `AUD-API-001`, este umbral baja con él: calcular el tope a partir de los eventos máximos reales, no al revés.
- **Relacionado:** `AUD-API-001`, `AUD-API-011`.

### AUD-PRF-008 · El nombre accesible de «Saca X» no incluye el texto visible «Saque»

- **Severidad:** Baja
- **Categoría:** accesibilidad
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado (`axe-core`, `label-content-name-mismatch`, tanto en móvil como en escritorio y con los dos temas)
- **Evidencia:** `web/src/app/live-view.ts:376`: `serve.ariaLabel = serves ? \`Saca ${teamName}\` : \`Pasar el saque a ${teamName}\``; el botón muestra «Saque» (`live-view.ts:219`).
- **Impacto:** quien maneja el móvil por voz («pulsar Saque») no activa el botón, porque su nombre accesible no contiene esa palabra (WCAG 2.5.3, «Etiqueta en el nombre»). Un lector de pantalla sí lo anuncia correctamente.
- **Recomendación:** que el nombre empiece por el texto visible: «Saque de Rotamos, activo» y «Saque de Rotamos, pasar el saque».
- **Relacionado:** ninguno.

### AUD-PRF-009 · La pantalla de un partido que no existe no tiene encabezado de primer nivel

- **Severidad:** Baja
- **Categoría:** accesibilidad
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado en `#/ver/<código inexistente>` (regla `page-has-heading-one`, «moderate»); **por confirmar** en la pantalla de un partido que existe (no se pasó por `axe-core`, ver alcance)
- **Evidencia:** `axe-core` sobre `#/ver/ABCDEF` en móvil y escritorio: `Page must have a level-one heading`. `web/src/app/follow-view.ts` no crea ningún `h1` en el estado `missing`.
- **Impacto:** quien usa un lector de pantalla llega a una página sin título de página: no sabe dónde está. Pantalla poco frecuente (un código mal escrito o un partido caducado).
- **Recomendación:** un `h1` («Partido no encontrado») en los estados `missing` y `waiting`, y comprobar que el de seguimiento normal lo tiene.
- **Relacionado:** ninguno.

### AUD-PRF-010 · Abrir la lista de partidos hace una consulta a la nube por cada partido guardado, sin tope ni tiempo límite

- **Severidad:** Baja
- **Categoría:** rendimiento
- **Esfuerzo:** S
- **Decisión propuesta:** corregir (junto con `AUD-PRF-001`)
- **Estado:** confirmado por lectura
- **Evidencia:** `web/src/services/live-match-pruner.ts:12-22`: `Promise.all(matches.map(… cloud.readSummary(code)))` sin límite de concurrencia; `web/src/app/live-match-list.ts:51` la llama cada vez que se abre `#/anotar`.
- **Impacto:** con 20 partidos guardados en el móvil (una temporada), cada visita a «Anotar» lanza 20 lecturas en paralelo contra la API, que tiene un tope mensual de comandos (`AUD-API-001`); si una de esas lecturas se cuelga (`AUD-PRF-001`), la lista no sale. Los partidos no se borran nunca del dispositivo mientras la nube los conserve (30 días), así que la lista solo crece.
- **Recomendación:** tiempo límite (el de `AUD-PRF-001`) y, si hace falta, comprobar solo los de los últimos días o de 4 en 4.
- **Relacionado:** `AUD-PRF-001`, `AUD-API-001`.

### AUD-PRF-011 · Quien sigue un partido consulta cada 4 s aunque la pestaña esté oculta

- **Severidad:** Baja
- **Categoría:** rendimiento
- **Esfuerzo:** S
- **Decisión propuesta:** corregir
- **Estado:** confirmado por lectura
- **Evidencia:** `web/src/services/live-follower.ts:127`: el `setTimeout` de la siguiente consulta no mira `document.visibilityState`; solo `wake` (`:73-75`) lo comprueba. `LiveSync` sí lo hace (`live-sync.ts:111`: `visible() && …`).
- **Impacto:** una pestaña olvidada en segundo plano sigue gastando batería, datos y comandos de la API (`AUD-API-001`). Chrome frena los temporizadores de las pestañas ocultas a uno por minuto tras unos minutos, pero no antes ni en todos los navegadores.
- **Recomendación:** en `refresh()`, si la pestaña está oculta, no pedir y esperar a `visibilitychange` (que ya llama a `refresh`).
- **Relacionado:** `AUD-API-001`.

### AUD-PRF-012 · El reproductor repinta cada fotograma aunque no se reproduzca nada

- **Severidad:** Informativa
- **Categoría:** rendimiento
- **Esfuerzo:** S
- **Decisión propuesta:** descartar (sin efecto medible; solo se anota)
- **Estado:** confirmado por lectura; no medido en el `.exe`
- **Evidencia:** `web/src/components/player-panel.ts:345-348`: un `requestAnimationFrame` perpetuo mientras el panel existe llama a `showMoment`; `draw()` (`:91-106`) y los textos comparan antes de tocar el DOM, y el cuerpo solo recalcula con la clave del estado. Lo que sí se hace en cada fotograma es `slider.value = String(timeMs)` (`:164`) y `JSON.stringify([state, size])` (`:96`) cuando hay marcador.
- **Impacto:** unos pocos microsegundos por fotograma en el panel del vídeo; no se midió en WebView2.
- **Recomendación:** parar el bucle cuando el vídeo está en pausa y no se arrastra el control, si alguna vez se nota en equipos modestos.
- **Relacionado:** ninguno.

### AUD-PRF-013 · Tiempo, memoria y disco de una generación del `renderer`: lineales y acotados

- **Severidad:** Informativa
- **Categoría:** rendimiento
- **Esfuerzo:** S
- **Decisión propuesta:** descartar (buena práctica ya cumplida)
- **Estado:** confirmado; medido con un vídeo sintético, que no sustituye a uno real (ver abajo)
- **Evidencia:** tabla (vídeo de origen 1920×1080 a 29,97 fps con audio, paquete `fixtures/match.zip`, 8 hilos):

  | Calidad / límite | Duración del vídeo | Tiempo | Por minuto de vídeo | Memoria máx. (proceso + FFmpeg) | Carpeta temporal máx. | Resultado |
  |---|---:|---:|---:|---:|---:|---:|
  | Equilibrada (por defecto) | 60 s | 29,3 s | 29,3 s (×2,05 tiempo real) | 623 MB | 0,6 MB | 49,7 MB |
  | Equilibrada | 300 s | 144,8 s | 29,0 s (×2,07) | 629 MB | 0,6 MB | 281,4 MB |
  | Alta | 60 s | 38,8 s | 38,8 s (×1,55) | 792 MB | 0,6 MB | 60,3 MB |
  | Equilibrada, límite de 20 MB «Lento» (dos pasadas) | 60 s | 40,4 s (18,2 s de análisis + 21,5 s) | 40,4 s (×1,49) | 626 MB | 21,5 MB | 19,0 MB |

- **Impacto:** el tiempo crece linealmente con la duración (29,3 s y 29,0 s por minuto de vídeo con 60 s y 300 s); la memoria no depende de la duración (623 y 629 MB con 5× más vídeo); la carpeta temporal solo se usa en las dos pasadas y es pequeña (el análisis, 21,5 MB para 60 s). Un set de 30 minutos (el máximo que contempla el proyecto) tardaría unos 15 minutos con la calidad por defecto, en este equipo. Se vieron como máximo 3 procesos a la vez (el de Python y los de FFmpeg) y el fichero parcial se crea en la carpeta de destino y se borra al terminar o cancelar (`render_job.py:196-232`, por lectura).
- **Recomendación:** ninguna. **Salvedad:** el vídeo de referencia es sintético (`testsrc2`, mucho movimiento); una grabación real de un pabellón se comprime distinto y puede tardar algo más o menos. Si se quiere un dato definitivo para la guía, medir con una grabación real de 30 minutos.
- **Relacionado:** `AUD-QA` (tiempo de las pruebas del `renderer`, 11 minutos).

## Revisado sin hallazgos

- **Peso del paquete y carga inicial:** `npm run build` genera `index-*.js` 349,2 kB (121 kB con Brotli en producción) y `index-*.css` 79,7 kB (16,5 kB); un solo paquete de JavaScript, sin trozos duplicados. La mayor parte de la carga son las fuentes (`AUD-PRF-005`). La portada saca 0,98 en rendimiento en Lighthouse (`00-linea-base.md`).
- **Memoria de «Anotar» en una sesión larga:** 700 toques seguidos en un mismo set. Memoria de JavaScript tras recoger basura: 1,44 MB al principio, 1,63 a los 100, 1,83 MB a los 700 (+0,4 MB); nodos del DOM: 189 al principio y 189 a los 700; escuchas de eventos: 34 fijas; sin documentos sueltos. No hay fugas.
- **Re-pintados:** latencia de un toque hasta dos fotogramas pintados, mediana 30,9 ms con 100 toques, 31,1 ms con 400 y 31,1 ms con 700 (p95 31,7-31,9 ms): constante, con el registro creciendo. `tick` (cada 250 ms, `live-view.ts:477`) solo escribe en el DOM si cambia el texto.
- **IndexedDB:**
  - Tamaño: un partido en directo ocupa 727 bytes al empezar, 15,3 KB con 100 eventos y 101,7 KB con 700; el tamaño crece linealmente. Un set con 25 puntos son 4,5 KB.
  - Cuota y errores: las tres bases (`volleyscore`, `volleyscore-live`, `volleyscore-sponsors`) esperan a `transaction.oncomplete` (la falta de espacio aparece al confirmar) y devuelven el error; el partido en directo avisa «No se ha podido guardar en este dispositivo» (`live-view.ts:318-320`) y reintenta con el siguiente cambio (`live-match-keeper.ts:42-52`); `navigator.storage.persist()` se pide al arrancar en el navegador (`main.ts:68`). No se usa `navigator.storage.estimate()` para avisar antes de quedarse sin espacio: no hace falta con estos tamaños (un partido son decenas de KB; los escudos se reducen a 1024 px de lado, `LOGO_MAX_SIDE` en `domain/team-logo.ts:4`; el tamaño de las imágenes de patrocinadores no se midió).
  - Migraciones: la de los proyectos (`project-repository.ts:74-76,98-106`) se hace dentro de la transacción de actualización y, si falla, el navegador la revierte; `migrateStored` reutiliza `migrate`, que no da nada por hecho (`import/migrations.ts`). La de los partidos en directo no necesita migración de base (`upgradeStoredMatch` rellena lo que falta al leer, `live-match-repository.ts:20-26`). Las bases de proyectos y de partidos tienen `onversionchange`, que cierra y olvida la conexión (`project-repository.ts:83`).
- **Sin conexión, con la página abierta:** probado con la red cortada: se sigue anotando, el indicador pasa a «Sin conexión» y no se intenta ninguna petición (0 llamadas); al volver la red (`online`) se envía el registro (`PUT rev 5`) y el aviso desaparece. Reintentos escalonados de 2, 5, 10, 20 y 30 s (`live-sync.ts:35`). Sin la página abierta: `AUD-PRF-002`.
- **Accesibilidad, lo que está bien:**
  - Teclado y foco: recorrido con `Tab` por la pantalla de anotar (13 elementos con foco): todos con indicador visible (contorno o sombra); sin trampas de foco.
  - Objetivos táctiles: todos los botones de la pantalla de anotar miden al menos 44×44 px (el menor, «Pasar a oscuro», 44×44; los de punto, 374×237 en móvil); `axe-core` (`target-size`, WCAG 2.2) sin fallos.
  - Idioma `es`; `viewport` sin `user-scalable=no` ni `maximum-scale` (se puede ampliar); sin desbordamiento horizontal a 320 px ni a 1280 px; temas claro y oscuro revisados (contraste en `AUD-PRF-003`).
  - Nombres accesibles: los botones de punto dicen equipo, puntos y tiempos muertos («Punto para Rotamos. Van 12. 0 de 2 tiempos muertos pedidos»); hay 44 líneas con `role: .status.`, `role: .alert.` o `aria-live` en `web/src/app`; `prefers-reduced-motion` aparece en 6 líneas de `styles/`.
  - `axe-core` sin violaciones en `#/anotar` (formulario de nuevo partido), en móvil y en escritorio.
- **Lo que no se pudo revisar** (ver «Alcance»): pantallas del estudio con proyecto, seguimiento con datos, lector de pantalla en móvil real.
