# Design

## Context

El repositorio tiene dos programas y una API:

- **VolleyScore Studio** (`web/`): TypeScript sin framework, con Vite. Unas 26 600 líneas fuera de pruebas en `web/src` (`app` 41 ficheros, `components` 47, `domain` 101, `services` 34, `storage`, `import`, `export`, `styles`). Los módulos más grandes rondan las 600-970 líneas (`domain/scoreboard-svg.ts`, `import/project-parser.ts`, `domain/live-match.ts`, `app/scoreboard-view.ts`, `app/live-view.ts`, `app/video-view.ts`). Guarda en IndexedDB y en el navegador.
- **API de los marcadores en directo** (`api/*.mjs`, que delegan en `web/src/server`): funciones de Vercel en `fra1`, con Upstash Redis y `@upstash/ratelimit`. Los secretos de edición se guardan como SHA-256.
- **VolleyScore Renderer** (`renderer/`): Python 3.12, unas 4 500 líneas en `renderer/src/volleyscore_renderer`, empaquetado con PyInstaller y FFmpeg incluido. Abre una ventana WebView2 contra un servidor local en `127.0.0.1` con un código aleatorio en la ruta y comprobación de `Host`.
- **CI** (`.github/workflows`): `ci.yml` (tipos, lint, pruebas y build del estudio; ruff y pytest del `renderer`), `openspec.yml` (validación estricta) y `release.yml`.

No ha habido una revisión de conjunto. La auditoría debe poder hacerse por partes, cada una en una conversación (norma del proyecto), y dejar trabajo planificado.

## Goals / Non-Goals

**Goals:**
- Comprobar que la arquitectura de capas es sencilla y efectiva, y que cambiar de proveedor (plataforma, base de datos, almacenamiento) solo obliga a escribir un adaptador.
- Conocer el estado real del código en calidad, arquitectura, duplicidades, seguridad, pruebas, rendimiento y accesibilidad, con evidencia.
- Priorizar por severidad y convertir lo que haya que corregir en cambios OpenSpec e incidencias listas para implementar.
- Dejar un método repetible (`code-audit`).

**Non-Goals:**
- Corregir nada durante la auditoría.
- Atacar los sistemas publicados (web, Vercel, Upstash).
- Reescribir la arquitectura por gusto: solo se propone cambiar lo que tenga un coste o un riesgo concreto.

## Decisions

### D1. Una incidencia por área, más una de preparación y otra de cierre

Grupos de `tasks.md`: 1 preparación (inventario, plantillas, línea base de herramientas), 2-9 una por área, 10 informe general y generación de cambios e incidencias. Las áreas 2-9 dependen solo de la 1 y pueden hacerse en cualquier orden; la 10 depende de todas. *Alternativa descartada*: una única incidencia enorme; no cabe en una conversación y mezcla contextos.

### D2. Solo lectura

Las áreas solo escriben en `docs/auditoria/` (y la 10, también en `openspec/changes/`). Así cada PR es de documentación, la CI de código no se lanza y no hay riesgo de romper nada. Las herramientas se ejecutan con `npx --yes <herramienta>@<versión>` o en un entorno virtual temporal fuera del repositorio (carpeta temporal de la sesión); se anota la versión exacta en el informe.

### D3. Herramientas de referencia

No sustituyen la lectura del código; dan la línea base y la evidencia.

| Propósito | Estudio y API | `renderer` |
|---|---|---|
| Tipos y lint (lo que ya hay) | `npm run typecheck`, `npm run lint` | `ruff check` |
| Reglas más estrictas, solo informativas | `eslint` con `typescript-eslint` `strict-type-checked` | `ruff check --select ALL` (filtrar ruido) |
| Duplicidades | `jscpd` sobre `web/src` y `api` | `jscpd` o `pylint --disable=all --enable=duplicate-code` |
| Código muerto y exportaciones sin uso | `knip` | `vulture` |
| Complejidad y tamaño | `eslint` con `complexity`, `max-lines-per-function` | `radon cc` y `radon mi` |
| Dependencias vulnerables y licencias | `npm audit`, `npm outdated`, `license-checker` | `pip-audit -r requirements*.txt`, `pip-licenses` |
| Análisis de seguridad | `semgrep` (`p/javascript`, `p/typescript`) | `bandit -r src`, `semgrep` (`p/python`) |
| Secretos en el repositorio y su historial | `gitleaks detect` sobre todo el repositorio | (la misma ejecución) |
| Cobertura | `vitest run --coverage` | `pytest --cov` |
| Peso del paquete | `vite build` con informe de tamaños | — |
| Accesibilidad | `axe-core` en el navegador sobre las pantallas principales; Lighthouse | WebView2: las mismas páginas servidas |

