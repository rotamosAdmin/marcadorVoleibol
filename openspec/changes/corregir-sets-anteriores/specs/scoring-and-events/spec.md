# scoring-and-events

## ADDED Requirements

### Requirement: Corregir los sets anteriores al vídeo
Desde que empieza el primer set anotado, si el vídeo empieza en el set 2 o posterior, «Marcador» MUST ofrecer «Corregir los sets anteriores», plegado, también entre sets y con el partido terminado. MUST mostrar lo guardado, con los puntos de cada set o solo cuántos ganó cada equipo, y permitir cambiar de una forma a la otra. MUST NOT permitir cambiar el set en que empieza el vídeo.

#### Scenario: Durante el quinto set
- **WHEN** el vídeo empieza en el set 5, el set está 7-4 y se despliega «Corregir los sets anteriores»
- **THEN** se ven las filas «Set 1» a «Set 4» con los puntos guardados de los dos equipos

#### Scenario: Añadir los puntos que no se sabían
- **WHEN** se había indicado solo 2-2 en sets, se elige «Con sus resultados», se escriben los cuatro resultados y se pulsa «Corregir»
- **THEN** quedan guardados y el marcador del vídeo puede mostrar los puntos de los cuatro sets

#### Scenario: Vídeo desde el principio
- **WHEN** el vídeo empieza en el set 1
- **THEN** «Corregir los sets anteriores» no aparece, tampoco en los sets siguientes

#### Scenario: Antes del primer set
- **WHEN** no hay ningún set empezado
- **THEN** no aparece; los sets anteriores se indican en «El vídeo no comienza con el principio del partido»

#### Scenario: Partido terminado
- **WHEN** el partido ha terminado y se corrige el set 2 de 25-20 a 25-22
- **THEN** el resultado corregido figura en el marcador de partido terminado

### Requirement: Efecto de corregir los sets anteriores
Al pulsar «Corregir», los sets ganados y los resultados anteriores MUST cambiar en la consola, en la vista previa y en el marcador de todo el vídeo, no solo desde el momento actual. Los eventos anotados, con sus tiempos, y el historial de «Deshacer» y «Rehacer» MUST NOT cambiar. Si la corrección cambia quién ha ganado el partido o si ha terminado, el panel MUST reflejarlo.

#### Scenario: Cambian los puntos
- **WHEN** con el set 5 en 7-4 se corrige el set 1 de 25-20 a 25-18
- **THEN** el marcador del set sigue 7-4 y, desde el principio del vídeo, el set 1 figura 25-18

#### Scenario: Cambia el ganador de un set
- **WHEN** al mejor de 5 el vídeo empieza en el set 4 con 2-1 y se corrige un set ganado por A para que lo gane B
- **THEN** la consola muestra 1-2 en sets

#### Scenario: El partido deja de estar terminado
- **WHEN** al mejor de 5 el vídeo empieza en el set 4 con 2-1, A lo ha ganado y se corrige a 1-2
- **THEN** el partido queda 2-2 en sets y el panel propone empezar el set 5

#### Scenario: Deshacer después de corregir
- **WHEN** tras corregir los sets anteriores se pulsa «Deshacer»
- **THEN** se deshace el último evento anotado y los sets anteriores siguen corregidos

### Requirement: Correcciones de sets anteriores no válidas
La corrección MUST NOT guardarse si falta un dato, si un resultado no es el de un set terminado según las reglas, si los sets ganados no son compatibles con el set en que empieza el vídeo, o si con ella el partido habría terminado antes de un set ya anotado. El motivo MUST mostrarse al pie, sin perder lo escrito, y los campos vacíos MUST marcarse.

#### Scenario: Campo vacío
- **WHEN** se borra un punto del set 2 y se pulsa «Corregir»
- **THEN** aparece «Completa con números todos los campos.», ese campo se marca y lo guardado no cambia

#### Scenario: Set sin terminar
- **WHEN** se escribe 24-23 en un set a 25 puntos y se pulsa «Corregir»
- **THEN** se explica que no es el resultado de un set terminado y lo guardado no cambia

#### Scenario: Sets anotados de más
- **WHEN** al mejor de 5 el vídeo empieza en el set 3 con 1-1, A gana el 3, B gana el 4, el 5 está empezado y se corrige a 2-0
- **THEN** se explica que el partido habría terminado en el set 3 y que hay sets anotados después, y lo guardado no cambia

#### Scenario: Con todos los sets
- **WHEN** en ese mismo partido está activado «Jugar todos los sets» y se corrige a 2-0
- **THEN** la corrección se guarda

#### Scenario: Plegar a medias
- **WHEN** se pliega el apartado con cambios sin confirmar
- **THEN** al volver a desplegarlo se ve lo guardado
