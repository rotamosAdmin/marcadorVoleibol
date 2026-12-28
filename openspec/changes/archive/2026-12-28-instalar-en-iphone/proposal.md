# Proposal

## Why

En iPhone y iPad el navegador no ofrece instalar la web, así que «Instalar» no aparece y nada dice que se puede instalar. Quien usa un Apple no descubre **Compartir** → **Añadir a pantalla de inicio**.

## What Changes

- En iPhone y iPad, sin la web instalada, el pie de la portada muestra el mismo «Instalar».
- Al pulsarlo se abre un diálogo breve con los dos pasos: **Compartir** (con su icono) y **Añadir a pantalla de inicio**, más una línea que avisa de que los partidos anotados en Safari no pasan a la aplicación instalada.
- En Android, en el ordenador y en el `.exe` no cambia nada.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `app-home`: «Instalar como aplicación» y «Aspecto de «Instalar»» pasan a mostrar el botón también en iPhone y iPad.

## Impact

`web/src/services/install-prompt.ts`, `web/src/components/install-button.ts` y sus pruebas; `docs/documento-funcional.md`, `docs/guia-de-uso.md`, `docs/problemas-frecuentes.md` y capturas. Sin dependencias nuevas.
