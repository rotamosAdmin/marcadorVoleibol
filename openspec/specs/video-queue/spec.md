# video-queue Specification

## Purpose

Permitir ordenar a mano los trabajos pendientes de la cola de vídeos arrastrándolos, con el mismo orden de ejecución que se ve en la lista.

## Requirements

### Requirement: Arrastrar para cambiar el orden
En el panel, los trabajos que esperan MUST poderse arrastrar desde su asa a otro puesto entre los que esperan, con ratón, dedo o lápiz, y MUST generarse en el nuevo orden. El que está en marcha y los terminados MUST NOT poderse arrastrar ni quedar por debajo de uno que espera. «Subir» y «Bajar» MUST seguir disponibles.

#### Scenario: Del último al primero
- **WHEN** se genera el set 1, esperan el 2, el 3, el 4 y el 5, y se arrastra el 5 por encima del 2
- **THEN** al acabar el set 1 se generan el 5, el 2, el 3 y el 4, en ese orden, y se anuncia «pasa al puesto 1»

#### Scenario: Por encima del que está en marcha
- **WHEN** se arrastra un trabajo que espera por encima del que se está generando
- **THEN** la línea de destino no pasa del primer puesto de los que esperan y, al soltarlo, queda el primero de ellos

#### Scenario: El que está en marcha
- **WHEN** se abre el panel con un vídeo generándose
- **THEN** ese vídeo no tiene asa y no se puede arrastrar

#### Scenario: Línea de destino
- **WHEN** se arrastra un trabajo entre otros dos
- **THEN** una línea marca dónde quedará antes de soltarlo

#### Scenario: Cancelar
- **WHEN** durante el arrastre se pulsa `Esc` o se suelta fuera de la lista
- **THEN** el trabajo vuelve a su puesto y el orden no cambia

#### Scenario: Lista larga
- **WHEN** se arrastra un trabajo hasta el borde de la lista visible
- **THEN** la lista se desplaza sola en esa dirección

#### Scenario: Empieza mientras se arrastra
- **WHEN** el trabajo que se arrastra empieza a generarse antes de soltarlo
- **THEN** no se mueve, el orden de los demás no cambia y se avisa de que ya no se puede mover

#### Scenario: Volver a abrir
- **WHEN** se cambia el orden arrastrando, se cierra la aplicación y se vuelve a abrir
- **THEN** la cola en pausa conserva el orden cambiado

### Requirement: Poner en cola
Mientras se genera un vídeo, la aplicación MUST permitir pedir otro desde cualquier proyecto, incluido el mismo. El botón MUST decir «Poner en cola» en lugar de «Generar vídeo» y, al pulsarlo, MUST hacer las mismas comprobaciones, avisos y confirmaciones que al generar, y avisar de que se ha puesto en cola y en qué puesto.

#### Scenario: Encolar otro set
- **WHEN** se está generando el vídeo del set 1 y, en el proyecto del set 2, se pulsa «Poner en cola»
- **THEN** se avisa «Puesto en cola: va el 2.º» y el vídeo del set 1 sigue generándose

#### Scenario: Sin nada en marcha
- **WHEN** no se está generando ningún vídeo y se pulsa «Generar vídeo»
- **THEN** empieza en el momento, como hasta ahora, sin aviso de cola

#### Scenario: Comprobaciones al encolar
- **WHEN** se pone en cola un vídeo con un peso máximo que «se verá bastante peor»
- **THEN** se pregunta antes de encolarlo, igual que al generar, y no al llegar su turno

#### Scenario: Mismo proyecto otra vez
- **WHEN** se pone en cola un proyecto que ya tiene un vídeo esperando o en marcha
- **THEN** se avisa antes de encolarlo y, si se continúa, quedan los dos

