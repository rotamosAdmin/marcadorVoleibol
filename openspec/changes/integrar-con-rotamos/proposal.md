# Proposal

## Why

Rotamos, la aplicación de gestión de clubes, ya sabe qué partidos hay, quién juega y qué familias los siguen, pero quien anota en el marcador escribe los equipos a mano y pasa el código por su cuenta. Además, lo anotado se borra de la nube a los 30 días y el club lo pierde.

## What Changes

- **API para aplicaciones autorizadas**: Rotamos crea un partido con los equipos ya puestos y consulta cómo va, con una credencial propia de cada club.
- **Partido preparado**: al abrir el enlace de un partido que nadie ha empezado, sale el formulario de siempre con los datos rellenos, en lugar de «Tomar el control».
- **Partido ya empezado**: el mismo enlace lleva al relevo que ya existe, con su confirmación.
- **Resultado y cronología** en un formato estable, para que Rotamos los guarde. Sin dorsales.
- **Límites propios** para estas aplicaciones, separados de los del público. El tope diario del público baja de 60 a 50 partidos para que quepan los dos en la base de datos.

La integración es **opcional por club**. Se activa en los ajustes de cada club en Rotamos y viene desactivada; sin credencial, el marcador no acepta sus peticiones. Quien usa el marcador sin Rotamos no nota ningún cambio.

La parte de Rotamos (ajuste por club, botones «Anotar» y «Seguir en directo», y guardado) se hace en su repositorio: [incidencias-rotamos.md](incidencias-rotamos.md).

Fuera de esta propuesta: dorsales y convocatoria, estadísticas por deportista, seguir el partido desde la web pública del club, cuentas en el marcador y crear proyectos de Windows desde Rotamos.

## Capabilities

### New Capabilities

- `club-integration`: crear y consultar partidos desde la aplicación de un club autorizado.

### Modified Capabilities

- `live-scoring`: abrir el enlace de un partido preparado que nadie ha empezado.
- `live-sharing`: límites propios para las aplicaciones autorizadas.

## Impact

- `web/src/server/`: rutas nuevas, credenciales y límites. `GET /api/matches/<id>` pasa a responder con datos; las versiones anteriores de la web lo siguen entendiendo.
- `api/`: dos ficheros de ruta nuevos.
- `web/src/app/`: formulario inicial y apertura del enlace de edición.
- Vercel: una variable de entorno nueva.
- `docs/despliegue.md`, `documento-funcional.md`, `guia-de-uso.md`, `problemas-frecuentes.md` y capturas.
- El programa de Windows y el formato de los proyectos no cambian.
