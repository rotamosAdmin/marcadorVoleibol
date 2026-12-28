# Problemas frecuentes

## Windows protegió su PC

El programa no está firmado (firmarlo cuesta dinero), así que SmartScreen avisa la primera vez. Si lo has descargado de la página de versiones de este repositorio, pulsa **Más información** y después **Ejecutar de todas formas**.

Para comprobar que el ZIP no se ha alterado, compara el resultado de esta orden de PowerShell con el contenido del archivo `.sha256` publicado junto a él:

```powershell
Get-FileHash .\VolleyScore-1.0.0-windows-x64.zip
```

Si un antivirus borra el programa o alguno de sus archivos, vuelve a extraer el ZIP completo y añade la carpeta a sus excepciones.

## El programa no arranca: «Failed to load Python DLL»

Falta la carpeta `_internal`, que tiene que estar junto a `VolleyScore.exe`. Pasa si se abre el programa desde dentro del ZIP o si se mueve solo el `.exe`. Extrae todo y, si quieres un icono en el escritorio, crea un acceso directo.

## No se encuentra FFmpeg

`ffmpeg.exe` y `ffprobe.exe` tienen que estar en la misma carpeta que `VolleyScore.exe`. Si faltan (por ejemplo, porque los ha borrado un antivirus), vuelve a extraer el ZIP completo.

## Cuánto ocupa

El vídeo generado depende del original y de la calidad; suele ocupar algo parecido. Antes de empezar se avisa si puede no caber en la carpeta de destino: elige entonces otra con **Cambiar carpeta…** (por ejemplo, en un disco externo).

Si necesitas que no pase de un peso, escribe el **Peso máximo** en **Vídeo**: el programa ajusta la compresión y avisa de cuánto se notará. En modo **Rápido** puede pasarse un poco (si ocurre, lo dice al terminar); en **Lento** se acerca mucho al peso sin pasarse, pero necesita espacio libre extra mientras analiza: unos 12 GB para un set de 30 minutos en 4K a 50 imágenes por segundo, que se borran al acabar. Si el peso es mayor del que necesita el vídeo, pesará menos: no se rellena.

Si dice que el peso máximo es demasiado pequeño, sube el número hasta el mínimo que indica, o bájale la resolución al vídeo antes de procesarlo.

Si el disco se llena a medias, el programa se detiene, lo explica y no deja archivos a medio hacer.

## Cuánto tarda

Depende del ordenador y del vídeo. Como referencia, para un partido de 90 minutos en un portátil con un i7 de 11.ª generación y vídeos de prueba a 1080p30:

| Calidad | Tiempo aproximado |
|---|---|
| **Rápida** | De 25 a 40 minutos |
| **Equilibrada** | A partir de 35 minutos |
| **Alta** | De 50 minutos a más de hora y media |

Con la grabación de una cámara real, y sobre todo en 4K, puede tardar bastante más: el programa estima lo que queda.

Con ajustes en **Imagen** (brillo, contraste, sombras, saturación o temperatura), generar tarda más: en una prueba corta en Full HD, alrededor de un tercio. Con todos a 0 tarda lo de siempre.

**Previsualizar 30 segundos** puede tardar unos minutos con vídeos 4K, y más si a la vez se está generando otro vídeo. Se puede cancelar; para probar ajustes, la imagen fija cambia al momento.

Con **Peso máximo**, el modo **Rápido** tarda lo mismo que sin máximo. El **Lento** tarda unas 1,6 veces más (en las pruebas, 3 min 35 s frente a 2 min 14 s para tres minutos de móvil en Full HD), porque primero analiza el vídeo entero («Analizando el vídeo») y luego lo genera («Generando el vídeo»). En 4K de cámara casi todo el tiempo se va en descomprimir el vídeo original: un set de 25 minutos puede tardar de 3 a 4 horas, sea cual sea el modo.

