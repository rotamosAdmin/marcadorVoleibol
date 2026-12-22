# project-statistics Specification

## Purpose

Permite obtener, desde un proyecto del estudio, las mismas estadísticas que se ven al terminar un partido anotado en directo, de un set o del partido entero, aunque el partido esté repartido en un proyecto por set.

## Requirements

### Requirement: Botón «Estadísticas» en el proyecto
La pestaña «Marcador» MUST ofrecer un botón «Estadísticas» con su icono cuando el proyecto tenga al menos un punto que cuente en el marcador. Sin ningún punto MUST NOT aparecer.

#### Scenario: Con puntos
- **WHEN** se abre «Marcador» en un proyecto con el set 2 anotado
- **THEN** se ve el botón «Estadísticas»

#### Scenario: Sin puntos
- **WHEN** se abre «Marcador» en un proyecto recién creado
- **THEN** no se ve el botón «Estadísticas»

### Requirement: Elegir un set o el partido entero
Al pulsar «Estadísticas», la aplicación MUST ofrecer una opción por cada set del proyecto con algún punto («Set 2») y, solo si con el proyecto termina el partido, «Partido entero». Si la única opción es un set, MUST abrir sus estadísticas directamente, sin preguntar.

#### Scenario: Proyecto de un set que no termina el partido
- **WHEN** se pulsa «Estadísticas» en un proyecto con solo el set 2, que acaba 25-21 y deja el partido 1-1
- **THEN** se abren directamente las estadísticas del set 2

#### Scenario: Proyecto con el último set
- **WHEN** se pulsa «Estadísticas» en un proyecto con solo el set 4, con el que el local gana 3-1
- **THEN** se puede elegir «Set 4» o «Partido entero»

#### Scenario: Partido entero en un proyecto
- **WHEN** se pulsa «Estadísticas» en un proyecto con los sets 1 a 3 de un partido ganado 3-0
- **THEN** se puede elegir «Set 1», «Set 2», «Set 3» o «Partido entero»

#### Scenario: Partido sin terminar
- **WHEN** el proyecto tiene los sets 1 y 2 y el partido no ha terminado
- **THEN** se ofrecen «Set 1» y «Set 2», sin «Partido entero»

#### Scenario: Amistoso terminado
- **WHEN** el proyecto es un amistoso con su fin del partido
- **THEN** se ofrece «Partido entero»

### Requirement: Estadísticas de un set
Las estadísticas de un set MUST verse en la misma pantalla que al anotar en directo, con «Volver», compartir, fecha, hora, el resultado del set en los colores de cada equipo y una sola tarjeta de set con su duración, su tanteo y su cronología.

#### Scenario: Set 2
- **WHEN** se generan las estadísticas del set 2 de un proyecto
- **THEN** se ve una sola tarjeta, «Set 2», con su duración, su tanteo final y la cronología de sus puntos y tiempos muertos

### Requirement: Estadísticas del partido entero en un proyecto
Si el proyecto tiene todos los sets del partido, «Partido entero» MUST mostrar las estadísticas de todos ellos como al anotar en directo, sin preguntar nada más.

#### Scenario: Partido entero
- **WHEN** se elige «Partido entero» en un proyecto con los sets 1 a 4 de un partido ganado 3-1
- **THEN** se ve el resultado 3-1 y una tarjeta por set con su duración y su cronología

### Requirement: Elegir los proyectos de los sets anteriores
Si el proyecto no empieza en el set 1, «Partido entero» MUST preguntar, por cada set anterior, qué proyecto guardado lo tiene, con «Sin datos» como opción. Solo MUST ofrecer proyectos con ese set terminado, y MUST proponer el que tenga los mismos equipos y el resultado que guarda el estado inicial; si hay varios o ninguno, MUST proponer «Sin datos».

#### Scenario: Propuesta
- **WHEN** el proyecto del set 3 empieza con 25-21 y 23-25 y hay guardados un proyecto del set 1 que acabó 25-21 y otro del set 2 que acabó 23-25, con los mismos equipos
- **THEN** se proponen esos dos proyectos para los sets 1 y 2

#### Scenario: Cambiar la propuesta
- **WHEN** para el set 1 se elige otro proyecto que tiene el set 1 terminado
- **THEN** las estadísticas usan la cronología de ese proyecto para el set 1

#### Scenario: Ningún proyecto
- **WHEN** no hay ningún proyecto guardado con el set 2 terminado
- **THEN** para el set 2 solo se puede elegir «Sin datos»

#### Scenario: Cancelar
- **WHEN** se cancela la elección de proyectos
- **THEN** no se abren las estadísticas y se sigue en «Marcador»

### Requirement: Resultado distinto del estado inicial
Si el proyecto elegido para un set lo terminó con un resultado distinto del que guarda el estado inicial, la aplicación MUST indicarlo junto a esa elección, y las estadísticas MUST usar el resultado del proyecto elegido para ese set.

#### Scenario: No coincide
- **WHEN** el estado inicial dice que el set 1 acabó 25-21 y se elige un proyecto en el que acabó 25-19
- **THEN** junto a la elección se indica «Acabó 25-19, no 25-21», y si se sigue, el set 1 aparece 25-19

