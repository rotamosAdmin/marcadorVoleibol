# club-integration

## ADDED Requirements

### Requirement: Aplicaciones autorizadas
El sistema MUST aceptar la creación y la consulta de partidos desde la aplicación de un club solo con una credencial propia de ese club, que se MUST poder retirar sin afectar a las demás. Sin ninguna credencial configurada, el resto del marcador MUST funcionar igual.

#### Scenario: Club sin integración
- **WHEN** llega una petición sin credencial o con una que no está dada de alta
- **THEN** se rechaza sin crear nada ni revelar si el partido existe

#### Scenario: Retirar un club
- **WHEN** se retira la credencial de un club
- **THEN** sus peticiones se rechazan, las de otros clubes siguen funcionando y los partidos ya creados se pueden seguir anotando y viendo con sus enlaces

### Requirement: Crear un partido preparado
Una aplicación autorizada MUST poder crear un partido con los nombres de los equipos, sus colores y el formato, y recibir el enlace para anotar y el enlace para seguirlo. El partido MUST quedar sin empezar y sin ningún dispositivo que lo anote. Repetir la petición con el mismo partido y el mismo secreto MUST devolver los mismos enlaces.

#### Scenario: Crear
- **WHEN** Rotamos crea el partido «CV Marea – CV Norte» al mejor de 5
- **THEN** recibe los dos enlaces, y el partido figura como sin empezar

#### Scenario: Dos familias a la vez
- **WHEN** dos personas pulsan «Anotar» a la vez y Rotamos envía dos veces la misma petición
- **THEN** se crea un solo partido y las dos reciben el mismo enlace

#### Scenario: Sin color
- **WHEN** no se indica el color de un equipo
- **THEN** se usa el color por defecto del marcador

#### Scenario: Datos no válidos
- **WHEN** falta el nombre de un equipo o el formato no existe
- **THEN** se rechaza y no se crea el partido

### Requirement: Consultar un partido
Una aplicación autorizada MUST poder consultar, con el secreto del partido, si está sin empezar, en juego o terminado, la hora del último cambio, los sets ganados, los puntos de cada set terminado y la cronología. La consulta MUST NOT cambiar quién lo anota ni renovar su caducidad.

#### Scenario: En juego
- **WHEN** se consulta un partido en el set 2, con el primero 25-21
- **THEN** figura en juego, con un set terminado 25-21

#### Scenario: Terminado
- **WHEN** se consulta un partido terminado
- **THEN** figuran el resultado en sets, los puntos de cada set y, en un amistoso igualado, que no hay ganador

#### Scenario: Empezado a mitad
- **WHEN** se consulta un partido que se empezó a anotar en el set 2 sin saber los puntos del primero
- **THEN** el resultado en sets es el correcto, el set 1 figura sin puntos y se indica desde dónde se anotó

#### Scenario: Partido borrado
- **WHEN** se consulta un partido eliminado o caducado
- **THEN** se rechaza igual que un secreto incorrecto

### Requirement: Cronología sin dorsales
La cronología que recibe la aplicación MUST contener los puntos, con el tanteo y si fueron por fallo de saque, los tiempos muertos, los cambios de saque, las correcciones y el inicio y el final de cada set, con su hora real. MUST NOT contener dorsales, rotaciones ni cambios.

#### Scenario: Partido con rotación
- **WHEN** se consulta un partido en el que se han puesto dorsales
- **THEN** la cronología trae los puntos y no menciona ningún dorsal
