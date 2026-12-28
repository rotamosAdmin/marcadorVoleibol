# Tasks

Cada grupo es una incidencia y un PR. Los grupos 2, 4 y 5 dependen del 1; el 3, del 2. Antes de fusionar el 2 hay que publicar un programa de Windows con el 1 (`design.md`, Migration Plan). Cada grupo actualiza la documentación y las capturas en su mismo PR.

## 1. Dominio y formato

- [x] 1.1 `court-rotation.ts`: validar, rotar, cambiar y saber quién está en el campo (D2, D3); pruebas con las seis rotaciones, con y sin líbero, sacando y recibiendo
- [x] 1.2 Eventos `lineup` y `substitution`, y `serviceError` en el punto (D1); `replay` con la rotación en el estado del set; pruebas de deshacer, corregir marcador y saque, eliminar un punto intermedio y eventos incoherentes
- [x] 1.3 Textos de los eventos nuevos donde se listan y `apply-scoreboard.ts` al intercambiar equipos; pruebas
- [x] 1.4 `cloud-match.ts` valida los datos nuevos y rechaza los no válidos; prueba de que un partido de cinco sets con rotación y cambios cabe en `MAX_BODY_BYTES`
- [x] 1.5 Versión 8 en `package-format.ts`, `migrations.ts` y el renderer (D8); paquete de ejemplo y pruebas: sin datos nuevos la versión no cambia, ida y vuelta del ZIP, e importar por código el partido entero y un set
- [x] 1.6 Prueba de que la línea de tiempo dibuja el mismo marcador con y sin estos eventos
- [x] 1.7 `docs/formato-proyecto.md`; `npm test`, `lint` y `build` en `web/`, `pytest` y `ruff` en `renderer/`

## 2. Anotar: fallo de saque

- [x] 2.1 Función de dominio que suma el punto al rival con la marca, solo en juego; pruebas con deshacer, rehacer y punto de set
- [x] 2.2 Botón «Fallo de saque» junto a «Tiempo muerto», habilitado solo para quien saca, y la cuenta atrás sin el nombre (D5); pruebas de la pantalla
- [x] 2.3 «Fallo de saque» en los ajustes, recordado en el dispositivo; prueba
- [ ] 2.4 Comprobar 390 × 844 y 360 × 640 en vertical y horizontal, claro y oscuro, equipo de color claro y teclado
- [x] 2.5 `documento-funcional.md`, `guia-de-uso.md` y capturas afectadas

## 3. Anotar: rotación

- [ ] 3.1 «Rotación» en el formulario inicial y en los ajustes, con lo que se guarda en cada sitio (D4); pruebas con un partido anterior y al tomar el control
- [ ] 3.2 Ventana de los dorsales: campo, líbero, por quiénes entra, errores, propuesta del set anterior y «Sin rotación»; pruebas
- [ ] 3.3 «Empezar set» desde ella, después del descanso, y deshacerlo de una vez (D6); pruebas, también en un amistoso y con el control en otro dispositivo
- [ ] 3.4 Botón «Rotación» y su ventana, que se cierra con «×», tocando fuera y con `Esc` sin sumar puntos (D5); pruebas
- [ ] 3.5 Cambios, «Rotar», «Atrás» y «Editar dorsales» en la ventana; pruebas, también tocando al líbero
- [ ] 3.6 «Siempre visible» en vertical y en horizontal (D5)
- [ ] 3.7 Comprobar 390 × 844 y 360 × 640 en vertical y horizontal, claro y oscuro, equipo de color claro, teclado y contraste
- [ ] 3.8 `documento-funcional.md`, `guia-de-uso.md`, `problemas-frecuentes.md` (programa sin actualizar, rotación descuadrada) y capturas
- [ ] 3.9 A mano, en un móvil: anotar un set entero con rotación, líbero, un cambio y un fallo de saque

## 4. Estadísticas

- [x] 4.1 Fallos de saque por equipo, y rotación y saque por dorsal, por set y en el partido (D7); pruebas con los escenarios de «Estadísticas de rotación y saque»
- [x] 4.2 Mostrarlos en la pantalla de estadísticas, sin tablas vacías si no hay datos; pruebas al anotar y al seguir un partido terminado
- [x] 4.3 En el estudio, nombres de «Equipos» y sets de varios proyectos; pruebas
- [ ] 4.4 Comprobar móvil en vertical y horizontal, ventana del programa, claro y oscuro, y lectores de pantalla
- [x] 4.5 `documento-funcional.md`, `guia-de-uso.md` y capturas

## 5. Cronología en Windows

- [x] 5.1 Mostrar, buscar, situar en el tiempo y eliminar los eventos nuevos, con sus incoherencias señaladas; pruebas
- [x] 5.2 Editar los dorsales de un cambio y marcar o quitar el fallo de saque de un punto; pruebas
- [x] 5.3 `documento-funcional.md`, `guia-de-uso.md` y capturas
- [ ] 5.4 A mano, en el `.exe`: importar un partido real con rotación, revisar cronología y estadísticas, y generar el vídeo
