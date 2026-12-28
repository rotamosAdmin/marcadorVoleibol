# live-scoring Specification

## Purpose

Anotar un partido desde el móvil mientras se juega, con una pantalla sencilla que funciona sin cobertura y registra la hora real de cada evento para ajustarlo después al vídeo.

## Requirements

### Requirement: Datos para empezar
El sistema MUST permitir crear un partido para anotar con solo el nombre (opcional) y el color de cada equipo, si se juega al mejor de 3, al mejor de 5 o un amistoso, y qué equipo saca primero, y MUST aplicar el resto de reglas por defecto.

#### Scenario: Crear con lo mínimo
- **WHEN** se escriben los dos nombres, se eligen los colores, al mejor de 5 y saca el local
- **THEN** empieza el set 1 con 0-0 y saque del local, a 25 puntos con 2 de diferencia y el quinto a 15

#### Scenario: Amistoso
- **WHEN** se elige «Amistoso»
- **THEN** empieza el set 1 con 0-0, todos los sets a 25 puntos con 2 de diferencia y sin número de sets fijo

#### Scenario: Sin nombres
- **WHEN** se empieza sin escribir el nombre de un equipo
- **THEN** el partido se crea y ese equipo se llama «Local» o «Visitante», según el caso

### Requirement: Pantalla de anotar
El sistema MUST mostrar una zona grande por equipo con su nombre, color y puntos, y además los sets ganados, los tiempos muertos pedidos en el set y qué equipo saca, sin desplazarse, tanto con el móvil en vertical como en horizontal. Cada equipo MUST tener su zona y, debajo, su botón de tiempo muerto.

#### Scenario: Consultar
- **WHEN** el set 2 va 14-12, los sets 1-0, el local ha pedido un tiempo muerto y saca el local
- **THEN** la pantalla muestra todo ello sin desplazarse

#### Scenario: Móvil en vertical
- **WHEN** el móvil está en vertical
- **THEN** las zonas de los equipos están una encima de otra, con el icono de intercambiar entre ambas, y «Deshacer» y «Rehacer» debajo

#### Scenario: Móvil en horizontal
- **WHEN** el móvil está en horizontal
- **THEN** los equipos ocupan toda la altura a izquierda y derecha; en una columna central están el set en curso, el icono de intercambiar, «Deshacer» y «Rehacer»; arriba, una franja fina con volver, el tema, el resultado en sets, los ajustes y compartir; todo se puede pulsar sin desplazarse

#### Scenario: Cabecera
- **WHEN** se está anotando el set 2 con los sets 1-0, en vertical
- **THEN** arriba están «Volver», en el centro el resultado del partido en sets, destacado, y «Compartir» con su icono; debajo, a la izquierda bajo «Volver», el botón del tema; en el centro «En curso: Set 2», y a la derecha bajo «Compartir», el icono de ajustes

#### Scenario: Marcas del equipo
- **WHEN** un equipo ha pedido un tiempo muerto de dos
- **THEN** su zona muestra un icono de reloj seguido de dos marcas, una de ellas rellena, sin el texto «T. M.»

#### Scenario: Pantalla de ordenador
- **WHEN** se anota en una ventana ancha y alta
- **THEN** la pantalla queda centrada, con zonas de tamaño contenido en lugar de llenar la ventana

#### Scenario: Botones de acción
- **WHEN** se está anotando
- **THEN** «Deshacer», en rojo y con su icono, y «Rehacer», en verde y con su icono, están uno al lado del otro con el mismo tamaño

### Requirement: Sumar un punto
Tocar la zona de un equipo MUST sumarle un punto y registrar la hora real del toque.

#### Scenario: Punto
- **WHEN** a las 18:32:05,120 se toca la zona del visitante con 14-12
- **THEN** el marcador pasa a 14-13 y el punto queda registrado a las 18:32:05,120

### Requirement: Saque
El sistema MUST deducir el saque según las reglas y MUST mostrar en la zona de cada equipo un indicador de saque, una pastilla con un balón y la palabra «Saque», activo en el equipo que saca y apagado en el otro. Tocar el indicador apagado MUST pasar el saque a ese equipo, en cualquier momento del set.

#### Scenario: Gana el que recibe
- **WHEN** saca el local y el punto es del visitante
- **THEN** pasa a sacar el visitante y su indicador se activa

#### Scenario: Corregir
- **WHEN** saca el local y se toca el indicador apagado del visitante
- **THEN** se registra el cambio de saque, el indicador del visitante se activa y los siguientes puntos parten de él

#### Scenario: Indicador activo
- **WHEN** se toca el indicador del equipo que ya saca
- **THEN** no cambia nada y no se suma ningún punto

### Requirement: Tiempos muertos
El sistema MUST permitir registrar un tiempo muerto de un equipo y avisar si supera los permitidos en el set.

#### Scenario: Tercer tiempo muerto
- **WHEN** un equipo con 2 tiempos muertos pedidos en el set pide otro
- **THEN** se avisa y solo se registra si se confirma

