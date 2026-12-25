# project-import-export Specification

## Purpose

Guardar un proyecto completo en un archivo ZIP, que sirve de copia de seguridad y para traer a la aplicación los partidos anotados en la web.

## Requirements

### Requirement: Exportar
El sistema MUST exportar como copia de seguridad un ZIP con todo lo necesario para reconstruir el proyecto, salvo el vídeo: datos, equipos, escudos, reglas, estado inicial, eventos con sus tiempos y diseños. Exportar MUST NOT ser necesario para generar el vídeo.

#### Scenario: Ida y vuelta
- **WHEN** se exporta un proyecto y se importa en otro equipo
- **THEN** contenido, escudos, cronología y diseños son idénticos

### Requirement: Autosuficiencia para el renderer
El paquete MUST incluir el marcador ya calculado, con su aspecto y el instante de cada cambio, para generarlo sin aplicar reglas de voleibol ni acceder a la web.

#### Scenario: Cambios
- **WHEN** un proyecto tiene un punto en 18,5 s
- **THEN** el paquete indica que desde el milisegundo 18500 se muestra el marcador con ese punto

#### Scenario: Incoherencia
- **WHEN** los datos calculados no corresponden al proyecto del paquete
- **THEN** se puede detectar a partir del propio paquete

### Requirement: Proyectos incompletos
El sistema MUST permitir exportar como copia proyectos sin eventos o con tiempos ausentes, negativos o desordenados, avisando de que no se podrá generar el vídeo y marcándolo en el paquete.

#### Scenario: Eventos sin tiempo
- **WHEN** se exporta con tres eventos sin tiempo
- **THEN** se avisa, se permite continuar y el paquete queda marcado como no apto para vídeo

### Requirement: Versión de esquema
Todo paquete MUST indicar su versión de esquema y MUST exportarse con la más baja que represente su contenido: 3 sin nada posterior, 4 amistoso, 5 portada personalizada, 6 piezas de patrocinio y 7 todos los sets. El sistema MUST migrar las anteriores al importar o al abrir lo guardado, sin perder datos, y el estudio y el renderer MUST conocer la misma versión.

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

### Requirement: Validar al importar
El sistema MUST validar por completo el paquete antes de guardar y mostrar errores comprensibles.

#### Scenario: Corrupto
- **WHEN** se importa un archivo que no es ZIP, o al que le faltan o tiene dañados datos obligatorios
- **THEN** se explica el problema y no se guarda nada

#### Scenario: Tamaño excesivo
- **WHEN** el contenido descomprimido supera el límite
- **THEN** se rechaza sin bloquear la aplicación

### Requirement: No pisar proyectos
El sistema MUST preguntar, si se importa un proyecto que ya existe, si se reemplaza o se guarda como copia.

#### Scenario: Ya existe
- **WHEN** se importa un proyecto ya presente y el usuario elige copia
- **THEN** quedan ambos

### Requirement: Partidos anotados en la web
La aplicación MUST importar los ZIP exportados por la web publicada y permitir ajustarlos a un vídeo. Las reglas de cada set con que se anotó el partido MUST pasar al proyecto.

#### Scenario: Anotado durante el partido
- **WHEN** se importa un partido anotado en la web, se elige su vídeo y se desplazan los eventos hasta que coinciden
- **THEN** se puede generar el vídeo sin volver a anotar

#### Scenario: Reglas cambiadas al anotar
- **WHEN** se importa un partido anotado al mejor de 3 con los sets a 21 puntos y 3 tiempos muertos
- **THEN** el proyecto tiene esas reglas en «Formato», dentro de «Partido» y el marcador de cada set coincide con el anotado

### Requirement: Importar por código
La aplicación MUST permitir importar un partido anotado en directo escribiendo en un único campo su código de lectura o su enlace para seguirlo, con conexión, y MUST explicar el problema si el texto no es ninguno de los dos, no hay conexión, el código no existe o el partido ha caducado. El botón «Buscar» MUST estar centrado en esa zona. Importar un ZIP MUST seguir funcionando sin conexión.

#### Scenario: Código válido
- **WHEN** se escribe el código de un partido de la nube
- **THEN** se muestran los equipos, el resultado y los sets para elegir qué importar

#### Scenario: Enlace para seguir
- **WHEN** se pega `https://marcador.rotamos.es/v/K7M3QX` o el mismo enlace con `#/ver/K7M3QX`
- **THEN** se busca el partido `K7M3QX`, igual que al escribir el código

#### Scenario: Enlace para anotar
- **WHEN** se pega el enlace para anotar el partido
- **THEN** se indica que hace falta el código o el enlace para seguirlo, y no se consulta al servidor

#### Scenario: Texto no válido
- **WHEN** se escribe un texto que no es un código ni contiene un enlace para seguir un partido
- **THEN** se explica qué se puede escribir y no se consulta al servidor

#### Scenario: Sin conexión
- **WHEN** se intenta importar por código sin conexión
- **THEN** se indica que hace falta conexión y no se crea ningún proyecto

#### Scenario: Partido en curso
- **WHEN** se importa un partido que aún se está anotando
- **THEN** se avisa de que se importa lo anotado hasta ese momento

