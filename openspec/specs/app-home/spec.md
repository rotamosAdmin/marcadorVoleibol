# app-home Specification

## Purpose

Presentar la aplicación con la marca Rotamos y llevar a cada tarea: anotar en directo y seguir un partido desde la portada de la web, y hacer el marcador de un partido ya disputado desde el `.exe`.

## Requirements

### Requirement: Nombre y marca
La aplicación MUST llamarse «Marcador» en todo lo que lee la persona usuaria y MUST mostrar el logotipo de Rotamos junto a ese nombre en la cabecera. El cambio MUST NOT hacer perder proyectos ni partidos guardados con el nombre anterior.

#### Scenario: Cabecera
- **WHEN** se abre la web o el `.exe`
- **THEN** arriba se ven el logotipo de Rotamos y «Marcador», y en ningún texto aparece «VolleyScore» salvo en nombres de archivos y carpetas

#### Scenario: Datos anteriores
- **WHEN** quien tenía proyectos guardados abre la versión nueva
- **THEN** los conserva todos

### Requirement: Icono de Rotamos
La web MUST usar el icono de Rotamos como favicon y el `.exe` como icono del programa y de su ventana.

#### Scenario: Pestaña del navegador
- **WHEN** se abre la web
- **THEN** la pestaña muestra el icono de Rotamos y «Marcador»

#### Scenario: Ejecutable
- **WHEN** se mira `VolleyScore.exe` en el Explorador o se abre
- **THEN** el archivo, la ventana y la barra de tareas muestran el icono de Rotamos

### Requirement: Volver al inicio
El nombre «Marcador» de la cabecera, con su logotipo, MUST llevar a la portada. La cabecera MUST NOT tener un botón «Inicio» aparte.

#### Scenario: Desde un proyecto
- **WHEN** desde la cronología de un proyecto se pulsa «Marcador»
- **THEN** se muestra la portada

#### Scenario: Pantallas sin cabecera
- **WHEN** se está anotando o siguiendo un partido en directo, sin cabecera
- **THEN** la pantalla ofrece su propio enlace para volver a la portada

### Requirement: Portada de la web
La portada de la web MUST ofrecer dos botones, centrados horizontal y verticalmente en el espacio que deja la cabecera: «Anotar un partido en directo» y «Seguir un partido». Cada uno MUST tener un color distinto, armónico con el otro, y el de anotar MUST ser el que más destaque. MUST NOT ofrecer hacer el marcador de un partido ya disputado, que necesita el `.exe`: en la web, la dirección de los partidos disputados MUST llevar a la portada.

#### Scenario: Anotar
- **WHEN** se pulsa «Anotar un partido en directo»
- **THEN** se muestra la pantalla para anotar un partido nuevo

#### Scenario: Solo dos opciones
- **WHEN** se abre la web
- **THEN** la portada solo ofrece anotar y seguir un partido

#### Scenario: Dirección de los disputados
- **WHEN** se abre en la web `#/disputado`
- **THEN** se muestra la portada, y «atrás» no vuelve a esa dirección

### Requirement: Versión al pie
El pie de la portada y de la pantalla de partidos disputados MUST mostrar, centrados, «Marcador» y la versión precedida de «v».

#### Scenario: Pie de la web
- **WHEN** se abre la portada de la web con la versión `1.1.0`
- **THEN** abajo, centrado, se lee «Marcador v1.1.0»

### Requirement: Seguir desde la portada
El botón «Seguir un partido» MUST desplegar en la propia portada el campo para el código del partido, y plegarlo al volver a pulsarlo.

#### Scenario: Seguir
- **WHEN** se pulsa «Seguir un partido», se escribe un código en minúsculas y se confirma
- **THEN** se sigue el partido de ese código

#### Scenario: Plegar
- **WHEN** se vuelve a pulsar «Seguir un partido»
- **THEN** el campo se oculta

