# Spec Delta

## ADDED Requirements

### Requirement: Comprobar los partidos guardados
Al abrir la lista de partidos para anotar, el sistema MUST comprobar qué partidos guardados en el dispositivo siguen en la nube usando su enlace de edición, no su código de lectura, y esa comprobación MUST NOT contar como un intento de probar códigos ni bloquear las lecturas del dispositivo.

#### Scenario: Muchos partidos caducados
- **WHEN** quien anota tiene doce partidos guardados que han caducado y abre la lista
- **THEN** desaparecen de la lista y puede seguir un partido por su código enseguida

#### Scenario: Sin conexión al abrir la lista
- **WHEN** se abre la lista sin conexión o la nube no responde
- **THEN** se muestran todos los partidos guardados y no se borra ninguno

### Requirement: Plataforma intercambiable
La lógica de la API MUST NOT depender de la plataforma donde se publica: el origen de cada petición, las variables de entorno y el registro de errores MUST quedar en el adaptador de la plataforma, y el almacén y los límites MUST tener pruebas que se ejecuten contra la implementación real.

#### Scenario: Otra plataforma
- **WHEN** se publica la API en otra plataforma de funciones
- **THEN** basta con escribir su adaptador, que da el origen de cada petición, y los límites siguen sin poder saltarse con una cabecera inventada

#### Scenario: Ruta mal escrita
- **WHEN** llega una dirección con un `%` que no forma un carácter válido
- **THEN** se responde como a un código que no existe y no se registra un error
