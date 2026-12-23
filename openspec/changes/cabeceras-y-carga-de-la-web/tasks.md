# Tasks

Dos grupos, dos incidencias y dos PR independientes.

## 1. Cabeceras de seguridad y caché

Incidencia: #359. Hallazgos: `AUD-SEC-WEB-001`, `AUD-PRF-004`.

- [ ] 1.1 `headers` en `vercel.json` con la política y las cabeceras de D1 y la caché de D2
- [ ] 1.2 En la versión de prueba del PR, recorrer portada, anotar, seguir, partidos disputados y patrocinadores sin violaciones en la consola; corregir lo que salga
- [ ] 1.3 `curl -sI` de la versión de prueba: cabeceras presentes en `/` y caché larga en `/assets/*`
- [ ] 1.4 `docs/despliegue.md`: las cabeceras y cómo comprobarlas
- [ ] 1.5 `npm run build` en `web/`

## 2. Fuentes ligeras

Incidencia: #360. Hallazgos: `AUD-PRF-005`.

- [ ] 2.1 Inter Regular y Bold en `woff2` con subconjunto latino (D3) y `fonts.css` con `woff2` primero
- [ ] 2.2 Medir la primera carga de la portada en Chrome antes y después
- [ ] 2.3 Comprobar en el `.exe` que el estudio y el marcador del vídeo siguen con sus fuentes
- [ ] 2.4 `npm test` y `npm run build` en `web/`
