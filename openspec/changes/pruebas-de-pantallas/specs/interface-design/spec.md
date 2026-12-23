# Spec Delta

## ADDED Requirements

### Requirement: Pantallas con datos probadas
Las pantallas que cambian lo guardado (corregir eventos, la cola de vídeos, las reglas y el estado inicial, importar un marcador en directo) MUST tener pruebas automáticas que comprueben lo que queda guardado, y la cobertura MUST medirse sobre todos los ficheros del estudio.

#### Scenario: Error al corregir un evento
- **WHEN** un cambio hace que corregir un evento en la Cronología guarde otro distinto
- **THEN** las pruebas automáticas fallan antes de fusionarlo

#### Scenario: Cobertura sin trampas
- **WHEN** se mide la cobertura del estudio
- **THEN** cuentan también los ficheros que ninguna prueba carga
