# volleyball-rules Specification

## Purpose

Definir cómo se gana un set y un partido, desde qué estado puede empezar un proyecto y qué equipo tiene el saque en cada momento.

## Requirements

### Requirement: Formato de partido
El sistema MUST admitir partidos al mejor de 3 y al mejor de 5 sets, en los que gana quien alcanza 2 o 3 sets respectivamente, y partidos amistosos, sin número de sets fijo, que terminan cuando la persona lo indica. Los partidos al mejor de 3 y de 5 MUST poder jugarse con todos los sets, y entonces terminan al cerrarse el último aunque ya haya ganador.

#### Scenario: Mejor de 3
- **WHEN** un equipo gana su segundo set al mejor de 3 sin jugar todos los sets
- **THEN** el partido figura como terminado y no se ofrece otro set

#### Scenario: Mejor de 5
- **WHEN** un equipo gana su segundo set al mejor de 5
- **THEN** el partido continúa

#### Scenario: Amistoso
- **WHEN** un equipo gana su tercer set en un amistoso
- **THEN** el partido continúa hasta que se indique que ha terminado

#### Scenario: Mejor de 3 con todos los sets
- **WHEN** un equipo gana su segundo set al mejor de 3 con todos los sets
- **THEN** figura como ganador del partido, el partido no termina y se ofrece el set 3

### Requirement: Reglas de cada set
El sistema MUST permitir configurar el objetivo de puntos y la diferencia mínima de los sets, con 25 y 2 por defecto, y objetivo 15 en el decisivo (tercero al mejor de 3, quinto al mejor de 5). En el estudio MUST indicarse una regla para los sets normales y otro objetivo para el decisivo; la diferencia y los tiempos muertos son los mismos en todos. En un amistoso no hay set decisivo: MUST aplicarse a todos los sets una misma regla, 25 y 2 por defecto.

#### Scenario: Set decisivo
- **WHEN** se inicia el quinto set al mejor de 5
- **THEN** se proponen objetivo 15 y diferencia 2, modificables en el formato del partido

#### Scenario: Quinto set de un amistoso
- **WHEN** se inicia el quinto set de un amistoso sin otras reglas
- **THEN** se propone objetivo 25 y diferencia 2

#### Scenario: Reglas personalizadas
- **WHEN** un set tiene objetivo 21 y diferencia 1 y el marcador llega a 21-20
- **THEN** el set está ganado

#### Scenario: Valores no válidos
- **WHEN** se indica un objetivo o una diferencia menor que 1
- **THEN** se rechaza y se explica

#### Scenario: Sets normales y último
- **WHEN** al mejor de 5 se indican 21 puntos por set normal y 11 en el último
- **THEN** los sets 1 a 4 se juegan a 21 y el 5.º a 11, todos con la misma diferencia y los mismos tiempos muertos

#### Scenario: Proyecto con reglas distintas por set
- **WHEN** se abre un proyecto cuyos sets 1 y 2 tienen objetivos distintos y se cambia la diferencia
- **THEN** «Puntos set normal» mostraba el objetivo del set 1 y, al guardar, todos los sets normales lo toman

### Requirement: Final de set
Un set MUST considerarse ganado solo si un equipo alcanza el objetivo con la diferencia mínima.

#### Scenario: Marcadores con objetivo 25 y diferencia 2
- **WHEN** el marcador es 25-23, 26-24 o 31-29
- **THEN** el set está ganado

#### Scenario: Sin diferencia suficiente
- **WHEN** el marcador es 25-24 o 30-29
- **THEN** el set continúa

### Requirement: Comportamiento al terminar un set
Al ganarse un set, el sistema MUST mostrar el resultado, actualizar los sets ganados y no sumar más puntos en ese set. El siguiente MUST empezar solo cuando el usuario sume su primer punto o lo confirme.

#### Scenario: Set ganado
- **WHEN** se registra el punto que cierra el set
- **THEN** se muestra el resultado, aumenta el contador del ganador y se ofrece comenzar el siguiente

#### Scenario: Nuevo set
- **WHEN** el usuario confirma un nuevo set
- **THEN** puede indicar saque, marcador inicial y tiempos muertos ya pedidos antes de empezar

