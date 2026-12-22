# scoreboard-designer Specification

## Purpose

Personalizar el aspecto del marcador y comprobar, antes de generar el vídeo, cómo se verá exactamente.

## Requirements

### Requirement: Ir y volver entre el marcador y el diseño
Junto al botón de elegir vídeo, el programa MUST ofrecer «Modificar diseño», con un icono de paleta, que lleva a «Diseño». «Diseño» MUST NOT ofrecer un botón para volver a «Marcador»: se vuelve con su pestaña.

#### Scenario: Ida y vuelta
- **WHEN** en «Marcador» se pulsa «Modificar diseño» y después la pestaña «Marcador»
- **THEN** se ve «Diseño» y se vuelve a «Marcador», con el vídeo en el mismo momento

#### Scenario: Sin botón de vuelta
- **WHEN** se abre «Diseño»
- **THEN** no aparece «Modificar valores marcador»

### Requirement: Dos formatos
El sistema MUST ofrecer un marcador horizontal de estilo televisivo, con un equipo a cada lado, y otro apilado, con un equipo encima del otro.

#### Scenario: Cambiar de formato
- **WHEN** el usuario elige el apilado
- **THEN** la vista previa lo muestra con los mismos equipos y marcador, el equipo A encima del B

### Requirement: Elementos visibles
El sistema MUST permitir mostrar u ocultar por separado el nombre y escudo de cada equipo, las puntuaciones, los sets ganados, el saque, las marcas de tiempos muertos y el aviso de tiempo muerto. Los sets ganados y el resultado de cada set MUST mostrarse siempre una vez terminado el partido, y el saque y las marcas de tiempos muertos MUST NOT mostrarse.

#### Scenario: Ocultar
- **WHEN** el usuario oculta los sets ganados y el partido no ha terminado
- **THEN** desaparecen y el marcador se reajusta sin dejar hueco

#### Scenario: Ocultos al terminar el partido
- **WHEN** los sets ganados están ocultos y termina el partido
- **THEN** aparecen en su sitio habitual

#### Scenario: Visibles en el diseño, fuera al terminar
- **WHEN** el diseño muestra el saque y las marcas de tiempos muertos y termina el partido
- **THEN** el diseño sigue marcándolos como visibles, pero el marcador de partido terminado no los dibuja

### Requirement: Apariencia
El sistema MUST permitir configurar colores principal, secundario, de fondo y de texto, usar o no los de cada equipo, tipografía de una lista incluida, tamaños de números, nombres y escudos, opacidad, bordes, radios, separación y acabado plano o televisivo.

#### Scenario: Colores de equipo
- **WHEN** está activo el uso de los colores de equipo
- **THEN** cada zona de equipo usa los suyos en vez de los generales

#### Scenario: Nombre largo
- **WHEN** un nombre no cabe en su espacio
- **THEN** se reduce hasta caber, sin cortarse ni solaparse

### Requirement: Posición y escala
El sistema MUST permitir configurar la escala y la posición del marcador: junto a qué borde vertical y horizontal se coloca, o centrado, y a qué distancia de cada uno, en porcentaje del alto y del ancho del vídeo. Cambiar la posición MUST NOT cambiar su tamaño, y el marcador MUST quedar siempre entero dentro del vídeo.

#### Scenario: Desde arriba y desde un lado
- **WHEN** se indica arriba a la derecha, a 5 % desde arriba y 3 % desde la derecha, en un vídeo 1920x1080
- **THEN** el marcador queda a 54 px del borde superior y a 58 px del derecho

#### Scenario: Resoluciones 16:9
- **WHEN** el mismo diseño se ve a 1280x720, 1920x1080 y 3840x2160
- **THEN** ocupa la misma proporción y posición

#### Scenario: Distancia que lo sacaría del vídeo
- **WHEN** la distancia indicada dejaría parte del marcador fuera
- **THEN** se queda pegado al borde contrario, con su tamaño

#### Scenario: Más grande que el vídeo
- **WHEN** con la escala elegida el marcador no cabe en el vídeo
- **THEN** se reduce proporcionalmente hasta caber

### Requirement: Vista previa
El sistema MUST mostrar una vista previa con datos del proyecto, actualizada al instante con cada cambio, a 1280x720, 1920x1080 y 3840x2160, o sobre un fotograma del vídeo del proyecto, con sus proporciones. La resolución MUST elegirse con el desplegable «Resolución» del recuadro «Formato». Bajo él, «Momento» MUST permitir elegir un evento de la cronología, y MUST verse solo si hay algún evento anotado.

#### Scenario: Cambiar una propiedad
- **WHEN** el usuario cambia un color
- **THEN** la vista previa lo refleja de inmediato

