# Proposal

## Why

En la pantalla de partidos disputados, que es la portada del `.exe`, los paneles que despliegan «Importar proyecto» y «Abrir proyecto existente» no se ven como una prolongación de su botón:

- Con «Importar proyecto» desplegado, la esquina superior derecha del panel está redondeada justo bajo el botón, y entre los dos queda un recorte del color del fondo.
- Con «N vídeos en cola» visible hay cuatro botones, pero la fila tiene tres columnas: «Abrir proyecto existente» cae en una cuarta columna añadida fuera de ellas, y su panel se abre bajo los tres primeros, desplazado a la izquierda y sin tocar el botón.

Además, el campo «Código o enlace del partido» de «Importar proyecto» no lleva la línea fina azul que tienen los demás campos de texto, así que no se ve dónde escribir.

Lo observado en el código:

- `.menu` tiene siempre tres columnas en pantallas anchas (`repeat(3, …)`), y todos los botones van en la fila 1: un cuarto botón abre una columna implícita, y el panel (`grid-column: 1 / -1`) solo cubre las tres explícitas.
- El panel solo cuadra su esquina superior derecha si es el último hijo de `.menu` (`.panel:last-child`), pero detrás de él va siempre el enlace «Patrocinadores», aunque esté oculto. Ningún panel la cuadra nunca.
- `.menu` apaga la línea de los campos (`--field-line: none`), pensada para la portada web.

## What Changes

- En pantallas anchas, la fila tiene tantas columnas como botones visibles: tres, o cuatro con «N vídeos en cola». El panel abierto ocupa siempre el ancho de toda la fila.
- La esquina del panel que queda bajo el botón abierto se cuadra cuando el botón está en un extremo de la fila, para que botón y panel formen un solo bloque sin recortes. «Abrir proyecto existente», el último, se ve así con tres o con cuatro botones.
- Los campos de texto del panel «Importar proyecto» llevan en reposo la línea fina azul, con el foco y el error de siempre. La portada web («Seguir un partido») no cambia.
- En el móvil no cambia nada: los botones van uno bajo otro y cada panel ya va pegado al suyo.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `app-home`: el requisito «Bloques desplegados» pide que el panel quede bajo su botón y sin recortes en la esquina, con cualquier número de botones en la fila.
- `interface-design`: el requisito «Campos editables visibles» incluye los campos del panel «Importar proyecto».

## Impact

- `web/src/styles/shell.css`: columnas de `.menu` según los botones visibles y esquina cuadrada del panel bajo el botón del extremo.
- `web/src/app/disputed-view.ts`: si hace falta, indicar a la fila cuántos botones hay cuando aparece o desaparece «N vídeos en cola».
- `web/src/styles/components.css`: devolver la línea a los campos de «Importar proyecto» sin dársela a la portada web.
- Documentación: `docs/documento-funcional.md` («4.2 Inicio») y las capturas de partidos disputados con un panel abierto.
- Sin cambios en los datos, en la importación ni en el renderer.
