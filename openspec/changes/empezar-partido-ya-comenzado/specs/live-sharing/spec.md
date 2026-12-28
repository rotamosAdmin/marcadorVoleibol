# live-sharing

## ADDED Requirements

### Requirement: Punto de partida en la nube
La nube MUST guardar el punto de partida de un partido ya comenzado con el resto del partido, y MUST rechazar uno que no se pueda dar con sus reglas. Un partido sin él MUST leerse como empezado en el set 1 a 0-0.

#### Scenario: Relevo
- **WHEN** otro dispositivo toma el control de un partido empezado en el set 2 a 8-5
- **THEN** sigue con los mismos sets, puntos, saque y tiempos muertos

#### Scenario: Partido guardado antes
- **WHEN** se abre o se sigue un partido creado antes de este cambio
- **THEN** se ve y se anota igual que hasta ahora

#### Scenario: Versión anterior de la web
- **WHEN** un dispositivo con una versión anterior de la web envía un partido ya comenzado sin su punto de partida
- **THEN** la nube lo rechaza y conserva lo que tenía

### Requirement: Seguir un partido ya comenzado
Quien sigue el partido MUST ver los sets ganados contando los anteriores. Los sets terminados MUST aparecer con su número real, y los que no tienen puntos conocidos, sin tanteo.

#### Scenario: Sin los puntos del primer set
- **WHEN** se sigue un partido empezado en el set 2, sin saber los puntos del primero, y termina el set 2 25-19
- **THEN** en los sets terminados el 25-19 figura como «Set 2», no como «Set 1»