#### Scenario: Momento del partido
- **WHEN** hay eventos anotados y el usuario elige uno en «Momento»
- **THEN** la vista previa muestra el marcador de ese momento

#### Scenario: Sin eventos
- **WHEN** el proyecto no tiene ningún evento
- **THEN** «Formato» muestra «Resolución» pero no «Momento», y la vista previa muestra el estado inicial

#### Scenario: Sobre el vídeo
- **WHEN** el proyecto tiene vídeo y el usuario entra en el diseñador
- **THEN** el marcador se ve, y se puede arrastrar, sobre el fotograma en que estaba

### Requirement: Inicio y fin del marcador
El sistema MUST permitir elegir si el marcador aparece al comenzar el vídeo o con el primer inicio de set, y si desaparece al acabar el vídeo (por defecto) o en un tiempo dado. En un proyecto nuevo MUST aparecer al comenzar el vídeo; los proyectos ya creados MUST conservar lo que tenían. La sección MUST NOT explicar con un texto cuándo aparece y desaparece, salvo para avisar de que no llegará a verse.

#### Scenario: Por defecto
- **WHEN** se crea un proyecto y no se cambia nada
- **THEN** está elegido «Al comenzar el vídeo» y el marcador se ve desde 00:00 hasta el final

#### Scenario: Proyecto anterior
- **WHEN** se abre un proyecto guardado con «Con el primer inicio de set»
- **THEN** sigue elegido y el marcador aparece con el primer inicio de set

#### Scenario: No llegará a verse
- **WHEN** el marcador desaparece antes de aparecer
- **THEN** se avisa con ⚠ de que no llegará a verse

### Requirement: Varios diseños
El sistema MUST permitir guardar varios diseños con nombre en un proyecto, duplicarlos, eliminarlos y elegir cuál se usa.

#### Scenario: Cambiar de diseño
- **WHEN** el usuario elige otro diseño guardado
- **THEN** la vista previa y la exportación usan ese, y el anterior se conserva

#### Scenario: Último diseño
- **WHEN** solo queda un diseño
- **THEN** no se puede eliminar

### Requirement: Mover arrastrando
El sistema MUST permitir mover el marcador arrastrándolo sobre la vista previa, con ratón o dedo, y con las flechas del teclado, en pasos de 0,5 % o de 5 % con `Mayús`. Los campos de distancia MUST reflejarlo al momento, y viceversa.

#### Scenario: Arrastrar a otro cuadrante
- **WHEN** el usuario arrastra el marcador desde arriba a la izquierda hasta abajo a la derecha
- **THEN** las distancias pasan a medirse desde abajo y desde la derecha

#### Scenario: Centrar
- **WHEN** el usuario suelta el marcador cerca del centro horizontal
- **THEN** queda centrado en horizontal

#### Scenario: Flechas
- **WHEN** el marcador está seleccionado y se pulsa la flecha derecha
- **THEN** se desplaza un 0,5 % a la derecha

### Requirement: Nombre que se muestra
El sistema MUST permitir elegir en cada diseño, en cualquiera de los dos formatos, si de los equipos se muestra el nombre completo, la abreviatura o el nombre corto, en ese orden. En un diseño nuevo MUST estar elegida la abreviatura; los diseños ya creados MUST conservar lo que tenían. Si un equipo no tiene el elegido, se muestra su nombre completo.

#### Scenario: Diseño nuevo
- **WHEN** se crea un proyecto, o un diseño con «Nuevo»
- **THEN** «Nombre que se muestra» ofrece «Nombre completo», «Abreviatura» y «Nombre corto», con «Abreviatura» elegida

#### Scenario: Diseño anterior
- **WHEN** se abre un proyecto cuyo diseño muestra el nombre corto
- **THEN** sigue elegido «Nombre corto»

#### Scenario: Apilado estrecho
- **WHEN** en el apilado se elige la abreviatura
- **THEN** las dos filas muestran las abreviaturas y el marcador es más estrecho

#### Scenario: Sin nombre corto
- **WHEN** se elige el nombre corto y un equipo no lo tiene
- **THEN** de ese equipo se muestra el nombre completo

### Requirement: Marcas de tiempos muertos
El marcador MUST mostrar junto a cada equipo tantas marcas como tiempos muertos permite el set, encendidas las de los pedidos, en los dos formatos y sin ensancharlo.

#### Scenario: Uno de dos
- **WHEN** con máximo 2 un equipo ha pedido uno
- **THEN** desde ese instante ve una marca encendida y otra apagada

#### Scenario: Set sin tiempos muertos
- **WHEN** el máximo del set es 0
- **THEN** no se muestra ninguna marca