### Requirement: Pantalla de partidos disputados
La pantalla de partidos disputados MUST ofrecer «Nuevo proyecto», «Importar proyecto» y «Abrir proyecto existente», sin título encima, centrados horizontal y verticalmente en el espacio que deja la cabecera. «Importar proyecto» y «Abrir proyecto existente» MUST desplegar su contenido sin cambiar de pantalla, con uno abierto como máximo, y plegarlo al volver a pulsarlo.

#### Scenario: Al entrar
- **WHEN** se entra en la pantalla
- **THEN** se ven los tres botones, sin título y sin ninguno desplegado

#### Scenario: Nuevo
- **WHEN** se pulsa «Nuevo proyecto»
- **THEN** se pasa directamente a gestionar un proyecto llamado «Partido sin nombre», con el nombre seleccionado para escribir encima

#### Scenario: Importar
- **WHEN** se pulsa «Importar proyecto»
- **THEN** se despliegan la importación desde un ZIP y la importación por código

#### Scenario: Cambiar de opción
- **WHEN** con «Importar proyecto» desplegado se pulsa «Abrir proyecto existente»
- **THEN** se pliega la importación y se ven los proyectos guardados

#### Scenario: Importar varios sets
- **WHEN** una importación por código crea varios proyectos
- **THEN** se despliega «Abrir proyecto existente», con los nuevos en la lista y el aviso de cuántos se han creado

### Requirement: Bloques desplegados
Lo que despliega un botón MUST verse unido a él, como un solo bloque del mismo color. En una pantalla ancha, el panel MUST empezar justo debajo de su botón, con este dentro de la fila de botones, y la esquina del panel que queda bajo un botón situado en un extremo de la fila MUST ser recta, sin dejar ver el fondo entre los dos. MUST ser así con cualquier número de botones en la fila, también cuando aparece «N vídeos en cola».

#### Scenario: Seguir o importar
- **WHEN** se pulsa «Seguir un partido» o «Importar proyecto»
- **THEN** su contenido aparece pegado al botón, sin separación y con su color

#### Scenario: Importar en una ventana ancha
- **WHEN** a 1280 px de ancho se pulsa «Importar proyecto»
- **THEN** el panel ocupa toda la fila y no queda ningún recorte del fondo en la unión con el botón

#### Scenario: Abrir proyecto existente con vídeos en cola
- **WHEN** a 1280 px de ancho, con «2 vídeos en cola» visible, se pulsa «Abrir proyecto existente»
- **THEN** los cuatro botones van en la misma fila, el panel ocupa toda la fila y su esquina superior derecha queda recta bajo el botón, continuando su borde

#### Scenario: Abrir proyecto existente sin vídeos en cola
- **WHEN** a 1280 px de ancho, sin trabajos en la cola, se pulsa «Abrir proyecto existente»
- **THEN** los tres botones van en la misma fila y el panel continúa el borde del botón, sin recorte en la esquina

### Requirement: Volver desde un proyecto
Las pantallas de un proyecto MUST ofrecer un botón «Volver» que lleve a los partidos disputados.

#### Scenario: Proyecto nuevo sin cambios
- **WHEN** se pulsa «Nuevo proyecto» y después «Volver» sin cambiar nada
- **THEN** se muestran los partidos disputados y no queda ningún proyecto en la lista

### Requirement: Móvil y escritorio
La web MUST verse correctamente en un móvil y en un navegador de escritorio, y en las pantallas que comparten, el navegador de escritorio y el `.exe` MUST verse igual.

#### Scenario: Móvil
- **WHEN** se abre a 375 px de ancho
- **THEN** los botones van uno bajo otro y no hay desplazamiento horizontal

#### Scenario: Escritorio
- **WHEN** se abre a 1280 px de ancho
- **THEN** los botones de la portada y de partidos disputados van en fila, el panel abierto ocupa todo el ancho y ninguna pantalla queda arrinconada en una columna a la izquierda

### Requirement: Portada del ejecutable
La portada del `.exe` MUST ser la pantalla de partidos disputados y MUST NOT ofrecer anotar ni seguir partidos en directo.

#### Scenario: Abrir el programa
- **WHEN** se abre el `.exe`
- **THEN** se ven «Nuevo proyecto», «Importar proyecto» y «Abrir proyecto existente»

