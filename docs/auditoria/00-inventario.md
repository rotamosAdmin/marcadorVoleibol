# Inventario de ficheros por área

Fecha: 2026-12-23 · Commit de `main` auditado: `a6ad884` · Fuente: `git ls-files` (solo ficheros versionados).

Cada fichero de código o configuración tiene **un área principal**; la columna «También» indica otras áreas que lo leerán desde su ángulo (seguridad, rendimiento, contrato…). Así ninguno queda sin revisar y el informe del área principal responde de él.

## Resumen por área

| Área | Ámbito | Ficheros | Líneas |
|---|---|---:|---:|
| 2 | Estudio: arquitectura y calidad | 203 | 32.918 |
| 3 | API y servidor | 14 | 644 |
| 4 | Seguridad del estudio y del despliegue | 3 | 2.930 |
| 5 | `renderer`: arquitectura y calidad | 29 | 4.533 |
| 6 | Seguridad del `renderer` | 11 | 266 |
| 7 | Contrato y coherencia | 50 | 7.443 |
| 8 | Pruebas, CI y publicación | 135 | 24.925 |
| | **Total con área** | **445** | **73.659** |

Las áreas 4 y 9 leen sobre todo como segunda área (columna «También»): la 4 se centra en entradas no fiables, cabeceras y dependencias; la 9 mide el producto en ejecución (peso, re-pintados, accesibilidad) y lee los ficheros marcados con «9». El área 1 (preparación) solo escribe en `docs/auditoria/`.

## Reglas de reparto

- `web/src/server` y `api/` → área 3 (API); `vercel.json` y el `package-lock.json` → área 4 (cabeceras y dependencias).
- Resto de `web/` (`app`, `components`, `domain`, `services`, `storage`, `styles`, `import`, `export`) → área 2. Importación y exportación también las lee el área 4 (entradas no fiables) y la 7 (formato del paquete).
- `renderer/src` → área 5; los módulos que tocan ficheros, procesos, red local o SVG de terceros los lee también el área 6. Empaquetado y dependencias (`build.ps1`, `fetch-ffmpeg.ps1`, `requirements*.txt`, `bundle/`) → área 6.
- Pruebas (`*.test.ts`, `renderer/tests`), flujos de CI, `scripts/`, configuración de agentes y de git → área 8.
- `fixtures/`, `docs/*.md`, `README`, `CLAUDE.md`, `openspec/specs` y `scripts/compare_svg.py` → área 7 (contrato y coherencia).
- Los ficheros de pruebas se cuentan en el área 8 aunque vivan junto al código que prueban; su calidad se evalúa allí y el área 2 solo las usa de evidencia.

## Fuera del inventario

Binarios, fuentes y archivo histórico que el requisito deja sin área (no son código ni configuración):

| Qué | Ficheros | Líneas de texto |
|---|---:|---:|
| Cambios OpenSpec archivados (histórico; lo cubre el área 7 solo por muestreo) | 292 | 11.846 |
| Capturas de pantalla de la documentación (binarios) | 119 | — |
| Fuentes de terceros (binarios; licencia OFL) | 8 | — |
| Licencias y notas de las fuentes | 5 | 387 |

La propia carpeta `docs/auditoria/` es el resultado de la auditoría y no se audita. `renderer/vendor/`, `renderer/build/`, `renderer/dist/`, `api/_lib/`, `web/dist/` y `node_modules/` no están versionados (ver `.gitignore`) y quedan fuera.

## Área 2 — Estudio: arquitectura y calidad