### Requirement: Cuentas atrás
El sistema MUST mostrar una cuenta atrás al registrar un tiempo muerto y otra, delante de la pantalla, al cerrar un set que no decide el partido, con las duraciones de los ajustes del partido: 30 segundos y 3 minutos por defecto. Son informativas: MUST NOT guardarse ni pasar al proyecto de escritorio.

#### Scenario: Tiempo muerto
- **WHEN** el local, llamado «Ibaiondo», pide un tiempo muerto
- **THEN** su botón dice «Tiempo muerto · Ibaiondo · 00:30» y cuenta hasta que llega a cero o se anota un punto

#### Scenario: Descanso entre sets
- **WHEN** se cierra el set 1
- **THEN** aparece una cuenta atrás desde 03:00, que se puede cerrar

#### Scenario: Recargar durante una cuenta atrás
- **WHEN** se recarga la página 10 segundos después de pedir un tiempo muerto
- **THEN** la cuenta sigue en 00:20

#### Scenario: Duraciones cambiadas
- **WHEN** en los ajustes el tiempo muerto dura 60 segundos y el descanso 5 minutos
- **THEN** la cuenta de un tiempo muerto empieza en 01:00 y la del descanso en 05:00

### Requirement: Deshacer
El sistema MUST permitir deshacer el último evento registrado, repetidamente. «Deshacer» MUST estar habilitado mientras quede algo que deshacer, aunque antes se haya deshecho algo.

#### Scenario: Toque equivocado
- **WHEN** se suma por error un punto al local y se deshace
- **THEN** el marcador y el saque vuelven a como estaban

#### Scenario: Deshacer varias veces
- **WHEN** se deshace un punto y quedan más eventos en el partido
- **THEN** «Deshacer» sigue habilitado para deshacer el anterior

### Requirement: Final de set
Cuando un equipo gana el set según las reglas, el sistema MUST preguntar «¿Cerrar set?» con quién lo gana, el resultado, «No» y «Sí», y MUST NOT cerrarlo sin confirmación; sin cerrar, MUST seguir ofreciendo «Cerrar set» y «Deshacer» y no sumar puntos. Al confirmarlo MUST arrancar el descanso, salvo en el set que decide el partido, y mostrar el siguiente a 0-0, con el saque en quien le toca; ese set MUST empezar al tocar un indicador de saque o anotar su primer punto.

#### Scenario: Set ganado
- **WHEN** el local, llamado «Ibaiondo», llega a 25-23
- **THEN** se abre «¿Cerrar set?» con «Ibaiondo gana el set 25-23.», «No» y «Sí»

#### Scenario: Confirmar
- **WHEN** se responde «Sí»
- **THEN** el set se suma al ganador, aparece la cuenta atrás desde 03:00 y debajo está el set siguiente a 0-0

#### Scenario: No confirmar
- **WHEN** se responde «No» o se cierra la pregunta con `Esc`
- **THEN** el set queda sin cerrar, con el botón «Cerrar set» y «Deshacer», y la pregunta no vuelve a salir sola

#### Scenario: Ganado otra vez
- **WHEN** se responde «No», se deshace el último punto y se vuelve a anotar
- **THEN** se pregunta de nuevo

#### Scenario: Pendiente al volver
- **WHEN** se abre o se recarga un partido con un set ganado y sin cerrar
- **THEN** se pregunta de nuevo

#### Scenario: Control en otro dispositivo
- **WHEN** otro dispositivo ha tomado el control del partido
- **THEN** no se pregunta nada

#### Scenario: Elegir saque entre sets
- **WHEN** tras cerrar el set 1 se toca el indicador apagado del local
- **THEN** empieza el set 2 con saque del local

#### Scenario: Primer punto sin elegir saque
- **WHEN** tras cerrar el set 1 se toca la zona de un equipo
- **THEN** empieza el set 2 con ese punto, y deshacerlo una vez vuelve al descanso

#### Scenario: Fin del partido
- **WHEN** se gana el set que decide el partido y se responde «Sí»
- **THEN** no hay cuenta atrás, el partido queda terminado, no se ofrecen más sets y se muestra su resumen

### Requirement: Anotar sin conexión
El sistema MUST registrar cada evento al instante en el propio móvil, sin esperar a la red, y conservarlo aunque se cierre o se recargue la página. Sin conexión MUST indicarlo con un aviso breve, sin más explicaciones.

#### Scenario: Sin cobertura
- **WHEN** no hay conexión y se suman tres puntos
- **THEN** el marcador avanza al instante y se muestra «Sin conexión»

#### Scenario: Recargar
- **WHEN** se recarga la página con eventos sin enviar
- **THEN** el partido sigue igual y los eventos siguen pendientes de enviar

### Requirement: Envío automático
El sistema MUST enviar a la nube los eventos pendientes cuando haya conexión, sin intervención, sin duplicarlos ni cambiar su hora real. Mientras el envío funcione, MUST NOT mostrar ningún aviso sobre él.