### Requirement: Aviso de sets sin datos
Si algún set anterior queda en «Sin datos», antes de abrir las estadísticas la aplicación MUST avisar de que solo los sets con datos tendrán su cronología, nombrando los que no, y MUST permitir seguir o volver a la elección.

#### Scenario: Ninguno elegido
- **WHEN** en el proyecto del set 4 se elige «Partido entero» y se deja «Sin datos» en los sets 1, 2 y 3
- **THEN** se avisa de que solo el set 4 tendrá su cronología y los sets 1, 2 y 3 solo su resultado

#### Scenario: Algunos elegidos
- **WHEN** se eligen proyectos para los sets 1 y 3 y el set 2 queda en «Sin datos»
- **THEN** se avisa de que el set 2 solo tendrá su resultado

#### Scenario: Todos elegidos
- **WHEN** todos los sets anteriores tienen un proyecto elegido
- **THEN** se abren las estadísticas sin avisar

### Requirement: Set sin datos en las estadísticas
Un set sin datos MUST aparecer en la pantalla, en la imagen y en el PDF con su número y su tanteo final en los colores de cada equipo, sin duración ni cronología. Si el estado inicial solo guarda cuántos sets ganó cada equipo, sus sets sin datos MUST aparecer sin tanteo. La duración total MUST NOT mostrarse si falta la de algún set.

#### Scenario: Con resultado
- **WHEN** el set 1 queda sin datos y el estado inicial guarda que acabó 25-21
- **THEN** la tarjeta «Set 1» muestra 25 y 21 en los colores de cada equipo, sin cronología ni duración

#### Scenario: Solo sets ganados
- **WHEN** el estado inicial solo guarda que el local llevaba 2 sets y el visitante 1, y ninguno tiene datos
- **THEN** los sets 1, 2 y 3 aparecen sin tanteo, el resultado del partido es el correcto y no hay duración total

### Requirement: Fecha, hora y duraciones en el estudio
La fecha y la hora MUST ser las de «Partido» del proyecto desde el que se pulsa «Estadísticas», y MUST NOT mostrarse si están vacías. La duración de un set MUST medirse con el tiempo de vídeo, desde su primer punto hasta su cierre; si algún evento del set no tiene tiempo de vídeo y el proyecto viene de la nube, con la hora real a la que se anotaron; si no, el set MUST NOT mostrar duración.

#### Scenario: Anotado sobre el vídeo
- **WHEN** el primer punto del set 1 está en el minuto 2:10 del vídeo y su cierre en el 27:36
- **THEN** el set 1 dura 25:26, aunque se anotara en otro momento

#### Scenario: Importado de la nube sin situar
- **WHEN** el proyecto se importó por código y sus eventos aún no tienen tiempo de vídeo
- **THEN** las duraciones son las mismas que en «Estadísticas» del móvil

#### Scenario: Sin fecha
- **WHEN** «Partido» no tiene fecha ni hora
- **THEN** la cabecera de las estadísticas no las muestra

### Requirement: Duración total
Con todo el partido en un proyecto, la duración total MUST ir del primer punto al cierre del último set, descansos incluidos. Al combinar proyectos, MUST ser la suma de las duraciones de los sets.

#### Scenario: Varios proyectos
- **WHEN** los sets 1, 2 y 3 vienen de tres proyectos y duran 24:10, 26:05 y 22:00
- **THEN** la duración total es 1:12:15

### Requirement: Estado inicial a mitad de set
Si el primer set del proyecto empieza con un tanteo distinto de 0-0, su cronología MUST empezar con ese tanteo marcado como punto de partida y MUST NOT inventar los puntos anteriores.

#### Scenario: Vídeo empezado a mitad del set
- **WHEN** el proyecto empieza el set 3 con 8-5
- **THEN** la cronología del set 3 empieza con el 8-5 y sigue con los puntos anotados

### Requirement: Volver y compartir desde el estudio
«Volver» MUST regresar a «Marcador» del proyecto. Compartir MUST ofrecer «Compartir imagen» y «Compartir PDF», con el mismo contenido que al anotar en directo y el tema de la aplicación, y MUST NOT ofrecer «Compartir historial». Si no se pueden compartir archivos, MUST guardarlos en el equipo.

#### Scenario: Volver
- **WHEN** se pulsa «Volver» en las estadísticas
- **THEN** se ve «Marcador» del proyecto

#### Scenario: PDF en la aplicación de Windows
- **WHEN** se elige «Compartir PDF»
- **THEN** se guarda el PDF del partido en el equipo

#### Scenario: Sin historial
- **WHEN** se abre compartir en las estadísticas de un proyecto
- **THEN** no aparece «Compartir historial»

### Requirement: Sin conexión y sin cambiar los proyectos
Las estadísticas MUST calcularse en el equipo, sin conexión, MUST NOT enviar nada a la nube y MUST NOT modificar ninguno de los proyectos usados.

#### Scenario: Sin conexión
- **WHEN** se generan las estadísticas del partido entero sin conexión
- **THEN** se ven igual que con conexión

#### Scenario: Proyectos intactos
- **WHEN** se generan las estadísticas combinando tres proyectos
- **THEN** ninguno de los tres cambia su fecha de modificación ni sus eventos