#### Scenario: Cambio de set
- **WHEN** empieza el set siguiente
- **THEN** todas las marcas vuelven a estar apagadas

### Requirement: Aviso de tiempo muerto
Al pedirse un tiempo muerto, el sistema MUST mostrar junto al marcador el letrero «TIEMPO MUERTO» y el nombre del equipo durante 30 segundos, o hasta el siguiente punto, inicio o final de set si llega antes. El letrero MUST NOT mover ni ensanchar el marcador ni salirse del vídeo.

#### Scenario: Pausa completa
- **WHEN** se pide en 12:00 y el siguiente punto es en 12:45
- **THEN** el letrero se ve de 12:00 a 12:30

#### Scenario: El juego se reanuda antes
- **WHEN** se pide en 12:00 y el siguiente punto es en 12:10, porque la grabación se cortó
- **THEN** el letrero desaparece en 12:10

#### Scenario: Dos seguidos
- **WHEN** el equipo A lo pide en 12:00 y el B en 12:20
- **THEN** desde 12:20 el letrero nombra a B y dura hasta 12:50

#### Scenario: Marcador abajo
- **WHEN** el marcador está colocado junto al borde inferior
- **THEN** el letrero aparece encima de él

#### Scenario: Vista previa
- **WHEN** en la vista previa se elige como momento un tiempo muerto
- **THEN** se ven las marcas y el letrero como saldrán en el vídeo

### Requirement: Elementos centrados en la altura
En cada fila del marcador, las mayúsculas del nombre, el indicador de saque y las cifras de sets y puntos MUST estar centrados en la altura de la fila, en los dos formatos, se muestren o no las marcas de tiempos muertos. El escudo MUST estar centrado junto con las marcas que lleve debajo, como un bloque.

#### Scenario: Con marcas
- **WHEN** se muestran las marcas de tiempos muertos
- **THEN** el nombre, el saque y las cifras están en el centro de la altura, y el escudo algo más arriba, con sus marcas debajo

#### Scenario: Los dos equipos en horizontal
- **WHEN** solo un equipo tiene escudo
- **THEN** los nombres, el saque y las cifras de ambos siguen centrados en la altura

#### Scenario: Tamaños distintos
- **WHEN** se cambian los tamaños de números, nombres o escudos
- **THEN** siguen centrados y nada se sale del marcador ni se solapa

### Requirement: Marcas centradas bajo el escudo
Las marcas de tiempos muertos MUST ir debajo del escudo de su equipo, con el grupo de marcas centrado respecto a él y sin salirse de la zona del equipo. Si el escudo no se ve, MUST centrarse bajo el nombre y, sin nombre, en lo que quede de ese equipo.

#### Scenario: Horizontal
- **WHEN** el horizontal muestra los escudos
- **THEN** las marcas de A y de B, este en espejo, están centradas bajo su escudo

#### Scenario: Apilado
- **WHEN** el apilado muestra los escudos
- **THEN** las marcas están centradas bajo el escudo, no pegadas a la izquierda

#### Scenario: Sin escudo
- **WHEN** un equipo no tiene escudo o se oculta
- **THEN** sus marcas están centradas bajo su nombre

#### Scenario: Muchas marcas y escudo pequeño
- **WHEN** el máximo es 5 y el escudo es pequeño
- **THEN** las marcas se reducen hasta caber, centradas

### Requirement: Opción de sets anteriores
El sistema MUST permitir elegir en cada diseño si se muestra el resultado de los sets anteriores mientras se juega. MUST estar desactivada por defecto y ser independiente de los sets ganados y de los demás elementos. Terminado el partido MUST NOT influir: el resultado de todos los sets se muestra siempre.

#### Scenario: Diseño que ya existía
- **WHEN** se abre un proyecto o se importa un paquete creado sin esta opción
- **THEN** aparece desactivada y el marcador se ve igual que antes mientras se juega

#### Scenario: Activarla
- **WHEN** el usuario la activa estando en el 2.º set
- **THEN** la vista previa, el reproductor y el vídeo muestran el resultado del 1.º

#### Scenario: Conservarla
- **WHEN** se exporta e importa un proyecto con la opción activada
- **THEN** sigue activada

#### Scenario: Desactivada al terminar el partido
- **WHEN** la opción está desactivada y termina el partido
- **THEN** el marcador muestra los resultados de todos los sets, sin que la opción cambie

### Requirement: Resultados que se muestran
Con la opción activada, el marcador MUST mostrar los puntos de ambos equipos en cada set terminado antes del actual, en orden de juego y, terminado el partido, también los del último. Un set MUST pasar a esa lista cuando empieza el siguiente o, si decide el partido, en cuanto se gana, y MUST proceder de los resultados indicados como estado inicial o de los eventos del proyecto.

