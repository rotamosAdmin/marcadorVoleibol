# Spec Delta

## MODIFIED Requirements

### Requirement: Elementos visibles
El sistema MUST permitir mostrar u ocultar por separado el nombre y escudo de cada equipo, las puntuaciones, los sets ganados, el saque, las marcas de tiempos muertos y el aviso de tiempo muerto. Los sets ganados y el resultado de cada set MUST mostrarse siempre una vez terminado el partido, y el saque y las marcas de tiempos muertos MUST NOT mostrarse.

#### Scenario: Ocultar
- **WHEN** el usuario oculta los sets ganados y el partido no ha terminado
- **THEN** desaparecen y el marcador se reajusta sin dejar hueco

#### Scenario: Ocultos al terminar el partido
- **WHEN** los sets ganados están ocultos y termina el partido
- **THEN** aparecen en su sitio habitual

#### Scenario: Visibles en el diseño, fuera al terminar
- **WHEN** el diseño muestra el saque y las marcas de tiempos muertos y termina el partido
- **THEN** el diseño sigue marcándolos como visibles, pero el marcador de partido terminado no los dibuja

### Requirement: Opción de sets anteriores
El sistema MUST permitir elegir en cada diseño si se muestra el resultado de los sets anteriores mientras se juega. MUST estar desactivada por defecto y ser independiente de los sets ganados y de los demás elementos. Terminado el partido MUST NOT influir: el resultado de todos los sets se muestra siempre.

#### Scenario: Diseño que ya existía
- **WHEN** se abre un proyecto o se importa un paquete creado sin esta opción
- **THEN** aparece desactivada y el marcador se ve igual que antes mientras se juega

#### Scenario: Activarla
- **WHEN** el usuario la activa estando en el 2.º set
- **THEN** la vista previa, el reproductor y el vídeo muestran el resultado del 1.º

#### Scenario: Conservarla
- **WHEN** se exporta e importa un proyecto con la opción activada
- **THEN** sigue activada

#### Scenario: Desactivada al terminar el partido
- **WHEN** la opción está desactivada y termina el partido
- **THEN** el marcador muestra los resultados de todos los sets, sin que la opción cambie

### Requirement: Marcador al terminar el partido
Desde el evento con el que termina el partido (el que da los sets necesarios o, si se juegan todos, el que gana el último) y hasta que el marcador desaparece, el sistema MUST mostrar los sets ganados de ambos equipos y los puntos de todos los sets, el último incluido, sean cuales sean la opción de sets anteriores y los elementos visibles del diseño, y MUST ocultar la puntuación actual.

#### Scenario: Último punto
- **WHEN** en un partido al mejor de 5, con 2-1 en sets, el equipo A gana el 4.º por 25-18
- **THEN** desde ese punto el marcador muestra 3 y 1 en sets, sin esperar a que se registre el final del set

#### Scenario: Con sets anteriores
- **WHEN** termina el partido con la opción de sets anteriores activada
- **THEN** se ven los resultados de todos los sets con el mismo formato, el último incluido, y no se ve la puntuación en grande

#### Scenario: Sin sets anteriores
- **WHEN** termina el partido con esa opción desactivada
- **THEN** se ven igualmente los resultados de todos los sets con el mismo formato, el último incluido, y no se ve la puntuación en grande

#### Scenario: Corrección
- **WHEN** se corrige el marcador y el partido deja de estar ganado
- **THEN** desde la corrección vuelve a verse según el diseño, con el saque, las marcas y la puntuación en su sitio y sin letrero

#### Scenario: Set que no decide el partido
- **WHEN** un equipo gana un set y aún no ha ganado el partido
- **THEN** el marcador no cambia más que como hasta ahora, con su saque y sus marcas

#### Scenario: Todos los sets, ganador decidido
- **WHEN** al mejor de 3 con todos los sets el equipo A gana el set 2 tras ganar el 1
- **THEN** el marcador no cambia más que como en cualquier set ganado, con su saque y sus marcas, sin letrero de fin del partido, y el set 3 se muestra como los demás

#### Scenario: Todos los sets, último set
- **WHEN** al mejor de 3 con todos los sets se gana el set 3
- **THEN** desde ese punto se muestra el marcador de partido terminado con el letrero de fin del partido

#### Scenario: El marcador crece
- **WHEN** los sets estaban ocultos y el marcador está junto al borde derecho
- **THEN** al aparecer, su borde derecho no se mueve y sus letras conservan el tamaño

### Requirement: Último set como los demás
Terminado el partido, el resultado del último set MUST ir a continuación de los demás, con su mismo tamaño de letra, recuadro del ganador y atenuación del perdedor, esté o no activada la opción de sets anteriores. Los resultados que ya se veían, los nombres y los escudos MUST conservar su tamaño, y el marcador, los bordes junto a los que está colocado.

#### Scenario: Apilado
- **WHEN** A gana el 4.º y el partido por 25-18, tras 25-21, 22-25 y 25-19
- **THEN** la fila de A muestra 25, 22, 25 y 25, la de B 21, 25, 19 y 18, en columnas iguales, con el último 25 en un recuadro con los colores de A y el 18 atenuado

#### Scenario: Apilado con la opción desactivada
- **WHEN** termina ese mismo partido con la opción de sets anteriores desactivada
- **THEN** se ven las mismas cuatro columnas, y los sets ganados 3 y 1 siguen en su sitio

#### Scenario: Horizontal
- **WHEN** termina así el partido con el formato horizontal
- **THEN** la franja inferior muestra las cuatro parejas, la última 25-18, y sobre ella quedan los equipos y sus sets ganados

#### Scenario: Cinco sets en el horizontal
- **WHEN** el partido termina en el 5.º set
- **THEN** las cinco parejas caben en la franja, del mismo tamaño que tenían las cuatro anteriores

#### Scenario: Puntuación oculta en el diseño
- **WHEN** el diseño oculta las puntuaciones
- **THEN** al terminar el partido se ven igualmente los resultados de todos los sets

#### Scenario: Marcas bajo los puntos
- **WHEN** las marcas de tiempos muertos iban bajo los puntos y termina el partido
- **THEN** ya no se ven y el marcador no se desplaza

#### Scenario: Vídeo del último set sin resultados anteriores
- **WHEN** en Sets solo se indicó cuántos ganó cada equipo y termina el partido
- **THEN** se ve solo el resultado del último set, con ese formato

## ADDED Requirements

### Requirement: Sin saque ni tiempos muertos al terminar
Desde que termina el partido y hasta que el marcador desaparece, el marcador MUST NOT mostrar el indicador de saque ni las marcas de tiempos muertos de ningún equipo, aunque el diseño los tenga visibles, y MUST conservar el tamaño y la posición que tenía justo antes. El diseño MUST conservar lo elegido para ellos.

#### Scenario: Sin saque ni tiempos muertos
- **WHEN** termina el partido y el diseño muestra el saque y las marcas de tiempos muertos
- **THEN** el marcador no dibuja ningún indicador de saque ni marcas de tiempos muertos, a ningún equipo

#### Scenario: El marcador no se mueve
- **WHEN** el equipo A gana el último punto y deja de verse el saque
- **THEN** los nombres, los escudos y los sets ganados siguen en el mismo sitio

#### Scenario: Diseño conservado
- **WHEN** termina el partido y se abre el diseño
- **THEN** «Saque» y «Marcas de tiempos muertos» siguen marcados como se eligieron
