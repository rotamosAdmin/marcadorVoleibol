# Proposal

## Why

VolleyScore ha crecido deprisa —más de 60 cambios archivados en pocas semanas— y el código se ha escrito incidencia a incidencia, sin una revisión de conjunto. Antes de seguir añadiendo funciones conviene saber en qué estado está: si la arquitectura del estudio, de la API y del `renderer` sigue siendo limpia, si hay lógica repetida o muerta, si hay huecos de seguridad (entradas que no se validan, ficheros importados, la API pública de los marcadores en directo, el servidor local del `.exe`, las dependencias) y si las pruebas y la CI protegen lo que deben. Una auditoría hecha con método, área por área, da una lista de hallazgos con prioridad y convierte lo que hay que corregir en trabajo planificado en el tablero.

## What Changes

- **Auditoría completa, por áreas**: se revisan, cada una en su incidencia y su conversación:
  - Arquitectura y calidad del estudio (`web/src`: `app`, `components`, `domain`, `services`, `storage`, `import`, `export`, `styles`).
  - API y servidor (`api/`, `web/src/server`): diseño, validación, errores, almacenamiento en Redis y límites de uso.
  - Seguridad del estudio y del despliegue: datos importados, SVG y escudos, enlaces para compartir, cabeceras y configuración de Vercel, secretos, dependencias de npm.
  - Arquitectura y calidad del `renderer` (`renderer/src`).
  - Seguridad del `renderer`: paquete del proyecto, SVG, FFmpeg, servidor local, puente con la ventana, dependencias de Python y binarios incluidos.
  - Contrato entre el estudio y el `renderer`, y coherencia entre especificaciones, documentación y código.
  - Pruebas, CI y publicación.
  - Rendimiento, robustez y accesibilidad.
- **Arquitectura de capas sencilla e independiente de proveedores**: se comprueba que el dominio y los casos de uso no dependen de Vercel, Upstash Redis, IndexedDB, FFmpeg ni WebView2, que cada proveedor está detrás de una interfaz propia con un adaptador pequeño, y cuánto costaría cambiar cada uno (por ejemplo, de Vercel a Cloudflare o de Redis a otra base de datos). Lo que obligue a tocar mucho código es un hallazgo.
- **Informe con un formato común**: cada área deja sus hallazgos en `docs/auditoria/`, con identificador, severidad, evidencia (fichero y línea), impacto y recomendación; un informe general los resume y los prioriza.
- **Los hallazgos se convierten en trabajo**: lo que requiere corrección genera cambios OpenSpec propuestos en `openspec/changes/` y sus incidencias en el tablero, con `[OPUS]` o `[SONNET]`, dependencias y columna. Un hallazgo crítico de seguridad abre su incidencia en cuanto se confirma, sin esperar al cierre.
- **La auditoría no toca el código**: solo lee, ejecuta herramientas de análisis y escribe informes. Las correcciones se hacen después, en sus propias incidencias.
- **Método repetible**: la nueva especificación `code-audit` describe cómo se audita, para poder repetir la auditoría más adelante con los mismos criterios.

Fuera de esta propuesta:
- Corregir los hallazgos: van en los cambios que la auditoría genere.
- Añadir herramientas nuevas a la CI o como dependencias del proyecto: si la auditoría lo recomienda, será un hallazgo más.
- Pruebas de intrusión contra la web publicada (`marcador.rotamos.es`) o la infraestructura de Vercel y Upstash: se audita el código y la configuración del repositorio, no los sistemas en marcha.
- Regenerar el `.exe` o publicar versiones.

## Capabilities

### New Capabilities

- `code-audit`: cómo se audita el código de VolleyScore: áreas, criterios de severidad, formato de los hallazgos y del informe, y cómo los hallazgos se convierten en cambios OpenSpec e incidencias.

### Modified Capabilities

Ninguna. La auditoría no cambia el comportamiento de la aplicación ni de la web.

## Impact

- Nuevos documentos en `docs/auditoria/`: un informe por área y un informe general.
- Nuevos cambios en `openspec/changes/` y nuevas incidencias en el tablero (proyecto 2 de `rotamosAdmin`), según lo que se encuentre.
- Sin cambios en `web/`, `api/`, `renderer/`, la CI ni el formato del proyecto. Los PR de la auditoría solo tocan `docs/` y `openspec/`, así que la CI de código no se lanza; sí la validación de OpenSpec.
- Las herramientas de análisis se ejecutan sin instalarlas en el proyecto (`npx`, entorno virtual temporal), para no alterar `package.json` ni `requirements*.txt`.