### Requirement: Pantalla para anotar un partido nuevo
La pantalla de anotar MUST mostrar directamente el formulario del partido nuevo, sin un título «Partido nuevo», y MUST terminar con un botón «Volver» que lleve a la portada.

#### Scenario: Abrir
- **WHEN** se pulsa «Anotar un partido en directo»
- **THEN** bajo el título de la pantalla aparece el formulario, y al final «Volver»

#### Scenario: Volver
- **WHEN** se pulsa «Volver»
- **THEN** se muestra la portada

### Requirement: Partidos anteriores al anotar
Si en el dispositivo hay partidos anotados que no están en el histórico, la pantalla de anotar MUST ofrecer «Partidos anteriores» entre el formulario y el botón «Volver», plegado de entrada, y al desplegarlo MUST permitir continuarlos y eliminarlos con confirmación. Si no hay ninguno, MUST NOT aparecer. Un partido que la nube ya no tiene (caducado o borrado) MUST pasar al «Histórico» y MUST NOT eliminarse del dispositivo.

#### Scenario: Continuar
- **WHEN** hay un partido a medias y se despliega «Partidos anteriores»
- **THEN** aparece con su opción de continuar

#### Scenario: Eliminar el último
- **WHEN** se elimina el único partido que quedaba
- **THEN** «Partidos anteriores» desaparece

#### Scenario: Ninguno
- **WHEN** no hay partidos en el dispositivo
- **THEN** solo se ven el formulario y «Volver»

#### Scenario: Caducado en la nube
- **WHEN** un partido guardado en el dispositivo ya no está en la nube
- **THEN** no aparece en «Partidos anteriores», aparece en «Histórico» y sigue guardado en el dispositivo

#### Scenario: Sin conexión
- **WHEN** se abre la pantalla de anotar sin conexión
- **THEN** aparecen en «Partidos anteriores» todos los partidos del dispositivo que no estaban ya en el histórico

### Requirement: Partidos terminados en «Partidos anteriores»
En «Partidos anteriores», un partido terminado MUST mostrar su nombre y, en lugar de «Continuar», su resultado en sets con los colores de los equipos, que MUST abrir el historial del partido. Su botón de compartir MUST compartir el enlace del historial; el de descargar MUST seguir guardando el archivo del partido.

#### Scenario: Abrir el historial
- **WHEN** se pulsa el resultado «3-1» de un partido terminado
- **THEN** se abre su ventana de fin de partido

#### Scenario: Compartir el enlace
- **WHEN** se pulsa compartir en un partido terminado
- **THEN** se comparte el enlace de su historial, no el archivo

#### Scenario: Partido a medias
- **WHEN** el partido no ha terminado
- **THEN** sigue mostrando «Continuar»

### Requirement: Eliminar de «Partidos anteriores»
«Eliminar» MUST borrar el partido de la nube y del dispositivo, con una confirmación que lo diga. Sin conexión MUST NOT borrar nada y MUST avisar. Si el dispositivo ya no tiene el control, MUST borrarlo solo del dispositivo y la confirmación MUST decirlo.

#### Scenario: Eliminar
- **WHEN** se elimina un partido y se confirma, con conexión
- **THEN** desaparece de la lista y su enlace ya no lo muestra

#### Scenario: Eliminar sin conexión
- **WHEN** se intenta eliminar un partido sin conexión
- **THEN** se avisa de que hace falta conexión y el partido sigue en la lista

#### Scenario: Sin el control
- **WHEN** se elimina un partido cuyo control tiene otro dispositivo
- **THEN** la confirmación dice que solo se borra de este dispositivo, y el partido sigue en la nube

### Requirement: Guardar y compartir partidos anteriores
Cada partido de «Partidos anteriores» MUST tener un botón con el icono habitual de descargar, que lo guarda en un archivo del dispositivo, y otro con el icono habitual de compartir, que abre el menú de compartir del sistema con ese archivo, sin texto visible. El archivo MUST ser un proyecto en ZIP que la aplicación de Windows pueda importar.

