# code-audit Specification

## Purpose

Auditar el código con un método repetible: área por área, sin tocarlo, con hallazgos en un formato común y priorizados, y convertir lo que hay que corregir en cambios OpenSpec e incidencias del tablero. Comprueba además que la arquitectura sigue en capas sencillas e independiente de proveedores como Vercel, Redis, IndexedDB, FFmpeg o WebView2.

## Requirements

### Requirement: Áreas de la auditoría
La auditoría MUST cubrir todo el código y la configuración del repositorio, repartidos en las ocho áreas de `design.md` (D4), que se revisan y entregan por separado. Cada área MUST revisar, como mínimo, su lista de comprobación. Todo fichero que no sea documentación, captura, fuente o binario de terceros MUST tener un área asignada.

#### Scenario: Fichero sin área
- **WHEN** al preparar la auditoría aparece un fichero de código o de configuración que no encaja en ninguna área
- **THEN** se asigna explícitamente a la más cercana en el inventario, y el informe de esa área lo cubre

#### Scenario: Área sin hallazgos
- **WHEN** un área no encuentra nada que corregir
- **THEN** su informe lo dice, enumera lo que se revisó y con qué herramientas, y el área se da por terminada

### Requirement: Arquitectura de capas
La auditoría MUST comprobar que el estudio, la API y el `renderer` siguen una arquitectura de capas sencilla: el dominio y los casos de uso MUST NOT depender de ningún proveedor (plataforma de despliegue, base de datos, almacenamiento del navegador, FFmpeg, WebView2), y cada proveedor MUST quedar detrás de una interfaz propia del proyecto, implementada por un adaptador pequeño. Que un proveedor se filtre fuera de su adaptador MUST registrarse como hallazgo.

#### Scenario: Dominio con dependencias de infraestructura
- **WHEN** un módulo del dominio importa algo del DOM, del almacenamiento del navegador, de la red o de la plataforma
- **THEN** se registra como hallazgo de arquitectura

#### Scenario: Capas sin sobrecarga
- **WHEN** una abstracción solo tiene una implementación y no aísla a ningún proveedor ni facilita las pruebas
- **THEN** se registra como hallazgo Bajo de complejidad innecesaria: las capas deben ser las justas

### Requirement: Coste de cambiar de proveedor
Para cada proveedor externo, el informe de su área MUST enumerar los ficheros que habría que cambiar para sustituirlo y estimar el esfuerzo (S, M o L). Un esfuerzo L, o cambios fuera del adaptador, MUST registrarse como hallazgo con la recomendación para reducirlo.

#### Scenario: Cambiar de plataforma de despliegue
- **WHEN** se evalúa pasar la API de Vercel a otra plataforma de funciones, como Cloudflare Workers
- **THEN** el informe dice qué ficheros dependen de Vercel y, si alguno está fuera de la capa de entrada (por ejemplo, la lógica de la API usa tipos o cabeceras de Vercel), lo registra como hallazgo con la recomendación de llevarlo al adaptador

#### Scenario: Cambiar de base de datos
- **WHEN** se evalúa sustituir Redis por otra base de datos
- **THEN** el informe comprueba que la API solo usa una interfaz de almacenamiento propia, que hay un adaptador por almacén y que las pruebas pasan con un almacén en memoria; si la lógica usa órdenes de Redis directamente, es un hallazgo

### Requirement: La auditoría no cambia el código
Las incidencias de auditoría MUST NOT modificar ficheros de `web/`, `api/`, `renderer/`, `.github/`, `fixtures/` ni `vercel.json`, ni añadir dependencias. Solo MUST escribir en `docs/auditoria/` y en `openspec/changes/`. Las herramientas de análisis MUST ejecutarse sin quedar instaladas en el proyecto.

#### Scenario: Corrección evidente
- **WHEN** durante la revisión se encuentra un error de una línea fácil de corregir
- **THEN** se registra como hallazgo y se corrige en la incidencia que genere, no en la de auditoría

#### Scenario: Herramienta de análisis
- **WHEN** se ejecuta una herramienta que no está en el proyecto, como un detector de duplicados o un auditor de dependencias
- **THEN** se lanza de forma temporal y, al terminar, `git status` solo muestra cambios en `docs/auditoria/` y `openspec/changes/`

### Requirement: Formato de los hallazgos
Cada hallazgo MUST tener: un identificador único con el prefijo del área (`AUD-<ÁREA>-<NNN>`), un título breve, la severidad, la categoría, la evidencia (fichero y línea, o la orden y su salida), el impacto, la recomendación, una estimación del esfuerzo (S, M o L) y la decisión propuesta (corregir, aceptar el riesgo o descartar). Un hallazgo MUST NOT basarse en suposiciones: si no se ha podido confirmar, MUST marcarse como «por confirmar» y decir qué falta para confirmarlo.