### Requirement: Estado inicial libre
El sistema MUST permitir empezar en cualquier set y marcador, indicando formato, número de set, sets ganados, puntuación, saque, objetivo y diferencia.

#### Scenario: Inicio en 24-24
- **WHEN** un set empieza 24-24 y el equipo A suma dos puntos seguidos
- **THEN** el set termina 26-24

#### Scenario: Inicio 12-15
- **WHEN** un set empieza 12-15 y anota el equipo A
- **THEN** el marcador es 13-15

#### Scenario: Marcador inicial ya ganador
- **WHEN** se indica un inicio de 25-20 con objetivo 25
- **THEN** se rechaza porque el set ya estaría terminado

#### Scenario: Sets imposibles
- **WHEN** los sets ganados no son compatibles con el número de set o el formato
- **THEN** se rechaza y se explica

### Requirement: Sets anteriores y sets aislados
El sistema MUST permitir anotar el resultado de sets anteriores sin registrar sus puntos, y crear un proyecto de un solo set sin configurar los anteriores.

#### Scenario: Sets anteriores
- **WHEN** se anotan 25-20 y 22-25 como sets anteriores
- **THEN** el proyecto empieza en el tercer set con un set por equipo

#### Scenario: Set aislado
- **WHEN** se crea un proyecto solo para el tercer set con sets 1-1
- **THEN** se puede empezar sin indicar los resultados anteriores

### Requirement: Saque
El sistema MUST asignar el saque al equipo que anota y permitir cambiarlo manualmente.

#### Scenario: Anota quien saca
- **WHEN** anota el equipo que saca
- **THEN** conserva el saque

#### Scenario: Anota el receptor
- **WHEN** anota el equipo receptor
- **THEN** pasa a sacar

#### Scenario: Cambio manual
- **WHEN** el usuario cambia el saque manualmente
- **THEN** cambia el equipo que saca, el marcador no varía y el cambio figura en la cronología

### Requirement: Máximo de tiempos muertos
El sistema MUST permitir configurar en cada set el máximo de tiempos muertos que puede pedir cada equipo, de 0 a 5, con 2 por defecto.

#### Scenario: Por defecto
- **WHEN** se crea un proyecto
- **THEN** todos sus sets proponen 2 tiempos muertos por equipo

#### Scenario: Cambiar un set
- **WHEN** el usuario indica 1 como máximo del tercer set
- **THEN** en ese set cada equipo puede pedir uno y los demás sets no cambian

#### Scenario: Valor no válido
- **WHEN** se indica un número negativo, mayor que 5 o con decimales
- **THEN** se rechaza y se explica

### Requirement: Pedir un tiempo muerto
Un tiempo muerto MUST contar solo con un set en juego y mientras el equipo no haya alcanzado el máximo de ese set. No altera el marcador, el saque ni los sets, y cada set empieza sin ninguno pedido.

#### Scenario: Máximo alcanzado
- **WHEN** un equipo ha pedido los 2 de un set y se registra otro
- **THEN** no cuenta y se indica que no le quedan

#### Scenario: Set nuevo
- **WHEN** empieza el set siguiente
- **THEN** ambos equipos vuelven a tener todos disponibles

#### Scenario: Corrección de marcador
- **WHEN** se corrige el marcador después de un tiempo muerto
- **THEN** el tiempo muerto sigue contando

### Requirement: Tiempos muertos ya pedidos al empezar
El sistema MUST permitir indicar, para un proyecto o un set que empieza ya en juego, cuántos tiempos muertos ha pedido cada equipo, con 0 por defecto.

#### Scenario: Vídeo que empieza a mitad de set
- **WHEN** el estado inicial indica que el equipo A ya ha pedido uno de 2
- **THEN** en el primer set solo puede pedir otro

#### Scenario: Más que el máximo
- **WHEN** se indican más tiempos pedidos que el máximo del set
- **THEN** se rechaza y se explica