#### Scenario: Botones
- **WHEN** se despliega «Partidos anteriores»
- **THEN** cada partido muestra los iconos de descargar y compartir, sin texto visible, y un lector de pantalla los anuncia como «Descargar» y «Compartir»

#### Scenario: Descargar
- **WHEN** se toca el icono de descargar de un partido
- **THEN** se guarda en el dispositivo un ZIP con la fecha y el nombre del partido, sin más avisos

#### Scenario: Compartir
- **WHEN** se toca el icono de compartir de un partido en un móvil
- **THEN** se abre el menú de compartir del sistema con el ZIP del partido

#### Scenario: Navegador que no comparte archivos
- **WHEN** el navegador no permite compartir archivos, o se usa un ordenador
- **THEN** solo aparece el icono de descargar

#### Scenario: El navegador rechaza el archivo
- **WHEN** se toca el icono de compartir y el navegador no admite compartir el ZIP
- **THEN** el archivo se descarga

#### Scenario: Importar en la aplicación de Windows
- **WHEN** se importa en la aplicación de Windows el ZIP descargado de un partido terminado
- **THEN** el proyecto tiene sus equipos, colores, reglas y todos sus eventos, sin tiempos de vídeo, igual que al importarlo por código

#### Scenario: Partido a medias
- **WHEN** se descarga un partido que aún se está anotando
- **THEN** el ZIP lleva lo anotado hasta ese momento

#### Scenario: Sin conexión
- **WHEN** se descarga o se comparte un partido sin conexión
- **THEN** funciona igual, con lo guardado en el dispositivo

### Requirement: Tema de la portada
La portada de la web MUST ofrecer, arriba a la derecha de la cabecera y en la fila del logotipo y «Marcador», un botón con un sol o una luna que cambie entre claro y oscuro, con el icono del tema al que se pasa. La portada MUST verse en el tema elegido en el dispositivo, claro mientras no se elija otro.

#### Scenario: Elegir oscuro en la portada
- **WHEN** en la portada, en claro, se pulsa la luna
- **THEN** la portada pasa a oscuro y el botón muestra el sol

#### Scenario: Sin elección previa
- **WHEN** se abre la portada con el sistema en oscuro y sin haber elegido tema
- **THEN** la portada se ve en claro

#### Scenario: En el ejecutable
- **WHEN** se abre el `.exe`
- **THEN** la cabecera no ofrece el botón y la pantalla sigue el tema del sistema

### Requirement: Tema compartido con el marcador
El formulario de partido nuevo MUST ofrecer el mismo botón que la portada y verse en el tema elegido. Anotar y seguir MUST abrirse con el tema elegido en la portada, aunque se hubiera cambiado dentro de ellos antes, y MUST seguir ofreciendo su propio botón; lo que se cambie allí MUST verse también al volver a la portada.

#### Scenario: Entrar en el marcador
- **WHEN** se elige oscuro en la portada y se pulsa «Anotar un partido en directo» o se sigue un partido
- **THEN** la pantalla se abre en oscuro

#### Scenario: Formulario de partido nuevo
- **WHEN** se elige oscuro en la portada y se pulsa «Anotar un partido en directo»
- **THEN** el formulario del partido nuevo se ve en oscuro y su cabecera ofrece el mismo botón

#### Scenario: Cambiar dentro del marcador
- **WHEN** dentro de anotar se pasa a claro y se vuelve a la portada
- **THEN** la portada se ve en claro

### Requirement: Tipografía de la portada
Todo el texto de la portada, también lo que despliega «Seguir un partido», MUST usar la tipografía de la web.

#### Scenario: Seguir un partido
- **WHEN** se despliega «Seguir un partido»
- **THEN** la etiqueta, el campo, lo escrito en él y «Seguir» usan la misma tipografía que «Anotar un partido en directo»

### Requirement: Página no encontrada
Una dirección de la web publicada que no existe MUST mostrar una página propia de Marcador, con el logotipo de Rotamos, «Marcador» y el aspecto de la web en claro u oscuro, en español, con un botón para ir a la portada. Pasados unos segundos MUST llevar sola a la portada, también sin JavaScript. La respuesta MUST seguir siendo un 404 y MUST NOT cambiar las respuestas de `/api/`.

