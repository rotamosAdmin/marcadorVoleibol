# Spec Delta

## ADDED Requirements

### Requirement: Contraste del texto
Todo texto de la interfaz MUST tener un contraste de al menos 4,5:1 con su fondo en los dos temas, también los textos secundarios, los botones sobre fondo tintado y el indicador de saque con cualquier color de equipo.

#### Scenario: Al sol en el pabellón
- **WHEN** se mira el estado de envío o un botón secundario en la pantalla de anotar
- **THEN** su texto cumple el contraste mínimo en el tema claro y en el oscuro

#### Scenario: Color de equipo claro
- **WHEN** un equipo tiene un color muy claro y no saca
- **THEN** el indicador «Saque» de su tarjeta se sigue leyendo con el contraste mínimo

### Requirement: Nombres accesibles
El nombre accesible de cada botón MUST empezar por su texto visible, y cada pantalla MUST tener un encabezado de primer nivel.

#### Scenario: Control por voz
- **WHEN** quien anota dice «pulsar Saque» con el control por voz del móvil
- **THEN** se activa el botón de saque

#### Scenario: Partido que no existe
- **WHEN** se abre el enlace de un partido que no existe con un lector de pantalla
- **THEN** la pantalla anuncia un título que dice que no se ha encontrado
