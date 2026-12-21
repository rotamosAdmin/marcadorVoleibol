# Tasks

Cada grupo es una incidencia y un PR. El grupo 2 depende del 1. Todo PR que cambie algo visible actualiza `docs/documento-funcional.md` y, si les afecta, `docs/guia-de-uso.md` y `docs/problemas-frecuentes.md`, con sus capturas. El `.exe` no se regenera hasta que se pida.

## 1. [OPUS] Cálculo de las estadísticas de un proyecto

- [ ] 1.1 Partir `matchStats` en `collectSets(steps, clock)` y el envoltorio del directo (D1); las pruebas actuales de `match-stats.test.ts` pasan sin cambios
- [ ] 1.2 `projectSetStats(project)` con el reloj de D3: vídeo si el primer punto y el cierre tienen tiempo, `recordedAt` si falta alguno y hay `liveSource`, y `null` si no. Pruebas: anotado sobre el vídeo (2:10 → 27:36 = 25:26 aunque `recordedAt` diga otra cosa), importado sin situar, mezclado sin `liveSource`
- [ ] 1.3 Estado inicial a mitad de set: la cronología empieza con una columna `correction` con el tanteo de partida. Prueba con el set 3 empezado 8-5
- [ ] 1.4 `SetStats.missing` y `combineStats(main, picks)` (D2, D4, D6): sets sin datos con tanteo de `previousSets.results` o sin tanteo con `won`, resultado en sets correcto en ambos casos, duración total sumada o `null` si falta alguna. Pruebas: 3-1 con todo elegido, con el set 2 sin datos, con nada elegido y con `won`
- [ ] 1.5 Opciones del botón: sets con algún punto y «Partido entero» solo si `currentState(...).finished`; abrir directo si solo hay un set. Pruebas: set 2 que no termina, set 4 que termina, sets 1-3 ganados 3-0, amistoso terminado
- [ ] 1.6 Candidatos y propuesta para cada set anterior (D7), y el aviso de resultado distinto («Acabó 25-19, no 25-21»). Pruebas: propuesta única, dos que encajan (nada propuesto), ninguno, `won`
- [ ] 1.7 `npm test`, `npm run lint` y `npm run build` en `web/`

## 2. [OPUS] Botón, elección y pantalla de estadísticas en el estudio

- [ ] 2.1 Ruta `#/proyecto/<id>/estadisticas` con `?set=N` o `?partido&s1=…` (D8) en `routes.ts`, con pruebas en `routes.test.ts`; un proyecto elegido que ya no existe cuenta como «Sin datos»
- [ ] 2.2 Botón «Estadísticas» con icono en «Marcador», solo con algún punto
- [ ] 2.3 Diálogo de set o «Partido entero» y, si el proyecto no empieza en el set 1, el de los proyectos de cada set anterior con «Sin datos» y la nota de resultado distinto; «Cancelar» deja en «Marcador»
- [ ] 2.4 Aviso de sets sin datos que nombra cuáles, con seguir y volver a la elección; sin aviso si todos tienen proyecto
- [ ] 2.5 Cabecera resuelta fuera de la pantalla (D5): «Partido» del proyecto en el estudio, sin fecha ni hora si están vacías; el directo se ve igual que antes
- [ ] 2.6 Tarjeta de set sin datos en la pantalla, la imagen y el PDF (D4), y sin duración total si falta alguna
- [ ] 2.7 Compartir sin «Compartir historial» (D9); «Volver» a «Marcador». Comprobar en el `.exe` que imagen y PDF se guardan en el equipo
- [ ] 2.8 Comprobar sin conexión y que los proyectos usados no cambian su fecha de modificación
- [ ] 2.9 Comprobar a mano en el `.exe` un partido de 4 sets llevado en 4 proyectos: todo elegido, uno sin datos y ninguno; y un proyecto con el partido entero
- [ ] 2.10 `docs/documento-funcional.md`: botón, elección de set o partido entero, proyectos de los sets anteriores, aviso y sets sin datos
- [ ] 2.11 `docs/guia-de-uso.md`: cómo sacar las estadísticas de un partido llevado set a set
- [ ] 2.12 `docs/problemas-frecuentes.md`: proyecto que no se propone (equipos cambiados de lado o resultado distinto) y set sin duración
- [ ] 2.13 Capturas nuevas en `docs/capturas/` desde el `.exe` (botón en «Marcador», diálogo de proyectos, aviso y pantalla con un set sin datos), según `docs/desarrollo.md`
- [ ] 2.14 `npm test`, `npm run lint` y `npm run build` en `web/`
