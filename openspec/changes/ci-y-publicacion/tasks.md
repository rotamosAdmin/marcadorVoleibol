# Tasks

Tres grupos, tres incidencias y tres PR independientes.

## 1. CI en `main` y publicación comprobada

Incidencia: #368. Hallazgos: `AUD-QA-002`, `AUD-QA-007`, `AUD-QA-008`.

- [x] 1.1 `push` a `main` en `ci.yml` y `openspec.yml`, y trabajo final `ok` (D1)
- [ ] 1.2 Comprobación de la etiqueta y de la CI de su commit al empezar `release.yml` (D2); probarlo con una etiqueta de prueba en una rama y borrarla después
- [x] 1.3 `timeout-minutes` en todos los trabajos (D3)
- [ ] 1.4 Pedir a la persona propietaria la protección de `main` y la regla de etiquetas (D6) y comprobarlo con `gh api`
- [x] 1.5 `docs/desarrollo.md`: qué garantiza la suma `sha256` y cómo se publica una versión

## 2. Dependencias vigiladas y con hashes

Incidencia: #369. Hallazgos: `AUD-QA-006`, `AUD-SEC-REN-004`.

- [ ] 2.1 `.github/dependabot.yml` (D4)
- [ ] 2.2 Acciones fijadas por SHA en los tres workflows
- [ ] 2.3 Trabajo `audit` que avisa sin bloquear
- [ ] 2.4 `requirements*.in` y `requirements*.txt` con hashes; `--require-hashes` en `build.ps1` y en la CI
- [ ] 2.5 `docs/desarrollo.md`: cómo subir una dependencia de Python
- [ ] 2.6 La CI pasa entera y `build.ps1` compila en local

## 3. Autoprueba del `.exe` por `data-testid`

Incidencia: #370. Hallazgos: `AUD-QA-005`.

- [ ] 3.1 `data-testid` en los cuatro controles y `self_test.py` los usa (D5)
- [ ] 3.2 Registro de la autoprueba como artefacto si falla, en `ci.yml` y `release.yml`
- [ ] 3.3 `npm test` en `web/`, `pytest` en `renderer/` y `smoke-test.ps1` en local
