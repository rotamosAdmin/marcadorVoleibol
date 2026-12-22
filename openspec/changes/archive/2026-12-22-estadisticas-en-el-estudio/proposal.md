# Proposal

## Why

Al terminar un partido anotado en el móvil, «Estadísticas» enseña la fecha, las duraciones, el resultado y la cronología de cada set, y se comparte como imagen o PDF. Un partido anotado en la aplicación de Windows sobre su vídeo no tiene nada parecido, aunque el proyecto guarda los mismos eventos. Además, en la aplicación es habitual llevar un proyecto por set (un vídeo de 30 minutos como máximo por set), de modo que el partido entero queda repartido entre varios proyectos y ninguno tiene la cronología de todos los sets.

## What Changes

- **«Estadísticas» en el proyecto**: la pestaña «Marcador» MUST ofrecer «Estadísticas» en cuanto el proyecto tenga algún punto. Abre la misma pantalla que al anotar en directo (fecha, hora, duración, resultado y, por cada set, duración, tanteo final y cronología) con «Volver», que regresa a «Marcador», y «Compartir» con «Compartir imagen» y «Compartir PDF».
- **Un set o el partido entero**: se elige qué generar. Cada set del proyecto con algún punto se puede generar solo; «Partido entero» solo se ofrece si el proyecto llega al final del partido (su último set lo termina).
- **Partido llevado set a set**: si el proyecto no empieza en el set 1, al elegir «Partido entero» se pregunta, por cada set anterior, qué proyecto guardado lo tiene. La aplicación propone el que encaja (mismos equipos y mismo resultado) y se puede cambiar o dejar «Sin datos».
- **Sets sin datos**: si no se elige proyecto para alguno de esos sets, se avisa antes de generar que solo los sets con datos tendrán su cronología; los demás aparecen solo con su resultado (el que guarda el estado inicial del proyecto) y sin duración.
- **Datos del vídeo, no de la hora del clic**: en la aplicación las duraciones salen del tiempo de vídeo de los eventos; la fecha y la hora, de «Partido». En un proyecto importado de la nube cuyos eventos aún no tienen tiempo de vídeo, se usa la hora real a la que se anotaron, como en el móvil.
- **Sin publicar nada**: las estadísticas se calculan en el equipo, sin conexión y sin enviar nada a la nube. No hay «Compartir historial».

Fuera de esta propuesta:
- Guardar las estadísticas dentro del proyecto o en el ZIP: se calculan cada vez.
- Unir proyectos en uno o cambiar cómo se importa un partido de la nube.
- Proyectos de sets con los equipos cambiados de lado (A del uno es B del otro): no se proponen; se pueden elegir igualmente.
- Cambiar «Estadísticas» de «Anotar» y «Seguir».

## Capabilities

### New Capabilities

- `project-statistics`: estadísticas de un proyecto del estudio: cuándo se ofrecen, elegir un set o el partido entero, elegir los proyectos de los sets anteriores, aviso de sets sin datos, de dónde salen fechas y duraciones, y compartir.

### Modified Capabilities

Ninguna. La pantalla y la imagen y el PDF compartidos siguen los requisitos de `live-scoring` («Estadísticas del partido», «Cronología de un set», «Set deslizante», «Compartir el resultado», «Tema de la imagen compartida»), que no cambian.

## Impact

- `web/src/domain/match-stats.ts`: hoy calcula a partir de un partido en directo (`ScoredMatch`) y con `recordedAt`. Pasa a aceptar el registro de un proyecto, a medir con el tiempo de vídeo cuando lo hay y a combinar varios proyectos y sets sin datos.
- `web/src/components/match-stats-screen.ts` y `web/src/app/share-menu.ts`: se reutilizan; un set sin cronología se dibuja solo con su resultado, también en la imagen y en el PDF.
- `web/src/app/scoreboard-view.ts` (botón), `web/src/app/routes.ts` (nueva dirección `#/proyecto/<id>/estadisticas`) y un diálogo nuevo para elegir set y proyectos.
- `web/src/storage/project-repository.ts`: leer los demás proyectos guardados para proponerlos.
- El formato del proyecto, el del paquete y el `renderer` no cambian.
- Documentación: `docs/documento-funcional.md`, `docs/guia-de-uso.md` y capturas nuevas de `docs/capturas/` (botón, diálogo de proyectos y pantalla de estadísticas en el `.exe`); `docs/problemas-frecuentes.md` si les afecta.