| Fichero | Tipo | Líneas | También |
|---|---|---:|---|
| `web/eslint.config.js` | JavaScript | 47 | 8 |
| `web/index.html` | HTML | 14 | 4, 9 |
| `web/public/apple-touch-icon.png` | PNG | — | 4, 9 |
| `web/public/favicon.png` | PNG | — | 4, 9 |
| `web/src/app/app-context.ts` | TypeScript | 24 | 4, 9 |
| `web/src/app/app.ts` | TypeScript | 222 | 4, 9 |
| `web/src/app/design-view.ts` | TypeScript | 176 | 4, 9 |
| `web/src/app/disputed-view.ts` | TypeScript | 182 | 4, 9 |
| `web/src/app/follow-view.ts` | TypeScript | 218 | 4, 9 |
| `web/src/app/format-rules-form.ts` | TypeScript | 138 | 4, 9 |
| `web/src/app/format-rules.ts` | TypeScript | 127 | 4, 9 |
| `web/src/app/home-view.ts` | TypeScript | 38 | 4, 9 |
| `web/src/app/initial-state-form.ts` | TypeScript | 187 | 4, 9 |
| `web/src/app/live-match-list.ts` | TypeScript | 199 | 4, 9 |
| `web/src/app/live-share.ts` | TypeScript | 94 | 4, 9 |
| `web/src/app/live-start-view.ts` | TypeScript | 117 | 4, 9 |
| `web/src/app/live-take-control.ts` | TypeScript | 105 | 4, 9 |
| `web/src/app/live-view.ts` | TypeScript | 624 | 4, 9 |
| `web/src/app/match-view.ts` | TypeScript | 110 | 4, 9 |
| `web/src/app/presentation-card.ts` | TypeScript | 107 | 4, 9 |
| `web/src/app/previous-sets-correction.ts` | TypeScript | 92 | 4, 9 |
| `web/src/app/previous-sets-fields.ts` | TypeScript | 101 | 4, 9 |
| `web/src/app/project-sponsors-view.ts` | TypeScript | 295 | 4, 9 |
| `web/src/app/project-stats-choice.ts` | TypeScript | 129 | 4, 9 |
| `web/src/app/project-stats-view.ts` | TypeScript | 69 | 4, 9 |
| `web/src/app/queue-panel-text.ts` | TypeScript | 118 | 4, 9 |
| `web/src/app/routes.ts` | TypeScript | 157 | 4, 9 |
| `web/src/app/scoreboard-view.ts` | TypeScript | 635 | 4, 9 |
| `web/src/app/set-start-text.ts` | TypeScript | 60 | 4, 9 |
| `web/src/app/sets-check.ts` | TypeScript | 89 | 4, 9 |
| `web/src/app/share-menu.ts` | TypeScript | 162 | 4, 9 |
| `web/src/app/size-limit-text.ts` | TypeScript | 52 | 4, 9 |
| `web/src/app/sponsors-view.ts` | TypeScript | 239 | 4, 9 |
| `web/src/app/stats-view.ts` | TypeScript | 104 | 4, 9 |
| `web/src/app/teams-view.ts` | TypeScript | 564 | 4, 9 |
| `web/src/app/timeline-view.ts` | TypeScript | 476 | 4, 9 |
| `web/src/app/video-view.ts` | TypeScript | 611 | 4, 9 |
| `web/src/components/choice-dialog.ts` | TypeScript | 52 | 4, 9 |
| `web/src/components/color-picker.ts` | TypeScript | 275 | 4, 9 |
| `web/src/components/confirm-dialog.ts` | TypeScript | 7 | 4, 9 |
| `web/src/components/cover-editor.ts` | TypeScript | 255 | 4, 9 |
| `web/src/components/cover-panels.ts` | TypeScript | 559 | 4, 9 |
| `web/src/components/cover-preview.ts` | TypeScript | 236 | 4, 9 |
| `web/src/components/describe-event.ts` | TypeScript | 21 | 4, 9 |
| `web/src/components/design-controls.ts` | TypeScript | 371 | 4, 9 |
| `web/src/components/design-preview.ts` | TypeScript | 278 | 4, 9 |
| `web/src/components/disclosure.ts` | TypeScript | 28 | 4, 9 |
| `web/src/components/drag.ts` | TypeScript | 95 | 4, 9 |
| `web/src/components/element.ts` | TypeScript | 10 | 4, 9 |
| `web/src/components/event-dialog.ts` | TypeScript | 182 | 4, 9 |
| `web/src/components/field.ts` | TypeScript | 176 | 4, 9 |
| `web/src/components/icons.ts` | TypeScript | 111 | 4, 9 |
| `web/src/components/import-form.ts` | TypeScript | 77 | 4, 9 |
| `web/src/components/import-scoreboard-dialog.ts` | TypeScript | 90 | 4, 9 |
| `web/src/components/keyboard.ts` | TypeScript | 20 | 4, 9 |
| `web/src/components/library-link.ts` | TypeScript | 33 | 4, 9 |
| `web/src/components/live-import-form.ts` | TypeScript | 242 | 4, 9 |
| `web/src/components/live-settings.ts` | TypeScript | 314 | 4, 9 |
| `web/src/components/live-theme-toggle.ts` | TypeScript | 28 | 4, 9 |
| `web/src/components/match-end.ts` | TypeScript | 60 | 4, 9 |
| `web/src/components/match-stats-screen.ts` | TypeScript | 174 | 4, 9 |
| `web/src/components/overlay-visibility.ts` | TypeScript | 101 | 4, 9 |
| `web/src/components/player-panel.ts` | TypeScript | 408 | 4, 9 |
| `web/src/components/presentation-preview.ts` | TypeScript | 119 | 4, 9 |
| `web/src/components/project-title.ts` | TypeScript | 65 | 4, 9 |
| `web/src/components/queue-drag.ts` | TypeScript | 202 | 4, 9 |
| `web/src/components/queue-panel.ts` | TypeScript | 408 | 4, 9 |
| `web/src/components/scoreboard-import.ts` | TypeScript | 51 | 4, 9 |
| `web/src/components/scoreboard-picture.ts` | TypeScript | 28 | 4, 9 |
| `web/src/components/set-boxes.ts` | TypeScript | 27 | 4, 9 |
| `web/src/components/set-results.ts` | TypeScript | 27 | 4, 9 |
| `web/src/components/shortcut-settings.ts` | TypeScript | 85 | 4, 9 |
| `web/src/components/sponsor-dialogs.ts` | TypeScript | 45 | 4, 9 |
| `web/src/components/sponsor-piece-options.ts` | TypeScript | 499 | 4, 9 |
| `web/src/components/sponsor-preview.ts` | TypeScript | 437 | 4, 9 |
| `web/src/components/stage.ts` | TypeScript | 27 | 4, 9 |
| `web/src/components/status-bar.ts` | TypeScript | 102 | 4, 9 |
| `web/src/components/sync-dialog.ts` | TypeScript | 93 | 4, 9 |
| `web/src/components/team-paint.ts` | TypeScript | 13 | 4, 9 |
| `web/src/components/timeout-marks.ts` | TypeScript | 12 | 4, 9 |
| `web/src/components/version-line.ts` | TypeScript | 16 | 4, 9 |
| `web/src/domain/align-initial-state.ts` | TypeScript | 34 | 7, 9 |
| `web/src/domain/app-info.ts` | TypeScript | 31 | 7, 9 |
| `web/src/domain/apply-scoreboard.ts` | TypeScript | 111 | 7, 9 |
| `web/src/domain/cover-edit.ts` | TypeScript | 303 | 7, 9 |
| `web/src/domain/cover-golden.json` | JSON | 28 | 7, 9 |
| `web/src/domain/cover-golden.testing.ts` | TypeScript | 57 | 7, 9 |
| `web/src/domain/cover.ts` | TypeScript | 377 | 7, 9 |
| `web/src/domain/create-project.ts` | TypeScript | 137 | 7, 9 |
| `web/src/domain/designs.ts` | TypeScript | 64 | 7, 9 |
| `web/src/domain/duplicate-project.ts` | TypeScript | 13 | 7, 9 |
| `web/src/domain/event-history.ts` | TypeScript | 34 | 7, 9 |
| `web/src/domain/event-issues.ts` | TypeScript | 57 | 7, 9 |
| `web/src/domain/event-labels.ts` | TypeScript | 12 | 7, 9 |
| `web/src/domain/event-list.ts` | TypeScript | 188 | 7, 9 |
| `web/src/domain/event-search.ts` | TypeScript | 51 | 7, 9 |
| `web/src/domain/hsv-color.ts` | TypeScript | 72 | 7, 9 |
| `web/src/domain/live-age.ts` | TypeScript | 13 | 7, 9 |
| `web/src/domain/live-cloud.ts` | TypeScript | 133 | 7, 9 |
| `web/src/domain/live-import.ts` | TypeScript | 186 | 7, 9 |
| `web/src/domain/live-match.ts` | TypeScript | 643 | 7, 9 |
| `web/src/domain/live-summary.ts` | TypeScript | 88 | 7, 9 |
| `web/src/domain/logo-palette.testing.ts` | TypeScript | 38 | 7, 9 |
| `web/src/domain/logo-palette.ts` | TypeScript | 192 | 7, 9 |
| `web/src/domain/match-end.ts` | TypeScript | 28 | 7, 9 |
| `web/src/domain/match-log.testing.ts` | TypeScript | 64 | 7, 9 |
| `web/src/domain/match-share.ts` | TypeScript | 73 | 7, 9 |
| `web/src/domain/match-state.ts` | TypeScript | 283 | 7, 9 |
| `web/src/domain/match-stats.ts` | TypeScript | 206 | 7, 9 |
| `web/src/domain/oklab.ts` | TypeScript | 75 | 7, 9 |
| `web/src/domain/overlay-visibility.ts` | TypeScript | 13 | 7, 9 |
| `web/src/domain/package-format.ts` | TypeScript | 216 | 7, 9 |
| `web/src/domain/presentation-svg.ts` | TypeScript | 317 | 7, 9 |
| `web/src/domain/presentation.testing.ts` | TypeScript | 64 | 7, 9 |
| `web/src/domain/presentation.ts` | TypeScript | 117 | 7, 9 |
| `web/src/domain/project-stats.ts` | TypeScript | 187 | 7, 9 |
| `web/src/domain/project.ts` | TypeScript | 490 | 7, 9 |
| `web/src/domain/readable-color.ts` | TypeScript | 12 | 7, 9 |
| `web/src/domain/scoreboard-placement.ts` | TypeScript | 116 | 7, 9 |
| `web/src/domain/scoreboard-svg.ts` | TypeScript | 968 | 7, 9 |
| `web/src/domain/shortcuts.ts` | TypeScript | 91 | 7, 9 |
| `web/src/domain/size-limit.ts` | TypeScript | 46 | 7, 9 |
| `web/src/domain/sponsor-edit.ts` | TypeScript | 106 | 7, 9 |
| `web/src/domain/sponsor-pieces.ts` | TypeScript | 358 | 7, 9 |
| `web/src/domain/sponsor-svg.ts` | TypeScript | 328 | 7, 9 |
| `web/src/domain/sponsor-warnings.ts` | TypeScript | 131 | 7, 9 |
| `web/src/domain/sponsor.testing.ts` | TypeScript | 24 | 7, 9 |
| `web/src/domain/sponsor.ts` | TypeScript | 93 | 7, 9 |
| `web/src/domain/team-color-suggestion.ts` | TypeScript | 105 | 7, 9 |
| `web/src/domain/team-logo.ts` | TypeScript | 46 | 7, 9 |
| `web/src/domain/timeline.ts` | TypeScript | 184 | 7, 9 |
| `web/src/domain/video-time.ts` | TypeScript | 63 | 7, 9 |
| `web/src/domain/volleyball-rules.ts` | TypeScript | 342 | 7, 9 |
| `web/src/domain/winner-line.ts` | TypeScript | 35 | 7, 9 |
| `web/src/export/export-project.ts` | TypeScript | 407 | 4, 7 |
| `web/src/export/export-sponsors.ts` | TypeScript | 58 | 4, 7 |
| `web/src/export/match-image.ts` | TypeScript | 320 | 4, 7 |
| `web/src/export/match-pdf.ts` | TypeScript | 192 | 4, 7 |
| `web/src/export/pdf-writer.ts` | TypeScript | 277 | 4, 7 |
| `web/src/export/sample-project.testing.ts` | TypeScript | 448 | 4, 7 |
| `web/src/export/zip-writer.ts` | TypeScript | 85 | 4, 7 |
| `web/src/import/import-live-match.ts` | TypeScript | 45 | 4, 7 |
| `web/src/import/import-project.ts` | TypeScript | 50 | 4, 7 |
| `web/src/import/migrations.ts` | TypeScript | 140 | 4, 7 |
| `web/src/import/package-error.ts` | TypeScript | 2 | 4, 7 |
| `web/src/import/project-parser.ts` | TypeScript | 651 | 4, 7 |
| `web/src/import/read-package.ts` | TypeScript | 153 | 4, 7 |
| `web/src/import/read-sponsors.ts` | TypeScript | 114 | 4, 7 |
| `web/src/import/zip-reader.ts` | TypeScript | 145 | 4, 7 |
| `web/src/main.ts` | TypeScript | 78 | — |
| `web/src/services/base64.ts` | TypeScript | 15 | 9 |
| `web/src/services/close-guard.ts` | TypeScript | 32 | 9 |
| `web/src/services/crc32.ts` | TypeScript | 12 | 9 |
| `web/src/services/desktop.ts` | TypeScript | 292 | 9 |
| `web/src/services/live-cloud-client.ts` | TypeScript | 183 | 9 |
| `web/src/services/live-follower.ts` | TypeScript | 141 | 9 |
| `web/src/services/live-match-keeper.ts` | TypeScript | 56 | 9 |
| `web/src/services/live-match-pruner.ts` | TypeScript | 28 | 9 |
| `web/src/services/live-match-remover.ts` | TypeScript | 58 | 9 |
| `web/src/services/live-sync.ts` | TypeScript | 192 | 9 |
| `web/src/services/logo-loader.ts` | TypeScript | 119 | 9 |
| `web/src/services/project-store.ts` | TypeScript | 231 | 9 |
| `web/src/services/save-copy.ts` | TypeScript | 19 | 9 |
| `web/src/services/save-sponsors.ts` | TypeScript | 16 | 9 |
| `web/src/services/scoreboard-logos.ts` | TypeScript | 61 | 9 |
| `web/src/services/share-files.ts` | TypeScript | 96 | 9 |
| `web/src/services/sponsor-store.ts` | TypeScript | 119 | 9 |
| `web/src/services/text-measurer.ts` | TypeScript | 17 | 9 |
| `web/src/services/video-player.ts` | TypeScript | 135 | 9 |
| `web/src/services/video-progress.ts` | TypeScript | 26 | 9 |
| `web/src/services/video-queue.ts` | TypeScript | 130 | 9 |
| `web/src/storage/desktop-project-repository.ts` | TypeScript | 105 | 4, 9 |
| `web/src/storage/desktop-settings.ts` | TypeScript | 40 | 4, 9 |
| `web/src/storage/device-id.ts` | TypeScript | 15 | 4, 9 |
| `web/src/storage/live-match-repository.ts` | TypeScript | 99 | 4, 9 |
| `web/src/storage/live-theme.ts` | TypeScript | 22 | 4, 9 |
| `web/src/storage/project-repository.ts` | TypeScript | 106 | 4, 9 |
| `web/src/storage/shortcut-storage.ts` | TypeScript | 46 | 4, 9 |
| `web/src/storage/sponsor-repository.ts` | TypeScript | 76 | 4, 9 |
| `web/src/storage/video-settings.ts` | TypeScript | 79 | 4, 9 |
| `web/src/styles/components.css` | CSS | 1.289 | 9 |
| `web/src/styles/cover.css` | CSS | 162 | 9 |
| `web/src/styles/design.css` | CSS | 239 | 9 |
| `web/src/styles/follow.css` | CSS | 196 | 9 |
| `web/src/styles/fonts.css` | CSS | 64 | 9 |
| `web/src/styles/live.css` | CSS | 1.061 | 9 |
| `web/src/styles/match-end.css` | CSS | 104 | 9 |
| `web/src/styles/player.css` | CSS | 279 | 9 |
| `web/src/styles/reset.css` | CSS | 89 | 9 |
| `web/src/styles/scoreboard.css` | CSS | 377 | 9 |
| `web/src/styles/share.css` | CSS | 86 | 9 |
| `web/src/styles/shell.css` | CSS | 433 | 9 |
| `web/src/styles/sponsors.css` | CSS | 193 | 9 |
| `web/src/styles/stats.css` | CSS | 315 | 9 |
| `web/src/styles/teams.css` | CSS | 162 | 9 |
| `web/src/styles/timeline.css` | CSS | 128 | 9 |
| `web/src/styles/tokens.css` | CSS | 130 | 9 |
| `web/src/styles/video.css` | CSS | 324 | 9 |
| `web/svg-comparison/components.html` | HTML | 152 | 7 |
| `web/svg-comparison/index.html` | HTML | 14 | 7 |
| `web/svg-comparison/main.ts` | TypeScript | 142 | 7 |
| `web/tsconfig.json` | JSON | 21 | 8 |
| `web/vite.config.ts` | TypeScript | 43 | 8 |