#### Scenario: Proyecto que empieza en el 2.º set
- **WHEN** en Sets se indica que empieza en el set 2 y que el 1.º quedó 25-21
- **THEN** el marcador muestra 25-21 desde que aparece

#### Scenario: Varios sets en el mismo vídeo
- **WHEN** el 1.º termina 25-21 y se registra el inicio del 2.º
- **THEN** desde ese instante se ve 25-21 junto al marcador del 2.º

#### Scenario: Set recién ganado
- **WHEN** se anota el punto que gana un set que no decide el partido y aún no ha empezado el siguiente
- **THEN** ese resultado se ve solo como puntuación actual, sin repetirse en los anteriores

#### Scenario: Corregir un set anterior
- **WHEN** se edita un evento y el 1.º queda 26-24 en lugar de 25-21
- **THEN** los sets siguientes muestran 26-24

#### Scenario: Solo se sabe quién ganó
- **WHEN** en Sets se eligió «Solo cuántos ganó cada equipo»
- **THEN** esos sets no aparecen, sí los que terminen después en el proyecto, y el diseñador avisa de que faltan sus resultados

#### Scenario: Primer set o set sin terminar
- **WHEN** no hay ningún set anterior ganado
- **THEN** no se muestra nada ni queda ningún hueco visible dentro del marcador

### Requirement: Ganador resaltado
En cada resultado anterior, los puntos del ganador MUST ir en un recuadro con los colores de su equipo, o los generales si no se usan los de equipo, y los del perdedor sin recuadro y atenuados, de modo que se distingan sin depender solo del color.

#### Scenario: Gana A
- **WHEN** el 1.º quedó 25-21 a favor del equipo A
- **THEN** el 25 va en un recuadro con los colores de A y el 21 atenuado

#### Scenario: Mismos colores
- **WHEN** los dos equipos tienen los mismos colores o no se usan los de equipo
- **THEN** el ganador sigue distinguiéndose por el recuadro y la atenuación del otro

### Requirement: Disposición según el formato
En el apilado, cada set anterior MUST ser una columna con A arriba y B abajo, entre los sets ganados y los puntos actuales, con cifras menores que estos. En el horizontal MUST ser una pareja «A-B» en una franja bajo el marcador, sin ensancharlo. En los dos MUST quedar dentro de su fondo y su borde.

#### Scenario: Apilado en el 3.er set
- **WHEN** los anteriores quedaron 25-21 y 22-25
- **THEN** la fila de A muestra 25 y 22, y la de B 21 y 25, alineados por columnas

#### Scenario: Horizontal en el 5.º set
- **WHEN** hay cuatro sets anteriores
- **THEN** las cuatro parejas caben bajo el marcador, reduciendo su letra si hace falta

### Requirement: Crecimiento del marcador
Al añadirse un resultado, el marcador MUST conservar su tamaño de letra y los bordes junto a los que está colocado, creciendo hacia el interior del vídeo, o por igual a ambos lados si está centrado. El letrero de tiempo muerto MUST seguir pegado a él.

#### Scenario: Apilado a la derecha
- **WHEN** el apilado está junto al borde derecho y empieza un set nuevo
- **THEN** gana una columna hacia la izquierda y su borde derecho no se mueve

#### Scenario: Horizontal abajo
- **WHEN** el horizontal está junto al borde inferior y aparece el primer resultado
- **THEN** su borde inferior no se mueve y el marcador crece hacia arriba

#### Scenario: Arrastrar
- **WHEN** el usuario arrastra el marcador en un momento con menos sets que el último del vídeo
- **THEN** se mueve lo que ve, y las distancias son las de su borde visible

### Requirement: Marcador al terminar el partido
Desde el evento con el que termina el partido (el que da los sets necesarios o, si se juegan todos, el que gana el último) y hasta que el marcador desaparece, el sistema MUST mostrar los sets ganados de ambos equipos y los puntos de todos los sets, el último incluido, sean cuales sean la opción de sets anteriores y los elementos visibles del diseño, y MUST ocultar la puntuación actual.

#### Scenario: Último punto
- **WHEN** en un partido al mejor de 5, con 2-1 en sets, el equipo A gana el 4.º por 25-18
- **THEN** desde ese punto el marcador muestra 3 y 1 en sets, sin esperar a que se registre el final del set

#### Scenario: Con sets anteriores
- **WHEN** termina el partido con la opción de sets anteriores activada
- **THEN** se ven los resultados de todos los sets con el mismo formato, el último incluido, y no se ve la puntuación en grande

#### Scenario: Sin sets anteriores
- **WHEN** termina el partido con esa opción desactivada
- **THEN** se ven igualmente los resultados de todos los sets con el mismo formato, el último incluido, y no se ve la puntuación en grande

