# live-sharing Specification

## Purpose

Guardar en la nube, sin cuentas, los partidos anotados en directo para que las familias los sigan mientras se juegan y para llevarlos después a la aplicación de escritorio.

## Requirements

### Requirement: Partido sin cuentas
Al crear un partido para anotar, el sistema MUST darle un enlace de edición secreto y un código de lectura corto, sin pedir registro ni datos personales.

#### Scenario: Crear
- **WHEN** se crea un partido con conexión
- **THEN** se obtienen un enlace de edición y un código de lectura que se pueden copiar o compartir

#### Scenario: Crear sin conexión
- **WHEN** se crea un partido sin conexión
- **THEN** se puede anotar igualmente, y enlace y código se obtienen en cuanto hay red

### Requirement: Permisos
Solo el dispositivo que tiene el control mediante el enlace de edición MUST poder modificar un partido; el código de lectura MUST NOT permitir modificarlo ni obtener el enlace de edición.

#### Scenario: Con el código
- **WHEN** alguien abre el partido con el código de lectura
- **THEN** puede verlo, pero no anotar

#### Scenario: Enlace falso
- **WHEN** se intenta modificar un partido con un enlace de edición incorrecto
- **THEN** se rechaza sin revelar si el partido existe

### Requirement: Seguir en directo
Con el código de lectura, el sistema MUST mostrar los nombres y colores de los equipos, el marcador del set, los sets ganados, los tiempos muertos pedidos en el set y el saque, y actualizarlos solos en pocos segundos, incluidos los cambios de nombres, colores y reglas que haga quien anota.

#### Scenario: Punto anotado
- **WHEN** quien anota suma un punto con conexión
- **THEN** quien sigue el partido lo ve en menos de 10 segundos sin recargar

#### Scenario: Partido terminado
- **WHEN** el partido ha terminado
- **THEN** se muestra el resultado final y los resultados de cada set

#### Scenario: Cambio de nombre o color
- **WHEN** quien anota cambia el nombre o el color de un equipo con conexión
- **THEN** quien sigue el partido lo ve en menos de 10 segundos sin recargar

#### Scenario: Tiempos muertos del set
- **WHEN** quien anota pone 3 tiempos muertos por equipo en el set en curso
- **THEN** quien sigue el partido ve tres marcas por equipo

#### Scenario: Posiciones intercambiadas
- **WHEN** quien anota intercambia la posición de los equipos en su pantalla
- **THEN** quien sigue el partido los sigue viendo en el mismo orden

#### Scenario: Partido guardado antes
- **WHEN** se sigue un partido que se guardó en la nube antes de que se pudieran cambiar las reglas
- **THEN** se muestra con las reglas por defecto de su formato

### Requirement: Antigüedad de los datos
La página de seguimiento MUST indicar cuánto hace que se actualizaron los datos y MUST distinguir si es por falta de conexión de quien la mira.

#### Scenario: Quien anota sin cobertura
- **WHEN** hace 40 segundos que no llegan datos nuevos
- **THEN** se indica «actualizado hace 40 s»

#### Scenario: Quien mira sin cobertura
- **WHEN** quien sigue el partido pierde la conexión
- **THEN** se le indica que no tiene conexión y se reintenta al volver

### Requirement: Datos publicados
La nube MUST guardar solo los nombres y colores de los equipos, las reglas y la cronología con la hora real de cada evento, y MUST NOT guardar jugadoras, escudos ni datos de quien anota.

#### Scenario: Revisar lo guardado
- **WHEN** se consulta un partido en la nube
- **THEN** no contiene nombres de jugadoras, imágenes ni datos de las personas que lo han anotado o visto

### Requirement: Borrado automático
El sistema MUST borrar cada partido de la nube 30 días después de su última modificación.

#### Scenario: Caducado
- **WHEN** se usa el código de un partido modificado por última vez hace 31 días
- **THEN** se indica que el partido ya no está disponible

