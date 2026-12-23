# Spec Delta

## ADDED Requirements

### Requirement: SVG demasiado anidado
El renderer MUST rechazar, al validar el paquete, los dibujos con más niveles de los que genera la interfaz, con un aviso claro, en lugar de intentar dibujarlos.

#### Scenario: Paquete preparado con grupos anidados
- **WHEN** un paquete trae un dibujo con decenas de grupos anidados
- **THEN** el vídeo no empieza, se avisa de que el paquete contiene un dibujo con demasiados niveles y el programa sigue abierto
