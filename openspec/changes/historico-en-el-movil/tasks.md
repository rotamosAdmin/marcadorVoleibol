# Tasks

Un grupo, una incidencia y un PR. Antes, archivar `ordenar-api-en-directo` (el requisito de `live-sharing` que se modifica aquí lo añade ese cambio). El PR actualiza `docs/documento-funcional.md` (con captura), `docs/guia-de-uso.md` y `docs/problemas-frecuentes.md`.

Incidencia: se crea al aprobar la propuesta.

## 1. Histórico en el móvil

- [ ] 1.1 `CloudLink.gone` opcional (D1); prueba: un partido guardado sin el campo se lee igual
- [ ] 1.2 `availableMatches` devuelve `{ active, history }`, marca y guarda los `gone` y no comprueba los ya marcados (D1); pruebas: un `gone` pasa al histórico y no se borra, sin conexión y con 429 no cambia nada, uno ya marcado no llama a `checkMatch`
- [ ] 1.3 Plegado «Histórico» en `live-match-list.ts` con fecha, nombre, resultado, descargar y eliminar, ordenado por `updatedAt` (D2); sin «Continuar» ni compartir el enlace; oculto si está vacío
- [ ] 1.4 Pantalla de anotar con `gone`: abre el final sin enviar ni pedir nada a la nube y sin anotar (D3); prueba con un cliente que falla si se le llama
- [ ] 1.5 Eliminar un `gone` solo del dispositivo, sin red, con su confirmación (D4); prueba sin conexión
- [ ] 1.6 Comprobación en el móvil: un partido borrado de la nube pasa al histórico, abre su final y se descarga
- [ ] 1.7 Documentación: «Histórico» en `docs/documento-funcional.md` con su captura; `docs/guia-de-uso.md`; en `docs/problemas-frecuentes.md`, que el histórico se pierde en una ventana privada o al borrar los datos del navegador, y que conviene una ventana normal (D5)
- [ ] 1.8 `npm test`, `npm run lint` y `npm run build` en `web/`