### Requirement: Uno detrás de otro
La cola MUST generar los vídeos de uno en uno, en el orden de la cola, que es el de llegada salvo que se cambie, y empezar el siguiente en cuanto acabe el anterior, termine bien, falle o se cancele, sin que nadie tenga que hacer nada.

#### Scenario: Tres sets seguidos
- **WHEN** se ponen en cola los sets 1, 2 y 3 y nadie toca el equipo
- **THEN** se generan los tres, uno detrás de otro, en ese orden

#### Scenario: Falla uno
- **WHEN** el vídeo del set 2 falla
- **THEN** queda como fallido con su motivo y empieza el del set 3

### Requirement: Cambiar el orden de la cola
Desde el panel MUST poderse cambiar el orden de los trabajos que aún no han empezado, con «Subir» y «Bajar». El que está en marcha MUST NOT moverse ni dejar de generarse; los que esperan MUST generarse en el nuevo orden. También MUST poderse con la cola en pausa.

#### Scenario: Adelantar un set
- **WHEN** se genera el set 1 y esperan el 2 y el 3, y se pulsa «Subir» en el 3
- **THEN** el set 1 sigue generándose y, al acabar, empieza el 3 y después el 2

#### Scenario: El que está en marcha
- **WHEN** se abre el panel con un vídeo generándose
- **THEN** ese vídeo no ofrece «Subir» ni «Bajar»

#### Scenario: Extremos
- **WHEN** un trabajo es el primero o el último de los que esperan
- **THEN** no ofrece «Subir» o «Bajar», respectivamente

#### Scenario: Empieza mientras se mueve
- **WHEN** se pulsa «Subir» en un trabajo justo cuando acaba el anterior y empieza el siguiente
- **THEN** el que ha empezado sigue en marcha y el cambio solo afecta a los que aún esperan

#### Scenario: Volver a abrir
- **WHEN** se cambia el orden, se cierra la aplicación y se vuelve a abrir
- **THEN** la cola en pausa conserva el orden cambiado

### Requirement: Copia del proyecto al encolar
Cada trabajo MUST generarse con el proyecto tal como estaba al encolarlo y con lo elegido entonces: carpeta, nombre, calidad o peso máximo, modo y resolución aceptada. Los cambios posteriores en el proyecto o en sus ajustes de vídeo MUST NOT afectarle. El vídeo original MUST NOT copiarse.

#### Scenario: Seguir anotando
- **WHEN** se encola el set 1 y después se corrige un punto del set 1
- **THEN** el vídeo en cola se genera sin esa corrección

#### Scenario: Cambiar el peso después
- **WHEN** se encola con 2 GB en «Lento» y después se cambia el peso máximo del proyecto a 1 GB
- **THEN** el vídeo en cola se genera con 2 GB en «Lento»

#### Scenario: Proyecto borrado
- **WHEN** se borra un proyecto que tiene un vídeo en cola
- **THEN** su vídeo se genera igual

### Requirement: El vídeo cambia antes de su turno
Antes de empezar cada trabajo, la aplicación MUST comprobar que el vídeo original sigue en su sitio y es el mismo que al encolarlo. Si no, ese trabajo MUST fallar con un motivo comprensible y la cola MUST seguir con el siguiente.

#### Scenario: Vídeo movido
- **WHEN** se mueve el vídeo del set 2 mientras se genera el del set 1
- **THEN** el set 2 falla con «No se encuentra el vídeo del partido» y empieza el set 3

#### Scenario: Vídeo sustituido
- **WHEN** se sustituye el archivo del vídeo por otro con el mismo nombre antes de su turno
- **THEN** ese trabajo falla diciendo que el vídeo ha cambiado desde que se puso en cola

### Requirement: Trabajos pendientes
La aplicación MUST ofrecer un panel «Trabajos pendientes», al que se llega desde la barra de estado, desde «Vídeo» y desde la portada siempre que haya algún trabajo. MUST mostrar el que está en marcha con su fase, porcentaje y tiempo restante; los que esperan, en orden; y los terminados, fallidos o cancelados. Cada trabajo MUST mostrar el nombre del vídeo y del proyecto, y si tiene peso máximo, con su modo.