### Requirement: Abuso
El sistema MUST limitar cuántos partidos se crean, cuántos envíos y relevos se hacen y cuántas consultas llegan desde un mismo origen en poco tiempo, sin afectar al uso normal de un partido; una IPv6 cuenta por su red `/64`. MUST limitar también los partidos nuevos del día en toda la web y el tamaño de cada partido, para que la nube no se llene.

#### Scenario: Probar códigos
- **WHEN** desde un mismo origen se prueban cientos de códigos en un minuto
- **THEN** se rechazan las consultas siguientes durante un tiempo

#### Scenario: Seguimiento normal
- **WHEN** cincuenta familias siguen el mismo partido durante dos horas
- **THEN** todas lo ven actualizado

#### Scenario: Envíos falsos
- **WHEN** desde un mismo origen se envían cientos de partidos con enlaces de edición inventados
- **THEN** se rechazan los envíos y relevos siguientes de ese origen durante un tiempo, y los demás orígenes no se ven afectados

#### Scenario: Varias pistas en la misma wifi
- **WHEN** se anotan a la vez cuatro partidos desde la misma conexión
- **THEN** todos los envíos se aceptan

#### Scenario: Muchos partidos nuevos
- **WHEN** se llega al tope de partidos nuevos del día, aunque se creen desde muchas redes
- **THEN** no se crean más hasta el día siguiente, y los partidos que ya existen se siguen enviando y viendo

#### Scenario: Partido demasiado grande
- **WHEN** se envía un partido que pasa del tamaño máximo
- **THEN** se rechaza, y un partido largo de cinco sets cabe de sobra

### Requirement: Historial del partido
Con el partido terminado, el enlace para seguirlo MUST abrir la ventana de fin de partido, con «Estadísticas» y «Compartir» como al anotar, mientras el partido siga en la nube. Las estadísticas MUST obtenerse del registro que ya se publica con el código de lectura, sin publicar datos nuevos.

#### Scenario: Enlace pasado durante el partido
- **WHEN** una familia abre al día siguiente el enlace que recibió para seguir el partido
- **THEN** ve la ventana de fin de partido y puede abrir «Estadísticas»

#### Scenario: Partido en juego
- **WHEN** se abre el enlace con el partido aún en juego
- **THEN** se sigue el partido como hasta ahora, y al terminar aparece la ventana de fin de partido

#### Scenario: Partido eliminado o caducado
- **WHEN** se abre el enlace de un partido que ya no está en la nube
- **THEN** se indica que el partido ya no está disponible

### Requirement: Eliminar de la nube
El dispositivo que tiene el control de un partido MUST poder borrarlo de la nube; un enlace de edición incorrecto MUST rechazarse sin revelar si el partido existe.

#### Scenario: Eliminar
- **WHEN** quien anota elimina un partido con conexión
- **THEN** su código y su enlace dejan de dar acceso al partido

#### Scenario: Sin el control
- **WHEN** un dispositivo que ha perdido el control intenta borrarlo de la nube
- **THEN** se rechaza y el partido sigue en la nube

### Requirement: Colores de los equipos al seguir
Al seguir un partido, el resultado en sets MUST mostrar los sets ganados de cada equipo en un recuadro de su color, en el mismo orden que sus tarjetas y distinguible del fondo en claro y en oscuro. Cuando el color de un equipo sea claro, de modo que el texto sobre él se lea mejor en negro que en blanco, todos los elementos de su tarjeta MUST mostrarse en tonos oscuros, incluidos el borde y la pastilla de quien saca.

#### Scenario: Resultado en sets
- **WHEN** se sigue un partido que va 2-1 entre un equipo azul y uno rojo
- **THEN** la cabecera muestra «Sets», un 2 en un recuadro azul y un 1 en un recuadro rojo

#### Scenario: Equipo blanco que saca
- **WHEN** se sigue un partido y saca un equipo blanco
- **THEN** su tarjeta tiene el borde oscuro y «Saque» en una pastilla oscura con letra clara

