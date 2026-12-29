# Proposal

## Why

Al importar en Windows un partido anotado desde Rotamos hay que buscar a mano el escudo de cada equipo y cargarlo, cuando Rotamos ya los tiene guardados: el del club y los de los rivales de federación y de liga.

## What Changes

- **Rotamos envía la dirección de los escudos** al crear el partido, si existen. Se siguen gestionando solo en Rotamos.
- **El marcador los guarda con el partido**, solo la dirección, y sirve la imagen a quien lo importa. Solo acepta direcciones del almacenamiento de cada club.
- **Al importar por código en Windows**, los proyectos nuevos llegan con los escudos puestos en «Equipos», como si se hubieran cargado a mano.
- **Al importar en un proyecto abierto** usando los nombres y colores importados, los equipos que no tienen escudo toman el importado. Un escudo ya puesto no se cambia.
- **Colores**: un equipo que llega con color lo conserva. Si no trae ninguno, como el rival, toma los de su escudo.

Sin escudos, o si no se pueden descargar, todo funciona como hasta ahora.

La parte de Rotamos se hace en su repositorio: [incidencia-rotamos.md](incidencia-rotamos.md).

Fuera de esta propuesta: ver los escudos al anotar o al seguir el partido, que el programa los actualice después de importar, llevar a Rotamos los que se carguen en Windows, patrocinadores, alineaciones y guardar a más resolución los escudos de los rivales.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `club-integration`: escudos al crear un partido y cómo se sirven.
- `project-import-export`: escudos al importar por código, en proyectos nuevos y en el abierto.

## Impact

- `web/src/server/`: contrato de creación, registro de edición, una ruta nueva para la imagen y una variable de entorno.
- `api/`: un fichero de ruta nuevo.
- `web/src/services/` y `web/src/components/`: importación por código. Hace falta publicar otra versión del programa de Windows.
- `docs/despliegue.md`, `documento-funcional.md`, `guia-de-uso.md`, `problemas-frecuentes.md` y capturas.
- El formato de los proyectos no cambia.
