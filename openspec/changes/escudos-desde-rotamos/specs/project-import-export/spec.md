# project-import-export

## ADDED Requirements

### Requirement: Escudos al importar por código
Al importar por código un partido que tiene escudos, los proyectos nuevos MUST llevarlos ya puestos en sus equipos, validados igual que un escudo cargado a mano. Si alguno no se puede descargar o no es válido, el partido MUST importarse igualmente, sin ese escudo.

#### Scenario: Partido con escudos
- **WHEN** se importa por código un partido con los dos escudos
- **THEN** «Equipos» y el marcador los muestran sin haber cargado ningún archivo

#### Scenario: Varios sets
- **WHEN** se importan por separado los sets 1 y 2 de ese partido
- **THEN** los dos proyectos llevan los escudos

#### Scenario: Solo uno
- **WHEN** el rival no tiene escudo
- **THEN** el equipo del club lleva el suyo y el rival queda sin escudo

#### Scenario: No se puede descargar
- **WHEN** un escudo no llega a tiempo o ya no existe
- **THEN** el partido se importa sin ese escudo, que se puede cargar en «Equipos»

#### Scenario: Partido sin Rotamos
- **WHEN** se importa un partido creado directamente en la web
- **THEN** se importa como hasta ahora, sin escudos

### Requirement: Colores al importar con escudo
Al importar por código, un equipo con escudo cuyo color sea el de por defecto de su lado MUST tomar los colores sugeridos por el escudo, distinguibles de los del otro equipo. Un equipo con cualquier otro color MUST conservarlo.

#### Scenario: Color del club
- **WHEN** el equipo del club llega con su color y su escudo
- **THEN** conserva el color del club, aunque el escudo sugiera otro

#### Scenario: Rival sin color
- **WHEN** el rival llega con escudo y sin color propio
- **THEN** sus colores son los de su escudo

#### Scenario: Color elegido al anotar
- **WHEN** quien anota cambió el color del rival
- **THEN** se conserva el elegido

## MODIFIED Requirements

### Requirement: Importar en el proyecto abierto
Importar desde «Importar marcador» MUST sustituir la anotación del proyecto abierto (eventos, estado inicial y reglas) y MUST NOT crear otro proyecto ni cambiar los datos del partido, el diseño del marcador, las pantallas de presentación, el vídeo, los escudos ya puestos o las alineaciones.

#### Scenario: Diseño ya preparado
- **WHEN** en un proyecto con diseño, escudos y vídeo propios y sin puntos se importa un partido anotado en la web
- **THEN** el mismo proyecto muestra el resultado importado con su diseño, sus escudos y su vídeo

#### Scenario: Desde un ZIP
- **WHEN** se importa en el proyecto un ZIP exportado de otro proyecto con puntos anotados
- **THEN** el proyecto toma sus eventos, con los tiempos que traigan, y conserva su diseño

#### Scenario: ZIP sin anotación
- **WHEN** se elige un ZIP válido que no tiene ningún evento
- **THEN** se avisa de que no tiene nada anotado y el proyecto no cambia

#### Scenario: ZIP no válido
- **WHEN** se elige un archivo dañado o que no es un paquete
- **THEN** se explica el problema y el proyecto no cambia

#### Scenario: Situar en el vídeo
- **WHEN** se importa en el proyecto un partido en directo y se sitúa su primer punto en el vídeo
- **THEN** los demás eventos se colocan según la hora a la que se anotaron

### Requirement: Confirmar la importación en el proyecto
Antes de cambiar el proyecto, la aplicación MUST pedir confirmación mostrando qué equipo importado corresponde a cada equipo del proyecto, con la opción de intercambiarlos y la de usar los nombres y colores importados. Si lo importado trae escudos, esa opción MUST decirlo y MUST ponerlos en los equipos del proyecto que no tengan. Si ya hay eventos, MUST avisar de que se sustituyen y no se puede deshacer.

#### Scenario: Conservar los equipos
- **WHEN** se confirma sin marcar el uso de nombres y colores
- **THEN** el proyecto conserva nombres, abreviaturas, colores y escudos de sus equipos, y un equipo sin escudo sigue sin él

#### Scenario: Traer nombres y colores
- **WHEN** se confirma marcando el uso de nombres y colores
- **THEN** los equipos del proyecto toman el nombre, la abreviatura y los colores importados, y conservan alineaciones y los escudos que ya tengan

#### Scenario: Traer los escudos que faltan
- **WHEN** se confirma marcando esa opción, el partido importado trae los dos escudos y en el proyecto solo el equipo A tiene uno
- **THEN** el equipo A conserva el suyo y el equipo B toma el importado

#### Scenario: Valor propuesto
- **WHEN** los dos equipos del proyecto siguen llamándose «Equipo A» y «Equipo B»
- **THEN** el uso de nombres y colores aparece marcado, y en cualquier otro caso, sin marcar

#### Scenario: Equipos cambiados de lado
- **WHEN** se confirma con los equipos intercambiados
- **THEN** los puntos, sets, saques, tiempos muertos y escudo del equipo local importado son del equipo B del proyecto, y al revés

#### Scenario: Cancelar
- **WHEN** se cancela la confirmación
- **THEN** el proyecto no cambia