#### Scenario: Vuelve la cobertura
- **WHEN** vuelve la conexión con 3 eventos pendientes
- **THEN** se envían, el indicador desaparece y en la nube constan una sola vez con la hora del toque

### Requirement: Tomar el control
Abrir el enlace de edición en otro dispositivo MUST permitir que ese dispositivo pase a anotar desde el estado de la nube; el dispositivo anterior MUST pasar a solo lectura y avisar.

#### Scenario: Relevo
- **WHEN** otra persona abre el enlace de edición y confirma que toma el control
- **THEN** anota desde el marcador de la nube y el móvil anterior muestra que ya no anota

#### Scenario: Eventos sin enviar al perder el control
- **WHEN** un móvil pierde el control con 2 eventos sin enviar
- **THEN** no se envían y se le indica que se han descartado

### Requirement: Ventana de fin de partido
Cuando el partido termina, la pantalla de anotar MUST mostrar en lugar de las zonas de los equipos una ventana con el nombre de cada equipo en un recuadro de su color y sus sets ganados en grande, el ganador primero, y en la línea siguiente los parciales de cada set en ese mismo orden, separados por « / ». Debajo de la ventana MUST haber un botón «Estadísticas» y otro «Compartir», cada uno con su icono.

#### Scenario: Partido terminado
- **WHEN** el local gana 3-1 con sets 25-20, 23-25, 25-18 y 25-21
- **THEN** se ve el recuadro del local con «3» y el del visitante con «1», cada uno de su color, y debajo «25-20 / 23-25 / 25-18 / 25-21»

#### Scenario: Gana el visitante
- **WHEN** el visitante gana 3-0
- **THEN** su recuadro va primero y los parciales se escriben con sus puntos primero

#### Scenario: Deshacer el último punto
- **WHEN** con la ventana a la vista se pulsa «Deshacer»
- **THEN** la ventana desaparece y vuelven las zonas de los equipos

### Requirement: Título y cabecera al terminar
Con el partido terminado, la ventana de fin de partido MUST llevar encima el título «Partido terminado» y la cabecera MUST NOT mostrar el recuadro con el resultado en sets. Mientras se juega, el recuadro MUST verse.

#### Scenario: Cabecera al terminar
- **WHEN** se cierra el último set del partido
- **THEN** «Partido terminado» aparece sobre la ventana y el recuadro de la cabecera desaparece

#### Scenario: Cabecera al deshacer
- **WHEN** con la ventana a la vista se pulsa «Deshacer»
- **THEN** el recuadro de la cabecera vuelve a verse

### Requirement: Estadísticas del partido
«Estadísticas» MUST abrir una pantalla con «Volver» arriba a la izquierda y compartir arriba a la derecha; la fecha, la hora de inicio y la duración total del partido; el resultado en los colores de cada equipo; y, por cada set, su duración, el tanteo final de cada equipo y su cronología. MUST NOT mostrar más datos.

#### Scenario: Duraciones
- **WHEN** el primer punto del set 1 se anotó a las 11:01:20 y el set se cerró a las 11:26:46
- **THEN** el set 1 dura 25:26 y la cabecera muestra la fecha, «11:01» y la duración total

#### Scenario: Volver
- **WHEN** se pulsa «Volver» en «Estadísticas»
- **THEN** se vuelve a la ventana de fin de partido

### Requirement: Cronología de un set
La cronología de un set MUST tener dos filas, una por equipo. Cada punto MUST aparecer como el tanteo de quien lo gana, en su fila y en un recuadro de su color, en el orden en que se jugaron. Cada tiempo muerto MUST aparecer como un reloj en la fila del equipo que lo pidió, entre los dos puntos en que se pidió.

#### Scenario: Cronología de un set
- **WHEN** en el set 1 el local gana los 5 primeros puntos y el visitante los 4 siguientes
- **THEN** la fila del local empieza con 1, 2, 3, 4 y 5, y la del visitante, vacía en esas columnas, sigue con 1, 2, 3 y 4

#### Scenario: Tiempo muerto
- **WHEN** el visitante pide un tiempo muerto con 14-11 en el set 1
- **THEN** en la fila del visitante hay un reloj entre el punto que llevó al 14-11 y el siguiente

### Requirement: Set deslizante
Cuando la cronología de un set no quepa en la pantalla, MUST poder desplazarse en horizontal con el dedo dejando a la vista los tanteos finales del set, y MUST comportarse igual con el móvil en horizontal y en vertical.

#### Scenario: Ver el final de un set
- **WHEN** en un móvil en horizontal se desliza hacia la izquierda la cronología del set 1
- **THEN** aparecen los últimos puntos del set y los recuadros con el tanteo final siguen a la vista

#### Scenario: Móvil en vertical
- **WHEN** se mira «Estadísticas» con el móvil en vertical
- **THEN** caben menos puntos, y cada set se desliza igual que en horizontal

