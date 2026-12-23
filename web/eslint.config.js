import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Carpetas de `src/` de las que `domain/` no puede depender (D10).
const uiFolders = ['app', 'components', 'services', 'storage', 'export', 'import', 'styles', 'server'];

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
    // `domain/` es lógica pura: sin interfaz, sin almacenamiento y sin navegador.
    files: ['src/domain/**/*.ts'],
    // Solo los globales del lenguaje (D5): ni `localStorage`, ni `fetch`, ni nada del navegador.
    // Se admiten a mano los que existen igual en Node.
    languageOptions: { globals: { ...globals.es2024, ...sharedWithNode } },
    rules: {
      // typescript-eslint lo apaga en TypeScript; aquí es lo que impide usar los globales del navegador.
      'no-undef': 'error',
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [...uiFolders, 'main'].flatMap((folder) => [
                `**/${folder}`,
                `**/${folder}/**`,
              ]),
              message: 'domain/ no puede importar de otras carpetas de src/.',
            },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        { name: 'document', message: 'domain/ no puede usar el DOM.' },
        { name: 'window', message: 'domain/ no puede usar el navegador.' },
      ],
    },
  },
  {
    // Las pruebas de `domain/` pueden medir el tiempo.
    files: ['src/domain/**/*.test.ts'],
    languageOptions: { globals: { performance: 'readonly' } },
  },
);
