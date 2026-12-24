# Spec Delta

## ADDED Requirements

### Requirement: Límites al importar
Al importar un paquete, el sistema MUST rechazar los nombres de equipos y de jugadoras y jugadores de más de 100 caracteres y los logotipos de patrocinador que no estén en la ruta que les corresponde, con un error de importación claro.

#### Scenario: Nombre larguísimo
- **WHEN** se importa un paquete con un nombre de equipo de miles de caracteres
- **THEN** se rechaza indicando qué campo no es válido, y la pestaña sigue respondiendo