### Requirement: Compartir el resultado
«Compartir», en la ventana de fin de partido y en «Estadísticas», MUST ofrecer «Compartir imagen» con icono de cámara, «Compartir PDF» y «Compartir historial». La imagen y el PDF MUST generarse en el dispositivo solo al pedirlos, MUST llevar al pie el símbolo de Rotamos y «Marcador · Rotamos» y MUST NOT enviarse a ningún servidor. «Compartir historial» MUST compartir el enlace del partido, que abre su ventana de fin de partido.

#### Scenario: Imagen
- **WHEN** se elige «Compartir imagen»
- **THEN** se abre el menú de compartir del sistema con una imagen con la fecha, la duración, el resultado y la cronología de todos los sets, y al pie el símbolo de Rotamos y «Marcador · Rotamos»

#### Scenario: PDF
- **WHEN** se elige «Compartir PDF»
- **THEN** se comparte un PDF A4 con el título «Marcador · Rotamos», la fecha y la hora, el resultado, y por cada set su duración y su cronología en tablas que no se cortan

#### Scenario: Historial
- **WHEN** se elige «Compartir historial» y se abre el enlace en otro móvil
- **THEN** se ve la ventana de fin de partido del partido, con «Estadísticas»

#### Scenario: Sin compartir archivos
- **WHEN** el navegador no puede compartir archivos y se elige «Compartir PDF»
- **THEN** el PDF se descarga

#### Scenario: Sin código todavía
- **WHEN** el partido aún no ha llegado a la nube
- **THEN** «Compartir historial» aparece deshabilitado, y la imagen y el PDF se pueden compartir

### Requirement: Tema de la imagen compartida
«Compartir imagen» MUST generar la imagen con el tema de la ventana desde la que se abre «Compartir»: en claro si la ventana está en modo claro y en oscuro si está en modo oscuro. El PDF MUST seguir siendo en blanco.

#### Scenario: Compartir desde el modo claro
- **WHEN** con la pantalla en modo claro se abre «Compartir» y se elige «Compartir imagen»
- **THEN** la imagen tiene el fondo y la tarjeta claros y el texto oscuro

#### Scenario: Compartir desde el modo oscuro
- **WHEN** con la pantalla en modo oscuro se abre «Compartir» y se elige «Compartir imagen»
- **THEN** la imagen tiene el fondo negro y la tarjeta oscura con el texto claro

#### Scenario: Mismo contenido en los dos temas
- **WHEN** se comparte la imagen en claro y en oscuro
- **THEN** los dos llevan los mismos datos y los recuadros de cada equipo conservan su color

### Requirement: Rehacer
El sistema MUST permitir rehacer, uno a uno y en orden, los eventos deshechos, con su hora real original. «Rehacer» MUST estar habilitado solo si lo último que se ha hecho es deshacer; registrar cualquier evento nuevo o cambiar las reglas MUST descartar lo que quedaba por rehacer.

#### Scenario: Recién anotado
- **WHEN** se suma un punto
- **THEN** «Deshacer» está habilitado y «Rehacer» no

#### Scenario: Rehacer un punto
- **WHEN** a las 18:32:05 se suma un punto al local, se deshace y se rehace
- **THEN** el marcador vuelve a incluir el punto, registrado a las 18:32:05, y «Rehacer» queda deshabilitado

#### Scenario: Varios pasos
- **WHEN** se deshacen tres eventos y se rehacen dos
- **THEN** el partido queda con el primero de los tres deshecho y «Deshacer» y «Rehacer» habilitados

#### Scenario: Nuevo evento tras deshacer
- **WHEN** se deshace un punto del local y se suma uno al visitante
- **THEN** «Rehacer» queda deshabilitado y el punto deshecho ya no se puede recuperar

#### Scenario: Recargar
- **WHEN** se recarga la página tras deshacer un punto
- **THEN** «Rehacer» sigue habilitado y lo recupera

### Requirement: Intercambiar posiciones
El sistema MUST mostrar entre las zonas de los equipos un icono de flechas arriba y abajo que intercambia su posición en la pantalla. El intercambio MUST afectar solo a cómo se ve en ese dispositivo: MUST NOT cambiar qué equipo es local ni lo que ven quienes siguen el partido.

#### Scenario: Cambio de campo
- **WHEN** el local está arriba y se toca el icono de intercambiar
- **THEN** el visitante pasa arriba con sus puntos, marcas, saque y tiempo muerto, y los puntos se siguen sumando a cada equipo como antes

#### Scenario: Se recuerda
- **WHEN** se intercambian los equipos y se recarga la página
- **THEN** siguen intercambiados

### Requirement: Editar equipos
Tocar el nombre de un equipo MUST permitir cambiarlo sin sumarle un punto. Un nombre vacío MUST volver a «Local» o «Visitante», según el equipo.

#### Scenario: Cambiar el nombre
- **WHEN** se toca «Local», se escribe «Ibaiondo» y se acepta
- **THEN** la zona, los avisos y el resumen dicen «Ibaiondo» y el marcador no cambia

