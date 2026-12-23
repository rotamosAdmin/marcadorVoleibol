# Spec Delta

## ADDED Requirements

### Requirement: Envío que no responde
Si una petición a la nube no responde en un tiempo razonable, el sistema MUST tratarla como un fallo de red: MUST mostrar «Sin conexión» a quien anota, volver a intentarlo y seguir guardando en el dispositivo; a quien sigue el partido, MUST mostrarle el mismo aviso que sin conexión.

#### Scenario: Wifi colgada
- **WHEN** se anota con una red que ni responde ni falla
- **THEN** a los pocos segundos aparece «Sin conexión», y al volver la red se envía todo lo anotado

#### Scenario: Pestaña oculta
- **WHEN** quien sigue un partido deja la pestaña en segundo plano
- **THEN** no se consulta la nube hasta que vuelve a la pestaña, y entonces se actualiza enseguida

### Requirement: Partido demasiado grande para enviar
Si el registro de un partido pasa del tamaño que admite la nube, el sistema MUST avisar de que el partido es demasiado grande para enviarlo, MUST NOT decir que el enlace no es válido y MUST conservar el partido en el dispositivo.

#### Scenario: Partido con muchísimas correcciones
- **WHEN** un partido supera el tamaño máximo al enviarlo
- **THEN** la pantalla de anotar avisa «El partido es demasiado grande para enviarlo» y se puede seguir anotando en el dispositivo
