# Spec Delta

## ADDED Requirements

### Requirement: Rotación, cambios y fallos en la cronología
La cronología MUST mostrar los dorsales puestos, los cambios y los puntos por fallo de saque, y permitir situarlos en el tiempo, buscarlos y eliminarlos como los demás eventos. Al editar un punto se MUST poder marcar o quitar el fallo de saque. Estos eventos MUST NOT cambiar el marcador ni el vídeo.

#### Scenario: Ver un cambio
- **WHEN** se importa un partido en el que el 5 entró por el 7
- **THEN** la cronología muestra «Cambio» con el equipo, quién entra y quién sale

#### Scenario: Corregir un fallo
- **WHEN** se edita un punto del visitante anotado con saque del local y se marca «Fallo de saque»
- **THEN** las estadísticas cuentan un fallo más del local y el marcador no cambia

#### Scenario: Eliminar un punto anterior
- **WHEN** se elimina un punto que hizo rotar
- **THEN** se recalcula la rotación de los puntos siguientes

#### Scenario: Cambio incoherente
- **WHEN** una edición deja un cambio de alguien que no está en el campo
- **THEN** se señala y no tiene efecto

#### Scenario: Mismo vídeo
- **WHEN** se genera el vídeo de un partido con rotación y el del mismo partido sin ella
- **THEN** el marcador es idéntico en los dos
