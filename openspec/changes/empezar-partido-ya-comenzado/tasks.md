# Tasks

Cada grupo es una incidencia y un PR. El 2 y el 3 dependen del 1. Entre el 1 y el 2 hay que **publicar un programa de Windows** que incluya el 1 (D6). El 3 va antes que el 2, para que ningún partido se pueda empezar así sin verse bien después.

## 1. Dominio, nube e importación

- [x] 1.1 `initialState` opcional en `LiveMatch` y `CloudMatch`, `liveLog` y crear un partido desde un punto de partida (D1); prueba de que un partido desde el principio se guarda igual que antes
- [x] 1.2 Validación con `validateInitialState`; pruebas de set ganado, partido decidido, todos los sets, set que no existe y amistoso empatado
- [x] 1.3 Cambiar el punto de partida sin nada anotado, y solo los sets anteriores con algo anotado (D3); pruebas con dorsales puestos y con un partido que habría terminado
- [x] 1.4 Rotación desde un set empezado: pruebas de saque propio y del rival
- [x] 1.5 Lector de la nube: aceptar, rechazar lo incoherente (D1) y leer los partidos anteriores
- [x] 1.6 La nube rechaza un envío que pierde el punto de partida (D6); pruebas de contrato
- [x] 1.7 Importar en Windows el partido entero, el set en que se empezó y uno posterior, con y sin resultados anteriores
- [x] 1.8 `docs/despliegue.md` y, si cambia algo del paquete, `docs/formato-proyecto.md`

## 2. Formulario y ajustes

Requisito: publicado un programa de Windows con el grupo 1, y el grupo 3 fusionado.

- [ ] 2.1 Separar de `initial-state-form.ts` los campos de set, puntos y tiempos muertos, sin cambiar la pantalla de Windows
- [ ] 2.2 «El partido ya ha empezado» en el formulario, con «Saca ahora» (D2); pruebas de la pantalla
- [ ] 2.3 Errores: motivo, campos marcados y foco en el primero
- [ ] 2.4 Ventana de los dorsales al empezar a mitad de set: texto y orden de las posiciones
- [ ] 2.5 «Punto de partida» en los ajustes (D3); pruebas de las dos situaciones
- [ ] 2.6 Comprobar 360 × 640 y 390 × 844, claro y oscuro, teclado y lector de pantalla
- [ ] 2.7 `documento-funcional.md`, `guia-de-uso.md` (con cuándo conviene el relevo), `problemas-frecuentes.md` y capturas
- [ ] 2.8 A mano, en un móvil: empezar en el set 2 a mitad, seguirlo desde otro y terminarlo

## 3. Seguir, resultado y estadísticas

- [ ] 3.1 `firstSet` en el resumen y números de los sets al seguir (D4); prueba con un resumen anterior
- [ ] 3.2 Ventana de fin de partido y lista de partidos con sets sin puntos
- [ ] 3.3 `matchStats` con sets sin datos, tanteo de partida y duraciones omitidas (D5), compartiendo código con `project-stats.ts`
- [ ] 3.4 Pantalla de estadísticas, imagen y PDF; pruebas con y sin resultados anteriores
- [ ] 3.5 `documento-funcional.md`
