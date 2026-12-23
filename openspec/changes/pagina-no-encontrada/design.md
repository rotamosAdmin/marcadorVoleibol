# Design

## Context

La web es una aplicación de una sola página compilada con Vite (`web/`, `base: './'` para que el `.exe` la sirva desde cualquier ruta) y publicada en Vercel con `outputDirectory: web/dist`. Las pantallas van por `#/…`, así que la única dirección real es `/`; todo lo demás (salvo `/api/…` y la redirección `/v/<código>` de `vercel.json`) acaba en la página 404 genérica de Vercel. Vercel sirve `404.html` de la carpeta publicada, si existe, con estado 404. El cambio `cabeceras-y-carga-de-la-web` prevé una política `script-src 'self'; style-src 'self'`.

## Goals / Non-Goals

**Goals:**
- Página 404 con la marca, el tema y los textos de la web, que vuelva sola a la portada.
- Que funcione a cualquier profundidad de ruta, sin JavaScript y con la política de contenido prevista.

**Non-Goals:**
- Rutas `#/…` desconocidas dentro de la aplicación.
- Cambiar las respuestas de `/api/` o el `.exe`.
- Una cuenta atrás animada.

## Decisions

### D1. Un `404.html` estático con rutas absolutas

`web/404.html`, compilado como segunda entrada de Vite (`build.rollupOptions.input`) para que llegue a `web/dist/404.html`. Como `base: './'` da rutas relativas, que fallarían en `/a/b/c`, la página no usa recursos de Vite: enlaza `/404.css`, `/apple-touch-icon.png` y `/favicon.png` en `web/public/`, con rutas absolutas. *Alternativa descartada*: rutas absolutas solo para esa entrada con `experimental.renderBuiltUrl`; más compleja y experimental. *Alternativa descartada*: un `rewrite` de Vercel a `index.html` con una pantalla «no encontrada» en la aplicación; daría estado 200 y cargaría toda la aplicación.

### D2. Estilos en `public/404.css`, con los valores de `tokens.css`

La hoja copia solo lo que usa la página (fondo, superficie, texto, acento, círculo del logotipo, tipografía) en claro y en `prefers-color-scheme: dark`, con los mismos valores que `web/src/styles/tokens.css`. Una prueba compara esas variables con las de `tokens.css`, para que no se desvíen. Sin estilos en línea (`style-src 'self'`).

### D3. Redirección con `<meta http-equiv="refresh">`

`<meta http-equiv="refresh" content="5; url=/">`: funciona sin JavaScript y no la bloquea la política de contenido. El destino es `/`, la portada del mismo sitio: en producción, `https://marcador.rotamos.es/`; en una versión de prueba o en local, la suya. El texto dice «Te llevamos a la portada en unos segundos», sin cuenta atrás (necesitaría un script). El botón «Ir a la portada» es un enlace a `/`.

### D4. Contenido y estado

`<html lang="es">`, título «Página no encontrada · Marcador», `<meta name="robots" content="noindex">`. Cabecera con el logotipo de Rotamos sobre su círculo claro y «Marcador», como la de la web; debajo, «Página no encontrada», «Esta dirección no existe en Marcador. Te llevamos a la portada en unos segundos.» y el botón relleno con el acento. El estado 404 lo pone Vercel.

### D5. `npm run dev`

Vite sirve `index.html` para cualquier ruta en desarrollo, así que la página se prueba abriendo `/404.html` o con `npm run preview` y `vercel curl` en una versión de prueba. Una prueba de la compilación comprueba que `dist/404.html` existe, que solo enlaza rutas absolutas y que lleva la redirección.

## Risks / Trade-offs

- [Los valores de `404.css` se desvían de `tokens.css`] → la prueba de D2.
- [Una ruta de `/api/` sin función cae en `404.html`] → solo las que no existen; las de `live-router.ts` siguen dando su JSON. Se comprueba con `vercel curl`.
- [5 segundos es poco para leer] → el texto es breve y el botón lleva antes.