## Área 3 — API y servidor

| Fichero | Tipo | Líneas | También |
|---|---|---:|---|
| `api/live/[code].mjs` | JavaScript (ESM) | 1 | 4 |
| `api/log/[code].mjs` | JavaScript (ESM) | 1 | 4 |
| `api/matches.mjs` | JavaScript (ESM) | 1 | 4 |
| `api/matches/[id].mjs` | JavaScript (ESM) | 1 | 4 |
| `api/matches/[id]/control.mjs` | JavaScript (ESM) | 1 | 4 |
| `web/src/server/dev-api.ts` | TypeScript | 36 | 4 |
| `web/src/server/live-api.ts` | TypeScript | 296 | 4 |
| `web/src/server/live-router.ts` | TypeScript | 36 | 4 |
| `web/src/server/live-store.ts` | TypeScript | 27 | 4 |
| `web/src/server/memory-store.testing.ts` | TypeScript | 67 | 4 |
| `web/src/server/rate-limits.ts` | TypeScript | 44 | 4 |
| `web/src/server/redis-store.ts` | TypeScript | 56 | 4 |
| `web/src/server/vercel.ts` | TypeScript | 59 | 4 |
| `web/vite.server.config.ts` | TypeScript | 18 | 8 |

## Área 4 — Seguridad del estudio y del despliegue