#### Scenario: Hallazgo con evidencia
- **WHEN** se detecta lógica repetida en dos módulos
- **THEN** el hallazgo cita los dos ficheros con sus líneas y explica qué tienen en común

#### Scenario: Hallazgo sin confirmar
- **WHEN** se sospecha de una vulnerabilidad que no se ha podido reproducir
- **THEN** el hallazgo queda «por confirmar», con lo que habría que probar, y no genera incidencia hasta confirmarse

#### Scenario: Secreto encontrado
- **WHEN** un hallazgo trata de un secreto o token en el repositorio o en su historial
- **THEN** el informe indica dónde está y de qué tipo es, pero MUST NOT copiar su valor

### Requirement: Escala de severidad
Cada hallazgo MUST clasificarse en una de estas severidades, según los criterios de `design.md`: Crítica, Alta, Media, Baja o Informativa. Para los de seguridad, la severidad MUST considerar quién puede aprovecharlo (cualquiera en internet, quien recibe un enlace, quien abre un fichero importado o solo quien ya tiene el equipo) y qué consigue.

#### Scenario: Vulnerabilidad explotable desde internet
- **WHEN** cualquiera puede alterar un marcador en directo ajeno sin su código de control
- **THEN** el hallazgo es Crítico

#### Scenario: Mejora de estilo
- **WHEN** un módulo podría leerse mejor sin que haya un error ni un riesgo
- **THEN** el hallazgo es Bajo o Informativo

### Requirement: Informes de la auditoría
Cada área MUST entregar su informe en `docs/auditoria/<NN>-<área>.md`, con el alcance revisado, las herramientas y órdenes ejecutadas (con su versión), un resumen por severidad y la lista de hallazgos. Al terminar todas las áreas MUST existir `docs/auditoria/informe.md` con el resumen general, la tabla de todos los hallazgos ordenada por severidad, los hallazgos que se repiten entre áreas fusionados en uno y, para cada hallazgo que se corrige, el cambio OpenSpec y la incidencia que lo recogen.

#### Scenario: Informe de un área
- **WHEN** se fusiona el PR de un área
- **THEN** `docs/auditoria/` contiene su informe con el formato común y los hallazgos ordenados por severidad

#### Scenario: Hallazgo en dos áreas
- **WHEN** el área del estudio y la de seguridad encuentran el mismo problema
- **THEN** el informe general lo muestra una sola vez y cita los dos identificadores

### Requirement: Qué hallazgos se corrigen
Los hallazgos Críticos y Altos MUST corregirse. Los Medios MUST corregirse o aceptarse con un motivo escrito en el informe general. Los Bajos e Informativos MAY quedarse solo en el informe.

#### Scenario: Riesgo aceptado
- **WHEN** se decide no corregir un hallazgo Medio
- **THEN** el informe general explica por qué y no se abre incidencia

#### Scenario: Hallazgo bajo
- **WHEN** un hallazgo es Bajo
- **THEN** puede quedarse solo en el informe, o agruparse con otros en un cambio si se decide corregirlo

### Requirement: Formato de las incidencias de corrección
Cada incidencia generada MUST llevar `[OPUS]` o `[SONNET]` en el título, las etiquetas que correspondan (`bug`, `enhancement`, `testing`, `documentation`, `web`, `renderer`…), el enlace al cambio OpenSpec y a su grupo de `tasks.md`, los identificadores de los hallazgos que resuelve, sus dependencias y el criterio de terminado. MUST quedar en `Ready` si no depende de nada abierto, o en `Backlog` si sí.

#### Scenario: Incidencia con dependencia
- **WHEN** la corrección de un grupo necesita que antes se fusione otro
- **THEN** su incidencia dice «Depende de: #N» y queda en `Backlog` hasta que la otra se cierre

### Requirement: Los hallazgos generan cambios e incidencias
Todo hallazgo con decisión «corregir» MUST acabar recogido en un cambio OpenSpec propuesto en `openspec/changes/` (propuesta, especificaciones, diseño y tareas por grupos) y en incidencias del tablero, una por grupo de tareas.

#### Scenario: Hallazgo crítico de seguridad
- **WHEN** un área confirma un hallazgo Crítico de seguridad
- **THEN** en esa misma conversación se abre su incidencia, con la etiqueta `bug`, y se avisa a la persona usuaria, sin esperar al informe general

#### Scenario: Hallazgos relacionados
- **WHEN** varios hallazgos Medios afectan al mismo módulo
- **THEN** se agrupan en un único cambio OpenSpec, con un grupo de tareas por cada parte que se pueda fusionar por separado

#### Scenario: Comportamiento visible
- **WHEN** la corrección de un hallazgo cambia una pantalla, un aviso o un comportamiento visible
- **THEN** el cambio OpenSpec incluye el delta de la especificación afectada y la incidencia pide actualizar la documentación en el mismo PR
