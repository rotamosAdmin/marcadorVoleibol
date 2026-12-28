# Spec Delta

## MODIFIED Requirements

### Requirement: Datos publicados
La nube MUST guardar solo los nombres y colores de los equipos, las reglas y la cronología con la hora real de cada evento, que puede llevar dorsales, y MUST NOT guardar nombres de deportistas, escudos ni datos de quien anota.

#### Scenario: Revisar lo guardado
- **WHEN** se consulta un partido en la nube
- **THEN** no contiene nombres de deportistas, imágenes ni datos de las personas que lo han anotado o visto

#### Scenario: Partido con rotación
- **WHEN** se consulta un partido anotado con rotación
- **THEN** contiene los dorsales y los cambios, sin ningún nombre

## ADDED Requirements

### Requirement: Seguir un partido con rotación
La pantalla para seguir un partido MUST NOT mostrar la rotación ni los fallos de saque mientras se juega. Al terminar, sus estadísticas MUST incluirlos, solo con dorsales.

#### Scenario: En juego
- **WHEN** se sigue un partido que se anota con rotación
- **THEN** se ve igual que uno sin ella

#### Scenario: Cambiar de dispositivo
- **WHEN** otro dispositivo toma el control de un partido con rotación
- **THEN** sigue con la misma rotación, en el punto en que estaba
