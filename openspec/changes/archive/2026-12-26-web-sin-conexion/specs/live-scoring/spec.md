# Spec Delta

## ADDED Requirements

### Requirement: Abrir sin conexión
La web MUST poder abrirse sin conexión una vez visitada, para continuar un partido guardado en el dispositivo, y MUST avisar cuando haya una versión nueva sin recargarse sola mientras se anota.

#### Scenario: Pestaña descartada en el pabellón
- **WHEN** el móvil cierra la pestaña durante un partido y se vuelve a abrir la web sin cobertura
- **THEN** se abre, el partido aparece en «Anotar» y se puede seguir anotando; al volver la red se envía todo

#### Scenario: Versión nueva durante un partido
- **WHEN** se publica una versión nueva mientras alguien anota
- **THEN** no se recarga la página; el aviso aparece al salir de la pantalla de anotar
