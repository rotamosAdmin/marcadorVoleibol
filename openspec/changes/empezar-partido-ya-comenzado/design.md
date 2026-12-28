# Design

## Context

- `LiveMatch` y `CloudMatch` no tienen estado inicial. `liveLog` lo pone siempre fijo: set 1, 0-0, sin sets anteriores.
- El dominio que calcula el marcador (`replay`) ya parte de un `InitialState` cualquiera: lo usa el programa de Windows cuando el vídeo empieza a mitad de partido. También existen su validación (`validateInitialState`), la de corregir los sets anteriores con puntos anotados (`previousSetsProblem`), los campos (`previous-sets-fields.ts`) y los sets «Sin datos» de las estadísticas (`SetStats.missing`).
- El primer evento de un partido en directo es siempre `set_start`, que ya lleva número de set, tanteo, saque y tiempos muertos. Lo único que no cabe en él son los sets anteriores.
- Al importar un set suelto, `projectsFromLiveMatch` da por hecho 0-0 y que se conocen todos los resultados.
- Los lectores descartan los campos que no conocen. Un programa de Windows o una web anteriores ignorarían el punto de partida sin avisar.

## Goals / Non-Goals

**Goals:**
- Reutilizar el modelo, las reglas y los campos del estado inicial, sin una segunda versión para el móvil.
- Que un partido empezado desde el principio se guarde exactamente igual que hoy.

**Non-Goals:**
- Reconstruir lo que no se anotó.
- Cambiar el estado inicial del programa de Windows ni sus estadísticas.

## Decisions

### D1. `initialState` opcional en el partido

`LiveMatch` y `CloudMatch` llevan `initialState?: InitialState`, el mismo tipo que el proyecto. Falta si el partido empieza en el set 1 a 0-0. `liveLog` lo usa si está.

El primer `set_start` repite su set, tanteo, saque y tiempos muertos, y `firstServe` su saque. Una sola función escribe los tres a la vez, y el lector rechaza un registro en que no coincidan. Sin `initialState`, el primer `set_start` tiene que ser el del set 1 a 0-0.

El punto de partida tiene que poder darse siempre con las reglas del partido: unas reglas nuevas con las que ya no se podría (por ejemplo, a 15 puntos si se empezó a 20-10) no se guardan, y los ajustes dicen por qué.

Alternativa descartada: guardar solo los sets anteriores. Ahorra la repetición, pero obliga a una validación y unos campos distintos de los que ya hay.

### D2. En el formulario, bajo un interruptor

«El partido ya ha empezado» va en el grupo **Partido**. Encendido despliega, en este orden: set, puntos, tiempos muertos ya pedidos y sets anteriores. «Saca primero» pasa a decir **«Saca ahora»**.

El set es un control segmentado con los del formato, y un número en un amistoso, como en Windows. Los campos de los sets anteriores se reutilizan; los de set, puntos y tiempos muertos se separan de `initial-state-form.ts`, que hoy depende del proyecto abierto. Los campos de puntos abren el teclado numérico.

Se valida al pulsar **Empezar a anotar**, no mientras se escribe: hasta rellenar todo, casi cualquier estado es incompleto.

### D3. Corregirlo en los ajustes

Grupo **Punto de partida**, plegado:

- Sin nada anotado, sale siempre, con el mismo interruptor y los mismos campos. Los dorsales puestos no cuentan como anotado y se conservan.
- Con algo anotado, solo si el partido empezó después del set 1, y solo los sets anteriores, comprobados con `previousSetsProblem`.

Es un cambio más de los ajustes: sube la revisión, se envía y no se deshace con **Deshacer**, como el nombre o el color. No se deja cambiar el tanteo de partida con puntos anotados: movería todo lo posterior y podría dar por ganado un set a mitad.

### D4. El resumen dice qué número tiene cada set

`LiveSummary.sets` es una lista sin números. Si solo se sabe cuántos sets ganó cada uno, la lista empieza más tarde y los números saldrían mal. Se añade `firstSet`, opcional: el número del primero de la lista; si falta, 1. Una web anterior muestra bien el marcador y los sets ganados; solo puede equivocarse en ese número.

### D5. Estadísticas

`matchStats` antepone los sets anteriores como `missing`, igual que `project-stats.ts`; la función que los crea se comparte. Un set que no empieza a 0-0 queda sin duración, y con cualquiera de los dos casos no hay duración total ni hora de inicio, solo la fecha.

En el programa de Windows no cambia nada: allí la duración es la de lo grabado en el vídeo.

### D6. Versiones anteriores

- **Programa de Windows.** Al importar por código ignoraría el punto de partida y contaría mal los sets. Como con el fallo de saque, primero se publica un programa que lo entienda (grupo 1) y después sale la opción en la web (grupo 2). El ZIP descargado del móvil no tiene este problema: el estado inicial está en el formato desde el principio.
- **Web anterior en un móvil.** Si toma el control, enviaría el partido sin el punto de partida. Conserva el primer `set_start`, que ya no coincide con un partido desde el principio, y la nube lo rechaza con 400 (D1). No hace falta guardar nada más ni añade lecturas a la base de datos. Descartado: apuntar en el registro de edición que lo tiene; rechazaría también a quien vuelve al principio en los ajustes, que es correcto (D3).

## Risks / Trade-offs

- **Quien no actualice el programa de Windows** importará mal estos partidos por código → se explica en `problemas-frecuentes.md`, con la salida de usar el ZIP.
- **Dos personas anotan el mismo partido por separado**, una desde el principio y otra desde la mitad → son dos partidos con dos códigos. Para continuar el de otra persona ya existe el relevo; la guía lo recuerda.
- **Más opciones en el formulario** → apagada, es una sola fila.