#### Scenario: Corrección
- **WHEN** se corrige el marcador y el partido deja de estar ganado
- **THEN** desde la corrección vuelve a verse según el diseño, con el saque, las marcas y la puntuación en su sitio y sin letrero

#### Scenario: Set que no decide el partido
- **WHEN** un equipo gana un set y aún no ha ganado el partido
- **THEN** el marcador no cambia más que como hasta ahora, con su saque y sus marcas

#### Scenario: Todos los sets, ganador decidido
- **WHEN** al mejor de 3 con todos los sets el equipo A gana el set 2 tras ganar el 1
- **THEN** el marcador no cambia más que como en cualquier set ganado, con su saque y sus marcas, sin letrero de fin del partido, y el set 3 se muestra como los demás

#### Scenario: Todos los sets, último set
- **WHEN** al mejor de 3 con todos los sets se gana el set 3
- **THEN** desde ese punto se muestra el marcador de partido terminado con el letrero de fin del partido

#### Scenario: El marcador crece
- **WHEN** los sets estaban ocultos y el marcador está junto al borde derecho
- **THEN** al aparecer, su borde derecho no se mueve y sus letras conservan el tamaño

### Requirement: Letrero de fin del partido
Mientras se muestra el marcador de partido terminado, el sistema MUST mostrar el letrero «FIN DEL PARTIDO» con el mismo estilo, tamaño y lugar que el de tiempo muerto, y los colores del equipo ganador, o los generales si el diseño no usa los de equipo. MUST mostrarse aunque el aviso de tiempo muerto esté oculto, prevalecer sobre este y no salirse del vídeo.

#### Scenario: Gana B
- **WHEN** el equipo B gana el partido y el marcador está arriba
- **THEN** debajo aparece «FIN DEL PARTIDO» con los colores de B, y sigue hasta que el marcador desaparece

#### Scenario: Marcador abajo
- **WHEN** el marcador está junto al borde inferior
- **THEN** el letrero aparece encima de él, como el de tiempo muerto

#### Scenario: Aviso de tiempo muerto oculto
- **WHEN** el diseño oculta el aviso de tiempo muerto y termina el partido
- **THEN** el letrero de fin del partido se muestra igualmente

#### Scenario: Vídeo del último set
- **WHEN** el proyecto empieza en el 4.º set, en Sets se indica 2-1 a favor de A y A gana el set
- **THEN** se muestra el letrero, aunque los sets anteriores no estén en el proyecto

#### Scenario: Set de más
- **WHEN** tras terminar el partido se registra el inicio de otro set
- **THEN** ese set no empieza, como hasta ahora, y el letrero sigue

#### Scenario: Vista previa
- **WHEN** en la vista previa se elige como momento el punto que gana el partido
- **THEN** se ven los sets ganados y el letrero como saldrán en el vídeo

### Requirement: Último set como los demás
Terminado el partido, el resultado del último set MUST ir a continuación de los demás, con su mismo tamaño de letra, recuadro del ganador y atenuación del perdedor, esté o no activada la opción de sets anteriores. Los resultados que ya se veían, los nombres y los escudos MUST conservar su tamaño, y el marcador, los bordes junto a los que está colocado.

#### Scenario: Apilado
- **WHEN** A gana el 4.º y el partido por 25-18, tras 25-21, 22-25 y 25-19
- **THEN** la fila de A muestra 25, 22, 25 y 25, la de B 21, 25, 19 y 18, en columnas iguales, con el último 25 en un recuadro con los colores de A y el 18 atenuado

#### Scenario: Apilado con la opción desactivada
- **WHEN** termina ese mismo partido con la opción de sets anteriores desactivada
- **THEN** se ven las mismas cuatro columnas, y los sets ganados 3 y 1 siguen en su sitio

#### Scenario: Horizontal
- **WHEN** termina así el partido con el formato horizontal
- **THEN** la franja inferior muestra las cuatro parejas, la última 25-18, y sobre ella quedan los equipos y sus sets ganados

#### Scenario: Cinco sets en el horizontal
- **WHEN** el partido termina en el 5.º set
- **THEN** las cinco parejas caben en la franja, del mismo tamaño que tenían las cuatro anteriores

#### Scenario: Puntuación oculta en el diseño
- **WHEN** el diseño oculta las puntuaciones
- **THEN** al terminar el partido se ven igualmente los resultados de todos los sets

#### Scenario: Marcas bajo los puntos
- **WHEN** las marcas de tiempos muertos iban bajo los puntos y termina el partido
- **THEN** ya no se ven y el marcador no se desplaza

