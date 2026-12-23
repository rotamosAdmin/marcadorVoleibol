import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig, type Plugin } from 'vite';

/** `/api/` en `npm run dev`, con una base de datos en memoria (en Vercel son las funciones de `api/`). */
const devApi: Plugin = {
  name: 'volleyscore-dev-api',
  // Solo con `npm run dev`: las pruebas llaman a las funciones directamente.
  apply: (_, { command }) => command === 'serve' && !process.env.VITEST,
  async configureServer(server) {
    // Se carga con Vite, como el resto del código de `src/`.
    const module = (await server.ssrLoadModule('/src/server/dev-api.ts')) as typeof import('./src/server/dev-api');
    server.middlewares.use(module.devLiveApi());
    // Como la redirección de `vercel.json`: `/v/<código>` lleva a seguir el partido.
    server.middlewares.use((request, response, next) => {
      const code = /^\/v\/([^/?#]+)\/?(?:\?.*)?$/.exec(request.url ?? '')?.[1];
      if (!code) return next();
      response.writeHead(307, { Location: `/#/ver/${code}` }).end();
    });
  },
};

/**
 * `base: './'` deja relativas las rutas de `404.html`, y a `/a/b/c` no llegarían: se vuelven absolutas (D1 de
 * `pagina-no-encontrada`).
 */
const absoluteNotFoundPaths: Plugin = {
  name: 'volleyscore-404-absolute-paths',
  apply: 'build',
  enforce: 'post',
  generateBundle: {
    // Después de que Vite emita el HTML.
    order: 'post',
    handler(_, bundle) {
      const page = bundle['404.html'];
      if (page?.type !== 'asset' || typeof page.source !== 'string') return;
      page.source = page.source.replace(/(href|src)="\.\//g, '$1="/');
    },
  },
};

/** La versión es la de `__version__` en Python: la misma que el `.exe` y la etiqueta. */
function appVersion(): string {
  const code = readFileSync(
    new URL('../renderer/src/volleyscore_renderer/__init__.py', import.meta.url),
    'utf-8',
  );
  const version = /__version__ = "([^"]+)"/.exec(code)?.[1];
  if (!version) throw new Error('No se encuentra __version__ en renderer/src/volleyscore_renderer/__init__.py');
  return version;
}

export default defineConfig({
  define: { __APP_VERSION__: JSON.stringify(appVersion()) },
  // La aplicación de Windows la sirve bajo una ruta que cambia en cada arranque.
  base: './',
  plugins: [devApi, absoluteNotFoundPaths],
  build: {
    rollupOptions: {
      // `404.html` es la página que Vercel sirve para una dirección que no existe.
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        404: fileURLToPath(new URL('./404.html', import.meta.url)),
      },
    },
  },
  server: {
    // Las fuentes están en `fonts/`, fuera de `web/`; hay que permitir servirlas.
    // Al fijar `allow` se pierde el valor por defecto, así que se incluye `.` (web/).
    fs: { allow: ['.', '../fonts'] },
  },
});
