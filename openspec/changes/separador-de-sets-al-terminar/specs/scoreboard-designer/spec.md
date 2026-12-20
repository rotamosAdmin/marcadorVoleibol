# Spec Delta

## ADDED Requirements

### Requirement: Separador de los sets ganados al terminar
Con el diseño horizontal, desde que termina el partido y hasta que el marcador desaparece, el sistema MUST mostrar un «-» centrado entre los sets ganados de A y los de B, con el tamaño de estos y la atenuación del «-» de los resultados de cada set. MUST ocupar el sitio que ya había, sin mover nada de lo demás, y MUST NOT mostrarse mientras se juega ni en el apilado.

#### Scenario: Horizontal, partido terminado
- **WHEN** el equipo A gana el partido por 3-1 con el diseño horizontal
- **THEN** entre el 3 y el 1 de los sets ganados se ve un «-», centrado entre las dos cifras

#### Scenario: Hueco más ancho que el guion
- **WHEN** los resultados de la franja inferior ocupan más que la fila de los equipos y el hueco entre los sets ganados se ensancha
- **THEN** el «-» queda centrado en ese hueco, sin quedar pegado a una de las cifras

#### Scenario: Sin hueco que sobre
- **WHEN** el hueco entre los sets ganados es menor que el guion
- **THEN** el marcador deja sitio para el «-», sin solaparse con las cifras, y ese sitio se reserva para que la imagen mida igual en todos los momentos del proyecto

#### Scenario: El marcador no se mueve
- **WHEN** A gana el último punto del partido y aparece el «-»
- **THEN** los nombres, los escudos y los sets ganados están en el mismo sitio que en el instante anterior, y el borde del marcador junto al que está colocado no se mueve

#### Scenario: Mientras se juega
- **WHEN** el partido no ha terminado, con el diseño horizontal
- **THEN** no se ve ningún «-» entre los sets ganados y la puntuación sigue en su sitio

#### Scenario: Diseño apilado
- **WHEN** termina el partido con el diseño apilado
- **THEN** los sets ganados siguen uno bajo otro y no se dibuja ningún «-» entre ellos

#### Scenario: Corrección
- **WHEN** se corrige el marcador y el partido deja de estar ganado
- **THEN** desde la corrección el «-» desaparece y vuelve la puntuación

#### Scenario: Amistoso empatado
- **WHEN** un amistoso termina empatado a sets con el diseño horizontal
- **THEN** el «-» separa igualmente los dos sets ganados, por ejemplo 1 - 1

#### Scenario: Equipos o sets ocultos en el diseño
- **WHEN** el diseño oculta los nombres y los escudos y termina el partido
- **THEN** el «-» se ve entre los sets ganados, que al terminar se muestran siempre