Conviene dejar el ordenador enchufado. Mientras genera, no se suspende por inactividad (ver [El portátil se suspende al cerrar la tapa](#el-portátil-se-suspende-al-cerrar-la-tapa)). Se puede seguir usando, aunque irá más lento.

## El vídeo no se ve en **Marcador**

La aplicación muestra los vídeos que entiende el navegador de Windows: los MP4 con H.264 y audio AAC, los habituales en móviles y cámaras, funcionan. Otros (AVI, MTS o algunos HEVC) pueden no verse, o verse sin sonido. El vídeo se puede generar igualmente: anota igualmente y escribe después los tiempos en **Cronología**.

Si dice que el vídeo ya no está donde estaba, se ha movido, borrado o cambiado de nombre, o está en un disco sin conectar. Elígelo de nuevo.

## **Espacio** o las flechas no mueven el vídeo

Mientras escribes en un campo (salvo **Tiempo del vídeo**) o has llegado a un botón con el tabulador, las teclas son suyas. Pulsa sobre el vídeo y vuelve a intentarlo.

## El marcador cambia antes o después de tiempo

**Cronología** → **Desplazar (segundos)** mueve todos los eventos, o desde uno concreto: `2` los retrasa dos segundos y `-2` los adelanta. Después genera de nuevo el vídeo.

En un partido importado por código, si solo se desajusta a partir de un momento (un corte en la grabación), usa **◎** en el primer evento afectado y elige **Este y los siguientes** (ver [Situar en el vídeo un partido importado](guia-de-uso.md#situar-en-el-vídeo-un-partido-importado)).

Comprueba también que el vídeo es el mismo sobre el que anotaste: si se ha recortado después, los tiempos cambian.

## No me deja corregir los sets anteriores

El motivo sale debajo de **Corregir los sets anteriores**, sin perder lo escrito. Los más habituales: falta algún número; un resultado no es el de un set terminado (a 25 puntos, 25-23 sí, 24-23 no); o con esos sets el partido habría terminado antes de un set que ya has anotado. En ese caso, o los sets de antes son otros, o el partido se jugó con **Jugar todos los sets** (en **Partido**), que lo permite. Si no aparece el apartado, comprueba que ya has empezado el primer set y que el vídeo no empieza en el set 1.

## Corregí los sets anteriores y el vídeo sigue igual

La corrección cambia el marcador de todo el vídeo, pero no los vídeos que ya estaban generados o en la cola: genéralos de nuevo. **Deshacer** no revierte la corrección; para volver atrás, escribe de nuevo los valores.

## Salen cuadraditos bajo los equipos

Son las marcas de tiempos muertos. Para quitarlas, apaga **Marcas de tiempos muertos** en **Diseño**. Los proyectos creados antes de que existieran las muestran apagadas aunque no se anotara ninguno.

## No sale el letrero de tiempo muerto

- En **Diseño**, comprueba que **Letrero de tiempo muerto** está activado.
- En **Cronología**, un tiempo muerto con ⚠ no cuenta: suele ser que supera el máximo del set.
- El letrero desaparece con el siguiente punto o con el inicio o el final de un set: si están muy seguidos, apenas se ve.

## Un equipo sale con un nombre más largo que el otro

No tiene el nombre elegido en **Nombre que se muestra**, así que sale el completo. Rellénalo en **Equipos** o elige **Abreviatura**.

## La alineación no sale en el vídeo

La alineación solo se incluye si algún equipo la ha rellenado. Hazlo en **Equipos**, en **Alineación**; la **Vista previa** de la alineación, en **Diseño**, te dice si falta. Comprueba también que **Alineación en el vídeo** está activada.

## No me deja guardar la alineación

Mientras la lista no sea válida, el programa explica el motivo bajo ella y conserva la última lista válida, así que no sigas editando sin leerlo. Los motivos son un dorsal repetido en el mismo equipo, un dorsal fuera del 0 al 99 o vacío, o más de 14 personas en un equipo.

## No se ve la grabación detrás de la portada

La vista previa de la portada solo la muestra si el proyecto tiene vídeo abierto en el programa y el fondo es **Primer fotograma** o la portada va **Encima del vídeo**. Sin vídeo, o en un navegador, se usa el color de fondo del diseño y un aviso lo dice; en el vídeo generado, en cambio, sí se ve la grabación. Elige el vídeo en **Marcador** si falta.

## No me deja añadir una imagen a la portada

Se admiten PNG, JPEG, WebP y SVG de hasta 10 MB. Si el archivo es de otro tipo, está dañado o pesa más, el motivo sale bajo **Añadir imagen…** (o bajo **Elegir imagen…** en **Fondo**) y no se cambia nada.

## Las pantallas de la presentación no duran lo que he puesto

Cada una dura de 3 a 30 segundos. Si escribes otro valor, se avisa y se conserva el anterior; al salir del campo vuelve a verse el que está guardado.

## No se puede generar el vídeo

- **Eventos sin tiempo o desordenados**: complétalos en **Cronología** (con el vídeo abierto, **Ponerle este momento**). La sección **Vídeo** dice qué falta.
- **El vídeo ya no está ahí**: se ha movido, borrado o cambiado de nombre, o está en un disco que no está conectado. Elígelo de nuevo; el proyecto no pierde nada.
- **Todos los cambios son posteriores al final del vídeo**: seguramente no es el vídeo de ese partido. Si solo lo son algunos, se puede continuar, pero no se verán: suele pasar cuando el vídeo es solo una parte del partido. Cada archivo necesita su proyecto (ver la [guía](guia-de-uso.md#2-crear-el-proyecto)).
- **«La imagen … del proyecto tiene demasiados niveles»**: el paquete no lo ha preparado **Marcador** o se ha modificado a mano. Vuelve a abrir el proyecto en el programa y genera el vídeo desde ahí.

## Se cerró con vídeos en cola

No se pierden: al volver a abrir el programa, la portada dice «N vídeos en pausa». Ábrelo, revisa el orden en **Trabajos pendientes** y pulsa **Reanudar**. El vídeo que se estaba generando al cerrar vuelve el primero y empieza de cero.

Si el ordenador se apagó de golpe, o el programa se cerró desde el Administrador de tareas o se cayó, al abrirlo se borran el archivo a medias (`… .partial.mp4`) de la carpeta de destino y los temporales que quedaron en el disco del sistema (carpetas `volleyscore-…` de `%TEMP%`); no hace falta borrarlos a mano. Si el programa se cierra a la fuerza, el vídeo que generaba se para con él: no sigue gastando el ordenador por su cuenta.

## Falta espacio para la cola

Al poner un vídeo en cola, el aviso de espacio suma lo que pueden ocupar los que ya esperan en el mismo disco. Es una estimación: puedes seguir y liberar espacio mientras tanto. Si al llegar su turno no cabe, ese vídeo no empieza, aparece en **Terminados** con lo que necesita y lo que queda, y la cola sigue con el siguiente. Libera espacio o elige otra carpeta y vuelve a pedirlo.

## El portátil se suspende al cerrar la tapa

Mientras genera, el programa impide que Windows suspenda el equipo por inactividad, pero no puede impedir que lo haga al cerrar la tapa o pulsar el botón de encendido. Para dejar la cola trabajando con la tapa cerrada, cambia en Windows qué hace al cerrar la tapa con el portátil enchufado (**Panel de control › Opciones de energía › Elegir el comportamiento del cierre de la tapa › No hacer nada**), o déjala abierta: la pantalla se puede apagar sin problema.

## Advertencias sobre el vídeo

Se puede continuar; avisan de lo que puede notarse en el resultado.

| Advertencia | Qué significa |
|---|---|
| Frecuencia de fotogramas variable | Típico de móviles. El resultado la conserva, pero algunos editores de vídeo no la admiten bien |
| HDR o más de 8 bits | El resultado es de 8 bits y los colores pueden cambiar |
| Entrelazado | Pueden verse líneas en los movimientos rápidos |
| Píxeles no cuadrados | El marcador puede verse estirado |

## Algo ha fallado

El programa guarda los detalles técnicos en `%LOCALAPPDATA%\VolleyScore\registro.txt`: pega esa ruta en la barra del Explorador para abrirlo. Incluye las rutas de tus archivos: revísalo antes de compartirlo. Al informar del problema, indica también la versión y la fecha que aparecen al pie de la pantalla de inicio (la primera línea del registro las repite).

## «No se ha podido comprobar el vídeo generado»

Antes de entregarlo, el programa comprueba que el vídeo nuevo está completo y se reproduce hasta el final. Si esa comprobación tarda demasiado (un disco muy lento o el equipo muy ocupado), el vídeo se descarta y no queda ningún archivo a medias. El original no tiene la culpa: cierra otros programas pesados y vuelve a pedirlo.

## «No se ha podido abrir el programa»

Si el aviso cita `registro.txt`, ahí están los detalles ([Algo ha fallado](#algo-ha-fallado)). Si no cita ningún archivo, el programa tampoco ha podido crear su registro: suele ser que `%LOCALAPPDATA%\VolleyScore` no se puede escribir (disco lleno o carpeta bloqueada por un antivirus). Libera espacio o revisa los permisos de esa carpeta y vuelve a abrirlo.

## El programa dice que falta WebView2

Es un componente de Microsoft que Windows 11 y casi todos los Windows 10 ya incluyen. El aviso indica de dónde descargarlo; instálalo y vuelve a abrir Marcador.

## Un proyecto está dañado

Al pulsar **Abrir proyecto existente** se indica qué archivo no se puede leer. No se borra y los demás proyectos funcionan. Si tienes una copia en ZIP, impórtala.

## No se puede importar por código

- **«Escribe el código del partido… o pega el enlace»**: el texto no es un código ni contiene un enlace para seguir un partido.
- **«Ese enlace es para anotar el partido»**: el de anotar no sirve para importar. Pide el código o el enlace para seguirlo (están en **Compartir**).

- **«Hace falta conexión a internet»**: el programa no llega a la web. Comprueba la conexión (y, en una red con proxy o cortafuegos, que deja abrir `marcador.rotamos.es`) y vuelve a intentarlo. Importar un ZIP no necesita conexión.
- **«No hay ningún partido con el código…»**: revisa el código; no distingue mayúsculas y no usa 0, O, 1, I ni L. Si es correcto, el partido se borró de la nube: pasa 30 días después de su último cambio.
- **«El servidor no responde ahora. Inténtalo más tarde.»**: puede ser un fallo pasajero o demasiadas consultas seguidas desde tu conexión (por ejemplo, al probar muchos códigos). Espera un minuto.

## El programa no importa un partido anotado con rotación o fallos de saque

Los partidos con dorsales, cambios o fallos de saque necesitan el programa **1.6.0** o posterior. Uno anterior rechaza los que llevan dorsales, tanto por código como desde un ZIP, y puede perder los fallos de saque sin avisar. Descarga la última versión e importa el partido otra vez: lo anotado no se ha perdido.

## El programa importa mal un partido que se empezó a anotar ya comenzado

Si al importarlo por código faltan los sets anteriores o el resultado no cuadra, el programa es anterior al **1.7.0**. Descarga la última versión e impórtalo otra vez. Si no puedes actualizar, descarga el partido en el móvil donde se anotó (**Partidos anteriores**) e importa ese ZIP.

## No se abre el partido que ha preparado mi club

- **«Hace falta conexión a internet…»**: la primera vez, el partido se pide a la nube. Conéctate y pulsa **Reintentar**. Una vez empezado, se puede anotar sin conexión.
- **«Este enlace no sirve…»**: el enlace está cortado o el partido se ha borrado. Vuelve a abrirlo desde la aplicación del club.
- **Sale «Tomar el control» en lugar del formulario**: otra persona ya ha empezado a anotarlo. Toma el control solo si vas a seguir tú.

## No me deja empezar un partido ya comenzado

El aviso dice qué no cuadra y marca los campos.

- **«… el set ya estaría terminado»**: si el set acabó, elige el siguiente, a 0-0, y pon su resultado en **Sets anteriores**.
- **«… un partido al mejor de 3 ya estaría terminado»**: revisa quién ganó cada set. Si se juegan todos aunque haya ganador, enciende **Jugar todos los sets**.
- **«Indica los puntos de los sets anteriores…»**: si no los sabes, elige **Solo cuántos ganó cada equipo**.

## No puedo corregir los puntos con los que empecé a anotar

Solo se cambian en **Punto de partida**, en los ajustes, mientras no haya nada anotado. Con **Deshacer** hasta el principio vuelve a dejarte. Después solo se corrigen los sets anteriores.

## La rotación no coincide con el campo

Suele ser por un punto dado al equipo equivocado, un cambio sin registrar o unos dorsales puestos en otra posición.

- Si el error es de lo último anotado, **Deshacer**.
- Si todo el equipo está movido, pulsa **Rotación** y después **Rotar** o **Atrás** hasta que en la posición 1 (abajo a la derecha) esté quien toca. El marcador y el saque no cambian.
- Si falta un cambio, toca a quien ha salido y elige quién ha entrado. Si hay dorsales mal puestos, **Editar dorsales**.
- Si quien saca no es el equipo correcto, corrígelo con **Saque**: eso no hace rotar.

Lo corregido vale desde ese momento: las estadísticas de los puntos anteriores se quedan como estaban.

## Página no encontrada

Sale al abrir una dirección de `marcador.rotamos.es` que no existe, casi siempre un enlace mal copiado o cortado. A los 5 segundos se abre la portada; si no, pulsa **Ir a la portada**. Para seguir un partido, usa el código de seis caracteres o el enlace completo que da **Compartir**.

## Al anotar sale «Sin conexión» aunque hay red

Puede ser una red que no responde: la wifi está conectada pero no deja pasar nada (un portal de acceso sin abrir, una señal muy débil). Si la nube no contesta en 10 segundos, se da por perdida la petición y sale «Sin conexión»; se vuelve a intentar sola, y en cuanto la red responde se envía todo lo anotado. Cambiar de wifi a datos móviles, o al revés, suele bastar.

Si no es eso, la nube no acepta el partido por ahora, normalmente por un límite de uso: muchos envíos seguidos desde la misma conexión, o se han creado hoy demasiados partidos nuevos en toda la web. Sigue anotando: se guarda en el dispositivo y se envía solo en cuanto la nube lo acepta (a más tardar, en una hora; si es el tope de partidos nuevos, en un día).

## La web no se abre sin cobertura

Se abre sin conexión solo si antes se abrió con red en ese mismo navegador (y en el mismo móvil): ábrela con conexión antes del partido. Una ventana privada o de incógnito lo olvida al cerrarse, y también se olvida al borrar los datos del navegador para la web; esto último borra además los partidos guardados en el dispositivo. Seguir un partido siempre necesita conexión.

## En el iPhone no veo los partidos al abrir la aplicación instalada

En el iPhone, «Marcador» instalada en la pantalla de inicio guarda sus datos aparte de Safari: los partidos anotados en Safari no aparecen en ella, ni al revés. Anota siempre en el mismo sitio: instálala antes de empezar el partido. Un partido ya anotado en Safari sigue en Safari, en **Partidos anteriores**; se puede guardar con **Descargar** y no depender de él. En Android y en el ordenador no pasa: comparten los datos con el navegador.

## No me sale «Instalar»

Sale en el iPhone y el iPad, y donde el navegador ofrece instalar la web (Chrome o Edge, en Android y en el ordenador), mientras no se abra desde la aplicación instalada. En una ventana privada o de incógnito de Chrome o Edge no se ofrece.

## En el iPhone no encuentro «Añadir a pantalla de inicio»

Si has abierto la web desde dentro de otra aplicación (por ejemplo, tocando un enlace en un chat), puede que no salga esa opción: abre [marcador.rotamos.es](https://marcador.rotamos.es) en Safari.

## Sale «Hay una versión nueva»

Se ha publicado una versión nueva de la web. Pulsa **Actualizar** para cargarla; si no, sigues con la anterior hasta que lo hagas. No sale en la pantalla de anotar: si estás anotando, aparece al salir de ella. Los partidos guardados no cambian.

## Al anotar sale «El partido es demasiado grande para enviarlo»

El partido ocupa más de lo que admite la nube. Es muy raro: un partido de cinco sets largos ocupa menos de la mitad. Sigue anotando: todo se guarda en el dispositivo, pero quien lo sigue ya no ve los cambios. Al terminar, usa **Descargar** en **Partidos anteriores** para tener el archivo.

## Ha desaparecido el histórico

El **Histórico** de **Anotar un partido en directo** se guarda solo en el navegador del móvil donde se anotó. Se pierde si se borran los datos del navegador (o los de la web), y en una ventana privada (incógnito) dura lo que la ventana: al cerrarla desaparecen los partidos y el histórico. No se puede recuperar ni ver desde otro dispositivo. Anota en una ventana normal y, mejor, con la web [instalada como aplicación](guia-de-uso.md#instalar-la-web-como-aplicación), que el navegador conserva mejor. Para guardar un partido para siempre, usa **Descargar**.

## Un enlace para seguir un partido ha dejado de funcionar

Sale «Este partido ya no está disponible»: el partido ya no está en la nube. Pasa 30 días después de su último cambio, o en cuanto quien lo anotó lo elimina de **Partidos anteriores**. Si lo necesitas, pide a quien lo anotó el archivo: si aún lo tiene en su móvil, está en su **Histórico**, con **Descargar** y, en su final, la imagen y el PDF.

## Seguir no muestra bien un partido con todos los sets

Si el navegador de quien sigue guardó una versión antigua de la web, un partido con **Jugar todos los sets** puede verse sin la línea «Ganador: … · queda 1 set» y darse por terminado al ganar un equipo los sets necesarios, aunque queden sets por jugar. Basta con recargar la página, o cerrarla y volver a abrirla: la web se actualiza sola. En el móvil que anota, una versión antigua puede quitar la opción al seguir anotando: recarga antes de anotar.

## Un amistoso no se ve al seguirlo

Si el navegador de quien sigue guardó una versión antigua de la web, un amistoso puede no cargarse («No se puede cargar el partido ahora»). Basta con recargar la página, o cerrarla y volver a abrirla: la web se actualiza sola. Lo mismo vale en el móvil que anota si un partido amistoso no se deja crear.

Un amistoso exportado desde la web se abre en el programa de Windows solo si es una versión reciente; si no, el programa avisa de que hace falta actualizarlo (ver [Descargar el programa](guia-de-uso.md#1-descargar-el-programa)). Los partidos al mejor de 3 o de 5 se abren con cualquier versión.

## Han desaparecido los patrocinadores

La biblioteca de patrocinadores se guarda en el navegador de ese dispositivo (en Windows, en el de la ventana del programa), aparte de los proyectos. Si se borran los datos del navegador o del sitio, o se usa otro navegador u otro ordenador, la biblioteca aparece vacía. Los proyectos no se ven afectados: guardan su propia copia de los patrocinadores que usan.

Para recuperarla, **Importar patrocinadores** en **Patrocinadores** con un archivo `.patrocinadores.zip` que hayas exportado antes, o importa un proyecto que los use y elige **Añadir a la biblioteca**. Conviene exportarla de vez en cuando.

## No veo los patrocinadores en el vídeo

Un patrocinador solo sale si hay una pieza que lo muestre. En **Patrocinadores**, comprueba que el proyecto los tiene en **Del proyecto**, que hay alguna pieza en **Piezas** y que el interruptor de cada patrocinador está activado dentro de la pieza. Mientras la portada va encima del vídeo no se ve ninguna pieza, y las piezas que dependen de los tiempos muertos solo salen en los que ya tienen su tiempo.

## Una pieza tapa el marcador

Bajo la vista previa aparece «Se solapa con el marcador». Arrastra la pieza en la vista previa a otro sitio, o cambia su **Posición**. Si no lo cambias, el vídeo se genera igual y la pieza se ve encima.

## «Demasiados patrocinadores en la barra» (o «en el logo fijo»)

La barra de desplazamiento, con todos sus patrocinadores y sus lemas, o el logo fijo, con todos sus logos, es más ancha de lo que el programa de Windows puede dibujar (100 000 unidades de lado). El aviso sale bajo la vista previa de **Patrocinadores** y, mientras siga, **Generar vídeo** no se activa: en **Vídeo** aparece entre lo que falta. Quita patrocinadores de esa pieza o, en la barra, desactiva **Mostrar los lemas**.

## No me deja añadir una pieza

Como mucho hay 8 piezas y solo una **Pantalla final**. Quita alguna para poder añadir otra.

## No me deja añadir un patrocinador

Hace falta un nombre y un logo en PNG, JPEG, WebP o SVG de hasta 10 MB; el lema, de hasta 80 caracteres, es opcional. Si falta algo, el archivo no es una imagen (aunque se llame `.png`) o está dañado, el motivo sale bajo el formulario y no se guarda nada.

## No me deja importar patrocinadores

Solo se importan los archivos `.patrocinadores.zip` que exporta **Patrocinadores**. Un ZIP de un proyecto, un archivo dañado, uno creado con una versión posterior o uno con un logo no válido se rechaza con su motivo y la biblioteca no cambia.

## No me deja eliminar un partido anterior

- **«Hace falta conexión para eliminar…»**: eliminar borra también de la nube, y sin conexión no se borra nada. Vuelve a intentarlo con conexión.
- **«Lo anota otro dispositivo…»**: otro móvil tomó el control. Desde este solo se puede borrar de aquí; seguirá en la nube y su enlace funcionará. Para borrarlo de la nube, elimínalo desde el dispositivo que lo anota.

## Un nombre sale con «?» en el PDF del partido

El PDF usa la fuente Helvetica, que no tiene algunas letras de otros alfabetos (por ejemplo, *Ł* o *ś*): salen como «?». La imagen del partido sí las muestra; compártela en su lugar.

## Las estadísticas no proponen el proyecto de un set

Se propone solo el proyecto que tiene los mismos nombres de equipo en el mismo lado (local y visitante) y el mismo resultado que indicaste en los sets anteriores. Si en un proyecto los equipos están cambiados de lado, si el resultado no coincide o si hay dos que encajan, no se propone ninguno: elígelo en el desplegable. Si los equipos están cambiados, la cronología de ese set sale con los colores de su proyecto. Si el resultado no coincide, debajo se indica cómo acabó y las estadísticas usan el del proyecto elegido; para cambiar el del estado inicial, usa **Corregir los sets anteriores**.

Solo aparecen los proyectos con ese set terminado: un set sin cerrar no se ofrece.

## Un set sale sin duración en las estadísticas

La duración se mide en el vídeo, del primer punto al cierre del set. Si a alguno de los dos le falta el tiempo, pónselo (con el vídeo abierto, **Ponerle este momento**, o en **Cronología**). En un partido importado por código se usa la hora real a la que se anotó. Si falta la duración de algún set, tampoco sale la del partido.
