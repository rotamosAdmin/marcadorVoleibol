# Spec Delta

## ADDED Requirements

### Requirement: Demasiados patrocinadores en una pieza
Si una pieza de patrocinio es más ancha de lo que el renderer puede dibujar, el estudio MUST avisar en la propia pieza e impedir generar el vídeo hasta que se corrija, con un texto que diga qué quitar.

#### Scenario: Barra con decenas de patrocinadores
- **WHEN** una barra de desplazamiento lleva tantos patrocinadores con lema que pasa del ancho máximo
- **THEN** la pieza avisa «Demasiados patrocinadores en la barra: quita alguno o sus lemas» y no se puede generar el vídeo
