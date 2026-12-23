# Spec Delta

## ADDED Requirements

### Requirement: Cierre inesperado
Si el programa termina de forma inesperada mientras genera un vídeo (se cierra desde el Administrador de tareas, se va la luz o falla), la generación en curso MUST pararse con él y, la próxima vez que se abra, MUST NOT quedar ficheros temporales de esa generación.

#### Scenario: Cerrado a la fuerza
- **WHEN** se cierra el programa desde el Administrador de tareas mientras genera un vídeo
- **THEN** el equipo deja de generar ese vídeo enseguida

#### Scenario: Temporales tras un corte de luz
- **WHEN** se vuelve a abrir el programa tras un corte de luz durante una generación
- **THEN** se borran los ficheros temporales que quedaron, y el vídeo vuelve a la cola en pausa como hasta ahora