#### Scenario: Vídeo del último set sin resultados anteriores
- **WHEN** en Sets solo se indicó cuántos ganó cada equipo y termina el partido
- **THEN** se ve solo el resultado del último set, con ese formato

### Requirement: Fin de un amistoso en el marcador
En un amistoso, el marcador de partido terminado y el letrero «FIN DEL PARTIDO» MUST mostrarse desde el evento «Fin del partido», no desde el último punto. Con empate, el letrero MUST usar los colores generales del diseño. Un set cerrado en empate MUST verse en los resultados de los sets anteriores sin ganador resaltado.

#### Scenario: Fin indicado
- **WHEN** en un amistoso el último set se cierra en 12:40 y el fin del partido se registra en 12:40
- **THEN** desde 12:40 se ven los sets ganados de los dos equipos y el letrero

#### Scenario: Set cerrado sin fin
- **WHEN** en un amistoso se cierra un set y se contesta «No»
- **THEN** el marcador cambia solo como al terminar cualquier set y no aparece el letrero

#### Scenario: Set empatado en los resultados
- **WHEN** con la opción de sets anteriores activada, un set se cerró 20-20
- **THEN** su resultado se ve como 20-20, con los dos números atenuados por igual y sin recuadro de ganador

#### Scenario: Empate
- **WHEN** el amistoso termina 2-2
- **THEN** el letrero aparece con los colores generales del diseño

### Requirement: Acabado televisivo
El acabado televisivo MUST añadir un brillo en la mitad superior de cada placa, un filete interior fino y los nombres en mayúsculas, sin cambiar la tipografía elegida. Los diseños existentes MUST conservar el acabado plano; los nuevos MUST empezar con el televisivo.

#### Scenario: Elegirlo
- **WHEN** el usuario elige el acabado televisivo
- **THEN** la vista previa muestra las placas con brillo y filete y los nombres en mayúsculas, con la misma tipografía

#### Scenario: Proyecto anterior
- **WHEN** se abre un proyecto guardado antes de existir el acabado
- **THEN** su marcador se ve y se genera exactamente igual que antes, con acabado plano

### Requirement: Ajustes numéricos compactos
En «Diseño», los ajustes numéricos de «Tamaños», «Caja» y «Posición y escala» MUST mostrarse en celdas con el nombre encima y un campo estrecho debajo, con el ancho justo para tres cifras y un decimal, hasta tres celdas por fila y alineadas entre filas, desde 360 px de ancho. La unidad («%») MUST ir detrás del campo y no en el nombre. Cada campo MUST conservar para los lectores de pantalla su nombre completo, con la unidad.

#### Scenario: Tamaños en una fila
- **WHEN** se abre «Diseño», en cualquier ancho desde 360 px
- **THEN** «Números», «Nombres» y «Escudos» ocupan una sola fila de celdas

#### Scenario: Caja en dos filas
- **WHEN** se abre «Diseño»
- **THEN** «Opacidad», «Esquinas» y «Separación» van en la primera fila y «Borde» y «Color del borde» en la segunda

#### Scenario: Unidad detrás del campo
- **WHEN** se mira «Opacidad»
- **THEN** el nombre no lleva «(%)» y el «%» aparece detrás del campo

#### Scenario: Nombre completo para lectores de pantalla
- **WHEN** un lector de pantalla llega al campo «Esquinas»
- **THEN** lo anuncia como «Radio de las esquinas»

### Requirement: Posición junto a la cuadrícula
En «Posición y escala», la cuadrícula de anclajes MUST ir a la izquierda con «Posición» encima, y «Horizontal», «Vertical» y «Escala» MUST ir a su derecha, uno debajo de otro, con la etiqueta al lado del campo y sin pasar del alto de la cuadrícula. MUST NOT haber una nota aparte de «Distancia al borde»; el «%» detrás de «Horizontal» y «Vertical» indica que es un porcentaje del vídeo.

#### Scenario: Disposición
- **WHEN** se abre «Posición y escala»
- **THEN** los tres números quedan a la derecha de la cuadrícula, dentro de su alto

#### Scenario: Arrastrar en la vista previa
- **WHEN** se mueve el marcador en la vista previa
- **THEN** «Horizontal» y «Vertical» muestran la nueva distancia, como hasta ahora

### Requirement: Validación sin cambios en las celdas
Los límites y la validación de cada ajuste MUST seguir siendo los mismos. Un valor fuera de rango MUST mostrar «Entre X y Y.» debajo de la fila de su celda, marcar el campo como no válido y no cambiar el marcador.

#### Scenario: Valor fuera de rango
- **WHEN** se escribe 300 en «Números»
- **THEN** aparece «Entre 12 y 200.» debajo de la fila y el marcador no cambia

