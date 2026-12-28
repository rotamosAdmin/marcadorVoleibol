# live-scoring

## ADDED Requirements

### Requirement: Empezar un partido ya comenzado
El formulario de partido nuevo MUST ofrecer «El partido ya ha empezado», apagado de entrada. Encendido, MUST permitir indicar el set en juego, los puntos de cada equipo, qué equipo saca ahora, los tiempos muertos ya pedidos en el set y, a partir del set 2, los sets anteriores. Apagado, el partido MUST empezar en el set 1 a 0-0.

#### Scenario: Primer set empezado
- **WHEN** se indica set 1, 13-10, saca el visitante y un tiempo muerto del local, y se empieza a anotar
- **THEN** la pantalla de anotar muestra 13-10, el saque en el visitante y una marca de tiempo muerto del local, y el siguiente punto del local lo pone 14-10

#### Scenario: Tercer set
- **WHEN** se indica set 3, 4-6 y los sets anteriores 25-20 y 22-25
- **THEN** la pantalla muestra el set 3 a 4-6 y 1-1 en sets

#### Scenario: Entre dos sets
- **WHEN** se llega en el descanso y se indica set 2, 0-0 y el set 1 25-18
- **THEN** se empieza en el set 2 a 0-0 con 1-0 en sets

#### Scenario: Desde el principio
- **WHEN** no se enciende la opción
- **THEN** no se pide nada más y el partido empieza en el set 1 a 0-0

#### Scenario: Apagarla después de rellenarla
- **WHEN** se enciende, se escriben datos y se vuelve a apagar
- **THEN** el partido empieza en el set 1 a 0-0, sin tener en cuenta lo escrito

### Requirement: Sets anteriores sin su resultado
Los sets anteriores MUST poder indicarse con los puntos de cada uno o solo con cuántos ganó cada equipo.

#### Scenario: No se saben los puntos
- **WHEN** se indica el set 3 y que cada equipo ha ganado un set, sin sus puntos
- **THEN** se puede empezar a anotar con 1-1 en sets

### Requirement: Punto de partida posible
El sistema MUST NOT empezar un partido desde un punto que no se puede dar con sus reglas, y MUST explicar el motivo y marcar los campos que fallan.

#### Scenario: Set ya ganado
- **WHEN** se indica set 1 a 25-20
- **THEN** no se empieza y se explica que ese set ya estaría ganado

#### Scenario: Partido decidido
- **WHEN** al mejor de 3 se indica el set 3 y que el local ganó los dos anteriores
- **THEN** no se empieza y se explica que el partido ya habría terminado; con «Jugar todos los sets» sí se puede

#### Scenario: Faltan datos
- **WHEN** se indica el set 2 y se dejan vacíos los puntos del set 1
- **THEN** no se empieza y se piden los puntos o los sets ganados

#### Scenario: Cambiar el formato
- **WHEN** se ha indicado el set 5 y se cambia a «Al mejor de 3 sets»
- **THEN** se avisa y no se empieza hasta elegir un set que exista

#### Scenario: Amistoso empatado
- **WHEN** en un amistoso se indica el set 2 y que el set 1 acabó 20-20
- **THEN** se puede empezar, y el set 1 cuenta como empatado

### Requirement: Corregir el punto de partida
Los ajustes del partido MUST permitir cambiar el punto de partida completo mientras no se haya anotado ningún punto, tiempo muerto ni cambio de saque. Después, MUST permitir cambiar solo los sets anteriores, si los hay, y MUST NOT cambiar lo anotado. Quien sigue el partido MUST ver la corrección.

#### Scenario: Se empezó a 0-0 por error
- **WHEN** se crea un partido a 0-0, aún sin puntos, y en los ajustes se indica set 2, 7-5 y el set 1 25-23
- **THEN** la pantalla pasa al set 2, 7-5 y 1-0 en sets

#### Scenario: Se sabe más tarde un resultado
- **WHEN** se empezó en el set 2 sin saber los puntos del primero, ya hay puntos anotados y en los ajustes se indica que acabó 25-21
- **THEN** el set 1 pasa a verse con 25-21 y lo anotado no cambia

#### Scenario: Corrección imposible
- **WHEN** con los sets anteriores corregidos el partido habría terminado antes de un set ya anotado
- **THEN** se explica y no se guarda

### Requirement: Rotación con el set empezado
Si se lleva la rotación de un equipo en un partido ya comenzado, los dorsales que se piden MUST ser los de las posiciones de ese momento, y la rotación MUST contar desde ahí.

#### Scenario: Dorsales a mitad de set
- **WHEN** se empieza en el set 1 a 13-10, saca el local y se ponen sus dorsales
- **THEN** quien está en la posición 1 es quien saca, y el local rota cuando recupere el saque

### Requirement: Resultado y estadísticas de un partido ya comenzado
El resultado del partido MUST contar los sets anteriores. En la ventana de fin de partido, en las estadísticas, en la imagen y en el PDF, un set anterior MUST aparecer con su número y sus puntos, si se saben, y «Sin datos» en lugar de la cronología. El set en que se empezó MUST empezar su cronología con el tanteo de partida marcado como tal. MUST NOT mostrarse la duración de ese set si no empezó a 0-0, la duración total ni la hora de inicio del partido.

#### Scenario: Empezado en el set 2
- **WHEN** se empezó en el set 2 a 8-5, con el set 1 25-21, y el local gana 3-0
- **THEN** el resultado es 3-0; el set 1 sale 25-21 y «Sin datos»; el set 2 empieza su cronología en 8-5, sin duración, y el set 3 sale completo

#### Scenario: Sets sin puntos conocidos
- **WHEN** se empezó en el set 3 sabiendo solo que iban 1-1
- **THEN** los sets 1 y 2 salen con su número y «Sin datos», sin puntos, y el resultado del partido es el correcto

#### Scenario: Deshacer
- **WHEN** se deshace todo lo anotado en un partido empezado a 13-10
- **THEN** el marcador se queda en 13-10 y «Deshacer» se apaga
