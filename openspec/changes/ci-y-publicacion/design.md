# Design

## Context

`ci.yml` (`pull_request` con `paths-ignore`), `openspec.yml` y `release.yml` (etiquetas `v*`: `build.ps1`, `smoke-test.ps1` y borrador). Las fusiones son con commit de fusión. No hay protección de rama ni reglas, ni secretos propios. El repositorio es público.

## Goals / Non-Goals

**Goals:**
- Ningún `.exe` publicado sin que sus pruebas hayan pasado en ese commit.
- Ver un `main` roto en cuanto ocurre.
- Saber cuándo una dependencia tiene un fallo conocido.

**Non-Goals:**
- Firmar el ejecutable (`AUD-SEC-REN-005`, aceptado).
- Compilaciones reproducibles (`AUD-QA-008`, aceptado salvo la nota en la documentación).

## Decisions

### D1. CI en `main`

`ci.yml` y `openspec.yml` añaden `push: branches: [main]` (con los mismos `paths`). `ci.yml` termina con un trabajo `ok` que siempre se ejecuta (`if: always()`) y falla si alguno de los demás falló; es la comprobación obligatoria de la protección, así `paths-ignore` no la deja pendiente.

### D2. Publicación comprobada

Primer paso de `release.yml`: `git merge-base --is-ancestor $GITHUB_SHA origin/main` y `gh run list --commit $GITHUB_SHA --workflow ci.yml --status success` con al menos una ejecución; si no, falla sin empaquetar. Con `permissions: actions: read`. *Alternativa descartada*: repetir todas las pruebas en `release.yml`; duplica 8 minutos de `pytest` y la CI ya las pasó en ese commit.

### D3. Tiempos máximos

`timeout-minutes`: 15 en `web`, 25 en `renderer`, 20 en el empaquetado y 10 en OpenSpec.

### D4. Dependencias

- `.github/dependabot.yml` semanal para `github-actions`, `npm` (`/web`) y `pip` (`/renderer`), agrupando las actualizaciones menores.
- Acciones por SHA con la versión en un comentario.
- Trabajo `audit` en `ci.yml` con `npm audit --omit=dev` y `pip-audit -r renderer/requirements.txt`, `continue-on-error: true`.
- `requirements*.txt` generados con `pip-compile --generate-hashes` desde `requirements*.in`; `build.ps1` y la CI instalan con `--require-hashes`.

### D5. Autoprueba

`data-testid` en «Exportar ZIP», «Elegir vídeo…», «Cambiar carpeta…» y «Generar vídeo»; `self_test.py` los busca por ahí. `release.yml` y `ci.yml` suben el registro de la autoprueba con `if: failure()`.

### D6. Configuración de GitHub

La persona propietaria activa en GitHub: protección de `main` con la comprobación `ok` obligatoria y una regla de etiquetas `v*` que solo ella puede crear. La incidencia lo pide y deja anotado cómo comprobarlo (`gh api …/branches/main/protection`, `…/rulesets`).

## Risks / Trade-offs

- [Dependabot llena el tablero de PR] → Semanal y agrupado; los PR de Dependabot no son incidencias.
- [Los hashes complican subir una dependencia] → `pip-compile` los regenera con una orden, documentada en `docs/desarrollo.md`.