#### Scenario: Corregir el valor
- **WHEN** después se escribe 60
- **THEN** el aviso desaparece y los números del marcador pasan a 60

### Requirement: Columna de la vista previa en «Diseño»
En una ventana ancha, la columna izquierda de «Diseño» MUST llevar, de arriba abajo, la sección «Vista previa», el recuadro «Portada» y el recuadro «Alineación». La columna derecha MUST llevar los diseños guardados y sus ajustes, empezando por «Formato». En una ventana estrecha MUST verse todo en una sola columna, con la vista previa arriba, fija mientras se baja, y «Portada» y «Alineación» al final.

#### Scenario: Ventana ancha
- **WHEN** se abre «Diseño» en una ventana de 1280 px de ancho
- **THEN** a la izquierda están «Vista previa», «Portada» y «Alineación», y a la derecha «Diseño», «Formato» con la resolución y los demás ajustes

#### Scenario: Ventana estrecha
- **WHEN** se abre «Diseño» en un móvil en vertical
- **THEN** la vista previa queda arriba y «Portada» y «Alineación» aparecen después de los ajustes del marcador

### Requirement: Campos numéricos con fondo blanco
En «Diseño», los campos numéricos de «Tamaños», «Caja» y «Posición y escala» MUST tener el mismo fondo blanco que el resto de los campos de texto de la aplicación, con la misma línea de color de acento y el mismo aspecto al enfocarse o con un valor no válido.

#### Scenario: Mismo fondo que los demás campos
- **WHEN** se abre «Diseño»
- **THEN** los campos de «Números», «Opacidad» y «Horizontal» tienen el mismo fondo que «Nombre del diseño»

#### Scenario: Valor no válido
- **WHEN** se escribe un valor fuera de rango
- **THEN** el campo sigue con fondo blanco y se marca con el borde de aviso

### Requirement: Etiqueta junto al campo en Posición y escala
En «Posición y escala», cada etiqueta de «Horizontal», «Vertical» y «Escala» MUST ir inmediatamente antes de su campo, sin un hueco entre ambos, y los campos de las tres filas MUST NOT tocarse ni superponerse, desde 360 px de ancho.

#### Scenario: Etiqueta y campo juntos
- **WHEN** se abre «Posición y escala»
- **THEN** cada etiqueta queda a continuación de su campo y a la derecha de la cuadrícula

#### Scenario: Campos separados
- **WHEN** se miran «Horizontal», «Vertical» y «Escala» a 1280 px y a 360 px
- **THEN** ningún campo toca ni cubre al de la fila contigua

### Requirement: Cuándo se ve tras Formato
En «Diseño», el recuadro «Cuándo se ve» MUST ir a continuación de «Formato» y antes de «Se muestra». Su contenido y su comportamiento no cambian.

#### Scenario: Orden de los recuadros
- **WHEN** se abre «Diseño»
- **THEN** los recuadros de ajustes van en este orden: «Formato», «Cuándo se ve», «Se muestra», «Apariencia», «Tamaños», «Caja» y «Posición y escala»

#### Scenario: Sigue guardando
- **WHEN** se elige «Al comenzar el vídeo» en «Cuándo se ve»
- **THEN** el cambio se guarda en el proyecto y vale para todos sus diseños, como hasta ahora

### Requirement: Colores generales anidados
En «Apariencia», tras el interruptor «Usar los colores de cada equipo», «Principal» y «Secundario» MUST ir anidados bajo él y verse solo con el interruptor desactivado. «Fondo» y «Texto» MUST ir después, al mismo nivel que el interruptor y siempre visibles, porque se usan en la caja del marcador y en la presentación en ambos casos. Siguen «Tipografía» y «Acabado». Ocultar un color MUST NOT cambiar su valor.

#### Scenario: Colores de cada equipo
- **WHEN** está activado «Usar los colores de cada equipo»
- **THEN** bajo el interruptor no hay colores anidados, y después se ven «Fondo», «Texto», «Tipografía» y «Acabado», sin sangría

#### Scenario: Colores generales
- **WHEN** se desactiva el interruptor
- **THEN** aparecen anidados bajo él «Principal» y «Secundario», con los valores que tenían, y «Fondo» y «Texto» siguen sin sangría

### Requirement: Diseño sin textos de ayuda
«Diseño» MUST NOT mostrar textos explicativos al pie de «Apariencia» ni de «Posición y escala».

#### Scenario: Pies de grupo
- **WHEN** se abre «Diseño»
- **THEN** no aparecen los textos sobre los colores y el acabado televisivo ni sobre arrastrar el marcador, y arrastrarlo sigue funcionando

