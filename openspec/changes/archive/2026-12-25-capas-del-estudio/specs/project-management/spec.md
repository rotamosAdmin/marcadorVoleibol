# Spec Delta

## ADDED Requirements

### Requirement: Almacenamiento intercambiable
Los proyectos, los partidos en directo y los patrocinadores guardados MUST leerse y escribirse a través de interfaces propias del estudio, y las migraciones de lo guardado MUST poder aplicarse con cualquier almacenamiento. Cambiar de almacenamiento MUST NOT obligar a tocar más que su adaptador y el punto donde se elige.

#### Scenario: Otro almacenamiento
- **WHEN** se sustituye IndexedDB por otro almacenamiento
- **THEN** basta con escribir su adaptador, y los proyectos y partidos guardados con versiones anteriores se abren igual

#### Scenario: Pruebas sin el navegador
- **WHEN** se prueban los servicios que guardan proyectos, partidos o patrocinadores
- **THEN** las pruebas usan un almacenamiento en memoria y no dependen de IndexedDB
