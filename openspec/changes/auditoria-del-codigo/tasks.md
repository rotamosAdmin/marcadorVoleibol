# Tasks

Una incidencia y un PR por grupo. Los grupos 2-9 dependen solo del 1 y pueden hacerse en cualquier orden; el 10 depende de todos. Ningún grupo modifica código (D2): solo `docs/auditoria/` y, en el 10, `openspec/changes/`. En cada grupo, al terminar, `git status` solo muestra esas carpetas. Un hallazgo Crítico confirmado abre su incidencia en la misma conversación (D5).

## 1. Preparación

- [x] 1.1 Inventario en `docs/auditoria/00-inventario.md`: todos los ficheros de código y configuración del repositorio, con líneas y área asignada; ningún fichero sin área
- [x] 1.2 Plantilla `docs/auditoria/plantilla.md` con el formato de D6 y la escala de D5
- [x] 1.3 Línea base: ejecutar `typecheck`, `lint`, `test` y `build` del estudio y `ruff` y `pytest` del `renderer` sobre `main`, y anotar el commit y los resultados
- [x] 1.4 Comprobar qué herramientas de D3 funcionan en este equipo sin instalarlas en el proyecto, y anotar las órdenes exactas y versiones

## 2. Estudio: arquitectura y calidad

- [ ] 2.1 Revisar capas y dependencias entre carpetas de `web/src` y buscar ciclos (lista de D4, área 2)
- [ ] 2.2 Duplicidades: `jscpd` y lectura de reglas, dibujo del marcador, utilidades y estilos
- [ ] 2.3 Tamaño, complejidad, tipos, estado y eventos, errores y código muerto (`knip`)
- [ ] 2.4 Textos de la interfaz: lenguaje inclusivo y consistencia
- [ ] 2.5 Capas y proveedores (D4): dirección de dependencias, IndexedDB y almacenamiento del navegador tras su interfaz, simulacro «cambiar IndexedDB»
- [ ] 2.6 Informe `docs/auditoria/02-estudio.md` con hallazgos `AUD-WEB-NNN`

## 3. API y servidor

- [ ] 3.1 Rutas, métodos, códigos, errores e idempotencia de `api/` y `web/src/server`
- [ ] 3.2 Validación de entradas, autorización y secretos, comparación en tiempo constante
- [ ] 3.3 Redis: claves, caducidad, concurrencia; límites de uso y fallo de Redis
- [ ] 3.4 Duplicidad entre producción, desarrollo y pruebas; contenido de los registros
- [ ] 3.5 Capas y proveedores (D4): Vercel y Upstash solo en sus adaptadores; simulacros «pasar a Cloudflare Workers» y «cambiar Redis por otra base de datos», con ficheros afectados y esfuerzo
- [ ] 3.6 Informe `docs/auditoria/03-api.md` con hallazgos `AUD-API-NNN`

## 4. Seguridad del estudio y del despliegue

- [ ] 4.1 Inyección en el DOM y SVG subidos o generados
- [ ] 4.2 Importación de proyectos y ZIP: tamaños, rutas, datos malformados
- [ ] 4.3 Enlaces compartidos, cabeceras de `vercel.json` y datos guardados en el navegador
- [ ] 4.4 Secretos (`gitleaks` sobre el historial), `npm audit`, `npm outdated` y licencias
- [ ] 4.5 `semgrep` con `--metrics off`, revisando cada resultado
- [ ] 4.6 Informe `docs/auditoria/04-seguridad-estudio.md` con hallazgos `AUD-SEC-WEB-NNN`

## 5. `renderer`: arquitectura y calidad

- [ ] 5.1 Responsabilidades y acoplamiento de los módulos de `renderer/src`
- [ ] 5.2 `video_job.py` y `project_package.py`: tamaño y complejidad (`radon`), duplicidades, código muerto (`vulture`)
- [ ] 5.3 Hilos, procesos, cancelación y limpieza de temporales; manejo de errores y registros
- [ ] 5.4 Capas y proveedores (D4): FFmpeg, WebView2 y PyInstaller tras sus interfaces; simulacro de sustitución
- [ ] 5.5 Informe `docs/auditoria/05-renderer.md` con hallazgos `AUD-REN-NNN`

## 6. Seguridad del `renderer`

- [ ] 6.1 Paquete del proyecto: ZIP slip, bombas de compresión, rutas y tamaños, con pruebas manuales sobre paquetes preparados fuera del repositorio
- [ ] 6.2 SVG y XML: filtrado de `safe_svg.py`, entidades, referencias externas
- [ ] 6.3 FFmpeg: argumentos, rutas y textos del usuario en filtros
- [ ] 6.4 Servidor local, puente y WebView2: dirección, código, `Host`, métodos expuestos, navegación externa
- [ ] 6.5 Empaquetado y descarga de FFmpeg, firma, licencias; `bandit` y `pip-audit`
- [ ] 6.6 Informe `docs/auditoria/06-seguridad-renderer.md` con hallazgos `AUD-SEC-REN-NNN`

## 7. Contrato y coherencia

- [ ] 7.1 Formato del proyecto y del paquete: lo que escribe el estudio frente a lo que lee el `renderer`, versiones y `fixtures/`
- [ ] 7.2 Lógica repetida entre el estudio y el `renderer`
- [ ] 7.3 `openspec/specs` frente al código: requisitos incumplidos, sin especificar o contradictorios
- [ ] 7.4 `docs/` frente al comportamiento real y capturas desactualizadas
- [ ] 7.5 Informe `docs/auditoria/07-contrato-y-coherencia.md` con hallazgos `AUD-CON-NNN`

## 8. Pruebas, CI y publicación

- [ ] 8.1 Cobertura de ambos programas y partes críticas sin pruebas
- [ ] 8.2 Calidad de las pruebas: aserciones débiles, dependencia del orden o del reloj, datos repetidos
- [ ] 8.3 Workflows: permisos, acciones fijadas, `paths-ignore`, secretos y `release.yml`
- [ ] 8.4 Informe `docs/auditoria/08-pruebas-y-ci.md` con hallazgos `AUD-QA-NNN`

## 9. Rendimiento, robustez y accesibilidad

- [ ] 9.1 Peso del paquete web y carga inicial; re-pintados y memoria en una sesión larga de «Anotar»
- [ ] 9.2 IndexedDB (cuota, tamaño, migraciones) y marcador en directo sin conexión
- [ ] 9.3 `renderer`: tiempo, memoria y disco al generar un vídeo de referencia
- [ ] 9.4 Accesibilidad con `axe-core` y revisión manual con teclado y en móvil
- [ ] 9.5 Informe `docs/auditoria/09-rendimiento-y-accesibilidad.md` con hallazgos `AUD-PRF-NNN`

## 10. Informe general y trabajo resultante

- [ ] 10.1 `docs/auditoria/informe.md`: resumen, tabla de proveedores con el coste de cambiar cada uno, tabla de todos los hallazgos por severidad, duplicados fusionados; comprobar en `main` que siguen vigentes
- [ ] 10.2 Decidir cada Medio (corregir o aceptar con motivo) y agrupar los «corregir» por tema (D7); presentar la lista a la persona usuaria
- [ ] 10.3 Proponer un cambio OpenSpec por tema en `openspec/changes/`, con grupos de tareas por PR, y validarlos con `openspec validate --all --strict`
- [ ] 10.4 Crear una incidencia por grupo con `[OPUS]` o `[SONNET]`, etiquetas, enlaces, dependencias y criterio de terminado; añadirlas al tablero en `Ready` o `Backlog`
- [ ] 10.5 Enlazar en `informe.md` cada hallazgo con su cambio e incidencia