| Fichero | Tipo | Líneas | También |
|---|---|---:|---|
| `vercel.json` | JSON | 17 | 3 |
| `web/package-lock.json` | JSON | 2.879 | — |
| `web/package.json` | JSON | 34 | 2, 8 |

## Área 5 — `renderer`: arquitectura y calidad

| Fichero | Tipo | Líneas | También |
|---|---|---:|---|
| `renderer/src/volleyscore_renderer/__init__.py` | Python | 3 | 6 |
| `renderer/src/volleyscore_renderer/__main__.py` | Python | 6 | 6 |
| `renderer/src/volleyscore_renderer/app.py` | Python | 88 | 6 |
| `renderer/src/volleyscore_renderer/bridge.py` | Python | 172 | 6, 7 |
| `renderer/src/volleyscore_renderer/build_info.py` | Python | 28 | 6 |
| `renderer/src/volleyscore_renderer/composition.py` | Python | 368 | 6 |
| `renderer/src/volleyscore_renderer/desktop.py` | Python | 132 | 6 |
| `renderer/src/volleyscore_renderer/errors.py` | Python | 6 | 6 |
| `renderer/src/volleyscore_renderer/ffmpeg_tools.py` | Python | 136 | 6, 7 |
| `renderer/src/volleyscore_renderer/image_list.py` | Python | 25 | 6 |
| `renderer/src/volleyscore_renderer/intro.py` | Python | 110 | 6 |
| `renderer/src/volleyscore_renderer/keep_awake.py` | Python | 34 | 6, 7 |
| `renderer/src/volleyscore_renderer/local_server.py` | Python | 166 | 6, 7 |
| `renderer/src/volleyscore_renderer/overlay.py` | Python | 202 | 6 |
| `renderer/src/volleyscore_renderer/placement.py` | Python | 78 | 6 |
| `renderer/src/volleyscore_renderer/preflight.py` | Python | 112 | 6 |
| `renderer/src/volleyscore_renderer/project_package.py` | Python | 529 | 6, 7 |
| `renderer/src/volleyscore_renderer/rasterizer.py` | Python | 125 | 6, 7 |
| `renderer/src/volleyscore_renderer/render_job.py` | Python | 335 | 6 |
| `renderer/src/volleyscore_renderer/result_check.py` | Python | 114 | 6 |
| `renderer/src/volleyscore_renderer/safe_svg.py` | Python | 71 | 6, 7 |
| `renderer/src/volleyscore_renderer/self_test.py` | Python | 202 | 6 |
| `renderer/src/volleyscore_renderer/single_instance.py` | Python | 59 | 6, 7 |
| `renderer/src/volleyscore_renderer/sponsors.py` | Python | 225 | 6 |
| `renderer/src/volleyscore_renderer/storage.py` | Python | 133 | 6 |
| `renderer/src/volleyscore_renderer/unblock.py` | Python | 46 | 6, 7 |
| `renderer/src/volleyscore_renderer/video_info.py` | Python | 201 | 6 |
| `renderer/src/volleyscore_renderer/video_job.py` | Python | 790 | 6 |
| `renderer/src/volleyscore_renderer/webview2.py` | Python | 37 | 6, 7 |