### Requirement: Seguir un amistoso
«Seguir» MUST mostrar un amistoso como los demás partidos, sin indicar a cuántos sets se juega, y su final cuando la persona que anota lo indica, con «Empate» si los sets están igualados.

#### Scenario: Amistoso en juego
- **WHEN** se sigue un amistoso en el cuarto set
- **THEN** se ven los puntos, los sets ganados y el número de set, sin «al mejor de»

#### Scenario: Amistoso empatado
- **WHEN** quien anota termina el amistoso con 2-2
- **THEN** quien sigue ve el partido terminado con «Empate»

### Requirement: Mensaje al compartir el enlace para seguir
Al compartir el enlace para seguir un partido, el texto MUST ser «Sigue el partido », los nombres de los dos equipos, «: » y el enlace. En el diálogo «Compartir el partido», «Cerrar» MUST ir centrado.

#### Scenario: WhatsApp
- **WHEN** se comparte por WhatsApp el enlace para seguir el partido entre Rotamos y Gasteiz
- **THEN** el mensaje es «Sigue el partido Rotamos – Gasteiz: https://marcador.rotamos.es/…», con el enlace una sola vez

#### Scenario: Cerrar
- **WHEN** se abre «Compartir el partido»
- **THEN** «Cerrar» está centrado al pie del diálogo

### Requirement: Seguir un partido con todos los sets
«Seguir» MUST mostrar, en un partido con todos los sets que ya tiene ganador, el ganador y cuántos sets quedan, sin darlo por terminado hasta que se cierre el último. «Partidos anteriores» MUST mostrarlo como partido a medias hasta entonces.

#### Scenario: Ganador con un set por jugar
- **WHEN** se sigue un partido al mejor de 3 con todos los sets que va 2-0 y se juega el set 3
- **THEN** se ven los puntos del set 3 y «Ganador: Ibaiondo · queda 1 set»

#### Scenario: Fin
- **WHEN** quien anota cierra el set 3
- **THEN** quien sigue ve el partido terminado con el resultado final, por ejemplo 2-1, y los resultados de cada set

#### Scenario: Partidos anteriores
- **WHEN** el partido va 2-0 con el set 3 por jugar
- **THEN** en «Partidos anteriores» sigue mostrando «Continuar»

#### Scenario: Web antigua en caché
- **WHEN** alguien sigue el partido con una versión de la web anterior a este cambio
- **THEN** al recargar recibe la versión nueva y lo ve correctamente

### Requirement: Comprobar los partidos guardados
Al abrir la lista de partidos para anotar, el sistema MUST comprobar qué partidos guardados en el dispositivo siguen en la nube usando su enlace de edición, no su código de lectura, y esa comprobación MUST NOT contar como un intento de probar códigos ni bloquear las lecturas del dispositivo. Los partidos que ya se sabe que la nube no tiene MUST NOT volver a comprobarse.

#### Scenario: Muchos partidos caducados
- **WHEN** quien anota tiene doce partidos guardados que han caducado y abre la lista
- **THEN** pasan al histórico y puede seguir un partido por su código enseguida

#### Scenario: Sin conexión al abrir la lista
- **WHEN** se abre la lista sin conexión o la nube no responde
- **THEN** se muestran todos los partidos guardados y ninguno pasa al histórico

### Requirement: Plataforma intercambiable
La lógica de la API MUST NOT depender de la plataforma donde se publica: el origen de cada petición, las variables de entorno y el registro de errores MUST quedar en el adaptador de la plataforma, y el almacén y los límites MUST tener pruebas que se ejecuten contra la implementación real.

#### Scenario: Otra plataforma
- **WHEN** se publica la API en otra plataforma de funciones
- **THEN** basta con escribir su adaptador, que da el origen de cada petición, y los límites siguen sin poder saltarse con una cabecera inventada

#### Scenario: Ruta mal escrita
- **WHEN** llega una dirección con un `%` que no forma un carácter válido
- **THEN** se responde como a un código que no existe y no se registra un error