#### Scenario: Borrar el nombre
- **WHEN** se borra el nombre del visitante y se acepta
- **THEN** el equipo pasa a llamarse «Visitante»

### Requirement: Ajustes del partido
Un icono de ruedecita MUST abrir los ajustes del partido: nombre y color de cada equipo, si se juega al mejor de 3 o de 5 y, para cada set, los puntos, la diferencia mínima para ganarlo y los tiempos muertos por equipo. Se MUST poder cambiar en cualquier momento del partido. Los cambios de reglas MUST aplicarse al set en curso y a los siguientes, y MUST NOT cambiar los sets ya cerrados.

#### Scenario: Valores actuales
- **WHEN** se abren los ajustes de un partido al mejor de 5 recién creado
- **THEN** los sets 1 a 4 están a 25 puntos y el 5 a 15, con 2 de diferencia y 2 tiempos muertos

#### Scenario: Cambiar el set en curso
- **WHEN** el set 2 va 20-18 y se pone a 21 puntos
- **THEN** el set sigue en 20-18 con la nueva meta, y al llegar a 21-18 se ofrece cerrarlo

#### Scenario: Meta ya superada
- **WHEN** el set va 22-18, con 21-17 antes del último punto, y se pone a 21 puntos
- **THEN** se pregunta si se mantiene el 22-18 anotado o se corrige a 21-17, el marcador en que se habría ganado con la meta nueva, y después se ofrece cerrar el set, como si se acabara de ganar

#### Scenario: Mantener lo anotado
- **WHEN** en esa pregunta se elige mantener el 22-18
- **THEN** el set queda en 22-18 con una corrección de marcador, que «Deshacer» puede quitar

#### Scenario: Corregir a la meta nueva
- **WHEN** en esa pregunta se elige corregir
- **THEN** el set queda en 21-17 y se quita lo anotado después de ese punto

#### Scenario: Sets cerrados
- **WHEN** el set 1 está cerrado y se abren los ajustes
- **THEN** sus reglas se ven pero no se pueden cambiar

#### Scenario: Formato imposible
- **WHEN** un partido al mejor de 5 va 2-0 en sets
- **THEN** no se puede pasar al mejor de 3, porque ya estaría decidido; con 1-1 sí se puede

#### Scenario: Colores
- **WHEN** se cambia el color del visitante
- **THEN** su zona toma el nuevo color, con texto legible sobre él

### Requirement: Resumen del partido
Al terminar el partido, el sistema MUST mostrar el ganador, el resultado en sets y el resultado de cada set, y MUST seguir permitiendo deshacer, compartir y volver.

#### Scenario: Partido terminado
- **WHEN** el local gana 3-1 con 25-20, 23-25, 25-18 y 25-22
- **THEN** se ve «Ibaiondo gana 3-1» y una fila por set con sus puntos, destacando el ganador de cada uno

#### Scenario: Reabrir
- **WHEN** en el resumen se toca «Deshacer»
- **THEN** se deshace el cierre del último set y se vuelve a la pantalla de anotar

### Requirement: Resultado en sets con el color de cada equipo
El resultado en sets de la cabecera MUST mostrar los sets ganados de cada equipo en un recuadro de su color, con la cifra legible sobre él, y en el mismo orden que las tarjetas de los equipos. El recuadro MUST distinguirse del fondo con cualquier color de equipo, en claro y en oscuro. Los lectores de pantalla MUST seguir oyendo el nombre de cada equipo con sus sets.

#### Scenario: Colores
- **WHEN** el local es azul, el visitante rojo y van 2-1 en sets
- **THEN** la cabecera muestra un 2 en un recuadro azul y un 1 en un recuadro rojo

#### Scenario: Intercambiados
- **WHEN** con 2-1 se intercambian las posiciones
- **THEN** la cabecera muestra primero el 1 en rojo y después el 2 en azul

#### Scenario: Equipo blanco en claro
- **WHEN** un equipo es blanco y la pantalla está en claro
- **THEN** su recuadro se distingue del fondo y la cifra se ve en negro

### Requirement: Puntos centrados en la tarjeta
Al anotar, los puntos del set de cada equipo MUST quedar centrados en su tarjeta, en horizontal y en vertical, contando la tarjeta entera y no solo el hueco bajo el nombre, en vertical y en horizontal. MUST NOT pisar el nombre, el indicador de saque ni las marcas de tiempos muertos, y tocar bajo el nombre y el indicador MUST seguir sumando el punto.

#### Scenario: Centrados
- **WHEN** se anota en un móvil, en vertical o en horizontal
- **THEN** el centro de cada cifra coincide con el centro de su tarjeta

#### Scenario: Sin solaparse
- **WHEN** la pantalla mide 360 × 640 o 640 × 360 y un equipo tiene dos cifras
- **THEN** las cifras no tocan el nombre, el indicador de saque ni las marcas