### Requirement: Cerrar un set de un amistoso en cualquier momento
En un amistoso, el sistema MUST permitir cerrar el set en juego con cualquier marcador en el que se haya anotado al menos un punto, aunque nadie haya llegado al objetivo, por ejemplo porque se acaba el tiempo. Lo gana el equipo que va por delante; si está empatado, el set MUST cerrarse en empate, sin sumar a ningún equipo, y MUST contar como set jugado para numerar el siguiente. En los partidos al mejor de 3 o de 5 MUST seguir haciendo falta ganar el set.

#### Scenario: Set cortado
- **WHEN** en un amistoso se cierra el set con 18-15
- **THEN** el set lo gana el local, con 18-15, y suma un set

#### Scenario: Set empatado
- **WHEN** en un amistoso, en el set 2, se cierra el set con 20-20
- **THEN** el set queda 20-20 sin ganador, ningún equipo suma un set y el siguiente es el set 3

#### Scenario: Sin puntos
- **WHEN** en un amistoso el set va 0-0
- **THEN** no se puede cerrar

#### Scenario: Partido oficial
- **WHEN** al mejor de 5 el set va 18-15
- **THEN** no se puede cerrar

### Requirement: Fin de un amistoso
Un amistoso MUST terminar solo cuando la persona lo indica, entre dos sets. Tras indicarlo MUST NOT poder sumarse puntos ni empezar sets. Gana el partido quien tenga más sets ganados; con los mismos, también si todos los sets acabaron empatados, MUST terminar en empate. Deshacer el fin MUST volver al descanso entre sets.

#### Scenario: Gana el local
- **WHEN** se indica el fin de un amistoso con 3-1 en sets
- **THEN** el partido está terminado y lo gana el local

#### Scenario: Empate
- **WHEN** se indica el fin de un amistoso con 2-2 en sets
- **THEN** el partido está terminado, en empate

#### Scenario: Con un set en juego
- **WHEN** hay un set en juego
- **THEN** no se puede indicar el fin del partido hasta cerrarlo

#### Scenario: Deshacer el fin
- **WHEN** se deshace el fin de un amistoso
- **THEN** se vuelve al descanso y se puede empezar otro set

### Requirement: Jugar todos los sets
El sistema MUST permitir indicar en los partidos al mejor de 3 y de 5 que se juegan todos los sets, desactivado por defecto. MUST NOT ofrecerse en los amistosos. Las reglas de cada set MUST seguir siendo las del formato, con el último set propuesto a 15.

#### Scenario: Por defecto
- **WHEN** se crea un proyecto o un partido para anotar al mejor de 3
- **THEN** la opción está desactivada y el partido termina al ganar dos sets, como hasta ahora

#### Scenario: Amistoso
- **WHEN** el formato es amistoso
- **THEN** la opción no se ofrece

#### Scenario: Pasar a amistoso
- **WHEN** un partido al mejor de 3 con todos los sets pasa a amistoso
- **THEN** deja de tener la opción, y al volver al mejor de 3 está desactivada

#### Scenario: Último set
- **WHEN** se inicia el tercer set al mejor de 3 con todos los sets y uno de los equipos ya ha ganado dos
- **THEN** se propone objetivo 15 y diferencia 2, modificables

### Requirement: Ganador sin fin del partido
Con todos los sets, cuando un equipo gana los sets necesarios para llevarse el partido MUST figurar como ganador, pero el partido MUST NOT terminar hasta que se cierre el último set. Tras cerrar el último, el partido termina; el resultado cuenta todos los sets jugados y el ganador sigue siendo el que llegó antes a la mayoría.

#### Scenario: 3-0
- **WHEN** al mejor de 3 con todos los sets el local gana los tres sets
- **THEN** el partido termina al cerrar el tercero, con 3-0 a favor del local

#### Scenario: Gana el tercero el otro equipo
- **WHEN** al mejor de 3 con todos los sets el local gana los dos primeros y el visitante el tercero
- **THEN** el partido termina 2-1 y lo gana el local

#### Scenario: Al mejor de 5
- **WHEN** al mejor de 5 con todos los sets el visitante gana los tres primeros
- **THEN** figura como ganador y se juegan el 4.º y el 5.º