#### Scenario: Enlace mal copiado
- **WHEN** se abre `https://marcador.rotamos.es/partido-que-no-existe`
- **THEN** se ve «Página no encontrada» con el logotipo de Rotamos y «Marcador», y a los pocos segundos se abre la portada `https://marcador.rotamos.es/`

#### Scenario: Volver sin esperar
- **WHEN** en esa página se pulsa «Ir a la portada»
- **THEN** se abre la portada enseguida

#### Scenario: Ruta profunda
- **WHEN** la dirección que no existe tiene varias carpetas, como `/a/b/c`
- **THEN** la página se ve igual, con sus estilos y su logotipo

#### Scenario: Tema oscuro
- **WHEN** el sistema está en oscuro
- **THEN** la página usa los colores oscuros de la web

#### Scenario: Buscadores y API
- **WHEN** un buscador o un programa pide una dirección que no existe
- **THEN** recibe el estado 404, y las rutas de `/api/` siguen respondiendo en JSON

### Requirement: Protección y carga de la web
La web publicada MUST enviar una política de contenido que solo permita los recursos del propio sitio, MUST impedir que otra web la muestre dentro de un marco y MUST pedir al navegador que guarde en caché los ficheros que no cambian entre versiones.

#### Scenario: Dentro de otra web
- **WHEN** otra web intenta mostrar la aplicación dentro de un marco
- **THEN** el navegador no la muestra

#### Scenario: Segunda visita
- **WHEN** se vuelve a abrir la web sin que haya una versión nueva
- **THEN** los ficheros de la aplicación salen de la caché del navegador sin preguntar al servidor

### Requirement: Histórico de partidos
Si en el dispositivo hay partidos que la nube ya no tiene, la pantalla de anotar MUST ofrecer «Histórico» debajo de «Partidos anteriores», plegado de entrada, con esos partidos del más reciente al más antiguo. Cada uno MUST mostrar la fecha en que se creó, su nombre y su resultado en sets (o cómo quedó, si no terminó), y MUST ofrecer descargarlo y eliminarlo. MUST NOT ofrecer continuar el partido ni compartir su enlace. Si no hay ninguno, MUST NOT aparecer.

#### Scenario: Un partido caduca
- **WHEN** se abre la pantalla de anotar y la nube ya no tiene un partido del mes pasado
- **THEN** aparece en «Histórico» con su fecha, su nombre y su resultado, y no en «Partidos anteriores»

#### Scenario: Descargar
- **WHEN** se toca descargar en un partido del histórico
- **THEN** se guarda el ZIP del partido, que la aplicación de Windows puede importar

#### Scenario: Sin continuar ni compartir el enlace
- **WHEN** se despliega «Histórico»
- **THEN** ningún partido ofrece «Continuar» ni compartir su enlace

#### Scenario: Ninguno caducado
- **WHEN** ningún partido del dispositivo ha caducado
- **THEN** no aparece «Histórico»

#### Scenario: Sin volver a preguntar
- **WHEN** se abre la pantalla de anotar con partidos que ya están en el histórico
- **THEN** no se consulta a la nube por ellos

### Requirement: Abrir un partido del histórico
El resultado de un partido del «Histórico» MUST abrir su final con la copia del dispositivo, y MUST NOT enviar ni pedir nada a la nube.

#### Scenario: Abrir el final
- **WHEN** se pulsa el resultado de un partido del histórico, con o sin conexión
- **THEN** se abre su ventana de fin de partido con «Estadísticas», a partir de lo guardado en el dispositivo

#### Scenario: Partido sin terminar
- **WHEN** se abre un partido del histórico que caducó sin terminar
- **THEN** se ve su marcador y no se puede anotar

### Requirement: Eliminar del histórico
Eliminar un partido del «Histórico» MUST pedir confirmación, MUST borrarlo solo del dispositivo y MUST funcionar sin conexión.