### Requirement: Tarjeta de un equipo de color claro
Cuando el color de un equipo sea claro, de modo que el texto sobre él se lea mejor en negro que en blanco, todos los elementos de su tarjeta MUST mostrarse en tonos oscuros: nombre, puntos, marcas de tiempos muertos, indicador de saque y borde de quien saca. El indicador activo MUST distinguirse claramente del apagado. Sobre un color oscuro MUST seguir viéndose en tonos claros.

#### Scenario: Blanco y saca
- **WHEN** el local es blanco y saca
- **THEN** su tarjeta tiene el borde oscuro y la pastilla «Saque» rellena en oscuro con letra clara

#### Scenario: Blanco y no saca
- **WHEN** el local es blanco y saca el visitante
- **THEN** la pastilla del local está contorneada en oscuro y atenuada

#### Scenario: Amarillo
- **WHEN** un equipo es amarillo
- **THEN** sus elementos se muestran igual que los de un equipo blanco

#### Scenario: Color oscuro
- **WHEN** un equipo es azul oscuro y saca
- **THEN** su borde y su pastilla «Saque» se ven en blanco, como hasta ahora

### Requirement: Columna central en horizontal
En un móvil en horizontal, lo que queda entre las dos zonas de equipo (el set en curso, el intercambiar, «Deshacer», «Rehacer» y, cuando toca, «Cerrar set») MUST quedar centrado en vertical en el espacio entre la franja de arriba y el borde inferior de la ventana, con o sin avisos.

#### Scenario: Partido en curso
- **WHEN** se anota en horizontal a 640 × 360
- **THEN** el grupo tiene la misma distancia a la franja de arriba que al borde inferior de la ventana

#### Scenario: Con avisos
- **WHEN** aparece un aviso («Sincronizado», un error de guardado…)
- **THEN** el grupo no se mueve

### Requirement: Partido terminado en horizontal
En un móvil en horizontal, con el partido terminado, la ventana de fin de partido MUST ocupar todo el ancho y «Deshacer» y «Volver» MUST ir en una fila debajo del marcador final, en la parte inferior de la ventana. El título «Partido terminado» MUST ir en la franja de arriba, entre los botones de la izquierda (volver y tema) y los de la derecha (ajustes y compartir), en lugar del resultado en sets, y MUST NOT repetirse en la ventana.

#### Scenario: Botones bajo el resultado
- **WHEN** termina el partido con el móvil en horizontal
- **THEN** «Deshacer» y «Volver» están en una fila, debajo del marcador final y pegados al borde inferior, y no hay columna a la derecha

#### Scenario: Título arriba
- **WHEN** termina el partido con el móvil en horizontal
- **THEN** «Partido terminado» está en la franja, entre el tema y los ajustes, y la ventana empieza directamente por los recuadros de los equipos

#### Scenario: En vertical
- **WHEN** termina el partido con el móvil en vertical
- **THEN** el título sigue dentro de la ventana y no cambia nada

### Requirement: Pantalla completa en horizontal
En un móvil en horizontal, donde el navegador permita la pantalla completa, la franja de arriba MUST ofrecer, a la derecha de «Compartir», un botón que ponga la web a pantalla completa y oculte la barra de direcciones; en pantalla completa MUST mostrar el de minimizar. Donde el navegador no la permita, en la aplicación instalada, en vertical y en el ordenador, el botón MUST NOT aparecer. MUST NOT solaparse con ningún otro botón.

#### Scenario: Maximizar
- **WHEN** en Chrome de Android, en horizontal, se pulsa «Maximizar»
- **THEN** la web ocupa toda la pantalla y el botón pasa a «Minimizar»

#### Scenario: Minimizar
- **WHEN** en pantalla completa se pulsa «Minimizar»
- **THEN** vuelve la barra de direcciones y el botón dice «Maximizar»

#### Scenario: Ventana baja
- **WHEN** la barra de direcciones está visible y la ventana mide 300 px de alto en horizontal
- **THEN** el botón de pantalla completa no se solapa con ningún otro

#### Scenario: Ordenador
- **WHEN** se anota en una ventana ancha y alta de ordenador
- **THEN** no hay botón de pantalla completa

#### Scenario: iPhone
- **WHEN** se anota en Safari de iPhone
- **THEN** no hay botón de pantalla completa

#### Scenario: Aplicación instalada
- **WHEN** se anota en horizontal desde la aplicación instalada
- **THEN** no hay botón de pantalla completa y el resultado sigue centrado en la franja

#### Scenario: Partido terminado
- **WHEN** termina el partido con el móvil en horizontal
- **THEN** el botón sigue disponible en la franja, y el título «Partido terminado» sigue centrado en la ventana

### Requirement: Cerrar set en un amistoso
En un amistoso, la pantalla de anotar MUST ofrecer «Cerrar set» con un set en juego y al menos un punto anotado, que pide confirmación con el marcador y, si va empatado, avisa de que se cerrará en empate. Al llegar al objetivo con la diferencia MUST ofrecerse cerrarlo como en los demás partidos.