Si una herramienta no funciona en Windows o no aporta, se dice en el informe y se sigue sin ella.

### D4. Listas de comprobación por área

Mínimo que cada área debe revisar (requisito «Áreas de la auditoría»).

**Área 2 — Estudio: arquitectura y calidad (`AUD-WEB`)**
- Capas: `domain` sin dependencias del DOM ni del almacenamiento; `app` y `components` sin lógica de reglas de voleibol; `services`, `storage`, `import` y `export` con responsabilidades claras. Dependencias circulares.
- Duplicidades: lógica de reglas (sets, puntos, saque, rotaciones, pausas) repetida entre `domain/live-match.ts` y el resto de `domain`; dibujo del marcador; utilidades de fechas, colores y textos; estilos repetidos en `styles`.
- Tamaño y complejidad de los módulos grandes; funciones de más de ~80 líneas; parámetros booleanos que esconden variantes.
- Tipos: `any`, aserciones `as`, `!` no justificados; modelos del proyecto con un único origen de verdad.
- Estado y eventos: quién es dueño de cada dato, suscripciones que no se liberan, re-pintados completos.
- Errores: excepciones tragadas, avisos al usuario coherentes con «Textos de ayuda breves».
- Código muerto, exportaciones sin uso, comentarios desactualizados, nombres que no dicen lo que hacen.
- Textos de la interfaz: lenguaje inclusivo y consistencia.

**Área 3 — API y servidor (`AUD-API`)**
- Diseño de rutas y métodos, códigos de estado, forma de los errores, idempotencia (crear, relevo, borrar).
- Validación de todo lo que llega (cuerpo, parámetros, cabeceras), límites de tamaño y forma.
- Autorización: secreto de edición, control del dispositivo, comparación en tiempo constante, respuestas que no revelan si un partido existe.
- Redis: claves, caducidad, consistencia ante escrituras simultáneas, revisiones, coste por petición.
- Límites de uso: qué rutas los tienen, con qué clave (IP, código), qué pasa si Redis falla.
- Duplicidad entre `api/*.mjs`, `web/src/server/vercel.ts`, `dev-api.ts` y `memory-store.testing.ts`; diferencias entre desarrollo y producción.
- Registros: qué se escribe en los logs y si incluye datos personales o secretos.

**Área 4 — Seguridad del estudio y del despliegue (`AUD-SEC-WEB`)**
- Inyección en el DOM: `innerHTML` y similares (`components/icons.ts` y otros), textos de equipos, nombres de patrocinadores y datos importados.
- SVG: escudos y logotipos subidos, marcador generado; scripts, `foreignObject`, referencias externas.
- Importación: ZIP y proyectos (`import/`), tamaño máximo, rutas, JSON malformado, versiones de formato.
- Enlaces compartidos (`/v/:code`, `#/ver/...`): qué se expone, si se pueden enumerar los códigos, entropía.
- Cabeceras de Vercel: CSP, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, HSTS, `frame-ancestors`.
- Secretos: variables de entorno, nada en el cliente que no deba estar, historial de git (`gitleaks`).
- Dependencias de npm: vulnerabilidades, versiones, licencias, `package-lock.json` coherente.
- Datos guardados en el navegador: qué datos personales hay (nombres de jugadoras y jugadores, equipos) y su borrado.

**Área 5 — `renderer`: arquitectura y calidad (`AUD-REN`)**
- Responsabilidades de los módulos (`app`, `bridge`, `desktop`, `video_job`, `render_job`, `composition`, `overlay`, `project_package`…), acoplamiento y ciclos.
- `video_job.py` (790 líneas) y `project_package.py`: tamaño, funciones largas, estado compartido.
- Hilos y procesos: cancelación, limpieza de temporales, procesos de FFmpeg huérfanos, errores en segundo plano.
- Manejo de errores y mensajes (`errors.py`), registros.
- Tipado (anotaciones, `mypy` informativo), código muerto, duplicidades.

