# Spec Delta

## ADDED Requirements

### Requirement: Versión publicada con pruebas
Una versión del programa MUST publicarse solo desde un commit de la rama principal cuyas pruebas automáticas hayan pasado, y las dependencias del ejecutable MUST instalarse comprobando su contenido.

#### Scenario: Etiqueta sobre un commit sin probar
- **WHEN** se crea una etiqueta de versión sobre un commit cuyas pruebas no han pasado o que no está en la rama principal
- **THEN** no se empaqueta ni se crea el borrador de la versión

#### Scenario: Dependencia alterada
- **WHEN** una dependencia de Python descargada no coincide con la que se fijó
- **THEN** la compilación falla
