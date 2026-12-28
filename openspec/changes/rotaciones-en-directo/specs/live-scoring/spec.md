# Spec Delta

## MODIFIED Requirements

### Requirement: Final de set
Cuando un equipo gana el set según las reglas, el sistema MUST preguntar «¿Cerrar set?» con quién lo gana, el resultado, «No» y «Sí», y MUST NOT cerrarlo sin confirmación; sin cerrar, MUST seguir ofreciendo «Cerrar set» y «Deshacer» y no sumar puntos. Al confirmarlo MUST arrancar el descanso, salvo en el set que decide el partido, y mostrar el siguiente a 0-0, con el saque en quien le toca; ese set MUST empezar al tocar un indicador de saque, anotar su primer punto o poner los dorsales.

#### Scenario: Set ganado
- **WHEN** el local, llamado «Ibaiondo», llega a 25-23
- **THEN** se abre «¿Cerrar set?» con «Ibaiondo gana el set 25-23.», «No» y «Sí»

#### Scenario: Confirmar
- **WHEN** se responde «Sí»
- **THEN** el set se suma al ganador, aparece la cuenta atrás desde 03:00 y debajo está el set siguiente a 0-0

#### Scenario: No confirmar
- **WHEN** se responde «No» o se cierra la pregunta con `Esc`
- **THEN** el set queda sin cerrar, con el botón «Cerrar set» y «Deshacer», y la pregunta no vuelve a salir sola

#### Scenario: Ganado otra vez
- **WHEN** se responde «No», se deshace el último punto y se vuelve a anotar
- **THEN** se pregunta de nuevo

#### Scenario: Pendiente al volver
- **WHEN** se abre o se recarga un partido con un set ganado y sin cerrar
- **THEN** se pregunta de nuevo

#### Scenario: Control en otro dispositivo
- **WHEN** otro dispositivo ha tomado el control del partido
- **THEN** no se pregunta nada

#### Scenario: Elegir saque entre sets
- **WHEN** tras cerrar el set 1 se toca el indicador apagado del local
- **THEN** empieza el set 2 con saque del local

#### Scenario: Primer punto sin elegir saque
- **WHEN** tras cerrar el set 1 se toca la zona de un equipo
- **THEN** empieza el set 2 con ese punto, y deshacerlo una vez vuelve al descanso

#### Scenario: Fin del partido
- **WHEN** se gana el set que decide el partido y se responde «Sí»
- **THEN** no hay cuenta atrás, el partido queda terminado, no se ofrecen más sets y se muestra su resumen

#### Scenario: Empezar con los dorsales
- **WHEN** con la rotación activada se cierra el descanso y se pulsa «Empezar set»
- **THEN** empieza el set con esos dorsales y el saque en quien le toca, y deshacerlo una vez vuelve al descanso

### Requirement: Estadísticas del partido
«Estadísticas» MUST abrir una pantalla con «Volver» arriba a la izquierda y compartir arriba a la derecha; la fecha, la hora de inicio y la duración total del partido; el resultado en los colores de cada equipo; y, por cada set, su duración, el tanteo final de cada equipo y su cronología. Si se han registrado, MUST mostrar además los fallos de saque y la rotación. MUST NOT mostrar más datos.

#### Scenario: Duraciones
- **WHEN** el primer punto del set 1 se anotó a las 11:01:20 y el set se cerró a las 11:26:46
- **THEN** el set 1 dura 25:26 y la cabecera muestra la fecha, «11:01» y la duración total

#### Scenario: Volver
- **WHEN** se pulsa «Volver» en «Estadísticas»
- **THEN** se vuelve a la ventana de fin de partido

#### Scenario: Con fallos de saque
- **WHEN** en el set 1 se han registrado 3 fallos del local y 1 del visitante
- **THEN** el set 1 muestra 3 y 1 fallos de saque

## ADDED Requirements

### Requirement: Equipo de la rotación al crear el partido
El formulario de un partido nuevo MUST permitir elegir de qué equipo se lleva la rotación: «No», «Local» o «Visitante». La primera vez MUST proponer «Local» y, después, lo último elegido en ese dispositivo.

#### Scenario: Partido como visitante
- **WHEN** se elige «Visitante» y se empieza a anotar
- **THEN** se piden los dorsales del visitante, y el botón «Rotación» está en su tarjeta

#### Scenario: Sin rotación
- **WHEN** se elige «No»
- **THEN** no se piden dorsales y la siguiente vez el formulario propone «No»

#### Scenario: Partido anterior
- **WHEN** se abre un partido creado antes de este cambio
- **THEN** sigue sin rotación y se puede activar en los ajustes
