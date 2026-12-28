# Spec Delta

## ADDED Requirements

### Requirement: Rotación y saque en el estudio
Las estadísticas de un proyecto MUST incluir la rotación y el saque como al anotar en directo, también al unir los sets de varios proyectos, y MUST mostrar junto a cada dorsal su nombre si está en la alineación de «Equipos».

#### Scenario: Con nombre
- **WHEN** en «Equipos» el 14 se llama «Ane» y se abren las estadísticas
- **THEN** su fila muestra «14 Ane»

#### Scenario: Sin alineación
- **WHEN** el equipo no tiene a nadie en la alineación
- **THEN** se ven solo los dorsales

#### Scenario: Un proyecto por set
- **WHEN** se elige «Partido entero» con los sets 1 y 2 en proyectos distintos
- **THEN** la tabla del partido suma los dos sets