#### Scenario: Ver la cola
- **WHEN** hay un vídeo generándose y dos esperando
- **THEN** el panel muestra el primero con su avance y, debajo, los otros dos en el orden en que se generarán

#### Scenario: Desde la barra de estado
- **WHEN** se está en cualquier sección de un proyecto con vídeos en cola
- **THEN** la barra de estado dice cuántos quedan y lleva al panel

#### Scenario: Sin trabajos
- **WHEN** no hay ningún trabajo, ni en marcha, ni esperando, ni terminado
- **THEN** no se ofrece el panel

### Requirement: Cancelar y quitar de la cola
Desde el panel MUST poderse cancelar el trabajo en marcha, sin dejar archivos, y quitar de la cola cualquiera de los que esperan, sin afectar al resto. Los terminados, fallidos o cancelados MUST poderse quitar de la lista; los terminados MUST permitir abrir su carpeta.

#### Scenario: Cancelar el que está en marcha
- **WHEN** se cancela el vídeo en marcha
- **THEN** queda como cancelado, no deja archivos y empieza el siguiente

#### Scenario: Quitar uno que espera
- **WHEN** se quita de la cola el segundo de tres que esperan
- **THEN** desaparece y los otros dos siguen en su orden

#### Scenario: Abrir la carpeta
- **WHEN** se pulsa «Abrir carpeta» en un trabajo terminado
- **THEN** se abre la carpeta donde se ha guardado su vídeo

### Requirement: Cerrar con trabajos en cola
Al cerrar la ventana con trabajos en marcha o esperando, la aplicación MUST pedir confirmación diciendo cuántos quedan. Si se cierra, MUST cancelar el que está en marcha sin dejar archivos y MUST conservar los que esperaban, con el cancelado el primero. Con la cola en pausa y nada en marcha, cerrar no detiene nada: MUST NOT preguntar.

#### Scenario: Cerrar a mitad
- **WHEN** se cierra con un vídeo generándose y dos esperando y se confirma
- **THEN** se cancela el que estaba en marcha, sin archivos sueltos, y se guardan los tres como pendientes

#### Scenario: No cerrar
- **WHEN** se cierra con vídeos en cola y se responde que no
- **THEN** la ventana sigue abierta y la cola continúa

#### Scenario: Cerrar con la cola en pausa
- **WHEN** se cierra con vídeos en pausa y ninguno generándose
- **THEN** se cierra sin preguntar y siguen en pausa al volver a abrir

### Requirement: Reanudar la cola
Al abrir la aplicación con trabajos pendientes de otra vez, MUST mostrarlos en el panel en pausa, sin empezar solos, con «Reanudar» para seguir y la opción de quitar cualquiera. Si la aplicación se cerró sin poder limpiar (un corte de luz), MUST borrar al abrir los archivos a medias que dejó.

#### Scenario: Volver a abrir
- **WHEN** se abre la aplicación tras cerrarla con tres vídeos pendientes
- **THEN** la portada avisa de que hay tres vídeos en pausa y, en el panel, «Reanudar» los genera en el mismo orden

#### Scenario: Corte de luz
- **WHEN** el equipo se apaga de golpe mientras se genera un vídeo y se vuelve a abrir la aplicación
- **THEN** no queda el archivo a medias en la carpeta de destino y ese vídeo vuelve a estar pendiente, el primero

#### Scenario: Encolar con la cola en pausa
- **WHEN** hay vídeos en pausa y se pide uno nuevo
- **THEN** el nuevo se pone al final y se pregunta si reanudar la cola o dejarla en pausa

