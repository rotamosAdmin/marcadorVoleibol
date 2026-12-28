# Guía de uso

Marcador es un programa de Windows que pone el marcador en el vídeo de un partido: anotas lo que pasa, con el momento del vídeo en que pasa, diseñas el marcador y generas el vídeo.

Todo se queda en tu ordenador y el vídeo original no se modifica.

Si algo no va como esperas, mira [problemas frecuentes](problemas-frecuentes.md).

## 1. Descargar el programa

Necesitas Windows 10 u 11 de 64 bits. No hay que instalar Python ni FFmpeg.

1. En la [página de versiones](https://github.com/rotamosAdmin/marcadorVoleibol/releases), descarga `VolleyScore-…-windows-x64.zip`.
2. Haz clic derecho sobre él y elige **Extraer todo**. No abras el programa desde dentro del ZIP.
3. Abre `VolleyScore.exe`. La primera vez Windows puede [avisar de que no lo conoce](problemas-frecuentes.md#windows-protegió-su-pc).

Para pasar a una versión nueva, sustituye la carpeta del programa. Los proyectos se conservan. La versión que tienes y su fecha se ven al pie de la pantalla de inicio («Marcador v1.0.0 · 9 dic 2026»): compárala con la de la página de versiones.

## 2. Crear el proyecto

Pulsa **Nuevo proyecto** y escribe el **Nombre del partido** (da nombre al vídeo) sobre «Partido sin nombre». El proyecto se guarda en cuanto cambias algo. Arriba, el **lápiz** junto al nombre permite cambiarlo desde cualquier sección y **‹ Volver**, a la derecha, te devuelve al inicio.

Cada archivo de vídeo necesita su proyecto. Si el partido está grabado en varios, crea uno, usa **Duplicar** en **Abrir proyecto existente** para los demás y, en **Marcador**, indica desde qué marcador empieza cada uno con **El vídeo no comienza con el principio del partido** (ver [Anotar el partido](#3-anotar-el-partido-en-marcador)). Si la copia ya trae sets anotados, vacíala antes con **Empezar de nuevo**.

- **Partido**: elige el **Formato**: al mejor de 3 sets, al mejor de 5 o **Amistoso**, sin número de sets fijo (ver [Amistoso](#amistoso)). Normalmente no hay que tocar las reglas: **Según reglas oficiales** está marcado (sets a 25 puntos, salvo el último, a 15, con diferencia de 2, y dos tiempos muertos por set y equipo). Si tu competición usa otras, desmárcalo y ajusta **Puntos set normal**, **Puntos último set**, **Diferencia puntos para ganar set** y **Número tiempos muertos**; en un **Amistoso** todos los sets usan los mismos puntos. En un torneo en el que se juegan los tres sets aunque alguien gane los dos primeros, desmárcalo y marca **Jugar todos los sets** (solo al mejor de 3 o de 5): el partido terminará al cerrar el último set. Una vez que un equipo tiene los sets necesarios, esa opción ya no se puede quitar. Volver a marcar **Según reglas oficiales** deshace todo esto. **Fecha**, **Hora**, **Lugar**, **Competición**, **Categoría** y el **Texto libre** son opcionales y salen en la portada (ver [Portada y alineación](#portada-y-alineación-opcionales)).
- **Equipos**: **Nombre**, **Abreviatura**, colores y escudo (PNG, JPEG, WebP o SVG, hasta 10 MB) de cada uno. El escudo se carga justo bajo los nombres y, al cargarlo, sus colores pasan a los del equipo (si no te convencen, cámbialos a mano); con escudo puesto, **Cambiar escudo** lo sustituye y **Quitar escudo** lo elimina. En **Sugerencias** tocas otro color del escudo para aplicarlo al principal, al secundario o al texto, y **Tomar colores del escudo**, que solo aparece si has cambiado los colores, los vuelve a sugerir. Si los dos equipos tienen colores parecidos, **Diferenciar** cambia los del equipo B. El **Nombre corto para marcador (opc.)** es opcional y de 3 caracteres como máximo; en **Diseño** eliges cuál de los tres se ve. En **Alineación** se añaden hasta 14 por equipo, cada deportista con **dorsal** (de 0 a 99, sin repetir en el equipo), nombre (puede quedar vacío) y las marcas **Capitán/a** (una por equipo, se ve como «C») y **Líbero** («L»). Se muestran en el orden de la lista: cámbialo con las flechas ↑ y ↓.

Todo se guarda solo, según lo escribes.

### Importar un partido anotado en directo

Si el partido se anotó desde un móvil con **Anotar un partido en directo** en la [web](https://marcador.rotamos.es), no hace falta volver a anotarlo: el proyecto se crea con su código de 6 letras y números, el mismo con el que se sigue el partido, o con el enlace para seguirlo. Hace falta conexión a internet.

1. En la pantalla de inicio, pulsa **Importar proyecto**, escribe el código o pega el enlace en **Código o enlace del partido** y pulsa **Buscar**. Se ven los equipos, los sets ganados y el resultado de cada set.
2. Elige **El partido entero, en un proyecto** o **Sets por separado, un proyecto por set** y marca los sets. Si cada set está grabado en un vídeo distinto, elige sets: cada proyecto empieza en su set, con el resultado de los anteriores.
3. Pulsa **Importar**. Con un proyecto se abre; con varios, aparecen en **Abrir proyecto existente** con el nombre de los equipos y el número del set («Peñón - Ugao · Set 2»).

- Las reglas de cada set llegan como se hayan puesto en los **ajustes** (la ruedecita) al anotar.
- Los equipos llegan con su nombre y su color, sin escudos ni alineación, y el marcador con el diseño de partida; complétalos en **Equipos** y **Diseño**. La abreviatura son las tres primeras letras del nombre.
- Los eventos llegan **sin tiempo** de vídeo, pero con la hora a la que se anotaron: ponlos todos de una vez (ver [Situar en el vídeo un partido importado](#situar-en-el-vídeo-un-partido-importado)).
- Si el partido aún se está anotando, se avisa y se importa lo anotado hasta ese momento.
- El proyecto ya no depende de la nube: lo que corrijas en el programa no lo ve quien sigue el partido, y lo que se anote después en el móvil no llega al proyecto. Para traerlo, importa de nuevo: si ya habías importado lo mismo, se pregunta si **Reemplazar** (se pierde lo cambiado en el programa) o **Guardar como copia**.
- Los partidos se borran de la nube 30 días después de su último cambio, o al pulsar **Eliminar** en **Partidos anteriores**. Para conservar uno, [guárdalo en un archivo](#guardar-un-partido-anotado-en-un-archivo).
- En el móvil donde se anotaron, los que se borran de la nube pasan al **Histórico**, debajo de **Partidos anteriores**: con su fecha y su resultado, que abre el final del partido y sus **Estadísticas**, aunque no haya conexión. Se pueden **Descargar** y **Eliminar** (solo del móvil), pero no seguir anotando ni compartir su enlace. Anota en una ventana normal, no privada (incógnito): el histórico vive en el navegador y se pierde al cerrar la ventana privada o al borrar los datos del navegador. Si quieres conservar un partido para siempre, descárgalo.

### Anotar sin cobertura

En el pabellón puede no haber red. Abre la web con conexión antes del partido (por ejemplo, al crear el partido en casa o en la entrada): desde entonces ese navegador la abre aunque no haya cobertura. Si el móvil cierra la pestaña, vuelve a abrir `marcador.rotamos.es` y, en **Anotar un partido en directo**, pulsa **Continuar** en **Partidos anteriores**. Lo anotado se envía solo al volver la red.

Si al abrir la web sale «Hay una versión nueva», pulsa **Actualizar** cuando te venga bien; mientras anotas no aparece.

### Instalar la web como aplicación

Instalada, la web se abre desde la pantalla de inicio sin la barra del navegador, y el navegador conserva mejor sus datos (los partidos anotados y el histórico).

- **Android (Chrome) y ordenador (Chrome o Edge)**: abre [marcador.rotamos.es](https://marcador.rotamos.es) y pulsa **Instalar**, en el pie de la portada, junto a la versión. Confirma y aparece «Marcador» con el icono de Rotamos. Si no ves **Instalar**, es que el navegador no lo ofrece o ya está instalada.
- **iPhone y iPad (Safari)**: pulsa **Instalar** para ver los pasos: **Compartir** y **Añadir a pantalla de inicio**. Hazlo antes de anotar: la aplicación instalada tiene su propio almacenamiento y no ve los partidos anotados en Safari.

### Anotar un partido preparado por tu club

Si la aplicación de tu club te da el enlace para anotar, ábrelo con conexión. Los equipos, los colores y los sets ya están puestos: revísalos, elige quién saca y pulsa **Empezar a anotar**. Si el partido ya va empezado, enciende **El partido ya ha empezado**.

Mientras no pulses **Empezar a anotar** puedes volver atrás y dejar que lo anote otra persona. Si alguien se ha adelantado, verás **Tomar el control**: púlsalo solo si vas a seguir tú, porque esa persona dejará de poder anotar.

### Empezar con el partido ya comenzado

Si llegas tarde, enciende **El partido ya ha empezado** en **Anotar un partido en directo**. Indica el set, los puntos, los tiempos muertos ya pedidos, los sets anteriores y quién saca ahora, y pulsa **Empezar a anotar**. Si no sabes cómo acabaron los sets anteriores, elige **Solo cuántos ganó cada equipo**: podrás poner los puntos después.

- **¿Ya lo está anotando otra persona?** No empieces otro: serían dos partidos con dos códigos. Pídele el enlace para anotar, que está en **Compartir**, y toma el relevo: así no se pierde nada.
- **Te has equivocado**: en los ajustes (la ruedecita), abre **Punto de partida**. Antes del primer punto se puede cambiar todo; después, solo los sets anteriores.
- Si llevas la rotación, pon los dorsales como estén en el campo en ese momento.
- Lo que no se anotó sale como **Sin datos** en las estadísticas.
- Para importarlo por código hace falta el programa 1.7.0 o posterior.

### Anotar los fallos de saque

Cuando quien saca falle, pulsa **Fallo de saque** bajo su marcador, en lugar de sumar el punto al rival: el punto se suma igual y el fallo queda registrado para las estadísticas. Si te equivocas, **Deshacer**. Si no quieres llevarlos, quita los botones en los ajustes (la ruedecita).

### Llevar la rotación de un equipo

Puedes llevar la rotación de uno de los dos equipos, con los dorsales, para saber quién está en el campo y ver después en las estadísticas cómo le va con cada rotación.

1. Al crear el partido, elige **Local** o **Visitante** en **Rotación** (o **No**, si no la quieres).
2. Antes de cada set, escribe los seis dorsales tal como están en el campo: la red arriba y, abajo a la derecha, quien está en la posición 1. Si hay líbero, pon su dorsal y marca por quiénes entra. Pulsa **Empezar set**. Desde el segundo set salen escritos los del anterior.
3. Anota los puntos como siempre: el equipo rota solo y el líbero entra y sale solo.
4. Para ver el campo, pulsa **Rotación** en la zona del equipo. Toca fuera para cerrarla: no suma ningún punto.

- **Un cambio**: pulsa **Rotación**, toca a quien sale y elige quién entra, o escribe su dorsal en **Otro**. Si se te olvida, las estadísticas darán sus puntos a quien ya no estaba.
- **No coincide con el campo**: pulsa **Rotar** o **Atrás** hasta que cuadre, o **Editar dorsales**. El marcador no cambia.
- **No tienes los dorsales a tiempo**: cierra la ventana con **×** y anota. Cuando los tengas, pulsa **Rotación** y ponlos como estén en ese momento.
- En los ajustes (la ruedecita) puedes quitarla, cambiar de equipo o elegir **Siempre visible**, que deja el campo junto a los puntos.

### Anotar con todos los sets

En un torneo en el que se juegan los tres sets (o los cinco) aunque un equipo ya haya ganado los necesarios, activa **Jugar todos los sets** al crear el partido en **Anotar un partido en directo** (bajo «Se juega», solo al mejor de 3 o de 5) o después, en los ajustes (la ruedecita). Al ganar el set que le da el partido a un equipo, la pregunta dice «… gana el set 25-20 y el partido.»; tras cerrarlo hay descanso, sigue el set siguiente y bajo el título ves «Ganador: … · queda 1 set». El partido termina al cerrar el último set. Quien lo sigue ve lo mismo. Una vez que un equipo tiene los sets necesarios, la opción ya no se puede quitar.

### Guardar un partido anotado en un archivo

En el móvil o navegador donde se anotó, en **Anotar un partido en directo** despliega **Partidos anteriores**. Cada partido tiene dos iconos:

- **Descargar** (flecha hacia abajo) guarda un ZIP con la fecha y los equipos en el dispositivo.
- **Compartir** (tres puntos unidos) lo manda por la aplicación que elijas. Solo aparece en móviles y tabletas que permiten compartir archivos; si el navegador no admite el ZIP, se descarga.

En un partido terminado, en lugar de **Continuar** sale el resultado en sets: pulsándolo ves el final del partido y sus **Estadísticas**. Su **Compartir** pasa el enlace para ver el resultado, no el archivo; en el ordenador, lo copia.

Para hacer el vídeo, pasa el archivo al ordenador y, en el programa, pulsa **Importar proyecto** y elígelo. Llega como un partido importado por código: **sin tiempos** de vídeo, que se ponen de una vez ([Situar en el vídeo un partido importado](#situar-en-el-vídeo-un-partido-importado)). También sirve en **Importar marcador** de un proyecto ya empezado. No se puede volver a la web para seguir anotándolo.

### Importar el marcador en un proyecto ya empezado

Si ya tienes el proyecto con sus equipos, alineaciones, diseño o vídeo, no crees otro: trae lo anotado a ese.

1. En **Marcador** o en **Cronología**, pulsa **Importar marcador**, junto a **Modificar diseño**.
2. Elige un **ZIP** de otro proyecto, o escribe el código o pega el enlace de un partido en directo, pulsa **Buscar**, elige el partido entero o un solo set y pulsa **Importar**.
3. Comprueba qué equipo importado va a cada equipo del proyecto. Si están al revés, activa **Intercambiar los equipos**. Activa **Usar los nombres y colores del partido importado** si quieres los de la anotación.
4. Pulsa **Importar**.

Se sustituyen los eventos, el estado de partida y las reglas; los datos del partido, el diseño, los escudos, las alineaciones y el vídeo se quedan como estaban. **Esta importación no se puede deshacer**: si quieres conservar lo que había anotado, antes duplica el proyecto o expórtalo a ZIP. Después, sitúa en el vídeo los eventos que no tengan tiempo (ver [Situar en el vídeo un partido importado](#situar-en-el-vídeo-un-partido-importado)).

### Portada y alineación (opcionales)

En **Diseño**, debajo de la **Vista previa**, puedes poner delante de la grabación una **portada** (escudos, nombres de los equipos y los datos que hayas rellenado) y una **alineación** (una columna por equipo con quienes lo forman). En un proyecto nuevo la portada está activada y la alineación no; activa o desactiva **Portada en el vídeo** y **Alineación en el vídeo**, cada una por separado. Cada una tiene su recuadro: si la desactivas, el recuadro se pliega y solo queda el interruptor; al volver a activarla recuperas lo que tenías. Los proyectos que ya tenías no cambian.

- Cada pantalla dura de 3 a 30 segundos: 8 la portada y 10 la alineación, si no cambias nada. Si no es un valor válido se explica y se conserva el anterior. La portada va siempre primero.
- En la **Vista previa**, **Portada** y **Alineación** muestran cada pantalla tal como saldrá, aunque esté desactivada, con los colores y la tipografía del diseño en uso, y se actualiza al cambiar el diseño. Los datos que salen en la portada (competición, fecha, lugar…) se escriben en **Partido**: al volver a **Diseño** los verás reflejados.
- **Dónde va la portada**: **Antes del vídeo** (como pantalla aparte) o **Encima del vídeo**, desde el momento que escribas en **Empieza en**; encima no alarga el vídeo y el marcador no se ve mientras está. Si el momento más la duración pasa del final de la grabación, se avisa y no se genera hasta corregirlo.
- El vídeo final dura lo mismo que la grabación más lo que duren las pantallas antes de la grabación. Los tiempos que anotas siguen siendo los de la grabación original, y el reproductor de **Marcador** también la muestra sin portada ni alineación.
- Si activas la alineación y ningún equipo la ha rellenado, se avisa en **Diseño** y en **Vídeo**, y esa pantalla no se incluye.

#### Personalizar la portada

Con **Portada** elegida en la **Vista previa**, la propia ventana es el editor, y sus ajustes están en el recuadro **Portada**:

1. Pulsa un elemento (o llega a él con el tabulador) y arrástralo, o muévelo con las flechas: 0,5 % cada vez, 5 % con `Mayús`. Cerca del centro se imanta y se ve una guía. El cuadrito de su esquina cambia el tamaño.
2. En **Plantilla** elige **Clásica**, **Cara a cara** o **Franja inferior**; **Restablecer**, a su lado, vuelve a la plantilla sin quitar lo que hayas añadido.
3. En **Fondo** elige color, degradado, una imagen (**Elegir imagen…**; luego, **Cambiar imagen…** o **Eliminar imagen**; añade un velo si quieres que se lean los textos) o **Primer fotograma**, para que se vea la grabación detrás.
4. En **Mostrar** oculta lo que no quieras; en **Personalizar elementos** cambia tamaño, alineación, color, opacidad y tipografía, y ponlo delante o detrás de otros. Si eliges ahí un elemento con otra vista en la ventana, pasa sola a **Portada**.
5. En **Añadir**, un texto libre (por ejemplo, «Jornada 12»), una imagen (el cartel del torneo) o un patrocinador de la biblioteca. Si la biblioteca está vacía, **Añadir patrocinador…** te lleva a **Patrocinadores** del proyecto.

Si el proyecto tiene vídeo y el fondo es el primer fotograma o la portada va encima, verás la portada sobre un fotograma de la grabación. Un proyecto con la portada personalizada se exporta con una versión de paquete más nueva, que las aplicaciones anteriores no abren.

### Patrocinadores: la biblioteca

Guarda una vez los patrocinadores de tu club o torneo y los tendrás a mano en todos los proyectos. Está en **Patrocinadores**, en la portada de la web y en el inicio del programa. El botón solo se ve si ya tienes algún patrocinador guardado; el primero se añade desde **Patrocinadores** de un proyecto, con **Añadir el primero**.

1. Pulsa **Patrocinadores**.
2. En **Añadir patrocinador** escribe el **Nombre**, un **Lema** si quieres (hasta 80 caracteres) y elige el **Logo** (PNG, JPEG, WebP o SVG, hasta 10 MB). Pulsa **Añadir**.
3. Con **Editar** cambias el nombre, el lema o el logo; con **Quitar**, lo sacas de la biblioteca. Los proyectos que ya lo usan conservan su copia y no cambian.

Para llevarlos a otro ordenador o al móvil, pulsa **Exportar** (se guarda un archivo `.patrocinadores.zip`) y, allí, **Importar patrocinadores**. Si ya tienes uno con el mismo nombre, elige **Sustituir** o **Conservar los dos**. Haz alguna vez una exportación: la biblioteca está en el navegador y se pierde si se borran sus datos.

Al importar un proyecto de otro equipo que trae patrocinadores que no tienes, se ofrece **Añadir a la biblioteca**.

### Patrocinadores en el vídeo (solo en el programa de Windows)

Para montar los patrocinadores de un torneo en el vídeo, abre el proyecto y entra en **Patrocinadores**:

1. En **De la biblioteca**, pulsa **Añadir** en cada patrocinador que quieras en este proyecto. Con **Subir** y **Bajar** les das el orden. Si más tarde cambias uno en la biblioteca, aquí aparece **Actualizar desde la biblioteca**.
2. En **Piezas**, elige **Añadir una pieza…**: **Logo fijo** (siempre en una esquina), **Carrusel** (uno detrás de otro), **Barra de desplazamiento** (los logos pasan por una franja), **Cortinilla** (un rótulo cada pocos minutos), **Pausas** (un panel en cada tiempo muerto y entre sets) o **Pantalla final** (después del partido).
3. Abre la pieza para elegir qué patrocinadores muestra y ajustar su posición, tamaño y horario. Las piezas con posición también se arrastran en la vista previa.
4. Mueve la barra de tiempo, o usa **Ir a**, para ver cómo queda en cada momento. Si una pieza tapa al marcador o a otra, aparece un aviso debajo de la vista previa; puedes dejarlo así.

Un patrocinador también puede ir en la portada: en el editor de la portada, **Añadir** › **Añadir patrocinador…**. Si activas un **Peso máximo** y tienes una barra siempre visible, **Vídeo** te avisa de que la calidad puede salir peor; muéstrala a intervalos para evitarlo.

## 3. Anotar el partido en **Marcador**

Pulsa **Elegir vídeo…** y el vídeo del partido se ve ahí mismo. El programa lo recuerda para ese proyecto; no lo copia, así que no lo muevas ni le cambies el nombre.

- **Espacio** reproduce o pausa y las flechas **←** y **→** retroceden o avanzan 5 segundos. También están los botones y la barra para ir a cualquier momento.
- Encima del vídeo se ve el marcador como saldrá en ese instante. Apaga **Marcador** si te tapa algo.
- Todo lo que anotes toma el momento en que está el vídeo, en marcha o en pausa.
- El vídeo crece con la ventana: maximízala para verlo más grande. **Ampliar** lo muestra a toda la ventana, con una barra abajo para anotar los puntos, los tiempos muertos, deshacer, cambiar el saque y finalizar el set sin salir. La barra se oculta si no mueves el ratón y vuelve al moverlo. **Reducir** o **Esc** te devuelven a la consola.

1. Busca el comienzo del primer set, elige quién saca y pulsa **Empezar el set 1 desde 0-0**, o pulsa directamente el punto de quien lo consiga: el set empieza en ese momento y el punto cuenta. Si el vídeo empieza con el partido ya en marcha, antes pulsa **El vídeo no comienza con el principio del partido** e indica el set en que empieza, el marcador, los tiempos muertos ya pedidos y, desde el set 2, los sets anteriores; quién saca es la elección **Saca** de encima. En un **Amistoso** el set se escribe, de 1 a 99. Si juegas todos los sets y el vídeo es solo el del tercero, indica el set 3 y los sets anteriores (por ejemplo, 2-0). Se guarda según lo escribes y aparece, destacado, **Empezar el set N desde** ese marcador. Una vez empezado el primer set ya no se ofrece (los sets anteriores se corrigen con **Corregir los sets anteriores**, más abajo); en los siguientes, **Modificar los puntos de partida** cambia el marcador y los tiempos muertos con los que empieza cada uno.
2. Por cada punto, pulsa **A** o **B** (o el botón **Punto** del equipo). El saque cambia solo.
3. Cuando un equipo gana el set, se cierra solo y la pantalla lo avisa. Ve al comienzo del siguiente y pulsa **Empezar el set 2 desde 0-0**, o su primer punto: la tarjeta propone que saque el equipo contrario al que empezó sacando el set anterior, y puedes elegir el otro en **Saca** antes de empezar. Si el último punto estaba mal, **Deshacer** reabre el set.

Cuando un equipo pida un **tiempo muerto**, pulsa **Q** (equipo A) o **W** (equipo B), o su botón **Tiempo muerto**. Debajo de los sets se ve cuántos le quedan; sin ninguno disponible, el botón se desactiva. El máximo se cambia en **Partido**, en **Formato**.

Otras teclas: **Z** deshace, **Y** rehace y **S** cambia el saque. Se pueden cambiar en **Atajos de teclado**. Si ya usabas **Q** o **W** para otra cosa, ese tiempo muerto aparece **Sin tecla** hasta que le asignes una.

Si te equivocas en el marcador, **Corregir el marcador** lo pone como indiques a partir de ese momento.

Si el vídeo empieza en el set 2 o después y te equivocaste en cómo quedaron los sets anteriores, o los sabías solo por sets ganados y ahora tienes sus puntos, despliega **Corregir los sets anteriores**: aparece cuando ya has empezado el primer set, también entre sets y con el partido terminado. Escribe los resultados (o cuántos ganó cada equipo) y pulsa **Corregir**: el cambio vale para todo el vídeo, no desde ese momento, y los puntos anotados no se tocan. No se guarda si un resultado no es el de un set terminado, si faltan datos o si con ellos el partido habría terminado antes de un set ya anotado; el motivo sale debajo. **Deshacer** no la revierte: corrígela de nuevo. Si ya tenías vídeos generados o en la cola, vuelve a generarlos.

Con **Jugar todos los sets** activado (**Partido › Formato**), cuando un equipo gana los sets necesarios ves «Ganador: … · queda 1 set» sobre los equipos; sigue el siguiente set y el partido termina al cerrar el último, también en el marcador del vídeo («FIN DEL PARTIDO» con el último punto).

### Amistoso

Si el partido es un **Amistoso** (**Partido › Formato**), no hay número de sets fijo ni set decisivo: tú indicas cuándo se cierra cada set y cuándo termina el partido.

1. Pulsa **Finalizar set** cuando acabe el set, aunque nadie haya llegado a 25 (por ejemplo, porque se acaba el tiempo). Gana el set quien va por delante. Si van empatados, el programa pide confirmación y el set queda sin ganador, pero cuenta como jugado.
2. El programa pregunta **¿Partido terminado?**. Con **No** sigues con el siguiente set; con **Sí**, el partido termina en ese momento del vídeo.
3. Si contestaste **No** y no hay más sets, pulsa **Terminar partido**, entre dos sets, y confírmalo. **Deshacer** quita el fin del partido y vuelve al descanso.

Gana el partido quien tiene más sets; con los mismos, termina en empate. En **Cronología** el fin se ve como **Fin del partido**, y se puede mover o eliminar como los demás eventos.

### Corregir un error o empezar de nuevo

Un punto mal anotado no obliga a empezar de nuevo:

- Si acabas de anotarlo, pulsa **Deshacer** (**Z**): se quita el último cambio, y puedes repetirlo para quitar más.
- Si fue antes, ve a **Cronología** y pulsa **✕** (Eliminar) en la fila del evento, o marca varios con su casilla y pulsa **Eliminar marcados**. El marcador se recalcula solo.

**Empezar de nuevo** (en **Marcador**, junto a **Deshacer**) sirve cuando prefieres anotar todo otra vez: borra todos los eventos de la cronología. Antes te dice cuántos eventos se borrarán. Equipos, formato, diseños, portada y vídeo se conservan, y vuelves a empezar desde el primer set. Si te arrepientes, **Deshacer** devuelve los eventos.

### Ver las estadísticas

Pulsa **Estadísticas** en **Marcador** para ver las de un set o las del partido entero, como en el móvil, y compartirlas en imagen o PDF (el programa pregunta dónde guardarlas).

Si el partido trae fallos de saque o dorsales, verás los fallos de cada equipo y, en **Rotación y saque**, los puntos ganados y perdidos con cada dorsal en la posición 1 y con su saque. Para que salga el nombre junto al dorsal, ponlo en la alineación de **Equipos**.

Si llevas un proyecto por set, abre el del último set y elige **Partido entero**: el programa pregunta qué proyecto tiene cada set anterior y ya propone el que encaja, el que tiene los mismos equipos y el resultado que indicaste al empezar. Si para algún set no tienes proyecto, deja **Sin datos**: ese set saldrá con su resultado, sin cronología ni duración. Elegir no cambia ningún proyecto, y no se guarda: la próxima vez se vuelve a proponer.

### Anotar sin el vídeo

Se puede anotar sin abrir el vídeo aquí (o si [no se puede ver](problemas-frecuentes.md#el-vídeo-no-se-ve-en-marcador)): los eventos quedan sin tiempo y se completan después, con el vídeo abierto o en **Cronología**. Allí se puede escribir cada tiempo sin signos: `1830` es 18:30 y `11830` es 1:18:30. También `18:30` o `1:18:30.250`.

### Poner los tiempos que faltan

Si anotaste sin tiempos, no hace falta repetir nada. Con el vídeo abierto, bajo él se indica qué evento toca: ve a su momento y pulsa **Ponerle este momento**; pasa al siguiente. Si te equivocas, **Deshacer**. El final de un set recibe el tiempo del punto que lo cierra. En un partido importado del móvil basta con uno: ver [Situar en el vídeo un partido importado](#situar-en-el-vídeo-un-partido-importado).

### Revisar en **Cronología**

Aquí están todos los eventos, tiempos muertos incluidos, con el mismo vídeo que en **Marcador**. El botón **▶** de un evento lleva el vídeo a 5 segundos antes, para ver la jugada. Puedes buscarlos, editarlos, insertar los que falten, borrarlos y cambiar su orden. Si un equipo tiene más tiempos muertos que el máximo del set, el que sobra se señala con ⚠ y no cuenta.

Si el partido se anotó con rotación, también están los **Dorsales**, los **Cambios** y los **Puntos por fallo de saque**:

- Para corregir un cambio, pulsa **✎** y escribe quién **Sale** y quién **Entra**. Si queda un cambio de alguien que no está en el campo, se señala con ⚠ y no tiene efecto.
- Para marcar o quitar un fallo de saque, pulsa **✎** en el punto y usa **Fallo de saque**. El marcador no cambia; las estadísticas, sí.
- Al eliminar un punto, la rotación de los siguientes se recalcula sola.

- Las etiquetas con ⚠ bajo un evento explican qué le pasa. No se puede generar el vídeo con eventos **sin tiempo**, con tiempo negativo o con uno anterior al del evento que les precede.
- Si todo va adelantado o atrasado, usa **Desplazar (segundos)**: `1,5` retrasa segundo y medio, `-2` adelanta dos.

### Situar en el vídeo un partido importado

Un partido anotado en directo guarda la hora de cada toque, así que no hay que volver a ver el partido: basta con decir en qué momento del vídeo ocurre un punto.

1. Abre el vídeo. Debajo se indica el primer punto sin tiempo, por ejemplo «el punto de Peñón (set 1, 1-0)».
2. Deja el vídeo en el instante en que acaba esa jugada y pulsa **Situar todos desde aquí**.

Los demás eventos quedan a la misma distancia de ese que cuando se anotaron; los que ya tenían tiempo no cambian. Para situar a partir de otro evento, o sin el vídeo abierto, pulsa **◎** (Situar en el vídeo) en su fila de **Cronología**: **Momento del vídeo** trae el instante en que está el vídeo y se puede cambiar o escribir; deja **Todos** y pulsa **Situar**. Comprueba algunos con **▶**: si todos van unos segundos adelantados o atrasados (quien anota tarda en tocar), corrígelo con **Desplazar (segundos)**.

- Si la grabación se cortó y siguió en el mismo vídeo, sitúa primero todos y después, en el primer evento tras el corte, elige **Este y los siguientes**: los anteriores no cambian. Sirve también si otro móvil tomó el relevo y su reloj iba distinto.
- Si algún evento ya tenía tiempo, se avisa de cuántos cambiarán antes de aplicarlo. **Deshacer** los recupera.
- Los eventos anteriores al comienzo del vídeo quedan con tiempo negativo y se señalan con ⚠: elimínalos o ponles un tiempo con **✎** (Editar). Si el vídeo empieza con el partido ya en marcha, es mejor importar por sets.
- Un evento que insertes a mano toma la hora del anterior: al situar queda en su mismo momento; ajústalo con **✎**.

## 4. Diseñar el marcador en **Diseño**

Desde **Marcador**, el botón **Modificar diseño**, junto al de elegir vídeo, lleva aquí; para volver, usa la pestaña **Marcador**.

La **Vista previa**, con **Partido** elegido, enseña el marcador mientras lo ajustas, sobre el fotograma en que hayas dejado el vídeo; en **Resolución**, al final de **Formato**, puedes verlo también sobre una cuadrícula. Con **Portada** y **Alineación** ves en la misma ventana esas pantallas. Puedes guardar varios diseños; se usa el que figure en **Diseño en uso**.

- **Formato**: **Horizontal**, con un equipo a cada lado, o **Apilado**, con uno encima del otro.
- **Nombre que se muestra**: el completo, la abreviatura (la de partida en un diseño nuevo) o el corto. Si un equipo no tiene el elegido, sale su nombre completo.
- **Se muestra**: activa solo lo que quieras ver, incluidas las **Marcas de tiempos muertos** (un cuadradito por cada uno que permite el set, encendido si se ha pedido) y el **Letrero de tiempo muerto**.
- **Resultado de los sets anteriores**, también en **Se muestra**, está desactivado de partida. Añade los puntos de cada set ya terminado, con los del ganador en un recuadro: en columnas en el apilado y en una franja inferior en el horizontal. Un set se añade al empezar el siguiente. Al terminar el partido se ven siempre los de todos los sets, esté o no activado. Si el vídeo empieza en el 2.º set o más tarde, escribe en **Marcador**, antes de empezar el primer set (o después, en **Corregir los sets anteriores**), cómo quedaron los anteriores, con **Con sus resultados**; si solo indicas cuántos ganó cada equipo, no pueden salir.
- **Acabado**, en **Apariencia**: **Televisivo**, el de partida, da a las placas un brillo arriba y un filete fino, y pone los nombres en mayúsculas; **Plano** las deja lisas. Los diseños creados antes de existir este ajuste son planos.
- Los colores generales van bajo **Usar los colores de cada equipo**: si está activado solo ves **Fondo** y **Texto**; si lo desactivas, aparecen también **Principal** y **Secundario**.
- También puedes cambiar colores, tipografía, tamaños, la caja (opacidad, esquinas, separación y borde) y **Escala**.

Para **colocar el marcador**, arrástralo sobre la vista previa con el ratón o el dedo. Para afinar, pulsa sobre él (o llega con el tabulador) y usa las flechas: cada pulsación lo mueve un 0,5 % del vídeo, o un 5 % con **Mayús**. En **Posición y escala** se ve y se puede escribir lo mismo: junto a qué bordes está y su distancia al borde, en **Horizontal** y **Vertical** (% del vídeo). Al soltarlo cerca del centro, queda centrado.

Para ver cómo saldrá un **tiempo muerto**, elige en **Momento** el evento «Tiempo muerto». En el vídeo, el letrero dura 30 segundos, o menos si antes hay un punto o empieza o termina un set. Sale debajo del marcador si está arriba, y encima si está abajo.

Al **terminar el partido**, con el punto que lo decide, el marcador muestra los sets ganados, aunque los tengas ocultos, el resultado de todos los sets, el último incluido, y el letrero «FIN DEL PARTIDO» con los colores del ganador, hasta que desaparece. La puntuación en grande, el indicador de saque y las marcas de tiempos muertos dejan de verse, aunque los tengas activados. Con el diseño horizontal, entre los sets ganados de los dos equipos sale un «-», de modo que se lee, por ejemplo, «3 - 1». Para verlo, elige ese punto en **Momento**. Si el vídeo es solo el del último set, en **Marcador** pulsa **El vídeo no comienza con el principio del partido**, elige en **Empieza en el set** el set en que empieza y rellena los **Sets anteriores** (basta con **Solo cuántos ganó cada equipo**): sin ellos, el programa no sabe que el partido ha terminado.

En **Cuándo se ve**, justo debajo de **Formato**, se decide si el marcador aparece al comenzar el vídeo (lo normal en un proyecto nuevo) o con el primer set, y si desaparece antes de que acabe. Si desaparece antes de aparecer, un aviso con ⚠ te dice que no llegará a verse.

## 5. Generar el vídeo en **Vídeo**

1. Comprueba que es el vídeo del partido; si no habías elegido ninguno, pulsa **Elegir vídeo…**.
2. En **Vídeo con marcador**, la **Carpeta de destino** es la del vídeo y su ruta aparece junto al nombre. Para otra, pulsa **Cambiar carpeta…**, a su derecha.
3. En **Nombre del vídeo** se propone el del partido; puedes escribir otro. Si ya hay un vídeo con ese nombre en la carpeta, no se reemplaza: el nuevo se guarda con un número, como `Final (1).mp4`.
4. En **Calidad**, deja **Equilibrada** salvo que tengas prisa (**Rápida**) o quieras la mejor (**Alta**).
5. Si necesitas que el vídeo no pase de un peso (para subirlo a una plataforma o enviarlo), escribe el **Peso máximo** y elige la unidad; mira [Cuándo usar el peso máximo](#cuándo-usar-el-peso-máximo).
6. Si la grabación se ve oscura, apagada o con un tono raro, despliega **Imagen**; mira [Mejorar la imagen](#mejorar-la-imagen). Si no, no toques nada.
7. Pulsa **Generar vídeo**. Si está desactivado, encima se explica qué falta. Si hay algo que debas saber antes, como que falta espacio, se pregunta si quieres continuar. Si la alineación está activada pero vacía, se avisa encima del botón y no se incluye.

Se ve el avance y el tiempo que queda, y se puede cancelar. Mientras tanto puedes cambiar de sección o de proyecto, y el avance sigue a la vista en la barra de abajo; lo que edites no aparecerá en ese vídeo. Si cierras el programa, se cancela.

### Mejorar la imagen

1. En **Vídeo**, despliega **Imagen**. Se ve un momento del partido; para elegir otro, mueve la barra de debajo o escribe el **Momento** (por ejemplo, `12:30`).
2. Mueve **Brillo**, **Contraste**, **Sombras**, **Saturación** o **Temperatura**: la imagen cambia al momento. Con **Original** y **Ajustada** comparas el antes y el después.
3. Si no sabes qué tocar, pulsa **Automático**: mira toda la grabación y mueve los controles por ti; después puedes retocarlos.
4. Comprueba un par de momentos distintos, porque los ajustes se aplican a todo el vídeo.
5. Para ver cómo quedará de verdad, con el marcador y el sonido, pulsa **Previsualizar 30 segundos**: empieza en el **Momento** elegido. **Volver a la imagen** la quita.
6. En el siguiente set, pulsa **Usar los últimos** para no repetirlos. **Restablecer** los quita todos.

Solo cambia la grabación: el marcador, la portada y los patrocinadores salen con sus colores. Generar con ajustes tarda más.

### Generar varios sets seguidos

Si el partido tiene varios sets, o varios vídeos, no hace falta esperar a que acabe uno para pedir el siguiente:

1. Pide el primero con **Generar vídeo**.
2. Sin esperar, abre el otro proyecto, comprueba su vídeo y pulsa **Poner en cola** (es el mismo botón: cambia de nombre mientras hay un vídeo en marcha). Si hay algo que debas saber, como que falta espacio, te lo pregunta ahora, no cuando le llegue el turno.
3. Aparece **Puesto en cola: va el 2.º**. Repite con los demás.

Se generan uno detrás de otro, en el orden en que los pediste, sin que tengas que hacer nada. Si uno falla, el siguiente empieza igualmente. La barra de abajo dice cómo va el que se genera y cuántos esperan. Cada vídeo sale con el proyecto tal como estaba al ponerlo en cola: si después corriges un punto, no aparecerá en él.

Para ver y cambiar lo que hay pendiente, pulsa el texto de la barra de abajo, **Ver la cola** en **Vídeo** o el botón que aparece en la portada: se abre **Trabajos pendientes**.

- **En marcha**: el vídeo que se genera, con lo que lleva y lo que queda. **Cancelar** lo detiene (te pregunta antes) y empieza el siguiente.
- **En cola**: los que esperan, en orden. Para cambiar el orden, agarra el asa de seis puntos de un trabajo, arrástralo hasta el puesto que quieras (una línea marca dónde quedará) y suéltalo; con **Esc** o soltándolo fuera del panel se queda donde estaba. También puedes usar **Subir** y **Bajar**, que lo mueven un puesto. El que ya se está generando no se mueve. Con **Quitar de la cola** sacas uno sin que pase nada con los demás.
- **Terminados**: los que ya han acabado, fallado o se han cancelado. **Abrir carpeta** lleva al vídeo y **Quitar** o **Quitar los terminados** limpian la lista.

Deja el ordenador encendido y conectado: mientras genera no se suspende por inactividad, pero con la tapa cerrada sí. Si cierras el programa (te lo pregunta antes), el vídeo en marcha se para y, con los que esperaban, queda en pausa: al volver a abrirlo, pulsa **Reanudar** en **Trabajos pendientes**. El que se paró empieza de cero.

Al terminar, **Abrir carpeta** lleva al vídeo, un MP4. Ábrelo y comprueba varios puntos repartidos: el principio, la mitad y el final.

### Cuándo usar el peso máximo

Déjalo vacío si no tienes ningún límite: con la **Calidad** basta. Úsalo cuando el vídeo tenga que caber en un peso: por ejemplo, 2 GB.

1. Escribe el número y elige **MB** o **GB** (`1,5` también vale). La **Calidad** queda apartada: con peso máximo la decide el programa.
2. Elige el **Modo**. **Rápido** tarda lo de siempre y puede pasarse un poco; si ocurre, lo dice al terminar. **Lento** tarda más o menos el doble, pero se acerca mucho al peso sin pasarse: elígelo si el límite es estricto.
3. Lee el aviso, que dice cuánto pesará el vídeo y cuánto se notará: **Sin pérdida apreciable**, **Se nota algo** o **Se verá bastante peor**. Es una estimación a partir de la resolución, las imágenes por segundo y la duración; con una escena muy movida se verá peor y con una sencilla, mejor. Nunca será idéntico al original.
4. Si se verá bastante peor, el programa propone una resolución menor (por ejemplo, Full HD en vez de 4K) con la que se notaría menos. Elige **Usar esa resolución** o **Dejar como está**. El vídeo seguirá durando lo mismo y con las mismas imágenes por segundo, y el marcador se verá igual de bien.
5. Pulsa **Generar vídeo**. Si sigue sin verse bien, te pregunta si quieres continuar.

Si el peso es mayor del que necesita el vídeo, no se llena hasta ese peso: pesará menos, y lo dice. Si es tan pequeño que no cabe ni el audio, no se puede generar y dice el mínimo.

## Copias de seguridad

Los proyectos se guardan en ese ordenador, sin botón de guardar: la barra de abajo dice **Guardado** y, si no se puede escribir en el disco, lo avisa en naranja con **Reintentar**. Para tener una copia o seguir en otro, pulsa **Exportar ZIP** en **Abrir proyecto existente**; se recupera con **Importar proyecto**. El ZIP no incluye el vídeo.
