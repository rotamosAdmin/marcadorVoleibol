/// <reference types="vitest/config" />
import { createHash } from 'node:crypto';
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

/**
 * Publica `sw/service-worker.js` como `sw.js`, con la lista de `assets/` (y los iconos) de esta compilación y una versión
 * que cambia con ella: así el navegador ve un `sw.js` distinto en cada publicación (D2 de `web-sin-conexion`).
 */
const PRECACHED_PUBLIC = ['apple-touch-icon.png', 'favicon.png'];

const serviceWorker: Plugin = {
  name: 'volleyscore-service-worker',
  apply: 'build',
  enforce: 'post',
  generateBundle: {
    order: 'post',
    handler(_, bundle) {
      // Los iconos de `public/` también: la cabecera muestra uno.
      const files = [...Object.keys(bundle).filter((name) => name.startsWith('assets/')), ...PRECACHED_PUBLIC].sort();
      const page = bundle['index.html'];
      const hash = createHash('sha256');
      hash.update(page?.type === 'asset' ? page.source : '');
      for (const name of files) hash.update(`\n${name}`);
      const build = { version: hash.digest('hex').slice(0, 12), files };
      const code = readFileSync(new URL('./sw/service-worker.js', import.meta.url), 'utf-8');
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: `self.__VOLLEYSCORE_BUILD__ = ${JSON.stringify(build)};\n${code}`,
      });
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
  plugins: [devApi, absoluteNotFoundPaths, serviceWorker],
  build: {
    rollupOptions: {
      // `404.html` es la página que Vercel sirve para una dirección que no existe.
      input: {
        main: fileURLToPath(new URL('./index.html', import.meta.url)),
        404: fileURLToPath(new URL('./404.html', import.meta.url)),
      },
    },
  },
  test: {
    // Algunas pruebas montan pantallas o trabajan con imágenes: en un equipo cargado tardan más que el valor por defecto (D2).
    testTimeout: 15_000,
    coverage: {
      provider: 'v8',
      // Todos los ficheros del estudio, también los que ninguna prueba carga (D1).
      include: ['src/**/*.ts'],
      exclude: ['src/**/*.test.ts', 'src/**/*.testing.ts', 'src/**/*.contract.ts', 'src/**/*.d.ts'],
      reporter: ['text-summary', 'json-summary'],
      thresholds: { 'src/domain/**': { lines: 95 } },
    },
  },
  server: {
    // Las fuentes están en `fonts/`, fuera de `web/`; hay que permitir servirlas.
    // Al fijar `allow` se pierde el valor por defecto, así que se incluye `.` (web/).
    fs: { allow: ['.', '../fonts'] },
  },
});