## Área 6 — Seguridad del `renderer`

| Fichero | Tipo | Líneas | También |
|---|---|---:|---|
| `renderer/build.ps1` | PowerShell | 72 | 5, 8 |
| `renderer/bundle/LEEME.txt` | Texto | 38 | — |
| `renderer/bundle/licencias/WebView2.txt` | Texto | 27 | — |
| `renderer/bundle/licencias/proxy_tools.txt` | Texto | 24 | — |
| `renderer/bundle/marcador.ico` | Icono | — | — |
| `renderer/bundle/notas.md` | Markdown | 36 | — |
| `renderer/fetch-ffmpeg.ps1` | PowerShell | 21 | 5, 8 |
| `renderer/pyproject.toml` | TOML | 13 | 5, 8 |
| `renderer/requirements-build.txt` | Texto | 11 | 5, 8 |
| `renderer/requirements-dev.txt` | Texto | 12 | 5, 8 |
| `renderer/requirements.txt` | Texto | 12 | 5, 8 |

## Área 7 — Contrato y coherencia

| Fichero | Tipo | Líneas | También |
|---|---|---:|---|
| `CLAUDE.md` | Markdown | 37 | — |
| `README.md` | Markdown | 20 | — |
| `docs/desarrollo.md` | Markdown | 77 | — |
| `docs/despliegue.md` | Markdown | 135 | — |
| `docs/documento-funcional.md` | Markdown | 1.130 | — |
| `docs/formato-proyecto.md` | Markdown | 231 | — |
| `docs/guia-de-uso.md` | Markdown | 260 | — |
| `docs/problemas-frecuentes.md` | Markdown | 218 | — |
| `fixtures/all-sets.zip` | ZIP (datos de prueba) | — | 8 |
| `fixtures/cover-over.zip` | ZIP (datos de prueba) | — | 8 |
| `fixtures/friendly.zip` | ZIP (datos de prueba) | — | 8 |
| `fixtures/incomplete.zip` | ZIP (datos de prueba) | — | 8 |
| `fixtures/last-set.zip` | ZIP (datos de prueba) | — | 8 |
| `fixtures/match-v1.zip` | ZIP (datos de prueba) | — | 8 |
| `fixtures/match-web.zip` | ZIP (datos de prueba) | — | 8 |
| `fixtures/match.zip` | ZIP (datos de prueba) | — | 8 |
| `fixtures/placement.json` | JSON | 25 | 8 |
| `fixtures/presentation.zip` | ZIP (datos de prueba) | — | 8 |
| `fixtures/sponsors.zip` | ZIP (datos de prueba) | — | 8 |
| `openspec/changes/auditoria-del-codigo/.openspec.yaml` | YAML | 2 | — |
| `openspec/changes/auditoria-del-codigo/design.md` | Markdown | 192 | — |
| `openspec/changes/auditoria-del-codigo/proposal.md` | Markdown | 45 | — |
| `openspec/changes/auditoria-del-codigo/specs/code-audit/spec.md` | Markdown | 115 | — |
| `openspec/changes/auditoria-del-codigo/tasks.md` | Markdown | 85 | — |
| `openspec/config.yaml` | YAML | 28 | — |
| `openspec/specs/.gitkeep` | Otro | — | — |
| `openspec/specs/app-home/spec.md` | Markdown | 276 | — |
| `openspec/specs/cover-editor/spec.md` | Markdown | 156 | — |
| `openspec/specs/event-timeline/spec.md` | Markdown | 136 | — |
| `openspec/specs/interface-design/spec.md` | Markdown | 128 | — |
| `openspec/specs/live-scoring/spec.md` | Markdown | 613 | — |
| `openspec/specs/live-sharing/spec.md` | Markdown | 170 | — |
| `openspec/specs/match-presentation/spec.md` | Markdown | 180 | — |
| `openspec/specs/project-import-export/spec.md` | Markdown | 228 | — |
| `openspec/specs/project-management/spec.md` | Markdown | 98 | — |
| `openspec/specs/project-statistics/spec.md` | Markdown | 162 | — |
| `openspec/specs/renderer-project-reader/spec.md` | Markdown | 63 | — |
| `openspec/specs/scoreboard-designer/spec.md` | Markdown | 603 | — |
| `openspec/specs/scoring-and-events/spec.md` | Markdown | 296 | — |
| `openspec/specs/sponsor-library/spec.md` | Markdown | 70 | — |
| `openspec/specs/sponsor-overlays/spec.md` | Markdown | 143 | — |
| `openspec/specs/team-management/spec.md` | Markdown | 155 | — |
| `openspec/specs/transparent-overlay-generation/spec.md` | Markdown | 65 | — |
| `openspec/specs/video-composition/spec.md` | Markdown | 195 | — |
| `openspec/specs/video-playback/spec.md` | Markdown | 103 | — |
| `openspec/specs/video-queue/spec.md` | Markdown | 230 | — |
| `openspec/specs/volleyball-rules/spec.md` | Markdown | 361 | — |
| `openspec/specs/windows-desktop-app/spec.md` | Markdown | 190 | — |
| `renderer/README.md` | Markdown | 81 | 5 |
| `scripts/compare_svg.py` | Python | 141 | 2 |