### Requirement: Sección «Vista previa» con interruptor
«Diseño» MUST mostrar una sola ventana de vista previa, en una sección «Vista previa» con un interruptor «Partido», «Portada» y «Alineación». «Partido» MUST estar elegido al entrar y mostrar el marcador sobre el vídeo o la cuadrícula, que se puede arrastrar; «Portada», la portada que se puede editar; «Alineación», la pantalla de la alineación. Las tres MUST poderse elegir aunque la portada o la alineación no vayan en el vídeo.

#### Scenario: Al entrar
- **WHEN** se abre «Diseño»
- **THEN** «Partido» está elegido y la ventana muestra el marcador

#### Scenario: Ver la portada
- **WHEN** se elige «Portada»
- **THEN** la misma ventana muestra la portada, y sus elementos se pueden seleccionar y mover

#### Scenario: Portada desactivada
- **WHEN** «Portada en el vídeo» está desactivada y se elige «Portada»
- **THEN** la ventana muestra cómo quedaría la portada

#### Scenario: Alineación vacía
- **WHEN** se elige «Alineación» y ningún equipo la tiene
- **THEN** la ventana indica que hay que añadirla en «Equipos»

### Requirement: Separador de los sets ganados al terminar
Con el diseño horizontal, desde que termina el partido y hasta que el marcador desaparece, el sistema MUST mostrar un «-» centrado entre los sets ganados de A y los de B, con el tamaño de estos y la atenuación del «-» de los resultados de cada set. MUST ocupar el sitio que ya había, sin mover nada de lo demás, y MUST NOT mostrarse mientras se juega ni en el apilado.

#### Scenario: Horizontal, partido terminado
- **WHEN** el equipo A gana el partido por 3-1 con el diseño horizontal
- **THEN** entre el 3 y el 1 de los sets ganados se ve un «-», centrado entre las dos cifras

#### Scenario: Hueco más ancho que el guion
- **WHEN** los resultados de la franja inferior ocupan más que la fila de los equipos y el hueco entre los sets ganados se ensancha
- **THEN** el «-» queda centrado en ese hueco, sin quedar pegado a una de las cifras

#### Scenario: Sin hueco que sobre
- **WHEN** el hueco entre los sets ganados es menor que el guion
- **THEN** el marcador deja sitio para el «-», sin solaparse con las cifras, y ese sitio se reserva para que la imagen mida igual en todos los momentos del proyecto

#### Scenario: El marcador no se mueve
- **WHEN** A gana el último punto del partido y aparece el «-»
- **THEN** los nombres, los escudos y los sets ganados están en el mismo sitio que en el instante anterior, y el borde del marcador junto al que está colocado no se mueve

#### Scenario: Mientras se juega
- **WHEN** el partido no ha terminado, con el diseño horizontal
- **THEN** no se ve ningún «-» entre los sets ganados y la puntuación sigue en su sitio

#### Scenario: Diseño apilado
- **WHEN** termina el partido con el diseño apilado
- **THEN** los sets ganados siguen uno bajo otro y no se dibuja ningún «-» entre ellos

#### Scenario: Corrección
- **WHEN** se corrige el marcador y el partido deja de estar ganado
- **THEN** desde la corrección el «-» desaparece y vuelve la puntuación

#### Scenario: Amistoso empatado
- **WHEN** un amistoso termina empatado a sets con el diseño horizontal
- **THEN** el «-» separa igualmente los dos sets ganados, por ejemplo 1 - 1

#### Scenario: Equipos o sets ocultos en el diseño
- **WHEN** el diseño oculta los nombres y los escudos y termina el partido
- **THEN** el «-» se ve entre los sets ganados, que al terminar se muestran siempre

### Requirement: Sin saque ni tiempos muertos al terminar
Desde que termina el partido y hasta que el marcador desaparece, el marcador MUST NOT mostrar el indicador de saque ni las marcas de tiempos muertos de ningún equipo, aunque el diseño los tenga visibles, y MUST conservar el tamaño y la posición que tenía justo antes. El diseño MUST conservar lo elegido para ellos.

#### Scenario: Sin saque ni tiempos muertos
- **WHEN** termina el partido y el diseño muestra el saque y las marcas de tiempos muertos
- **THEN** el marcador no dibuja ningún indicador de saque ni marcas de tiempos muertos, a ningún equipo

#### Scenario: El marcador no se mueve
- **WHEN** el equipo A gana el último punto y deja de verse el saque
- **THEN** los nombres, los escudos y los sets ganados siguen en el mismo sitio

#### Scenario: Diseño conservado
- **WHEN** termina el partido y se abre el diseño
- **THEN** «Saque» y «Marcas de tiempos muertos» siguen marcados como se eligieron
