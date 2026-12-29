# club-integration

## ADDED Requirements

### Requirement: Escudos de un partido preparado
Al crear un partido, la aplicación de un club MUST poder indicar la dirección del escudo de cada equipo. El sistema MUST aceptar solo direcciones del almacenamiento registrado para ese club y MUST crear el partido sin el escudo si la dirección falta, no es válida o no es de ese almacenamiento. Los escudos MUST conservarse mientras se anota el partido, también tras un relevo.

#### Scenario: Con los dos escudos
- **WHEN** un club crea un partido con las direcciones de dos escudos de su almacenamiento, y se anota entero desde un móvil
- **THEN** al importarlo por código están disponibles los dos escudos

#### Scenario: Dirección ajena
- **WHEN** un club envía la dirección de una imagen que no está en su almacenamiento
- **THEN** el partido se crea sin ese escudo y el sistema no la descarga

#### Scenario: Club sin almacenamiento registrado
- **WHEN** un club autorizado, sin almacenamiento registrado, crea un partido con escudos
- **THEN** el partido se crea igual, sin escudos

#### Scenario: Anotado con una versión anterior de la web
- **WHEN** quien anota tiene abierta una versión de la web anterior a los escudos
- **THEN** los escudos se conservan

### Requirement: Servir un escudo
El sistema MUST dar la imagen del escudo de cada equipo a quien tenga el código del partido, con los mismos límites que las demás lecturas por código. MUST entregar solo imágenes PNG, JPEG o WebP, comprobadas por su contenido, y MUST limitar el tamaño y el tiempo de la descarga.

#### Scenario: Escudo disponible
- **WHEN** se pide el escudo del equipo local de un partido que lo tiene
- **THEN** se recibe la imagen

#### Scenario: Sin escudo
- **WHEN** se pide el escudo de un equipo que no lo tiene, o de un código que no existe
- **THEN** se responde que no se ha encontrado

#### Scenario: Contenido que no es una imagen
- **WHEN** la dirección guardada devuelve una página, un SVG o un archivo demasiado grande
- **THEN** se responde con un error y no se entrega ese contenido

#### Scenario: Redirección
- **WHEN** la dirección guardada redirige a otra
- **THEN** no se sigue y se responde con un error