#### Scenario: Cerrar antes de tiempo
- **WHEN** en un amistoso con 18-15 se pulsa «Cerrar set» y se confirma
- **THEN** el set se cierra a favor del local y se pregunta si el partido ha terminado

#### Scenario: Set empatado
- **WHEN** se acaba el tiempo con 20-20, se pulsa «Cerrar set» y se confirma
- **THEN** el set se cierra 20-20 sin sumar a ningún equipo, aparece así en los parciales y se pregunta si el partido ha terminado

### Requirement: Pregunta de fin del partido
Al cerrar un set de un amistoso, el sistema MUST preguntar «¿Partido terminado?» con «No» y «Sí». «No» MUST dejar el descanso y el siguiente set como en los demás partidos; «Sí» MUST terminar el partido. En el descanso MUST haber «Terminar partido», con confirmación. «Deshacer» tras terminar MUST volver al descanso.

#### Scenario: Seguir jugando
- **WHEN** se contesta «No»
- **THEN** se muestra el siguiente set a 0-0, que empieza al elegir quién saca o al anotar su primer punto

#### Scenario: Terminar
- **WHEN** se contesta «Sí» con 3-1 en sets
- **THEN** aparece la ventana de fin de partido con el local primero, «3» y «1»

#### Scenario: Deshacer el fin
- **WHEN** con la ventana de fin a la vista se pulsa «Deshacer»
- **THEN** la ventana desaparece y se vuelve al descanso

### Requirement: Amistoso empatado
Si un amistoso termina con los mismos sets, la ventana de fin, el título, el resumen, las estadísticas, la imagen compartida y la lista de partidos anteriores MUST indicar «Empate», con el local primero y cada equipo en su color.

#### Scenario: Empate 2-2
- **WHEN** termina un amistoso con sets 25-20, 22-25, 25-23 y 19-25
- **THEN** la ventana muestra «Empate», el recuadro del local con «2» y el del visitante con «2», y debajo «25-20 / 22-25 / 25-23 / 19-25»

#### Scenario: Compartir
- **WHEN** se comparte el resultado de ese partido
- **THEN** la imagen y el texto dicen «Empate» y no nombran ganador

### Requirement: Botones de la cabecera
En la cabecera de anotar, «Volver», el cambio de tema, los ajustes y «Compartir» MUST verse como botones en todo momento, distinguibles del texto y del resultado, y MUST cambiar de aspecto al pasar por encima y al pulsarlos. Cuando el cambio de tema y los ajustes van debajo de «Volver» y de «Compartir», cada uno MUST quedar centrado en vertical entre ese botón y el recuadro de puntos.

#### Scenario: Móvil
- **WHEN** se abre la pantalla de anotar en un móvil, en horizontal o en vertical
- **THEN** los cuatro tienen un fondo de botón

#### Scenario: Sol/luna y ajustes centrados
- **WHEN** la cabecera ocupa dos filas
- **THEN** el sol o la luna está a la misma distancia de «Volver» que del recuadro de puntos, y los ajustes a la misma distancia de «Compartir» que del recuadro

#### Scenario: Pulsar
- **WHEN** se mantiene pulsado «Compartir»
- **THEN** su fondo se oscurece mientras se pulsa

### Requirement: Deshacer y Rehacer en los dos temas
«Deshacer» (rojo) y «Rehacer» (verde) MUST leerse con claridad en el tema claro y en el oscuro, y deshabilitados MUST distinguirse de habilitados.

#### Scenario: Tema oscuro
- **WHEN** se anota en oscuro con algo que deshacer y algo que rehacer
- **THEN** los dos botones se distinguen del fondo y su texto se lee sin esfuerzo

### Requirement: Elegir el color de un equipo
Al empezar un partido y en sus ajustes, el color de cada equipo MUST elegirse en un selector de la web con estilo iOS: muestras, un botón centrado con icono de paleta y «Personalizar» en una línea y, tras un separador, «Color personalizado» con su muestra. «Cancelar» MUST ir a la izquierda en rojo y «Establecer» a la derecha, relleno y con sombra. La ventana de color personalizado MUST admitir el valor hexadecimal, con los mismos botones.

#### Scenario: Elegir una muestra
- **WHEN** se toca la muestra roja y «Establecer»
- **THEN** el equipo pasa a rojo

#### Scenario: Personalizar
- **WHEN** en un móvil de 360 px de ancho se abre el selector
- **THEN** «Personalizar» se lee en una sola línea, con el icono de paleta

#### Scenario: Escribir el valor
- **WHEN** en la ventana de color personalizado se escribe «#1E90FF» y se pulsa «Establecer»
- **THEN** el equipo pasa a ese color y el selector lo muestra como color personalizado

#### Scenario: Valor no válido
- **WHEN** se escribe «#12G»
- **THEN** el campo se marca como no válido y «Establecer» queda deshabilitado