#### Scenario: Corrección que quita la mayoría
- **WHEN** se corrige el marcador de un set cerrado y el equipo deja de tener los sets necesarios
- **THEN** deja de figurar como ganador

### Requirement: Cambiar la opción con el partido empezado
Activar la opción MUST poderse mientras el partido no haya terminado. Desactivarla MUST poderse solo mientras ningún equipo haya ganado los sets necesarios; si no, MUST rechazarse y explicarse.

#### Scenario: Activar a mitad
- **WHEN** al mejor de 3 va 1-0 en sets y se activa la opción
- **THEN** el partido seguirá hasta el set 3 aunque alguien gane el 2.º

#### Scenario: Desactivar con ganador
- **WHEN** al mejor de 3 con todos los sets el local ya ha ganado dos sets
- **THEN** no se puede desactivar la opción y se explica que el partido ya tiene ganador

#### Scenario: Partido terminado
- **WHEN** el partido al mejor de 3 sin la opción ya ha terminado 2-0
- **THEN** no se puede activar; hay que deshacer el fin del último set primero

### Requirement: Estado inicial con todos los sets
Con todos los sets, el estado inicial MUST admitir empezar en cualquier set del formato con sets ganados que sumen uno menos que el número de set, aunque uno de los equipos ya tenga los necesarios.

#### Scenario: Vídeo del tercer set
- **WHEN** al mejor de 3 con todos los sets se indica set 3 con 2-0 en sets
- **THEN** se acepta, el local figura como ganador y el partido termina al cerrar el set 3

#### Scenario: Sin la opción
- **WHEN** al mejor de 3 sin la opción se indica set 3 con 2-0 en sets
- **THEN** se rechaza porque el partido ya estaría terminado

### Requirement: Versión del paquete con todos los sets
Un proyecto con todos los sets MUST exportarse con la versión siguiente libre del paquete, y sin la opción, con la misma que llevaría sin este cambio.

#### Scenario: Con la opción
- **WHEN** se exporta un partido al mejor de 3 con todos los sets
- **THEN** una versión anterior de la aplicación lo rechaza indicando que hace falta una más reciente

#### Scenario: Sin la opción
- **WHEN** se exporta un partido al mejor de 5 sin la opción
- **THEN** el paquete lleva la versión 3, como hasta ahora

### Requirement: Formato con reglas oficiales
En «Partido», el recuadro «Formato» MUST reunir el selector de formato y, debajo, el interruptor «Según reglas oficiales», marcado por defecto, con un texto discreto de esas reglas. Marcado, el partido usa las reglas oficiales del formato y no se ve ningún campo de reglas.

#### Scenario: Proyecto nuevo al mejor de 5
- **WHEN** se abre «Partido» en un proyecto nuevo
- **THEN** «Según reglas oficiales» está marcado y debajo se lee «Sets a 25 puntos, salvo el último, a 15, siempre con diferencia de 2. Dos tiempos muertos por set y equipo.»

#### Scenario: Amistoso
- **WHEN** el formato es amistoso y «Según reglas oficiales» está marcado
- **THEN** el texto dice que los sets son a 25 con 2 de diferencia, que el partido termina cuando se indique y que hay dos tiempos muertos por set y equipo

#### Scenario: Proyecto con otras reglas
- **WHEN** se abre un proyecto cuyo último set es a 25 o que juega todos los sets
- **THEN** «Según reglas oficiales» aparece desmarcado y se ven sus valores

### Requirement: Otras reglas en el formato
Al desmarcar «Según reglas oficiales» MUST desaparecer el texto y aparecer, en el mismo recuadro, «Jugar todos los sets» (desmarcado), «Puntos set normal» (25), «Puntos último set» (15), «Diferencia puntos para ganar set» (2) y «Número tiempos muertos» (2). En un amistoso MUST NOT aparecer «Jugar todos los sets» ni «Puntos último set». Volver a marcarlo MUST restablecer las reglas oficiales.

#### Scenario: Desmarcar
- **WHEN** en un partido al mejor de 3 se desmarca «Según reglas oficiales»
- **THEN** se ven los cinco campos con 25, 15, 2 y 2 y «Jugar todos los sets» desmarcado, y las reglas no cambian hasta tocar alguno