### Requirement: Espacio en disco de la cola
Al encolar, el aviso de espacio MUST sumar lo que puedan ocupar los vídeos que ya esperan en el mismo disco. Antes de empezar cada trabajo MUST comprobarse de nuevo; si no cabe, ese trabajo MUST NOT empezar, MUST quedar como fallido con ambas cifras y la cola MUST seguir con el siguiente.

#### Scenario: Varios sets en el mismo disco
- **WHEN** esperan dos vídeos de unos 6 GB en el disco D:, quedan 15 GB libres y se encola otro de 6 GB en D:
- **THEN** se avisa de que puede faltar espacio, con lo que ocuparán los tres y lo que queda libre

#### Scenario: Se llena entre medias
- **WHEN** al llegar su turno ya no cabe un vídeo
- **THEN** no empieza, se dice cuánto necesita y cuánto queda, y empieza el siguiente

### Requirement: El equipo no se duerme
Mientras haya un vídeo generándose, la aplicación MUST impedir que Windows suspenda el equipo por inactividad, y MUST dejar de impedirlo cuando la cola termine, se pause o se cierre la aplicación. La pantalla MUST poder apagarse.

#### Scenario: Dos horas sin tocar
- **WHEN** se dejan tres sets en cola y nadie toca el equipo durante horas
- **THEN** el equipo no se suspende hasta que termina el último

#### Scenario: Cola terminada
- **WHEN** termina el último vídeo de la cola
- **THEN** el equipo vuelve a poder suspenderse según su configuración

### Requirement: Resultado del último vídeo
La pantalla «Vídeo» MUST mostrar el resultado del último vídeo terminado, fallido o cancelado del proyecto solo cuando no se esté generando ningún vídeo ni preparando uno. Mientras se genera uno, de este proyecto o de otro, MUST mostrar únicamente su avance, sin el resultado ni los avisos ni **Abrir carpeta** de un vídeo anterior.

#### Scenario: Volver a generar tras cancelar
- **WHEN** se cancela un vídeo, se vuelve a «Vídeo» y se pulsa **Generar vídeo**
- **THEN** se ve el avance del nuevo vídeo y no «Cancelado. No se ha guardado ningún archivo.»

#### Scenario: Volver a generar tras uno terminado
- **WHEN** hay un vídeo terminado, con su ruta y **Abrir carpeta**, y se genera otro
- **THEN** mientras se genera no se ven la ruta, los avisos ni **Abrir carpeta** del anterior

#### Scenario: Cancelar el nuevo
- **WHEN** se cancela el vídeo en marcha
- **THEN** pasa a verse «Cancelado. No se ha guardado ningún archivo.», que ya es el de este vídeo

#### Scenario: Termina el nuevo
- **WHEN** el vídeo en marcha termina
- **THEN** se ve su resultado, con su ruta y **Abrir carpeta**

#### Scenario: Otro proyecto en marcha
- **WHEN** se genera un vídeo de otro proyecto y se abre «Vídeo» en este
- **THEN** se ve el avance de aquel, con su nombre, y no el resultado anterior de este

#### Scenario: Cola en pausa
- **WHEN** no hay ningún vídeo en marcha, solo en pausa o esperando, y el proyecto tiene un resultado anterior
- **THEN** ese resultado se sigue viendo

### Requirement: Cierre inesperado
Si el programa termina de forma inesperada mientras genera un vídeo (se cierra desde el Administrador de tareas, se va la luz o falla), la generación en curso MUST pararse con él y, la próxima vez que se abra, MUST NOT quedar ficheros temporales de esa generación.

#### Scenario: Cerrado a la fuerza
- **WHEN** se cierra el programa desde el Administrador de tareas mientras genera un vídeo
- **THEN** el equipo deja de generar ese vídeo enseguida

#### Scenario: Temporales tras un corte de luz
- **WHEN** se vuelve a abrir el programa tras un corte de luz durante una generación
- **THEN** se borran los ficheros temporales que quedaron, y el vídeo vuelve a la cola en pausa como hasta ahora
