# project-import-export

## ADDED Requirements

### Requirement: Importar un partido ya comenzado
Al importar por código, o desde el ZIP descargado del móvil, un partido que se empezó a anotar ya comenzado, el proyecto MUST tener como estado inicial su punto de partida. Al elegir sets, MUST ofrecer solo los anotados, y el proyecto de un set MUST conservar los sets anteriores y, si es el set en que se empezó, su tanteo y sus tiempos muertos.

#### Scenario: Partido entero
- **WHEN** se importa entero un partido empezado en el set 2 a 8-5, con el set 1 25-21
- **THEN** el estado inicial del proyecto es set 2, 8-5, con el set 1 25-21, y el marcador del vídeo empieza así

#### Scenario: Un set
- **WHEN** de ese partido se importa solo el set 2
- **THEN** el proyecto empieza a 8-5 con 1-0 en sets

#### Scenario: Sets posteriores
- **WHEN** se importa el set 3 de un partido del que solo se sabía que el local ganó el primero, y el visitante ganó el segundo
- **THEN** el proyecto empieza a 0-0 con 1-1 en sets