#### Scenario: Amistoso
- **WHEN** en un amistoso se desmarca «Según reglas oficiales»
- **THEN** se ven «Puntos set normal», «Diferencia puntos para ganar set» y «Número tiempos muertos», sin «Jugar todos los sets» ni «Puntos último set»

#### Scenario: Volver a las oficiales
- **WHEN** se vuelve a marcar «Según reglas oficiales» tras poner 21 puntos y «Jugar todos los sets»
- **THEN** los sets vuelven a 25 y el último a 15, con 2 de diferencia y dos tiempos muertos, y deja de jugarse todos los sets

#### Scenario: No se puede volver
- **WHEN** se intenta marcar «Según reglas oficiales» en un partido que ya tiene ganador y juega todos los sets
- **THEN** se rechaza, el interruptor sigue desmarcado y se explica que el partido ya tiene ganador

#### Scenario: Valor no válido
- **WHEN** se escribe 0 en «Diferencia puntos para ganar set»
- **THEN** el aviso aparece al pie del recuadro «Formato», el campo se marca y las reglas guardadas no cambian

### Requirement: Sin pausas en el formato del estudio
El recuadro «Formato» del estudio MUST NOT pedir la duración de los tiempos muertos ni el tiempo entre sets: el vídeo no los usa.

#### Scenario: Campos del formato
- **WHEN** se desmarca «Según reglas oficiales»
- **THEN** no hay campos de duración del tiempo muerto ni de tiempo entre sets

### Requirement: Opciones de los sets enmarcadas
En «Sets», lo que despliega cada opción MUST verse dentro del mismo recuadro que su casilla. Los resultados de los sets anteriores MUST agruparse con un título y una fila por set, con los puntos de los dos equipos juntos. Si falta un dato o no es válido, el aviso MUST aparecer al pie del recuadro de esa opción y los campos afectados MUST marcarse.

#### Scenario: Vídeo empezado
- **WHEN** se marca «El vídeo no empieza al principio del partido»
- **THEN** el número de set, los sets ganados, el marcador y el saque aparecen dentro del mismo recuadro, debajo de la casilla

#### Scenario: Otras reglas
- **WHEN** se marca «Este partido usa otras reglas»
- **THEN** las reglas de cada set aparecen dentro del mismo recuadro, debajo de la casilla

#### Scenario: Sets anteriores
- **WHEN** se indica que el vídeo empieza en el set 3 y se eligen resultados por sets
- **THEN** aparece el grupo «Sets anteriores» con las filas «Set 1» y «Set 2», cada una con los puntos del local y del visitante

#### Scenario: Falta un resultado
- **WHEN** el resultado del set 2 está vacío
- **THEN** «Completa con números todos los campos.» aparece al pie de ese recuadro y los campos vacíos del set 2 se marcan en rojo

### Requirement: Saque propuesto al empezar un set
Al proponer un set, el sistema MUST proponer como saque el del equipo contrario al que sacó al empezar el set anterior registrado en los eventos; sin ningún set anterior registrado, el del estado inicial. MUST seguir pudiéndose elegir el otro antes de empezar. Vale tanto para el set que se propone en el panel como para el inicio de set que se inserta en la cronología.

#### Scenario: Segundo set
- **WHEN** el set 1 empezó con saque de A y termina
- **THEN** se propone el set 2 con saque de B

#### Scenario: Elegir el otro
- **WHEN** se propone el set 3 con saque de A y se elige B antes de empezarlo
- **THEN** el set 3 empieza con saque de B

#### Scenario: Saque del set anterior corregido
- **WHEN** el set 1 empezó con saque de A, se corrige en la cronología a saque de B y el set 1 termina
- **THEN** se propone el set 2 con saque de A

#### Scenario: Primer set del proyecto
- **WHEN** el proyecto empieza en el set 3, el estado inicial indica saque de B y aún no hay ningún set empezado
- **THEN** se propone el set 3 con saque de B

#### Scenario: Insertar en la cronología
- **WHEN** se inserta en la cronología un inicio de set detrás del final de un set que empezó con saque de B
- **THEN** el inicio insertado propone saque de A