### Requirement: Partido entero o por sets
Al importar un partido de la nube, la aplicación MUST permitir elegir el partido entero, que da un único proyecto, o varios sets, que dan un proyecto por set con su estado inicial: número de set, resultado de los sets anteriores y saque.

#### Scenario: Un set
- **WHEN** se importa solo el set 2 de un partido cuyo primer set acabó 25-21 para el local
- **THEN** se crea un proyecto que empieza en el set 2, con 1-0 en sets y el resultado 25-21 del set anterior, y solo los eventos del set 2

#### Scenario: Partido entero
- **WHEN** se importa el partido entero
- **THEN** se crea un proyecto con todos los sets y eventos

#### Scenario: Nombre
- **WHEN** se importan los sets 1 y 3
- **THEN** se crean dos proyectos con el nombre del partido y el número del set

### Requirement: Proyecto local tras importar
Un proyecto importado de la nube MUST ser independiente de ella: sus cambios MUST NOT enviarse a la nube, y los cambios posteriores en la nube MUST NOT modificarlo.

#### Scenario: Corregir en el escritorio
- **WHEN** se corrige un punto en el proyecto importado
- **THEN** quien sigue el partido en directo no ve el cambio

#### Scenario: Importar otra vez
- **WHEN** se importa de nuevo un partido ya importado
- **THEN** se pregunta si se reemplaza o se guarda como copia

### Requirement: Botón Importar marcador
Las pestañas «Marcador» y «Cronología» MUST ofrecer, junto a «Modificar diseño», un botón «Importar marcador» con icono de importación, que despliegue en la misma pantalla la importación desde un ZIP y desde un partido en directo, y la pliegue al volver a pulsarlo.

#### Scenario: Desplegar
- **WHEN** se pulsa «Importar marcador» en «Marcador» o en «Cronología»
- **THEN** se ven la elección de un archivo ZIP y el campo del partido en directo, sin cambiar de pestaña

#### Scenario: Plegar
- **WHEN** se vuelve a pulsar «Importar marcador»
- **THEN** la importación se oculta

#### Scenario: Escribir en el campo
- **WHEN** con el vídeo abierto se escribe o se pega en el campo del partido
- **THEN** el texto entra en el campo y no actúan los atajos de anotar ni los del vídeo

### Requirement: Importar en el proyecto abierto
Importar desde «Importar marcador» MUST sustituir la anotación del proyecto abierto (eventos, estado inicial y reglas) y MUST NOT crear otro proyecto ni cambiar los datos del partido, el diseño del marcador, las pantallas de presentación, el vídeo, los escudos o las alineaciones.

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
Antes de cambiar el proyecto, la aplicación MUST pedir confirmación mostrando qué equipo importado corresponde a cada equipo del proyecto, con la opción de intercambiarlos y la de usar los nombres y colores importados. Si ya hay eventos, MUST avisar de que se sustituyen y no se puede deshacer.

#### Scenario: Conservar los equipos
- **WHEN** se confirma sin marcar el uso de nombres y colores
- **THEN** el proyecto conserva nombres, abreviaturas y colores de sus equipos

#### Scenario: Traer nombres y colores
- **WHEN** se confirma marcando el uso de nombres y colores
- **THEN** los equipos del proyecto toman el nombre, la abreviatura y los colores importados, y conservan escudos y alineaciones

#### Scenario: Valor propuesto
- **WHEN** los dos equipos del proyecto siguen llamándose «Equipo A» y «Equipo B»
- **THEN** el uso de nombres y colores aparece marcado, y en cualquier otro caso, sin marcar

#### Scenario: Equipos cambiados de lado
- **WHEN** se confirma con los equipos intercambiados
- **THEN** los puntos, sets, saques y tiempos muertos del equipo local importado son del equipo B del proyecto, y al revés

#### Scenario: Cancelar
- **WHEN** se cancela la confirmación
- **THEN** el proyecto no cambia

### Requirement: Un set o el partido entero en el proyecto
Al importar en un proyecto abierto un partido en directo, la aplicación MUST permitir elegir el partido entero o un solo set, con su estado inicial.

#### Scenario: Un set
- **WHEN** se importa en el proyecto el set 2 de un partido cuyo primer set acabó 25-21
- **THEN** el proyecto empieza en el set 2, con el 25-21 del set anterior, y solo tiene los eventos del set 2

### Requirement: Importar un amistoso
Al importar un amistoso anotado en la web, el proyecto MUST quedar como amistoso, con sus sets cortados y, si terminó, con su fin del partido.

#### Scenario: Amistoso terminado
- **WHEN** se importa por código un amistoso terminado 2-2 con un set cerrado en 18-15
- **THEN** el proyecto es un amistoso con ese set ganado 18-15 y el partido terminado en empate

### Requirement: Límites al importar
Al importar un paquete, el sistema MUST rechazar los nombres de equipos y de jugadoras y jugadores de más de 100 caracteres y los logotipos de patrocinador que no estén en la ruta que les corresponde, con un error de importación claro.

#### Scenario: Nombre larguísimo
- **WHEN** se importa un paquete con un nombre de equipo de miles de caracteres
- **THEN** se rechaza indicando qué campo no es válido, y la pestaña sigue respondiendo
