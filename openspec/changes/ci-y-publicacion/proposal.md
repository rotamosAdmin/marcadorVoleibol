# Proposal

## Why

La CI solo se ejecuta en las solicitudes de cambios (`AUD-QA-002`, Media, `docs/auditoria/08-pruebas-y-ci.md`): nada impide que `main` o una etiqueta `v*` lleguen sin pasar las pruebas, y `release.yml` empaqueta y crea el borrador sin ejecutar `ruff`, `pytest` ni `vitest`. `main` no está protegida y cualquiera con escritura puede crear una etiqueta. Hoy lo evita solo la disciplina.

Bajos del mismo tema: ningún trabajo tiene `timeout-minutes` (`AUD-QA-007`); acciones fijadas por versión mayor, sin Dependabot y sin auditoría de dependencias en la CI (`AUD-QA-006`); dependencias de Python instaladas sin comprobar hashes (`AUD-SEC-REN-004`); la suma `sha256` no protege de una sustitución y no se dice (`AUD-QA-008`); y la autoprueba del `.exe` busca los botones por su texto, con un registro que no se guarda al fallar (`AUD-QA-005`).

## What Changes

- **CI también en `main`**, y `release.yml` comprueba que la etiqueta está en `main` y que la CI de ese commit acabó bien antes de empaquetar.
- **Tiempo máximo** en cada trabajo.
- **Protección de `main` y de las etiquetas `v*`** en GitHub (lo configura la persona propietaria), con una comprobación final que siempre se ejecute para que `paths-ignore` no deje comprobaciones pendientes.
- **Dependencias vigiladas**: Dependabot para acciones, npm y pip; acciones fijadas por SHA; `npm audit` y `pip-audit` que avisan sin bloquear; requisitos de Python con hashes e instalación con `--require-hashes`.
- **Autoprueba del `.exe` por `data-testid`**, y su registro como artefacto cuando falla.
- **`docs/desarrollo.md`** dice que la suma detecta una descarga dañada, no una sustitución.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `windows-desktop-app`: requisito nuevo «Versión publicada con pruebas».

## Impact

- `.github/workflows/ci.yml`, `release.yml`, `openspec.yml`; `.github/dependabot.yml` nuevo.
- `renderer/requirements*.txt` con hashes, `renderer/build.ps1`.
- `renderer/src/volleyscore_renderer/self_test.py`, `renderer/smoke-test.ps1` y los `data-testid` de cuatro controles del estudio.
- Configuración de GitHub (protección de rama y regla de etiquetas): tarea de la persona propietaria.
- `docs/desarrollo.md`. Sin cambios visibles en los programas.
- Hallazgos: `AUD-QA-002`, `AUD-QA-005`, `AUD-QA-006`, `AUD-QA-007`, `AUD-QA-008`, `AUD-SEC-REN-004`.