## Área 8 — Pruebas, CI y publicación

| Fichero | Tipo | Líneas | También |
|---|---|---:|---|
| `.agents/skills/.openspec-target` | Otro | 1 | — |
| `.agents/skills/openspec-apply-change/SKILL.md` | Markdown | 205 | — |
| `.agents/skills/openspec-archive-change/SKILL.md` | Markdown | 227 | — |
| `.agents/skills/openspec-explore/SKILL.md` | Markdown | 355 | — |
| `.agents/skills/openspec-propose/SKILL.md` | Markdown | 174 | — |
| `.agents/skills/openspec-sync-specs/SKILL.md` | Markdown | 289 | — |
| `.agents/skills/openspec-update-change/SKILL.md` | Markdown | 108 | — |
| `.claude/skills/openspec-apply-change/SKILL.md` | Markdown | 205 | — |
| `.claude/skills/openspec-archive-change/SKILL.md` | Markdown | 227 | — |
| `.claude/skills/openspec-explore/SKILL.md` | Markdown | 355 | — |
| `.claude/skills/openspec-propose/SKILL.md` | Markdown | 174 | — |
| `.claude/skills/openspec-sync-specs/SKILL.md` | Markdown | 289 | — |
| `.claude/skills/openspec-update-change/SKILL.md` | Markdown | 108 | — |
| `.gitattributes` | Otro | 6 | 4 |
| `.github/workflows/ci.yml` | YAML | 56 | 4 |
| `.github/workflows/openspec.yml` | YAML | 23 | 4 |
| `.github/workflows/release.yml` | YAML | 68 | 4 |
| `.gitignore` | Otro | 43 | 4 |
| `renderer/smoke-test.ps1` | PowerShell | 56 | 6 |
| `renderer/tests/conftest.py` | Python | 59 | 5 |
| `renderer/tests/overlay_samples.py` | Python | 71 | 5 |
| `renderer/tests/test_build_info.py` | Python | 62 | 5 |
| `renderer/tests/test_desktop.py` | Python | 300 | 5 |
| `renderer/tests/test_end_to_end.py` | Python | 378 | 5 |
| `renderer/tests/test_environment.py` | Python | 67 | 5 |
| `renderer/tests/test_ffmpeg_tools.py` | Python | 48 | 5 |
| `renderer/tests/test_intro.py` | Python | 181 | 5 |
| `renderer/tests/test_local_server.py` | Python | 162 | 5 |
| `renderer/tests/test_overlay.py` | Python | 372 | 5 |
| `renderer/tests/test_placement.py` | Python | 23 | 5 |
| `renderer/tests/test_preflight.py` | Python | 140 | 5 |
| `renderer/tests/test_project_package.py` | Python | 525 | 5 |
| `renderer/tests/test_rasterizer.py` | Python | 74 | 5 |
| `renderer/tests/test_render_job.py` | Python | 640 | 5 |
| `renderer/tests/test_self_test.py` | Python | 9 | 5 |
| `renderer/tests/test_size_limit.py` | Python | 425 | 5 |
| `renderer/tests/test_sponsors.py` | Python | 472 | 5 |
| `renderer/tests/test_sponsors_end_to_end.py` | Python | 166 | 5 |
| `renderer/tests/test_storage.py` | Python | 157 | 5 |
| `renderer/tests/test_unblock.py` | Python | 91 | 5 |
| `renderer/tests/test_video_info.py` | Python | 161 | 5 |
| `renderer/tests/test_video_job.py` | Python | 451 | 5 |
| `renderer/tests/test_video_queue.py` | Python | 1.022 | 5 |
| `scripts/estado.sh` | Bash | 6 | — |
| `web/src/app/disputed-view.test.ts` | TypeScript | 44 | 2 |
| `web/src/app/format-rules.test.ts` | TypeScript | 156 | 2 |
| `web/src/app/queue-panel-text.test.ts` | TypeScript | 138 | 2 |
| `web/src/app/routes.test.ts` | TypeScript | 164 | 2 |
| `web/src/app/set-start-text.test.ts` | TypeScript | 133 | 2 |
| `web/src/app/sets-check.test.ts` | TypeScript | 204 | 2 |
| `web/src/app/size-limit-text.test.ts` | TypeScript | 77 | 2 |
| `web/src/app/timeline-drafts.test.ts` | TypeScript | 43 | 2 |
| `web/src/components/drag.test.ts` | TypeScript | 163 | 2 |
| `web/src/components/library-link.test.ts` | TypeScript | 43 | 2 |
| `web/src/components/queue-drag.test.ts` | TypeScript | 300 | 2 |
| `web/src/domain/align-initial-state.test.ts` | TypeScript | 64 | 2 |
| `web/src/domain/all-sets.test.ts` | TypeScript | 261 | 2 |
| `web/src/domain/app-info.test.ts` | TypeScript | 31 | 2 |
| `web/src/domain/apply-scoreboard.test.ts` | TypeScript | 145 | 2 |
| `web/src/domain/cover-edit.test.ts` | TypeScript | 365 | 2 |
| `web/src/domain/cover-golden.test.ts` | TypeScript | 18 | 2 |
| `web/src/domain/cover.test.ts` | TypeScript | 172 | 2 |
| `web/src/domain/create-project.test.ts` | TypeScript | 52 | 2 |
| `web/src/domain/designs.test.ts` | TypeScript | 79 | 2 |
| `web/src/domain/duplicate-project.test.ts` | TypeScript | 16 | 2 |
| `web/src/domain/event-issues.test.ts` | TypeScript | 46 | 2 |
| `web/src/domain/event-list.test.ts` | TypeScript | 269 | 2 |
| `web/src/domain/event-search.test.ts` | TypeScript | 53 | 2 |
| `web/src/domain/friendly.test.ts` | TypeScript | 173 | 2 |
| `web/src/domain/hsv-color.test.ts` | TypeScript | 45 | 2 |
| `web/src/domain/live-age.test.ts` | TypeScript | 20 | 2 |
| `web/src/domain/live-cloud.test.ts` | TypeScript | 37 | 2 |
| `web/src/domain/live-friendly.test.ts` | TypeScript | 176 | 2 |
| `web/src/domain/live-import.test.ts` | TypeScript | 239 | 2 |
| `web/src/domain/live-match.test.ts` | TypeScript | 778 | 2 |
| `web/src/domain/live-summary.test.ts` | TypeScript | 121 | 2 |
| `web/src/domain/logo-palette.test.ts` | TypeScript | 116 | 2 |
| `web/src/domain/match-end.test.ts` | TypeScript | 37 | 2 |
| `web/src/domain/match-share.test.ts` | TypeScript | 67 | 2 |
| `web/src/domain/match-state.test.ts` | TypeScript | 202 | 2 |
| `web/src/domain/match-stats.test.ts` | TypeScript | 196 | 2 |
| `web/src/domain/oklab.test.ts` | TypeScript | 45 | 2 |
| `web/src/domain/overlay-visibility.test.ts` | TypeScript | 44 | 2 |
| `web/src/domain/presentation-svg.test.ts` | TypeScript | 524 | 2 |
| `web/src/domain/presentation.test.ts` | TypeScript | 146 | 2 |
| `web/src/domain/previous-sets-problem.test.ts` | TypeScript | 67 | 2 |
| `web/src/domain/project-stats.test.ts` | TypeScript | 387 | 2 |
| `web/src/domain/readable-color.test.ts` | TypeScript | 20 | 2 |
| `web/src/domain/scoreboard-placement.test.ts` | TypeScript | 97 | 2 |
| `web/src/domain/scoreboard-svg.test.ts` | TypeScript | 1.547 | 2 |
| `web/src/domain/shortcuts.test.ts` | TypeScript | 77 | 2 |
| `web/src/domain/size-limit.test.ts` | TypeScript | 53 | 2 |
| `web/src/domain/sponsor-edit.test.ts` | TypeScript | 104 | 2 |
| `web/src/domain/sponsor-pieces.test.ts` | TypeScript | 333 | 2 |
| `web/src/domain/sponsor-svg.test.ts` | TypeScript | 217 | 2 |
| `web/src/domain/sponsor-warnings.test.ts` | TypeScript | 132 | 2 |
| `web/src/domain/sponsor.test.ts` | TypeScript | 98 | 2 |
| `web/src/domain/team-color-suggestion.test.ts` | TypeScript | 145 | 2 |
| `web/src/domain/team-logo.test.ts` | TypeScript | 59 | 2 |
| `web/src/domain/timeline.test.ts` | TypeScript | 466 | 2 |
| `web/src/domain/video-time.test.ts` | TypeScript | 73 | 2 |
| `web/src/domain/volleyball-rules.test.ts` | TypeScript | 277 | 2 |
| `web/src/domain/winner-line.test.ts` | TypeScript | 68 | 2 |
| `web/src/export/all-sets-preview.test.ts` | TypeScript | 24 | 2 |
| `web/src/export/export-project.test.ts` | TypeScript | 497 | 2 |
| `web/src/export/fixtures.test.ts` | TypeScript | 51 | 2 |
| `web/src/export/match-image.test.ts` | TypeScript | 81 | 2 |
| `web/src/export/match-pdf.test.ts` | TypeScript | 145 | 2 |
| `web/src/export/safe-svg.test.ts` | TypeScript | 258 | 2 |
| `web/src/export/sponsor-library.test.ts` | TypeScript | 159 | 2 |
| `web/src/import/import-live-match.test.ts` | TypeScript | 90 | 2 |
| `web/src/import/import-project.test.ts` | TypeScript | 507 | 2 |
| `web/src/import/migrations.test.ts` | TypeScript | 184 | 2 |
| `web/src/import/published-web.test.ts` | TypeScript | 37 | 2 |
| `web/src/import/saved-match.test.ts` | TypeScript | 71 | 2 |
| `web/src/import/zip-reader.test.ts` | TypeScript | 113 | 2 |
| `web/src/server/live-api.test.ts` | TypeScript | 653 | 3 |
| `web/src/services/close-guard.test.ts` | TypeScript | 72 | 2 |
| `web/src/services/live-cloud-client.test.ts` | TypeScript | 110 | 2 |
| `web/src/services/live-follower.test.ts` | TypeScript | 244 | 2 |
| `web/src/services/live-match-keeper.test.ts` | TypeScript | 124 | 2 |
| `web/src/services/live-match-pruner.test.ts` | TypeScript | 54 | 2 |
| `web/src/services/live-match-remover.test.ts` | TypeScript | 118 | 2 |
| `web/src/services/live-sync.test.ts` | TypeScript | 334 | 2 |
| `web/src/services/logo-loader.test.ts` | TypeScript | 86 | 2 |
| `web/src/services/project-store.test.ts` | TypeScript | 453 | 2 |
| `web/src/services/sponsor-store.test.ts` | TypeScript | 202 | 2 |
| `web/src/services/video-player.test.ts` | TypeScript | 144 | 2 |
| `web/src/services/video-progress.test.ts` | TypeScript | 32 | 2 |
| `web/src/services/video-queue.test.ts` | TypeScript | 180 | 2 |
| `web/src/storage/desktop-project-repository.test.ts` | TypeScript | 373 | 2 |
| `web/src/storage/live-match-repository.test.ts` | TypeScript | 69 | 2 |
| `web/src/storage/live-theme.test.ts` | TypeScript | 40 | 2 |
| `web/src/storage/project-repository.test.ts` | TypeScript | 128 | 2 |
| `web/src/storage/sponsor-repository.test.ts` | TypeScript | 39 | 2 |