**Área 6 — Seguridad del `renderer` (`AUD-SEC-REN`)**
- Paquete del proyecto: ZIP slip, bombas de compresión, tamaños, rutas absolutas, enlaces.
- SVG (`safe_svg.py`, `rasterizer.py`): qué se filtra y qué se escapa; entidades XML (XXE, «billion laughs»).
- FFmpeg (`ffmpeg_tools.py`, `video_job.py`): construcción de argumentos, rutas con caracteres raros, filtros con texto del usuario.
- Servidor local y puente (`local_server.py`, `bridge.py`, `webview2.py`): solo `127.0.0.1`, código en la ruta, `Host`, CORS, métodos expuestos a la página, navegación a sitios externos.
- `unblock.py`, `single_instance.py`, `keep_awake.py`: permisos y efectos en el sistema.
- Empaquetado: `build.ps1`, `fetch-ffmpeg.ps1` (descarga y comprobación de suma), PyInstaller, firma del `.exe`, `LEEME.txt` y licencias de terceros.
- Dependencias de Python: `pip-audit`, versiones fijadas.

**Área 7 — Contrato y coherencia (`AUD-CON`)**
- Formato del proyecto y del paquete: el que escribe `web/src/export` frente al que lee `renderer/project_package.py`; versión de formato, campos opcionales, compatibilidad hacia atrás; `fixtures/`.
- Lógica duplicada entre el estudio y el `renderer` (marcador, colocación, patrocinadores, tamaños).
- `openspec/specs`: requisitos que el código ya no cumple o cumple de otra forma; capacidades sin especificación; especificaciones contradictorias.
- `docs/`: documento funcional, guía, problemas frecuentes y desarrollo frente al comportamiento real; capturas desactualizadas.

**Área 8 — Pruebas, CI y publicación (`AUD-QA`)**
- Cobertura por módulo; partes críticas sin pruebas (reglas, importación, API, paquete).
- Calidad de las pruebas: aserciones débiles, pruebas que dependen del orden o del reloj, `sleep`, instantáneas enormes, duplicación de datos de prueba.
- CI: permisos de los workflows, acciones fijadas por SHA o por etiqueta, caché, tiempos, `paths-ignore` que deje fuera algo importante.
- `release.yml`: reproducibilidad, sumas `sha256`, quién puede publicar, secretos usados.
- Pruebas de extremo a extremo del `.exe` (`smoke-test.ps1`, `test_end_to_end.py`).

**Área 9 — Rendimiento, robustez y accesibilidad (`AUD-PRF`)**
- Peso del paquete web, carga inicial, fuentes, imágenes.
- Re-pintados y dibujo del SVG en vivo; fugas de memoria en sesiones largas de «Anotar».
- IndexedDB: tamaño de los proyectos, errores de cuota, migraciones.
- Funcionamiento sin conexión y al recuperarla en el marcador en directo.
- `renderer`: tiempo por minuto de vídeo, memoria, disco temporal.
- Accesibilidad: teclado, foco, contraste, etiquetas, lectores de pantalla, tamaño de los objetivos táctiles en móvil.

**En todas las áreas de arquitectura (2, 3 y 5) — capas y proveedores**

Arquitectura de referencia, de puertos y adaptadores, sin más capas de las necesarias:

```
entrada (pantallas, rutas HTTP, ventana del .exe)
   └─> casos de uso (crear partido, anotar punto, generar vídeo…)
          └─> dominio (reglas, modelo del proyecto, marcador)   ← sin dependencias externas
   casos de uso ──usan──> puertos (interfaces del proyecto)
                              └─ adaptadores: Vercel, Redis/Upstash, IndexedDB, FFmpeg, WebView2…
```

- Inventario de proveedores y dónde se usan: Vercel (`api/*.mjs`, `web/src/server/vercel.ts`, `vercel.json`), Upstash Redis y `@upstash/ratelimit` (`redis-store.ts`, `rate-limits.ts`), IndexedDB y `localStorage` (`web/src/storage`), FFmpeg, PyInstaller y WebView2 en el `renderer`.
- Por cada uno: existe una interfaz propia (como `live-store.ts`), un solo adaptador la implementa, nada fuera del adaptador importa el SDK ni usa sus tipos, cabeceras o variables de entorno, y las pruebas usan una implementación en memoria.
- Simulacros, solo sobre el papel: «pasar la API de Vercel a Cloudflare Workers», «cambiar Redis por otra base de datos (Postgres, D1, KV)», «cambiar IndexedDB por otro almacenamiento» y «sustituir FFmpeg o WebView2». Para cada uno, ficheros afectados y esfuerzo (S, M o L).
- Dirección de las dependencias: el dominio no importa de `app`, `components`, `services`, `storage` ni `server`; los casos de uso no conocen el DOM ni HTTP.
- Sin sobrecarga: interfaces y capas que no aíslan nada ni ayudan a probar son también un hallazgo.

