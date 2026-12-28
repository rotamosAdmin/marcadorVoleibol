import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Orden de las carpetas de `src/` (D4 de `capas-del-estudio`): cada una importa solo de las que
// tiene en su lista. `domain/` no depende de nada (D10); `util/` sirve a todas salvo a `domain/`.
const layers = {
  domain: [],
  util: [],
  format: ['domain', 'util'],
  storage: ['domain', 'util', 'format'],
  services: ['domain', 'util', 'format', 'storage'],
  server: ['domain', 'util', 'format'],
  routes: ['domain'],
  components: ['domain', 'util', 'format', 'storage', 'services', 'routes'],
  app: ['domain', 'util', 'format', 'storage', 'services', 'routes', 'components'],
};

/** Prohíbe importar de las demás carpetas de `src/` y de `main.ts`. */
function onlyFrom(folder, allowed) {
  const forbidden = [...Object.keys(layers), 'styles', 'main'].filter(
    (other) => other !== folder && !allowed.includes(other),
  );
  const from = allowed.length > 0 ? `solo puede importar de ${allowed.join(', ')}` : 'no puede importar de otras carpetas';
  return [
    'error',
    {
      patterns: [
        {
          group: forbidden.flatMap((other) => [`**/${other}`, `**/${other}/**`]),
          message: `${folder}/ ${from} de src/ (D4 de capas-del-estudio).`,
        },
      ],
    },
  ];
}

// Globales que `domain/` puede usar: los mismos en el navegador y en Node.
const sharedWithNode = Object.fromEntries(
  ['crypto', 'btoa', 'atob', 'TextEncoder', 'TextDecoder', 'URL'].map((name) => [name, 'readonly']),
);

export default defineConfig(
  globalIgnores(['dist', 'node_modules']),
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['src/**/*.ts'],
    ignores: ['src/domain/**'],
    languageOptions: { globals: globals.browser },
  },
  {
    // Funciones de Vercel: se ejecutan en Node.
    files: ['*.js', '*.ts', 'src/server/**/*.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    // El `service worker` (`web-sin-conexion`): un script clásico, sin módulos.
    files: ['sw/**/*.js'],
    languageOptions: { sourceType: 'script', globals: globals.serviceworker },
  },
  {
    // `domain/` es lógica pura: sin interfaz, sin almacenamiento y sin navegador.
    files: ['src/domain/**/*.ts'],
    // Solo los globales del lenguaje (D5): ni `localStorage`, ni `fetch`, ni nada del navegador.
    // Se admiten a mano los que existen igual en Node.
    languageOptions: { globals: { ...globals.es2024, ...sharedWithNode } },
    rules: {
      // typescript-eslint lo apaga en TypeScript; aquí es lo que impide usar los globales del navegador.
      'no-undef': 'error',
      'no-restricted-imports': onlyFrom('domain', layers.domain),
      'no-restricted-globals': [
        'error',
        { name: 'document', message: 'domain/ no puede usar el DOM.' },
        { name: 'window', message: 'domain/ no puede usar el navegador.' },
      ],
    },
  },
  ...Object.entries(layers)
    .filter(([folder]) => folder !== 'domain')
    .map(([folder, allowed]) => ({
      files: [`src/${folder}/**/*.ts`],
      rules: { 'no-restricted-imports': onlyFrom(folder, allowed) },
    })),
  {
    // Las pruebas de los clientes de la nube se hacen contra la API de verdad, con el almacén en memoria.
    files: ['src/services/**/*.test.ts'],
    rules: { 'no-restricted-imports': onlyFrom('services', [...layers.services, 'server']) },
  },
  {
    // Igual el enlace de un partido preparado por un club, que depende de lo que responda la API.
    files: ['src/app/live-prepared-start.test.ts'],
    rules: { 'no-restricted-imports': onlyFrom('app', [...layers.app, 'server']) },
  },
  {
    // Las pruebas de `domain/` pueden medir el tiempo.
    files: ['src/domain/**/*.test.ts'],
    languageOptions: { globals: { performance: 'readonly' } },
  },
);
