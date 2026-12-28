# Spec Delta

## MODIFIED Requirements

### Requirement: Versión de esquema
Todo paquete MUST indicar su versión de esquema y MUST exportarse con la más baja que represente su contenido: 3 sin nada posterior, 4 amistoso, 5 portada personalizada, 6 piezas de patrocinio, 7 todos los sets y 8 rotación, cambios o fallos de saque. El sistema MUST migrar las anteriores al importar o al abrir lo guardado, sin perder datos, y el estudio y el renderer MUST conocer la misma versión.

#### Scenario: Versión futura
- **WHEN** se importa un paquete con versión superior a la conocida
- **THEN** se rechaza indicando que hace falta una aplicación más reciente

#### Scenario: Paquete de la versión 1
- **WHEN** se importa un ZIP de la versión 1
- **THEN** se conservan sus datos, con 2 tiempos muertos por set y ninguno pedido, y sin presentación activada

#### Scenario: Paquete de la versión 2
- **WHEN** se importa un ZIP de la versión 2, como los de la primera web publicada
- **THEN** se conservan sus datos, sin presentación activada

#### Scenario: Paquete de la versión 3
- **WHEN** se importa un ZIP de la versión 3
- **THEN** se conservan sus datos sin cambios, con la portada «Clásica» antes de la grabación

#### Scenario: Exportar un partido oficial
- **WHEN** se exporta un partido al mejor de 5 con la portada sin tocar
- **THEN** el paquete lleva la versión 3 y lo abre también una versión anterior de la aplicación

#### Scenario: Exportar un amistoso
- **WHEN** se exporta un amistoso con la portada sin tocar
- **THEN** el paquete lleva la versión 4 y una versión anterior lo rechaza indicando que hace falta una más reciente

#### Scenario: Exportar una portada personalizada
- **WHEN** se exporta un proyecto con un elemento de la portada movido o con la portada encima del vídeo
- **THEN** el paquete lleva la versión 5, con las imágenes añadidas dentro, y una versión anterior lo rechaza indicando que hace falta una más reciente

#### Scenario: Lista completa
- **WHEN** se exporta un proyecto con piezas de patrocinio, o con todos los sets por jugar
- **THEN** el paquete lleva la versión 6, o la 7, como dicen los requisitos de patrocinadores y de reglas

#### Scenario: Misma versión en los dos programas
- **WHEN** una función nueva sube la versión del esquema en el estudio y no en el renderer
- **THEN** las pruebas automáticas fallan

#### Scenario: Proyecto ya guardado
- **WHEN** se abre un proyecto creado antes de este cambio
- **THEN** funciona sin que el usuario tenga que hacer nada

#### Scenario: Aspecto conservado
- **WHEN** se migra un diseño usado en vídeos 16:9, con nombre corto en los dos equipos o en ninguno
- **THEN** el marcador queda en el mismo sitio y mostrando los mismos nombres que antes

#### Scenario: Exportar un partido con rotación
- **WHEN** se exporta un proyecto con dorsales, cambios o algún fallo de saque
- **THEN** el paquete lleva la versión 8 y una versión anterior lo rechaza indicando que hace falta una más reciente

## ADDED Requirements

### Requirement: Volcar la rotación
Al importar un partido por código, el partido entero o por sets, el proyecto MUST conservar los dorsales, los cambios y los fallos de saque. Los dorsales MUST NOT añadirse solos a la alineación de «Equipos».

#### Scenario: Importar un set
- **WHEN** se importa solo el set 2 de un partido con rotación
- **THEN** el proyecto tiene los dorsales con que empezó ese set, sus cambios y sus fallos de saque

#### Scenario: Partido sin rotación
- **WHEN** se importa un partido anotado antes de este cambio
- **THEN** el proyecto es igual que hasta ahora y se exporta con la misma versión
