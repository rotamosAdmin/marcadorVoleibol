# Spec Delta

## MODIFIED Requirements

### Requirement: Comprobar los partidos guardados
Al abrir la lista de partidos para anotar, el sistema MUST comprobar qué partidos guardados en el dispositivo siguen en la nube usando su enlace de edición, no su código de lectura, y esa comprobación MUST NOT contar como un intento de probar códigos ni bloquear las lecturas del dispositivo. Los partidos que ya se sabe que la nube no tiene MUST NOT volver a comprobarse.

#### Scenario: Muchos partidos caducados
- **WHEN** quien anota tiene doce partidos guardados que han caducado y abre la lista
- **THEN** pasan al histórico y puede seguir un partido por su código enseguida

#### Scenario: Sin conexión al abrir la lista
- **WHEN** se abre la lista sin conexión o la nube no responde
- **THEN** se muestran todos los partidos guardados y ninguno pasa al histórico
