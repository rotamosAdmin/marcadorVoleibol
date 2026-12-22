# Tasks

Un solo grupo, una incidencia y un PR. El PR actualiza en el mismo cambio `docs/documento-funcional.md`, las capturas afectadas y, si les afecta, `docs/guia-de-uso.md` y `docs/problemas-frecuentes.md`. El `.exe` no se regenera hasta que se pida.

## 1. Paneles unidos a su botón y campo con línea

- [x] 1.1 En `web/src/styles/shell.css`, la rejilla ancha de `.menu` usa `repeat(var(--menu-columns, 3), minmax(0, 1fr))`, y `createDisputedView` pone `--menu-columns` a 3 o a 4 según esté visible «N vídeos en cola», en la suscripción que ya lo muestra u oculta (D1); `.menu.home` sigue con dos columnas
- [x] 1.2 Sustituir `.menu > .panel:last-child` por `.menu > button[aria-expanded]:last-of-type + .panel` para cuadrar la esquina superior derecha bajo el último botón desplegable (D2), y actualizar el comentario
- [x] 1.3 En `web/src/styles/components.css`, apagar la línea solo en `.menu.home` (D3) y actualizar el comentario; comprobar que el selector del archivo ZIP sigue sin línea
- [x] 1.4 Prueba de `disputed-view` (por rol y nombre, sin clases de presentación): `--menu-columns` vale 3 sin trabajos y 4 con trabajos en la cola, y vuelve a 3 al vaciarse
- [x] 1.5 Comprobar en la aplicación, a 1280 px, en claro y oscuro: «Importar proyecto» y «Abrir proyecto existente» desplegados, con y sin «N vídeos en cola», sin recortes y con el panel bajo su botón; a 375 px, igual que antes; en la portada web, «Seguir un partido» igual que antes y su campo sin línea; «Código o enlace del partido» con la línea, el anillo al enfocarlo y la línea roja con un código no válido
- [x] 1.6 Documentación: en `docs/documento-funcional.md`, «4.2 Inicio» indica que con «N vídeos en cola» los cuatro botones van en fila; revisar `docs/guia-de-uso.md` y `docs/problemas-frecuentes.md`. Repetir las capturas de partidos disputados con un panel abierto que cambien (al menos `exe-03-importar.png`, `exe-35-importar-codigo-no-valido.png`, `exe-36-importar-codigo-encontrado.png`, `exe-37-importar-por-sets.png`, `exe-02-inicio-sin-proyectos.png`, `exe-38-lista-proyectos.png`, `exe-40-lista-zip-exportado.png` y `exe-50-lista-proyecto-danado.png`; cómo, en `docs/desarrollo.md`)
- [x] 1.7 `npm test`, `npm run lint` y `npm run build` en `web/`

## Workflow follow-up

- Archivar el cambio cuando la incidencia esté fusionada.