#### Scenario: Cancelar
- **WHEN** se elige otro color y se pulsa «Cancelar»
- **THEN** el equipo conserva su color

#### Scenario: Desde los ajustes
- **WHEN** se abre el color de un equipo desde el engranaje mientras se anota
- **THEN** aparece el mismo selector

### Requirement: Duración de las pausas
Los ajustes del partido MUST incluir un apartado plegado «Pausas», cerrado al abrirlos, con la duración del tiempo muerto, en segundos de 10 a 300, y la del descanso entre sets, en minutos de 1 a 15. Por defecto MUST ser 30 segundos y 3 minutos. MUST guardarse con el partido, también en la nube, y MUST NOT cambiar el marcador, lo que se puede rehacer ni el vídeo del estudio.

#### Scenario: Sin tocar nada
- **WHEN** se abren los ajustes de un partido nuevo
- **THEN** «Pausas» está plegado y, al desplegarlo, el tiempo muerto dura 30 segundos y el descanso 3 minutos

#### Scenario: Cambiar durante una cuenta atrás
- **WHEN** 10 segundos después de pedir un tiempo muerto se pone a 60 segundos y se guarda
- **THEN** la cuenta sigue en 00:50

#### Scenario: Valor no válido
- **WHEN** se pone el tiempo muerto a 5 segundos o el descanso a 0 minutos y se guarda
- **THEN** se explica qué valor no es válido y no se guarda nada, y «Pausas» se abre si estaba cerrado

#### Scenario: Sets plegado
- **WHEN** se abren los ajustes de un partido
- **THEN** «Sets» también está plegado, para que «Pausas» no quede fuera de la vista, y se abre si tiene un valor no válido al guardar

#### Scenario: Tomar el control
- **WHEN** el partido tiene descansos de 5 minutos y otro dispositivo toma el control
- **THEN** en ese dispositivo el descanso también dura 5 minutos

#### Scenario: Partido guardado antes del cambio
- **WHEN** se abre un partido anotado con una versión anterior
- **THEN** sus pausas son de 30 segundos y 3 minutos

### Requirement: Todos los sets al anotar
Al crear un partido al mejor de 3 o de 5 para anotar, y en sus ajustes, MUST poder marcarse «Jugar todos los sets», con las mismas condiciones para cambiarlo a mitad que en las reglas del partido.

#### Scenario: Crear un torneo a tres sets
- **WHEN** se crea un partido al mejor de 3 con «Jugar todos los sets»
- **THEN** empieza el set 1 con 0-0 y el partido seguirá hasta cerrar el set 3

#### Scenario: Amistoso
- **WHEN** se elige «Amistoso» al crear el partido
- **THEN** no se ofrece «Jugar todos los sets»

#### Scenario: Desactivar en los ajustes con ganador
- **WHEN** en los ajustes se intenta desactivar la opción con un equipo que ya ha ganado los sets necesarios
- **THEN** no se puede y se explica que el partido ya tiene ganador

### Requirement: Set que da el ganador con sets por jugar
Con todos los sets, al ganar un equipo el set que le da el partido, la pregunta «¿Cerrar set?» MUST decir que gana el set y el partido. Al confirmarla MUST arrancar el descanso y ofrecerse el siguiente set, como en cualquier otro, y la pantalla MUST mostrar «Ganador: <equipo> · quedan N sets» hasta el final. El partido MUST terminar, con su ventana de fin, al cerrar el último set.

#### Scenario: Segundo set ganado
- **WHEN** al mejor de 3 con todos los sets «Ibaiondo» llega a 25-20 en el set 2 tras ganar el 1
- **THEN** se pregunta «¿Cerrar set?» con «Ibaiondo gana el set 25-20 y el partido.»

#### Scenario: Confirmar
- **WHEN** se responde «Sí»
- **THEN** aparece la cuenta atrás, el set 3 a 0-0 y la línea «Ganador: Ibaiondo · queda 1 set»

#### Scenario: Último set
- **WHEN** se cierra el set 3
- **THEN** no hay cuenta atrás, el partido queda terminado y se muestra la ventana de fin con 3-0 o 2-1

#### Scenario: Deshacer el cierre del set que da el ganador
- **WHEN** tras cerrar ese set se deshace
- **THEN** desaparece la línea del ganador y el set vuelve a estar ganado sin cerrar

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

### Requirement: Abrir sin conexión
La web MUST poder abrirse sin conexión una vez visitada, para continuar un partido guardado en el dispositivo, y MUST avisar cuando haya una versión nueva sin recargarse sola mientras se anota.

#### Scenario: Pestaña descartada en el pabellón
- **WHEN** el móvil cierra la pestaña durante un partido y se vuelve a abrir la web sin cobertura
- **THEN** se abre, el partido aparece en «Anotar» y se puede seguir anotando; al volver la red se envía todo

#### Scenario: Versión nueva durante un partido
- **WHEN** se publica una versión nueva mientras alguien anota
- **THEN** no se recarga la página; el aviso aparece al salir de la pantalla de anotar