### D5. Criterios de severidad

| Severidad | Criterio | Qué se hace |
|---|---|---|
| Crítica | Cualquiera en internet puede leer o alterar datos ajenos, ejecutar código o dejar el servicio sin funcionar; o se pierden datos de forma silenciosa | Incidencia en cuanto se confirma, aviso inmediato |
| Alta | Explotable con un enlace o un fichero preparado; dominio o casos de uso acoplados a un proveedor (cambiarlo es esfuerzo L); error que da resultados incorrectos (marcador, vídeo) en casos reales; deuda que bloquea cambios previstos | Se corrige |
| Media | Riesgo limitado o con condiciones; duplicidad o complejidad que ya está causando errores o retrasos; huecos de pruebas en partes críticas | Se corrige o se acepta con motivo |
| Baja | Calidad, estilo, nombres, pequeñas duplicidades sin efecto | Opcional; agrupar si se corrige |
| Informativa | Observación o buena práctica ya cumplida | Solo informe |

### D6. Formato de los informes

`docs/auditoria/00-inventario.md` (área 1), `02-estudio.md`, `03-api.md`, `04-seguridad-estudio.md`, `05-renderer.md`, `06-seguridad-renderer.md`, `07-contrato-y-coherencia.md`, `08-pruebas-y-ci.md`, `09-rendimiento-y-accesibilidad.md` y `informe.md`. Cada informe de área:

```markdown
# <Área>
Fecha, commit de `main` auditado, alcance, herramientas (con versión) y órdenes.
## Resumen   (tabla: severidad → número)
## Hallazgos
### AUD-<ÁREA>-001 · <título>
- **Severidad / categoría / esfuerzo / decisión:** …
- **Evidencia:** `ruta:línea` …
- **Impacto:** …
- **Recomendación:** …
## Revisado sin hallazgos
```

La plantilla vive en `docs/auditoria/plantilla.md` (área 1).

### D7. De los hallazgos a los cambios

En el grupo 10 se fusionan duplicados y se agrupan los hallazgos «corregir» por tema y módulo, no por área de auditoría: por ejemplo, un cambio `endurecer-api-en-directo` o `dividir-video-job`. Cada cambio sigue el flujo habitual (`openspec-propose`), con un grupo de tareas por cada PR que se pueda fusionar por separado y su incidencia, con `[OPUS]` para cambios de arquitectura o seguridad y `[SONNET]` para los acotados. Los cambios que no alteran el comportamiento visible pueden no tener delta de especificación salvo que el validador lo exija; en ese caso se usa la capacidad afectada. Antes de crear las incidencias se presenta la lista de cambios a la persona usuaria; su aprobación del PR del grupo 10 cierra la auditoría.

### D8. Sin datos personales fuera del repositorio

Las herramientas se ejecutan en local. No se suben código ni informes a servicios externos de análisis (`semgrep` sin `--config auto` remoto con envío de métricas: usar `--metrics off`).

## Risks / Trade-offs

- [Hallazgos de herramientas sin revisar, con mucho ruido] → Cada hallazgo se confirma leyendo el código; el ruido se resume, no se lista.
- [Áreas que se solapan (estudio y seguridad, `renderer` y contrato)] → El informe general fusiona duplicados (D7).
- [Muchos cambios a la vez llenan el tablero] → Agrupar por tema; Bajos e Informativos solo en el informe.
- [La auditoría se queda vieja mientras se hace] → Cada informe anota el commit auditado; el grupo 10 revisa si algún hallazgo ya está corregido.
- [Herramientas que no funcionan en Windows] → Alternativa o dejarlo escrito (D3).

## Open Questions

- Ninguna que bloquee. Si la persona usuaria quiere priorizar alguna área (por ejemplo, seguridad primero), basta con implementar antes sus incidencias.