#### Scenario: Eliminar sin conexión
- **WHEN** se elimina un partido del histórico sin conexión y se confirma
- **THEN** desaparece del histórico y del dispositivo

#### Scenario: Cancelar
- **WHEN** se pulsa eliminar en un partido del histórico y se cancela la confirmación
- **THEN** el partido sigue en el histórico

### Requirement: Instalar como aplicación
La web MUST poder instalarse en el móvil y en el ordenador como aplicación llamada «Marcador», con el icono de Rotamos, que se abre en la portada sin la barra del navegador. Cuando el navegador ofrezca instalarla, o en un iPhone o iPad, el pie de la portada MUST mostrar «Instalar» junto a la versión; MUST NOT mostrarlo si se abre ya instalada, en otro navegador que no lo ofrezca o en el `.exe`.

#### Scenario: Instalar en Android
- **WHEN** se abre la portada en Chrome de Android y se pulsa «Instalar»
- **THEN** el sistema pide confirmar y aparece «Marcador» con el icono de Rotamos en la pantalla de inicio

#### Scenario: Abrir la aplicación
- **WHEN** se abre «Marcador» desde la pantalla de inicio
- **THEN** se ve la portada a pantalla completa, sin la barra del navegador

#### Scenario: Ya instalada
- **WHEN** se abre la portada desde la aplicación instalada, también en iPhone o iPad
- **THEN** no aparece «Instalar»

#### Scenario: iPhone
- **WHEN** se abre la portada en el navegador de un iPhone o iPad
- **THEN** aparece «Instalar» en el pie, y «Añadir a pantalla de inicio» la instala con el mismo nombre e icono

#### Scenario: Ejecutable
- **WHEN** se abre la portada del `.exe`
- **THEN** no aparece «Instalar»

### Requirement: Conservar los datos del dispositivo
Al crear el primer partido en un dispositivo, la web MUST pedir al navegador que conserve sus datos aunque le falte espacio, y MUST NOT avisar ni impedir nada si el navegador lo rechaza.

#### Scenario: Primer partido
- **WHEN** se crea un partido por primera vez en el dispositivo
- **THEN** la web pide conservar sus datos y el partido se crea igual, lo conceda o no el navegador

#### Scenario: Ejecutable
- **WHEN** se crea un partido en el `.exe`
- **THEN** no se pide nada

### Requirement: Aspecto de «Instalar»
Cuando aparece en el pie de la portada, «Instalar» MUST verse como un botón: borde del color de acento, texto de acento e icono de descarga delante del texto. MUST quedar en el pie, junto a la versión y sin rellenar de color, y MUST NOT llevar texto explicativo a su lado. Su nombre accesible MUST ser «Instalar» y su zona de toque, la mínima de la aplicación.

#### Scenario: Se ve como botón
- **WHEN** «Instalar» aparece en la portada
- **THEN** en el pie, junto a «Marcador v…», tiene borde de acento e icono de descarga, en claro y en oscuro

#### Scenario: Nombre accesible
- **WHEN** un lector de pantalla llega a «Instalar»
- **THEN** lo anuncia como botón «Instalar», sin leer el icono

#### Scenario: Sigue sin aparecer donde no se puede instalar
- **WHEN** se abre la portada desde la aplicación instalada o en el `.exe`
- **THEN** no aparece «Instalar»

### Requirement: Cómo instalar en iPhone y iPad
En iPhone y iPad, pulsar «Instalar» MUST abrir un diálogo titulado «Instalar» con los pasos «Compartir», junto al icono de compartir del sistema, y «Añadir a pantalla de inicio», y con la línea «Los partidos anotados aquí no pasan a la app.». MUST poder cerrarse con «Cerrar», y MUST NOT ocultar el botón al cerrarlo.

#### Scenario: Ver los pasos
- **WHEN** en un iPhone se pulsa «Instalar»
- **THEN** se abre el diálogo con los dos pasos y el aviso de los partidos

#### Scenario: Cerrar
- **WHEN** se pulsa «Cerrar»
- **THEN** el diálogo se cierra y «Instalar» sigue en el pie
