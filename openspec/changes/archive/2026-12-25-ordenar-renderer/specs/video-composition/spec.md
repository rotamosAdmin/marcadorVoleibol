# Spec Delta

## ADDED Requirements

### Requirement: Reglas del vídeo comprobables sin FFmpeg
Las reglas que no dependen de la herramienta de vídeo, como el cálculo del peso máximo o cuándo aparece cada patrocinador, MUST poder calcularse y probarse sin FFmpeg, y MUST dar el mismo resultado que hasta ahora.

#### Scenario: Peso máximo
- **WHEN** se calcula la propuesta de peso de un vídeo
- **THEN** se obtiene la misma que antes a partir de la duración y del tamaño del original, sin ejecutar FFmpeg

#### Scenario: Patrocinadores
- **WHEN** se calcula cuándo entra y sale cada patrocinador
- **THEN** se obtienen los mismos momentos que antes sin dibujar ninguna imagen
