# Spec Delta

## ADDED Requirements

### Requirement: Avisos que dicen lo que ha fallado
Cada aviso de error MUST referirse a lo que ha fallado de verdad y MUST NOT citar un fichero que no existe. Un vídeo ya guardado en su carpeta MUST NOT marcarse como fallido por un problema posterior al guardarlo.

#### Scenario: Comprobar el resultado tarda
- **WHEN** se agota el tiempo al comprobar el vídeo generado
- **THEN** el aviso dice que no se ha podido comprobar el vídeo generado, no que falla la lectura del original

#### Scenario: Sin registro
- **WHEN** el programa no puede abrirse y tampoco ha podido crear su registro
- **THEN** el aviso dice que no se ha podido abrir el programa, sin citar ningún fichero

#### Scenario: Tamaño ilegible tras guardar
- **WHEN** el vídeo ya está guardado pero no se puede leer su tamaño
- **THEN** el trabajo termina bien, sin el aviso de tamaño
