# Tasks

Un solo grupo: una incidencia y un PR.

## 1. [SONNET] Corregir los sets anteriores

- [ ] 1.1 Dominio: `previousSetsProblem` (D4). Verificar con pruebas de los escenarios: 1-1 a 2-0 con el set 5 empezado (se rechaza), lo mismo con todos los sets (se admite), partido que deja de estar terminado (se admite), amistoso e incoherencia anterior a la corrección (no bloquea)
- [ ] 1.2 Extraer de `initial-state-form.ts` los campos de los sets anteriores (D3). Verificar que pasan las pruebas existentes y, a mano, que antes del primer set todo se ve y se guarda igual
- [ ] 1.3 «Corregir los sets anteriores» en `scoreboard-view.ts` (D1, D2, D5): visibilidad, botón «Corregir», avisos al pie y campos marcados, y vuelta a lo guardado al plegar. Verificar con pruebas lo que sea lógica pura y, a mano, los escenarios de la especificación; incluir que anotar un punto con el apartado abierto no borra lo escrito y que los atajos no actúan al escribir en los campos
- [ ] 1.4 Verificar a mano un proyecto que empieza en el set 5: corregir un resultado con el set en juego y comprobar la consola, la vista previa de «Diseño» con los sets anteriores activados y el marcador de partido terminado
- [ ] 1.5 Documentación: apartado nuevo y captura en `docs/documento-funcional.md` (y la frase que dice que, empezado el primer set, hay que deshacer su inicio), `docs/guia-de-uso.md` y `docs/problemas-frecuentes.md`. Verificar que los enlaces y la captura se ven
- [ ] 1.6 `npm test`, `npm run lint` y `npm run build` en `web/` sin errores

## Workflow follow-up

- Archivar el cambio tras fusionar el PR.
