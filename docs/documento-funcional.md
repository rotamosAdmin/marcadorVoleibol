# Documento funcional de Marcador

Describe cada pantalla, diálogo y aviso de las dos aplicaciones de Marcador en su **versión 1.7.0** (28 dic 2026).

Las capturas están en [`capturas/`](capturas/). Los equipos, nombres y el vídeo que aparecen en ellas son inventados.

## Índice

1. [Visión general](#1-visión-general)
2. [Conceptos comunes](#2-conceptos-comunes)
3. [Web: marcador en directo](#3-web-marcador-en-directo)
4. [Programa de Windows](#4-programa-de-windows)
5. [Ventanas de Windows](#5-ventanas-de-windows)
6. [El vídeo generado](#6-el-vídeo-generado)
7. [Reglas transversales](#7-reglas-transversales)

---

## 1. Visión general

| | Web | Programa de Windows (`VolleyScore.exe`) |
|---|---|---|
| Para qué | Anotar un partido mientras se juega y seguirlo desde otros dispositivos | Poner el marcador en el vídeo grabado de un partido |
| Dónde | <https://marcador.rotamos.es>, pensada para el móvil | Windows 10 u 11 de 64 bits |
| Datos | El partido se guarda en el dispositivo y en la nube durante 30 días | Los proyectos y los vídeos no salen del ordenador |
| Cuentas | No hay. Se comparte con un código y un enlace | No hay |

Las dos se conectan en un sentido: el programa **importa por código** un partido anotado en la web.

```mermaid
flowchart LR
  A[Web: anotar en directo] -- código --> B[Web: seguir el partido]
  A -- enlace de edición --> C[Web: relevo en otro móvil]
  A -- código --> D[Windows: importar el partido]
  D --> E[Situar en el vídeo, diseñar] --> F[MP4 con marcador]
```

### Mapa de pantallas

| Aplicación | Pantalla | Dirección interna | Apartado |
|---|---|---|---|
| Web | Portada | `#/` | [3.1](#31-portada) |
| Web | Anotar un partido (formulario) | `#/anotar` | [3.2](#32-anotar-un-partido-en-directo-formulario) |
| Web | Pantalla de anotar | `#/anotar/<id>` | [3.3](#33-pantalla-de-anotar) |
| Web | Estadísticas del partido | `#/anotar/<id>/estadisticas` o `#/ver/<código>/estadisticas` | [3.3](#estadísticas-del-partido) |
| Web | Tomar el control | `#/anotar/<id>?k=<clave>` | [3.5](#35-relevo-tomar-el-control) |
| Web | Partido preparado por el club | `#/anotar/<id>?k=<clave>`, si nadie lo ha empezado | [3.5](#partido-preparado-por-el-club) |
| Web | Seguir un partido | `#/ver/<código>` o `/v/<código>` | [3.6](#36-seguir-un-partido) |
| Web y Windows | Biblioteca de patrocinadores | `#/patrocinadores` | [3.8](#38-biblioteca-de-patrocinadores) |
| Windows | Inicio (proyectos) | `#/disputado` | [4.2](#42-inicio) |
| Windows | Partido, Equipos, Marcador, Cronología, Diseño, Patrocinadores, Vídeo | `#/proyecto/<id>/<sección>` | [4.3](#43-partido) a [4.9](#49-vídeo) |
| Windows | Estadísticas del proyecto | `#/proyecto/<id>/estadisticas?set=<N>` o `?partido&s1=<id>&s2=…` | [4.5](#estadísticas-del-proyecto) |

Una dirección que no se reconoce (`#/…`) lleva a la portada; una ruta que no existe en la web publicada, como `/partido-que-no-existe`, muestra [su propia página](#37-mensajes). En la web no se gestionan proyectos; en el programa no se anota en directo.

---

## 2. Conceptos comunes

| Concepto | Significado |
|---|---|
| **Equipo A / Equipo B** | Local y visitante |
| **Proyecto** | Un partido en el programa de Windows: datos, equipos, reglas, eventos, diseños y el vídeo elegido. Un proyecto corresponde a un archivo de vídeo |
| **Evento** | Algo que ocurre en el partido: *Inicio de set*, *Punto*, *Tiempo muerto*, *Cambio de saque*, *Corrección*, *Final de set* y, en un amistoso, *Fin del partido*. Un partido importado puede traer además *Dorsales* y *Cambio* (la rotación de un equipo), que no cambian el marcador. El marcador se calcula a partir de ellos |
| **Tiempo del vídeo** | Momento de la grabación en que ocurre un evento |
| **Reglas oficiales** | Sets a 25 puntos, salvo el último, a 15, con diferencia de 2; dos tiempos muertos por set y equipo; al mejor de 3 o de 5 sets |
| **Amistoso** | Partido sin número de sets fijo: todos los sets con la misma regla (25 puntos y diferencia de 2 por defecto) y sin set decisivo. Termina cuando la persona lo indica; un set se puede cerrar con cualquier marcador (con empate, queda sin ganador) |
| **Diseño** | Aspecto y posición del marcador sobre el vídeo. Un proyecto puede tener varios |
| **Código** | 6 letras y números que identifican un partido en directo (sin 0, O, 1, I ni L) |

---

## 3. Web: marcador en directo

Las pantallas de anotar y de seguir ocupan todo el móvil, sin cabecera, y se ven en claro aunque el móvil esté en modo oscuro. Un botón con una **luna** las pasa a oscuro y, ya en oscuro, un **sol** las devuelve a claro. La elección se recuerda en cada dispositivo y es la misma para la portada, el formulario de partido nuevo, anotar y seguir: lo que se elige en la portada es lo que se ve al entrar, y lo que se cambia después dentro se ve también al volver a la portada.

### 3.1 Portada

| Portada | «Seguir un partido» desplegado |
|---|---|
| <img src="capturas/web-01-portada.png" width="280" alt="Portada de la web"> | <img src="capturas/web-02-portada-seguir.png" width="280" alt="Portada con el código del partido"> |

| Elemento | Función |
|---|---|
| **Anotar un partido en directo** | Botón azul relleno, el que más destaca. Abre el formulario de un partido nuevo |
| **Seguir un partido** | Botón azul claro. Despliega pegado a él, en el mismo color, el campo **Código del partido** (etiqueta en gris oscuro y fondo blanco) y el botón **Seguir**. No distingue mayúsculas |
| **Patrocinadores** | Botón azul claro bajo los otros dos. Abre la [biblioteca de patrocinadores](#38-biblioteca-de-patrocinadores). Solo se ve si la biblioteca tiene algún patrocinador: con la biblioteca vacía no aparece (en las capturas, vacía), y se llega a ella desde **Patrocinadores** de un proyecto, con **Añadir el primero**. Reaparece al añadir el primero y vuelve a ocultarse al quitar el último |
| Pie | Versión de la aplicación y, a su lado, **Instalar** (ver más abajo) |

La portada se ve en claro hasta que se elige oscuro con el botón de la cabecera: una **luna** (en claro) o un **sol** (en oscuro), arriba a la derecha, en la fila del logotipo y **Marcador**. Es la elección de todo el dispositivo (ver el inicio de esta sección); no sigue el tema del sistema. Todo su texto, también lo que despliega **Seguir un partido** (etiqueta, campo, lo escrito en él y **Seguir**), usa la misma tipografía que **Anotar un partido en directo**. La cabecera, translúcida, muestra el logotipo y **Marcador**, que lleva a la portada.

**Instalar** aparece en el pie, junto a la versión, cuando el navegador ofrece instalar la web como aplicación (Chrome y Edge, en Android y en el ordenador) y en el iPhone y el iPad. Es un botón pequeño, con borde y texto del color de acento y un icono de descarga delante. Al pulsarlo el sistema pide confirmar y «Marcador», con el icono de Rotamos, queda en la pantalla de inicio; se abre en la portada a pantalla completa, sin la barra del navegador. No aparece si ya se abrió desde la aplicación instalada, en cuanto se instala, en otro navegador que no lo ofrezca ni en el programa de Windows.

<img src="capturas/web-38-instalar.png" width="280" alt="Portada con Instalar junto a la versión">

En el iPhone y el iPad el sistema no deja instalar desde la web: al pulsar **Instalar** se abre un diálogo con los dos pasos, **Compartir** (con su icono) y **Añadir a pantalla de inicio**, y el aviso «Los partidos anotados aquí no pasan a la app.». **Cerrar** (o Escape) lo cierra y el botón sigue ahí. Como Safari no sabe si ya está instalada, en Safari sigue saliendo.

<img src="capturas/web-40-instalar-iphone.png" width="280" alt="Diálogo con los pasos para instalar en el iPhone">

Al crear un partido, la web pide además al navegador que conserve sus datos aunque le falte espacio. No sale ningún aviso ni se impide nada si lo rechaza: el partido se crea igual.

En una pantalla ancha los dos botones se colocan en paralelo:

![Portada en un navegador de escritorio](capturas/web-25-portada-escritorio.png)

### 3.2 Anotar un partido en directo (formulario)

| Formulario | Partidos anteriores | Histórico |
|---|---|---|
| <img src="capturas/web-03-anotar-formulario.png" width="250" alt="Formulario de partido nuevo"> | <img src="capturas/web-20-partidos-anteriores.png" width="250" alt="Lista de partidos anteriores"> | <img src="capturas/web-39-historico.png" width="250" alt="Histórico de partidos caducados"> |

| Campo | Valores | Por defecto |
|---|---|---|
| **Nombre del equipo local / visitante** | Texto, opcional. El campo tiene una línea fina azul para que se vea dónde escribir. Los dos miden lo mismo: junto a su etiqueta si cabe un nombre de unos 25 caracteres y, si no (en el móvil), los dos debajo | «Local» / «Visitante» |
| **Color del local / visitante** | Muestra redonda del color, junto al nombre de su equipo, que abre el [selector de color](#elegir-el-color-de-un-equipo): solo una raya separa el bloque del local del del visitante | Azul / rojo |
| **Se juega** | Control segmentado: al mejor de 5 sets, al mejor de 3 o **Amistoso**, sin número de sets fijo (ver [Amistoso al anotar](#amistoso-al-anotar)) | 5 |
| **Jugar todos los sets** | Interruptor bajo «Se juega», solo al mejor de 5 o de 3 (con **Amistoso** desaparece y se apaga). Encendido, el partido termina al cerrarse el último set aunque un equipo ya haya ganado los necesarios (ver [Jugar todos los sets al anotar](#jugar-todos-los-sets-al-anotar)) | Apagado |
| **El partido ya ha empezado** | Interruptor. Encendido, despliega desde dónde se anota (ver [Partido ya comenzado](#partido-ya-comenzado)) | Apagado |
| **Saca primero** | Control segmentado: el local o el visitante. Con **El partido ya ha empezado**, se llama **Saca ahora** | El local |
| **Rotación** | Control segmentado: **No**, **Local** o **Visitante**, el equipo del que se lleva la [rotación](#rotación-de-un-equipo) | **Local**; después, lo último elegido en el dispositivo |

En **Partido**, «Se juega», «Saca primero» y «Rotación» se separan con espacio, sin raya.

La cabecera del formulario tiene el mismo botón de **luna** o **sol** que la portada, y el formulario se ve en el tema elegido.

#### Elegir el color de un equipo

La muestra de color del formulario y la de **Ajustes del partido** abren el mismo selector de la web, igual en Android, iPhone y ordenador, en una hoja con el tema de la pantalla:

<img src="capturas/web-34-selector-de-color.png" width="250" alt="Selector de color de un equipo">

| Parte | Contenido |
|---|---|
| Título | **Color del local** o **Color del visitante** |
| Muestras | Doce círculos en dos filas: blanco, negro, amarillo, rojo, azul, verde, naranja, morado, rosa, granate, azul marino y gris. La elegida lleva un aro. Con el teclado, las flechas pasan de una a otra |
| **Personalizar** | Botón azul claro, centrado, con un icono de paleta y el texto en una línea. Abre la ventana de color personalizado |
| **Color personalizado** | Tras una raya, la fila con su muestra: el último color personalizado, con el aro si es el del equipo. Tocarla también abre la ventana |
| Botones | **Cancelar**, a la izquierda, en rojo sobre fondo rojo suave; **Establecer**, a la derecha, azul relleno y con sombra |

**Establecer** pone el color elegido al equipo; **Cancelar** o Escape lo dejan como estaba.

La **ventana de color personalizado** se abre encima, con los mismos botones:

- Un recuadro de saturación (de izquierda a derecha) y brillo (de abajo arriba) y, debajo, una barra de tono. Se mueven con el dedo, con el ratón o con las flechas del teclado (con Mayúsculas, a saltos más grandes).
- La muestra del resultado y el campo **Hex**, que admite `#1E90FF`, `1E90FF` o `#18F`. Al escribir un valor válido se mueven el recuadro y la barra; uno no válido marca el campo en rojo y apaga **Establecer**.
- **Establecer** pone ese color al equipo y cierra las dos hojas; al volver a abrir el selector, aparece como **Color personalizado**. **Cancelar** (o Escape) vuelve a la hoja de las muestras.

- **Empezar a anotar** crea el partido con el set 1 a 0-0 y abre la pantalla de anotar. Un nombre que se deja vacío pasa a ser «Local» o «Visitante».
- Si el navegador no permite guardar datos, se explica y no se empieza.
- **Partidos anteriores** solo aparece si hay partidos guardados en el dispositivo. Cada uno muestra los sets y el set en juego (con [todos los sets](#jugar-todos-los-sets-al-anotar) y un equipo ya ganador, también «Ganador: … · queda 1 set»), «terminado» o, si un amistoso acabó con los mismos sets, «Empate 1–1», el código y, si otro dispositivo tomó el control, «ya no lo anotas aquí». A la altura del nombre, en el extremo derecho, están los iconos de **Compartir** y **Descargar**; debajo, del mismo tamaño, **Continuar** (o **Abrir**), a la izquierda y con el icono de reproducir, y **Eliminar**, a la derecha y con el de la papelera. Los que la nube ya no tiene (caducados a los 30 días sin cambios, o eliminados desde otro dispositivo) no aparecen aquí: pasan al **Histórico**; sin conexión aparecen todos. La comprobación usa el enlace de edición de cada partido, no su código, así que tener muchos caducados no impide seguir otro partido por su código.
  - **Descargar** y **Compartir** son solo un icono (el nombre lo anuncia el lector de pantalla). El archivo es un ZIP de proyecto, «AAAA-MM-DD Local - Visitante.zip», con lo anotado hasta ese momento: equipos, colores, reglas y eventos, sin tiempos de vídeo. El programa de Windows lo importa como cualquier otro ZIP ([4](#4-programa-de-windows)). Funciona sin conexión.
  - **Descargar** lo guarda en el dispositivo, sin más avisos.
- **Histórico**, plegado debajo de **Partidos anteriores**, solo aparece si hay partidos que la nube ya no tiene. Siguen guardados en el dispositivo, del cambio más reciente al más antiguo, y por ellos no se vuelve a preguntar a la nube. Cada uno muestra su nombre, la fecha en que se creó («12 dic 2026») y «terminado», «Empate 1–1» o, si caducó a medias, «sin terminar, set 2». A la altura del nombre está el icono de **Descargar**; debajo, el resultado en sets y **Eliminar**. No tiene **Continuar** ni **Compartir**: su enlace ya no funciona.
  - El resultado abre la pantalla de anotar con lo guardado en el dispositivo, con o sin conexión, sin enviar ni pedir nada a la nube: si terminó, su ventana de fin de partido con **Estadísticas**; si no, su marcador, sin poder anotar, con **Estadísticas** y **Volver**. No aparecen **Compartir** de la cabecera, el estado del envío ni **Deshacer**, y la ruedecita está apagada. En la ventana de fin de partido y en **Estadísticas**, **Compartir** ofrece la imagen y el PDF, sin **Compartir historial**.
  - **Eliminar** pregunta «¿Eliminar «Local – Visitante» de este dispositivo? Ya no está en la nube.» y lo borra solo del dispositivo; funciona sin conexión.
  - El histórico está en el navegador: se pierde al borrar sus datos y no existe en una ventana privada (ver [problemas frecuentes](problemas-frecuentes.md#ha-desaparecido-el-histórico)).
  - **Compartir** abre el menú de compartir del sistema con el archivo. Solo aparece en móviles y tabletas cuyo navegador permite compartir archivos. Si el navegador rechaza el ZIP, el archivo se descarga.
  - **Un partido terminado** muestra, en lugar de **Continuar**, su resultado en sets con un recuadro del color de cada equipo. Al pulsarlo se abre su historial: la ventana de fin de partido, con **Estadísticas** y **Compartir**, la misma que ve quien lo sigue. Su **Compartir** pasa el enlace del historial, no el archivo: en el móvil abre el menú del sistema y en el ordenador lo copia («Enlace de «Local – Visitante» copiado.»). Aparece siempre, y queda apagado si el partido aún no tiene código. **Descargar** sigue guardando el ZIP.
- **Volver** regresa a la portada.

**Eliminar** borra el partido de la nube y del dispositivo: su código y su enlace dejan de mostrarlo. Pide confirmación: «¿Eliminar «Local – Visitante»? Dejará de verse con su enlace y se borrará de este dispositivo.».

- Sin conexión no borra nada y avisa: «Hace falta conexión para eliminar «Local – Visitante».». Si la nube no responde, dice «No se ha podido eliminar… Inténtalo más tarde.» y el partido sigue en la lista.
- Si otro dispositivo tiene el control, solo se puede borrar de este, y la confirmación lo dice: «Lo anota otro dispositivo: «Local – Visitante» se borrará solo de este y seguirá viéndose con su enlace. ¿Eliminarlo?». Si no se sabía aquí (el relevo se tomó sin conexión), se descubre al eliminar y se pregunta eso mismo después de la primera confirmación.
- Lo puede borrar de la nube solo el dispositivo que tiene el control, con el enlace de edición. Una petición con otro enlace recibe la misma respuesta que un partido que no existe, así que no revela si existe. Cuenta para un límite de 30 borrados por hora desde la misma conexión.

Confirmación para eliminar un partido:

<img src="capturas/web-21-dialogo-eliminar-partido.png" width="280" alt="Confirmación para eliminar un partido">

### 3.3 Pantalla de anotar

| Inicio | En juego | Tiempo muerto en curso |
|---|---|---|
| <img src="capturas/web-05-anotar-inicio.png" width="250" alt="Anotar, 0-0"> | <img src="capturas/web-06-anotar-en-juego.png" width="250" alt="Anotar, set en juego"> | <img src="capturas/web-07-anotar-tiempo-muerto.png" width="250" alt="Cuenta atrás del tiempo muerto"> |

| Zona | Contenido y función |
|---|---|
| **‹ Volver** | Vuelve a la portada. El partido queda guardado. Como **Compartir**, el sol o la luna y los ajustes, es un botón, un recuadro de esquinas redondeadas con fondo gris suave: al pasar el ratón por encima el fondo se oscurece y al pulsarlo se oscurece más y se encoge un poco |
| **Resultado partido** | Sets ganados por cada equipo, cada cifra en un recuadro del color de su equipo y en el mismo orden que las zonas |
| **Compartir** | Abre el diálogo de [compartir](#34-compartir-el-partido) |
| Luna / sol | Bajo **Volver**. Cambia entre claro y oscuro. Queda centrado en vertical entre **Volver** y el recuadro de puntos del primer equipo, con avisos o sin ellos |
| Ruedecita | Bajo **Compartir**, centrada en vertical como la luna o el sol. Abre los [ajustes del partido](#ajustes-y-nombres) |
| Título | *En curso: Set N* o *Set N terminado*, en la fila de debajo; al acabar, **Partido terminado** pasa a la ventana de fin de partido |
| Zona de cada equipo | Arriba, el nombre y el **indicador de saque**, una pastilla con un balón y la palabra **Saque**, rellena en el equipo que saca (esa zona lleva además un borde, que en claro se rodea de una línea negra). La pastilla y el borde son blancos sobre un color oscuro y negros sobre uno claro (blanco, amarillo…), como el nombre y los puntos. En el equipo que no saca, la pastilla va con un tono más tenue del mismo color, nunca por debajo del contraste mínimo de lectura con cualquier color de equipo. El nombre del botón para lectores de pantalla y control por voz empieza por «Saque» («Saque de CV Marea, activo» o «Saque de CV Marea, pasar el saque»). Los puntos quedan en el centro de la zona, a lo ancho y a lo alto, y debajo las marcas de tiempos muertos: un reloj y un círculo por cada uno, relleno si se ha pedido. **El área de los puntos es el botón de sumar punto**: se encoge un poco al tocarla y el saque pasa a quien puntúa. Tocar el nombre o el indicador no suma |
| Nombre del equipo | Al tocar el nombre escrito se puede [cambiar](#ajustes-y-nombres); el hueco que queda a su derecha no hace nada |
| Indicador de saque | Tocar el apagado pasa el saque a ese equipo; el encendido no hace nada |
| **Tiempo muerto** | Bajo cada zona, a la izquierda. Lo registra y muestra en el mismo botón, en naranja, solo el reloj y el tiempo (*00:30*), una cuenta atrás informativa que dura lo que indiquen los [ajustes](#ajustes-y-nombres) (30 segundos por defecto) |
| **Fallo de saque** | A la derecha de **Tiempo muerto**, a partes iguales. Habilitado solo mientras se juega y en el equipo que saca. Con un toque da el punto al rival, que pasa a sacar, y registra el fallo; **Deshacer** quita las dos cosas de una vez. Se puede pulsar con la cuenta atrás de un tiempo muerto en marcha, y si el punto gana el set se pregunta si se cierra, como con cualquier otro. Se puede ocultar en los [ajustes](#ajustes-y-nombres), y entonces **Tiempo muerto** ocupa toda la fila. En un móvil pequeño en horizontal, los dos botones van sin icono y en dos líneas |
| **Rotación** | Solo en el equipo del que se lleva la rotación: abajo a la derecha de su zona, a la altura de las marcas de tiempo muerto, sin reducir los puntos. Abre la [ventana de la rotación](#rotación-de-un-equipo) o, si en este set aún no hay dorsales, la de ponerlos. Con **Siempre visible**, en su lugar está el campo con los seis dorsales. Apagado con el set ganado y sin cerrar |
| Intercambiar (flechas) | Entre las dos zonas. Cambia de lado a los equipos solo en este dispositivo, por ejemplo al cambiar de campo; se recuerda al volver a abrir el partido y no afecta a quien lo sigue |
| **Cerrar set** | Solo en un [amistoso](#amistoso-al-anotar) y con algún punto anotado: bajo **Deshacer** y **Rehacer**, cierra el set aunque no se haya llegado al objetivo. Pide confirmación |
| **Terminar partido** | Solo en un amistoso y entre dos sets, en el mismo sitio. Pide confirmación |
| **Deshacer** | En rojo, con un fondo rojo suave y un borde rojo vivo, que lo distinguen también en oscuro y con el botón desactivado (entonces el texto y el fondo se ven más tenues, el borde no). Quita el último cambio; se puede repetir |
| **Rehacer** | En verde, con fondo verde suave y borde verde vivo, junto a **Deshacer**. Devuelve lo deshecho, uno a uno y con su hora original. Se desactiva al anotar algo nuevo |

**En vertical**, los equipos van uno encima del otro. **En horizontal**, a toda la altura a izquierda y derecha; arriba, una franja fina con **Volver**, la luna o el sol, el resultado en sets, los ajustes y **Compartir**, solo con iconos, y en una columna central, centrados en vertical entre la franja y el borde inferior, el título, el intercambiar, **Deshacer**, **Rehacer** y **Cerrar set** cuando toca; los avisos van encima del grupo sin moverlo. En la franja, a la derecha de **Compartir**, un icono de esquinas hacia fuera (**Maximizar**) pone la web a pantalla completa y oculta la barra de direcciones del navegador; en pantalla completa pasa a esquinas hacia dentro (**Minimizar**). El aviso «Para salir de pantalla completa…» que sale al entrar es de Chrome y solo se cierra deslizándolo. Es solo para el móvil en horizontal, y donde el navegador lo permite (Chrome de Android): en Safari de iPhone no está, y en el ordenador y en la aplicación instalada, que ya se abre sin la barra de direcciones, no sale.  En el ordenador, la disposición vertical, centrada y de tamaño contenido. En ningún caso hace falta desplazarse.

Todos los botones miden al menos 44 px de alto y quedan separados 8 px entre sí, para no pulsar el de al lado. Las cifras tienen ancho fijo: no se desplazan al cambiar.

Si un equipo ya ha agotado los tiempos muertos del set, se puede registrar otro tras confirmarlo:

<img src="capturas/web-08-dialogo-tiempo-muerto-extra.png" width="280" alt="Confirmación de un tiempo muerto de más">

#### Ajustes y nombres

Tocar el **nombre** de un equipo abre un diálogo con el nombre escrito y seleccionado. **Guardar** (o Intro) lo cambia; vacío, vuelve a «Local» o «Visitante». El marcador no cambia.

La **ruedecita** abre **Ajustes del partido**, que se pueden cambiar en cualquier momento:

| Grupo | Contenido |
|---|---|
| **Equipos** | Nombre de cada equipo y la muestra de su color, que abre el [selector de color](#elegir-el-color-de-un-equipo) |
| **Partido** | El selector, sin recuadro ni título de fila: al mejor de 3, al mejor de 5 o **Amistoso**. No se puede elegir un formato con el que el partido ya estaría decidido, ni pasar de un amistoso a otro formato si hay sets cortados o empatados o el partido está terminado. Debajo, en 3 y 5, el interruptor **Jugar todos los sets** (ver [Jugar todos los sets al anotar](#jugar-todos-los-sets-al-anotar)). En la misma lista, el interruptor **Fallo de saque**, activado de partida, muestra u oculta esos botones; es del dispositivo, como el tema: se recuerda para todos los partidos que se anoten en él y no cambia el partido |
| **Rotación** | **No**, **Con botón** o **Siempre visible** y, si no es **No**, de qué equipo: **Local** o **Visitante** (ver [Rotación de un equipo](#rotación-de-un-equipo)). Con **No**, lo registrado se conserva |
| **Punto de partida** | Plegado, como **Sets** y **Pausas**. Desde dónde se empezó a anotar (ver [Partido ya comenzado](#partido-ya-comenzado)). Sin nada anotado sale siempre; después, solo si se empezó en el set 2 o posterior |
| **Sets** | Plegado, como **Pausas**: se abre al tocar su título y siempre empieza cerrado. Para cada set, **Puntos** (1 o más), **Diferencia** (1 o más) y **T. muertos** (de 0 a 5). Los sets cerrados se ven, pero no se cambian. En un amistoso, una sola fila, **Todos los sets**, que vale para el set en curso y los siguientes |
| **Pausas** | Plegado: se abre al tocar su título y siempre empieza cerrado. **Tiempo muerto**, en segundos (de 10 a 300, 30 por defecto), y **Descanso**, en minutos (de 1 a 15, 3 por defecto): lo que duran las cuentas atrás |

- **Guardar** aplica todo a la vez; **Cancelar** no cambia nada. Con un valor no válido se explica cuál y no se guarda; si está en **Sets** o **Pausas**, el apartado se abre y se marca el campo.
- Las reglas nuevas valen para el set en curso y los siguientes. Nombres, colores y pausas no impiden **Rehacer**; un cambio de reglas, sí.
- Las pausas son de este partido: se guardan con él, también en la nube, y las usa quien [toma el control](#35-relevo-tomar-el-control) desde otro dispositivo. Si se cambian con una cuenta atrás en marcha, esta sigue con la duración nueva (a los 10 segundos de un tiempo muerto de 30, pasarlo a 60 deja 00:50). Los valores deben ser números enteros. No cambian el marcador, el vídeo del estudio ni lo que pasa a un proyecto, y un partido anotado antes de poder cambiarlas conserva 30 segundos y 3 minutos.

<img src="capturas/web-28-anotar-ajustes-pausas.png" width="250" alt="Ajustes del partido, con la rotación y Pausas abierto">
- Si con las reglas nuevas el set en curso ya se habría ganado antes (por ejemplo, va 22-18 y se pone a 21), se pregunta si **Mantener 22-18** o **Corregir a 21-18**. Mantener anota una corrección de marcador, que **Deshacer** quita; corregir borra lo anotado después de ganarse el set. En los dos casos se ofrece cerrarlo.
- Quien sigue el partido ve los cambios en pocos segundos.

#### Rotación de un equipo

Mientras se anota se puede llevar la rotación de **un** equipo, solo con dorsales, para verla en cualquier momento y analizarla después en las [estadísticas](#estadísticas-del-partido). Con cada punto se calcula sola: el equipo rota al ganar un punto sin tener el saque, y solo entonces. No cambia el marcador, y quien sigue el partido no la ve mientras se juega.

De qué equipo es se elige en **Rotación**, en el formulario de partido nuevo (**No**, **Local** o **Visitante**; la primera vez, **Local**, y después lo último elegido en el dispositivo), y se puede cambiar en los [ajustes](#ajustes-y-nombres). Un partido creado antes de existir esta opción sigue sin rotación hasta que se active ahí. Al [tomar el control](#35-relevo-tomar-el-control) desde otro dispositivo, sigue la misma rotación, en el punto en que estaba.

| Dorsales del set | Rotación | Cambio | Siempre visible |
|---|---|---|---|
| <img src="capturas/web-41-dorsales.png" width="200" alt="Ventana para poner los dorsales del set 1"> | <img src="capturas/web-42-rotacion.png" width="200" alt="Ventana de la rotación, con quien saca destacado y el líbero marcado"> | <img src="capturas/web-43-cambio.png" width="200" alt="Elegir quién entra en un cambio"> | <img src="capturas/web-44-rotacion-siempre-visible.png" width="200" alt="El campo junto a los puntos"> |

**Dorsales del set.** La ventana sale sola antes de cada set: al abrir el partido, a 0-0 o [ya comenzado](#partido-ya-comenzado), y al cerrar el descanso o acabar su cuenta atrás. También al activar la rotación o cambiar de equipo en los ajustes.

- El campo se ve desde detrás del equipo: la red arriba, las posiciones 4, 3 y 2 en la primera fila y 5, 6 y 1 (la del saque) en la segunda. Desde el segundo set salen escritos los dorsales con que empezó el anterior.
- **Líbero (opc.)** es su dorsal y, en **Entra por**, se marca a una persona o a dos en posiciones opuestas (1 y 4, 2 y 5 o 3 y 6).
- **Empezar set** los guarda y, tras el descanso, empieza el set con el saque de quien le toca por turno; un solo **Deshacer** vuelve al descanso. Con el set ya empezado el botón es **Guardar**, los dorsales son los de las posiciones de ese momento y la rotación cuenta desde ahí. La ventana lo recuerda: «Como están ahora en el campo: en la 1, quien saca.» o, si saca el otro equipo, «Como están ahora en el campo, antes de rotar: saca el rival.».
- **Sin rotación** la quita de este partido y la siguiente vez el formulario propone **No**.
- **×** o Escape cierran la ventana sin guardar. No vuelve a salir sola en ese set, se puede anotar igual y **Rotación** la abre otra vez.
- No se guarda nada incompleto o no válido: se dice qué falla y se marca el campo. «Falta un dorsal.» (o «Faltan N dorsales.»), «El 7 está repetido.», «Los dorsales deben ser números enteros entre 0 y 99.», «Indica por quién entra el líbero.», «El líbero puede entrar por dos personas como mucho.» o «Las dos personas por las que entra el líbero deben estar en posiciones opuestas.».

**Ventana de la rotación.** Sale sobre la zona del equipo y con su color: los seis dorsales en su sitio, quien saca relleno (nadie, si saca el rival) y el líbero con una **L**. Se cierra con **×**, con Escape o tocando fuera, y ese toque no suma ningún punto.

- El **líbero** entra y sale solo: está en el sitio de su persona en las posiciones 1, 5 y 6, salvo en la 1 cuando saca su equipo, y sale cuando a esa persona le toca la 4.
- **Cambio**: tocar un dorsal pregunta **¿Quién entra?**. Se elige entre los dorsales que el equipo ya ha usado en el partido y no están en el campo, o se escribe en **Otro** y se pulsa **Cambiar**. Si se toca al líbero, se avisa de que el cambio es de la persona a la que sustituye, y desde entonces entra por quien ha entrado. Un dorsal que ya está en el campo o el del líbero no se admiten. No se cuentan ni se limitan los cambios.
- **Rotar** y **Atrás** mueven al equipo una posición, por si la rotación se ha descuadrado, sin cambiar el marcador ni el saque y sin cerrar la ventana.
- **Editar dorsales** abre la ventana de los dorsales con los que hay ahora, para corregirlos.
- **Deshacer** quita, uno a uno, los dorsales, los cambios y las correcciones.

**Siempre visible** pone el campo en la zona del equipo, a la derecha de los puntos en vertical y debajo en horizontal. Es un solo botón: tocarlo abre la misma ventana. Esta elección es del dispositivo y se recuerda para todos los partidos.

#### Fin de set, descanso y fin de partido

| Set ganado | Descanso | Entre sets | Partido terminado |
|---|---|---|---|
| <img src="capturas/web-09-anotar-set-ganado.png" width="200" alt="Set ganado"> | <img src="capturas/web-10-dialogo-descanso.png" width="200" alt="Cuenta atrás del descanso"> | <img src="capturas/web-11-anotar-quien-saca.png" width="200" alt="Entre sets"> | <img src="capturas/web-14-anotar-partido-terminado.png" width="200" alt="Partido terminado"> |

1. Al alcanzar el set, se pregunta **¿Cerrar set?**, con quién lo gana y con qué resultado («Ibaiondo gana el set 25-23.»; con [todos los sets](#jugar-todos-los-sets-al-anotar), si es el que le da el partido, «Ibaiondo gana el set 25-23 y el partido.»). **Sí** lo cierra. **No**, como el **Cancelar** del resto de diálogos, es un botón con fondo azul suave, no un texto suelto. Con **No** (o Escape) queda sin cerrar, sin sumar más puntos: la pantalla indica quién lo ha ganado, con **Cerrar set** para confirmarlo y **Deshacer** para quitar el último punto. La pregunta vuelve a salir si se deshace y se vuelve a ganar (o se rehace), o al volver a abrir el partido.
2. Al cerrarlo aparece la cuenta atrás del **descanso** (3 minutos por defecto, o lo que indiquen los ajustes). Se puede cerrar y no vuelve a salir.
3. El siguiente set ya se muestra a 0-0, con el indicador de saque encendido en el equipo al que le toca por turno. Empieza al tocar el indicador apagado, que le da el saque al otro equipo, al anotar el primer punto o, si se lleva la [rotación](#rotación-de-un-equipo), con **Empezar set** en la ventana de los dorsales, que sale al cerrar el descanso.
4. Al terminar el partido, las zonas de los equipos dejan paso a la **ventana de fin de partido**: el título **Partido terminado** (o **Empate**, en un [amistoso](#amistoso-al-anotar) con los mismos sets) y, debajo, dos recuadros, cada uno del color de un equipo, con su nombre y sus sets ganados en grande, el ganador primero; debajo, los parciales de cada set en ese mismo orden (*25-20 / 23-25 / 25-18 / 25-21*); en un [partido ya comenzado](#partido-ya-comenzado) sin los puntos de los primeros sets, cada parcial lleva su número (*Set 1: sin datos / Set 2: 25-19 / Set 3: 25-21*). Bajo ella, **Estadísticas**, que abre la [pantalla de estadísticas](#estadísticas-del-partido), y **Compartir**, que abre el [menú «Compartir»](#compartir-imagen-pdf-e-historial). En la barra, **Deshacer**, que quita el cierre del último set y vuelve a la pantalla de anotar, y **Volver**. De la cabecera desaparece el recuadro **Resultado partido**, que ya está en la ventana; el resto se mantiene, con su **Compartir**. En horizontal, la ventana ocupa todo el ancho, **Deshacer** y **Volver** van en una fila debajo, en la parte inferior, y el título **Partido terminado** pasa a la franja de arriba, entre los botones de la izquierda y los de la derecha, en lugar del recuadro **Resultado partido**.

#### Partido ya comenzado

Para empezar a anotar con el partido en marcha, el formulario de partido nuevo tiene **El partido ya ha empezado**.

| Formulario | Punto de partida, en los ajustes | Dorsales con el set empezado |
|---|---|---|
| <img src="capturas/web-45-anotar-ya-comenzado.png" width="250" alt="Formulario con el partido ya empezado en el tercer set"> | <img src="capturas/web-46-ajustes-punto-de-partida.png" width="250" alt="Punto de partida en los ajustes del partido"> | <img src="capturas/web-47-dorsales-ya-comenzado.png" width="250" alt="Ventana de los dorsales con el set empezado"> |

Encendido, se indica:

- **Set en juego**: un botón por set o, en un amistoso, su número.
- **Puntos** y **Tiempos muertos ya pedidos** en ese set, de cada equipo. Salen a 0; al entrar en un campo se escribe encima.
- **Sets anteriores**, desde el set 2: **Con sus resultados** o **Solo cuántos ganó cada equipo**.
- **Saca ahora**: quién saca en ese momento.

Apagarlo empieza en el set 1 a 0-0, sin tener en cuenta lo escrito.

Se comprueba al pulsar **Empezar a anotar**. Si no puede ser, no se empieza: se dice el motivo, se marcan los campos y el foco va al primero. Por ejemplo, «Con un marcador inicial de 25-20 el set ya estaría terminado.», «Con 2-0 en sets, un partido al mejor de 3 ya estaría terminado.» (con **Jugar todos los sets** sí se puede) o «Indica los puntos de los sets anteriores o solo cuántos ganó cada equipo.». Si se cambia a un formato sin el set elegido, se avisa al momento: «El número de set debe estar entre 1 y 3.».

En los [ajustes](#ajustes-y-nombres), **Punto de partida** lo corrige:

- **Sin puntos, tiempos muertos ni cambios de saque anotados**, todo: el mismo interruptor y los mismos campos. Sirve también para un partido creado a 0-0 por error. Los dorsales puestos se conservan.
- **Con algo anotado**, solo los sets anteriores, si los hay. Lo anotado no cambia. No se guarda si con ellos el partido habría terminado antes de un set ya anotado.

La corrección la ve quien sigue el partido y no se quita con **Deshacer**. Tampoco se guardan unas reglas con las que el punto de partida no podría darse.

Un partido así se ve de esta forma:

- El marcador, los sets ganados, **Partidos anteriores**, **Histórico** y el resultado cuentan los sets anteriores, y cada set conserva su número real. **Deshacer** no pasa del punto de partida.
- En la ventana de fin de partido y en **Sets terminados** (al [seguirlo](#36-seguir-un-partido)), los sets anteriores de los que no se saben los puntos salen con su número y «Sin datos».
- En [Estadísticas](#estadísticas-del-partido), la imagen y el PDF, cada set anterior sale con su número, sus puntos si se saben y **Sin datos** en lugar de la cronología. El set en que se empezó a anotar, si no fue a 0-0, lleva **Empezado en 8-5**, su cronología arranca en ese tanteo en gris y no tiene duración. No hay duración total ni hora de inicio del partido: solo la fecha.

#### Jugar todos los sets al anotar

Para torneos en los que se juegan los tres (o cinco) sets aunque uno de los equipos ya haya ganado el partido, el interruptor **Jugar todos los sets** está en el formulario de partido nuevo y en los [ajustes del partido](#ajustes-y-nombres), solo al mejor de 3 o de 5; en un [amistoso](#amistoso-al-anotar) no se ofrece. Las reglas de cada set no cambian (el último, a 15).

<img src="capturas/web-31-anotar-todos-los-sets.png" width="250" alt="Anotar el set 3 con el ganador ya decidido">

- Cuando un equipo gana el set que le da el partido, la pregunta **¿Cerrar set?** dice «… gana el set 25-20 y el partido.». Al confirmarla hay descanso y se ofrece el set siguiente, como siempre.
- Desde que ese set está cerrado, bajo *En curso: Set 3* sale la línea **Ganador: Ibaiondo · queda 1 set** (o «quedan N sets»). **Deshacer** el cierre la quita.
- El partido termina, con su ventana de fin, al cerrar el último set, sin descanso: 3-0 o 2-1 al mejor de 3. El ganador es quien llegó antes a la mayoría.
- Se puede encender mientras el partido no haya terminado y apagar solo mientras ningún equipo tenga los sets necesarios. Si no se puede, el interruptor vuelve a su sitio y debajo se explica: «El partido ya tiene ganador: no se puede dejar de jugar todos los sets.» o «El partido ya ha terminado: para jugar todos los sets, deshaz antes el final del último set.». Pasar a **Amistoso** lo apaga.
- Quien lo sigue ve la misma línea del ganador en la cabecera, y en **Partidos anteriores** el partido sigue con **Continuar** y la línea «Ganador: … · queda 1 set» hasta que se cierra el último set.

#### Amistoso al anotar

Con **Se juega › Amistoso** no hay número de sets fijo ni set decisivo: todos los sets son a 25 con 2 de diferencia (se cambia en los ajustes) y el partido termina cuando la persona lo indica. En los partidos al mejor de 3 o de 5 nada cambia.

| ¿Partido terminado? | Empate |
|---|---|
| <img src="capturas/web-26-anotar-partido-terminado-pregunta.png" width="250" alt="Pregunta ¿Partido terminado?"> | <img src="capturas/web-27-anotar-empate.png" width="250" alt="Ventana de fin de partido con empate"> |

- **Cerrar set** aparece bajo **Deshacer** y **Rehacer** en cuanto hay algún punto, y pide confirmación con el marcador («¿Cerrar el set 18-15?»). Gana el set quien va por delante; con empate, el aviso dice «Se cerrará el set 20-20 en empate, sin ganador»: el set queda con su marcador, no suma a ningún equipo y cuenta como jugado en los parciales («Set 2: 20 – 20 · Empate»). Al llegar al objetivo con la diferencia se ofrece cerrarlo, como en los demás formatos.
- Al cerrar un set, se pregunta **¿Partido terminado?**, con **No** (también con Escape) y **Sí**. Con **No**, aparece la cuenta atrás del descanso y el siguiente set, a 0-0. Con **Sí**, el partido termina.
- Entre dos sets queda **Terminar partido**, que pide confirmación («El partido terminará con 1-1 en sets. «Deshacer» lo recupera.»).
- **Deshacer**, con la ventana de fin a la vista, quita el fin del partido y vuelve al descanso. La pregunta no sale otra vez.
- Gana quien tiene más sets. Con los mismos, el título de la ventana es **Empate**, con el local primero y cada equipo en su color. Lo mismo dicen **Estadísticas**, la imagen y el PDF, el texto del historial («… (empate)»), **Seguir** y la lista de **Partidos anteriores** («Empate 1–1»).

#### Estadísticas del partido

**Estadísticas**, en la ventana de fin de partido, abre una pantalla a la que se llega también desde el enlace para seguir el partido, ya terminado. Con el partido anotado en este dispositivo funciona sin conexión; al seguirlo, lee una vez el registro del partido en la nube, y si ya no está dice «Este partido ya no está disponible». Si no hay conexión, ofrece **Reintentar**.

<img src="capturas/web-32-estadisticas.png" width="250" alt="Estadísticas del partido">

| Elemento | Contenido |
|---|---|
| Barra | **Volver** (a la ventana de fin de partido), el título **Estadísticas** y, a la derecha, el icono de compartir, que abre el [menú «Compartir»](#compartir-imagen-pdf-e-historial) |
| Cabecera | A la izquierda, la fecha, la hora de inicio y la duración total del partido, en la hora de quien mira; en el centro, *Local* 0 - 3 *Visitante*, con cada cifra en un recuadro del color de su equipo. En pantallas estrechas, los datos van encima del resultado. Si el amistoso acabó en empate, el primer dato es **Empate** |
| Sets | Una tarjeta con todos los sets, uno debajo de otro. Cada uno lleva su número, su duración (del primer punto al cierre del set, sin contar el calentamiento ni el descanso) y, a la izquierda y fijo, su tanteo final en un recuadro de cada equipo |
| Cronología | A la derecha del tanteo final, dos filas, una por equipo. Cada punto es el tanteo de quien lo gana, en un recuadro de su color y en su fila, en el orden en que se jugaron; las rachas de un equipo muestran quién sacaba. Un tiempo muerto es un reloj, en un recuadro del color del equipo que lo pidió y en su fila, entre los dos puntos en que se pidió. Una corrección del marcador pone el tanteo corregido, en gris, en las dos filas |

Cuando la cronología de un set no cabe, se desliza en horizontal con el dedo mientras el tanteo final sigue a la vista; con el ratón, con la barra de desplazamiento. Los sets se recorren con el desplazamiento vertical de la página. Con el móvil en vertical caben menos puntos y se desliza igual. Los lectores de pantalla leen cada set como una tabla de dos filas, y cada reloj como «Tiempo muerto de» y el equipo.

**Fallos de saque y rotación.** Solo si el partido los tiene registrados; sin ellos, la pantalla es la de siempre. Los dos se anotan en la [pantalla de anotar](#33-pantalla-de-anotar).

<img src="capturas/web-50-estadisticas-rotacion.png" width="250" alt="Fallos de saque y rotación del partido entero">

- **Fallos de saque.** Si hay alguno en el partido, debajo de la cronología de cada set van los de cada equipo, con su nombre y la cifra en su color, aunque en ese set sean cero.
- **Rotación y saque.** Si se han puesto dorsales, cada set lleva un apartado plegado **Rotación y saque**, con una tabla por equipo con rotación. Cada fila es el dorsal que estaba en la posición 1: en **En su rotación**, los puntos ganados y perdidos, sacando o recibiendo; en **Al saque**, los ganados, los perdidos, la mejor racha de ganados seguidos y los fallos. La racha se corta al perder un punto, al cambiar de set o si cambia quien saca. No cuentan los puntos anotados sin dorsales ni las correcciones del marcador.
- **Partido.** Con varios sets, una segunda tarjeta, debajo, suma los fallos y las tablas; la mejor racha es la mayor de los sets. Con un solo set no sale, y su apartado se ve abierto.

La imagen y el PDF no llevan estos datos.

#### Compartir imagen, PDF e historial

**Compartir**, en la ventana de fin de partido y en **Estadísticas**, abre una hoja con tres opciones y, separado, **Cancelar** (o un toque fuera de la hoja). En el móvil sube desde abajo; en el ordenador va centrada.

<img src="capturas/web-33-menu-compartir.png" width="250" alt="Hoja Compartir">

| Opción | Qué hace |
|---|---|
| **Compartir imagen** (cámara) | Una imagen PNG apaisada, en el tema de la ventana desde la que se abre **Compartir** (fondo gris claro y tarjeta blanca si está en claro; fondo negro y tarjeta oscura si está en oscuro): arriba, la fecha, la hora de inicio, la duración y el resultado con los sets de cada equipo en su color (y «Empate» debajo, si lo hay); debajo, todos los sets completos, como en **Estadísticas** pero sin deslizar; al pie, el símbolo de Rotamos y «Marcador · Rotamos» |
| **Compartir PDF** (documento) | Un PDF A4 en blanco: el título «Marcador · Rotamos», la fecha, la hora y la duración; una tabla con el color, el nombre, los sets ganados y los puntos de cada set de cada equipo (con «Empate» junto a la fecha si lo hay); y, por set, «Set N · duración» y su cronología en tablas de dos filas de hasta 22 columnas. Una tabla que no cabe pasa entera a la página siguiente. Al pie de cada página, el símbolo de Rotamos, «Marcador · Rotamos», `marcador.rotamos.es` y el número de página. Los nombres con letras que la fuente del PDF no tiene (por ejemplo, *Ł*) salen con «?»; en la imagen salen bien |
| **Compartir historial** (enlace) | El enlace para seguir el partido, `…/v/<código>`, con el texto «Resultado del partido *Local* – *Visitante*: *enlace*» (con «(empate)» tras los nombres, si lo hay). Al abrirlo se ve la ventana de fin de partido, con **Estadísticas**. En el ordenador, el enlace se copia y la opción dice «Enlace copiado». Si el partido aún no ha llegado a la nube, está apagado y dice «Sin conexión» |

La imagen toma el tema al abrir la hoja: cambiarlo después no altera una imagen ya preparada. El PDF es siempre en blanco. La imagen y el PDF se crean en el dispositivo al abrir la hoja (mientras, su opción dice «Preparando…» y está apagada) y no se envían a ningún servidor. En el móvil se abre el menú de compartir del sistema con el archivo; en el ordenador, o si el navegador no puede compartir archivos, se descarga, con el nombre «AAAA-MM-DD Local - Visitante» y la extensión `.png` o `.pdf`. Con el partido anotado en este dispositivo funcionan sin conexión. Al seguir el partido, salen del registro de la nube, que se lee una vez al verlo terminado; si no se ha podido leer, la opción dice «Sin conexión».

#### Sin conexión

Se sigue anotando y se muestra «Sin conexión». Los cambios quedan guardados y se envían solos al volver la red. Una red que no responde (conectada pero sin dejar pasar nada) se trata igual: si la nube no contesta en 10 segundos, sale «Sin conexión» y se reintenta.

También sale si la nube rechaza el partido por un límite de uso, y se reintenta solo. Los límites son de 10 partidos nuevos por hora y 900 envíos o relevos por hora desde una misma conexión (un dispositivo envía como mucho uno por punto), 50 partidos nuevos al día en toda la web (los que crea la aplicación de un club se cuentan aparte) y 96 KB por partido (uno de cinco sets ocupa unos 45 KB). Las direcciones IPv6 de una misma red cuentan como una sola conexión.

<img src="capturas/web-13-anotar-sin-conexion.png" width="280" alt="Aviso de sin conexión">

La web también **se abre sin conexión** una vez visitada con red en ese navegador: si el móvil cierra la pestaña o se recarga en el pabellón sin cobertura, se abren la portada, «Anotar un partido en directo» y la pantalla de anotar, el partido sigue en **Partidos anteriores** con **Continuar** y lo anotado se envía al volver la red. Con red, la página se pide primero a internet; si no contesta en 3 segundos, se abre la copia guardada. Seguir un partido y lo que pide la nube (importar, el código, eliminar) siguen necesitando conexión. Solo en la web: el programa de Windows no lo usa.

Otros avisos de esta pantalla:

- «No se ha podido guardar en este dispositivo…»: se reintenta con el siguiente cambio.
- «Enlace no válido, o partido caducado»: la nube no acepta el partido (lo borró por llevar 30 días sin cambios, o el enlace no es el suyo). Se sigue guardando en el dispositivo, pero ya no se envía.
- «El partido es demasiado grande para enviarlo»: el registro pasa del tamaño que admite la nube (96 KB, muy por encima de un partido de cinco sets). Se puede seguir anotando y se guarda en el dispositivo, pero ya no se envía.

### 3.4 Compartir el partido

<img src="capturas/web-12-dialogo-compartir.png" width="280" alt="Diálogo para compartir">

| Bloque | Contenido | Para quién |
|---|---|---|
| **Para seguirlo** | Código de 6 caracteres y enlace | Quien quiera ver el marcador. No permite anotar |
| **Para tomar el relevo** | Enlace de edición | Solo para quien vaya a seguir anotando. Sin él no se puede relevar |

Cada enlace tiene **Copiar** y, si el navegador lo admite, **Compartir** (con las aplicaciones del móvil). Sin conexión todavía no hay código: aparece en cuanto la hay.

El **Compartir** del enlace para seguir manda el mensaje «Sigue el partido *Local* – *Visitante*: *enlace*», con los nombres que tenga el partido en ese momento y el enlace una sola vez (así WhatsApp no lo repite); el del enlace de relevo manda solo el enlace. **Cerrar** va centrado al pie del diálogo.

### 3.5 Relevo: tomar el control

Solo anota un dispositivo a la vez. Quien abre en otro el enlace de edición de un partido ya empezado ve:

| Tomar el control | Tras el relevo | Dispositivo anterior |
|---|---|---|
| <img src="capturas/web-17-tomar-el-control.png" width="250" alt="Tomar el control"> | <img src="capturas/web-18-anotar-tras-relevo.png" width="250" alt="Anotando tras el relevo"> | <img src="capturas/web-19-control-perdido.png" width="250" alt="Control perdido"> |

- **Tomar el control** continúa desde lo que tiene la nube. **Cancelar** vuelve a la portada.
- Al entrar se indica la hora del último cambio en la nube, para comprobar que no falta nada.
- El dispositivo anterior pasa a solo lectura, avisa de los cambios sin enviar que se descartan y ofrece **Seguir el partido** o **Volver a tomar el control**.
- Un enlace incorrecto o de un partido borrado se explica al abrirlo, sin ofrecer **Tomar el control**.
- La primera vez que se abre el enlace en un dispositivo hace falta conexión; sin ella se explica y se puede **Reintentar**.

#### Partido preparado por el club

La aplicación de un club puede crear el partido y dar su enlace de edición. Mientras nadie lo haya empezado, el enlace abre el [formulario de partido nuevo](#32-anotar-un-partido-en-directo-formulario) con los datos del club puestos, sin la lista de partidos anteriores.

| Formulario con los datos puestos | Otra persona se adelanta | Sin conexión |
|---|---|---|
| <img src="capturas/web-51-partido-preparado.png" width="250" alt="Formulario con los equipos puestos"> | <img src="capturas/web-52-otra-persona-se-adelanta.png" width="250" alt="Tomar el control cuando otra persona ya ha empezado"> | <img src="capturas/web-53-partido-preparado-sin-conexion.png" width="250" alt="Aviso de que hace falta conexión, con Reintentar"> |

- Salen puestos los nombres, los colores, a cuántos sets se juega y **Jugar todos los sets**. Todo se puede cambiar. Se elige quién saca, la rotación y, si hace falta, [El partido ya ha empezado](#partido-ya-comenzado).
- **Empezar a anotar** da el control a este dispositivo y abre la pantalla de anotar, con el mismo código y el mismo enlace. Necesita conexión: sin ella lo avisa, conserva lo escrito y se puede volver a pulsar.
- **‹ Volver** no cambia nada: el partido sigue sin empezar y otra persona puede abrirlo igual.
- Si otra persona empieza mientras tanto, al pulsar **Empezar a anotar** no se borra lo que lleva anotado: sale **Tomar el control**, con «Otra persona ha empezado a anotar este partido.».
- Quien ya lo anota y vuelve a abrir el enlace en el mismo dispositivo va directamente a la pantalla de anotar.

### 3.6 Seguir un partido

| En juego | Terminado |
|---|---|
| <img src="capturas/web-15-seguir-en-juego.png" width="280" alt="Seguir un partido en juego"> | <img src="capturas/web-16-seguir-terminado.png" width="280" alt="Seguir un partido terminado"> |

Es de solo lectura y no necesita cuenta. Como la de anotar, se ve en claro salvo que se elija oscuro.

| Elemento | Contenido |
|---|---|
| **‹ Inicio** | Vuelve a la portada |
| Cabecera | Mientras se juega, set en juego o terminado, sets ganados (**Sets** y un recuadro del color de cada equipo, en el orden de las zonas) y antigüedad de los datos («Actualizado hace…») |
| Luna / sol | A la derecha de la cabecera. Cambia entre claro y oscuro |
| Zonas de equipo | Nombre, puntos, marcas de tiempos muertos (un reloj y un círculo por cada uno permitido en el set, relleno si se ha pedido) y **Saque**. Sobre un color claro, todo va en negro, también el borde y la pastilla de quien saca |
| Pie | **Sets terminados**, mientras se juega; un set empatado de un amistoso dice «Empate» en lugar del equipo ganador, y uno anterior a lo anotado del que no se saben los puntos, «Sin datos» (ver [partido ya comenzado](#partido-ya-comenzado)) |

Con [todos los sets](#jugar-todos-los-sets-al-anotar), la cabecera muestra bajo el set «Ganador: … · queda 1 set» desde que un equipo tiene los sets necesarios, y el partido no se da por terminado hasta que se cierra el último.

Con el partido terminado, en lugar de las zonas y del pie se ve la misma **ventana de fin de partido** que al anotar, y la cabecera ya no lleva el set ni los sets ganados. **Estadísticas** abre la [pantalla de estadísticas](#estadísticas-del-partido) y su **Volver** regresa a esta ventana; **Compartir** abre el mismo [menú](#compartir-imagen-pdf-e-historial) que al anotar. El enlace que se pasó durante el partido sirve así para ver después el resultado, mientras el partido siga en la nube.

Un amistoso se ve como los demás, sin decir a cuántos sets se juega; al terminar con los mismos sets, la ventana dice **Empate**.

Se actualiza solo cada 4 segundos (cada 30 con el partido terminado). Si falla la conexión, lo avisa y reintenta; una consulta que no se contesta en 10 segundos cuenta como fallo de conexión. Con la pestaña en segundo plano no consulta la nube y, al volver a ella, actualiza enseguida.

### 3.7 Mensajes

| Código no encontrado | Código no válido | Partido que no está en el dispositivo |
|---|---|---|
| <img src="capturas/web-22-codigo-no-encontrado.png" width="250" alt="Partido no encontrado"> | <img src="capturas/web-23-codigo-no-valido.png" width="250" alt="Código no válido"> | <img src="capturas/web-24-partido-no-guardado.png" width="250" alt="Partido no guardado"> |

Los tres ofrecen **Volver al inicio**. Los dos primeros llevan un título («Partido no encontrado», «Código no válido»), que es lo que anuncia un lector de pantalla al abrirlos.

#### Página no encontrada

Una dirección de la web publicada que no existe (`https://marcador.rotamos.es/partido-que-no-existe`, a cualquier profundidad) muestra una página propia, en español y con el aspecto de la web, claro u oscuro según el sistema: el logotipo de Rotamos y **Marcador**, «Página no encontrada» y «Esta dirección no existe en Marcador. Te llevamos a la portada en unos segundos.».

| Claro | Oscuro |
|---|---|
| <img src="capturas/web-35-pagina-no-encontrada.png" width="250" alt="Página no encontrada, en claro"> | <img src="capturas/web-36-pagina-no-encontrada-oscuro.png" width="250" alt="Página no encontrada, en oscuro"> |

**Ir a la portada** abre la portada enseguida; si no se pulsa, a los 5 segundos se abre sola (también sin JavaScript). La respuesta sigue siendo un 404 y no la indexan los buscadores. Las rutas de `/api/` no cambian: siguen respondiendo en JSON.

#### Versión nueva

Cuando se publica una versión nueva de la web, la siguiente vez que se abre (o al volver a la pestaña) aparece abajo «Hay una versión nueva» con **Actualizar**, que la carga. Mientras no se pulsa, se sigue usando la anterior; no se recarga sola. En la pantalla de anotar no aparece: espera a que se salga de ella, para no interrumpir un partido.

<img src="capturas/web-37-aviso-version-nueva.png" width="280" alt="Aviso de versión nueva en la portada">

### 3.8 Biblioteca de patrocinadores

Los patrocinadores de un club o torneo se guardan una sola vez, aparte de los proyectos, para usarlos en cualquiera. La pantalla se abre con **Patrocinadores**, en la portada de la web y en el inicio del programa de Windows (§[4.2](#42-inicio)), siempre que la biblioteca tenga algún patrocinador; si está vacía, se llega a ella desde **Patrocinadores** de un proyecto, con **Añadir el primero**. Es la misma en las dos, con su propia biblioteca en cada una. Se ve en claro u oscuro, en vertical y en horizontal, y se maneja con el teclado.

| Biblioteca | Nombre repetido al importar |
|---|---|
| <img src="capturas/web-29-patrocinadores-biblioteca.png" width="280" alt="Biblioteca con dos patrocinadores"> | <img src="capturas/web-30-patrocinadores-repetido.png" width="280" alt="Aviso de un nombre repetido"> |

| Elemento | Función |
|---|---|
| **‹ Volver** | Vuelve a la portada |
| **Añadir patrocinador** | Formulario con **Nombre** (hasta 60 caracteres), **Lema (opcional)** (hasta 80) y **Logo** (PNG, JPEG, WebP o SVG, hasta 10 MB). El logo se valida como un escudo: se mira el contenido y no la extensión, y de un SVG solo se guarda la imagen, nunca su código. Sin nombre, con un logo que no es una imagen o con uno dañado, se explica bajo el formulario y no se guarda nada |
| Lista | Un patrocinador por fila, por orden alfabético, con su logo sobre un fondo de cuadros para ver las transparencias, su nombre y su lema |
| **Editar** | Lleva el patrocinador al formulario, ahora **Editar «nombre»**. Si no se elige un logo nuevo, se conserva el actual. **Guardar cambios** o **Cancelar** |
| **Quitar** | Pide confirmar. Si lo usan proyectos, dice cuántos y recuerda que **conservan su propia copia**: quitar o editar un patrocinador de la biblioteca no cambia ningún proyecto |
| **Exportar** | Guarda toda la biblioteca en un archivo `Patrocinadores AAAA-MM-DD.patrocinadores.zip`: en la web se descarga; en Windows se elige dónde guardarlo. Sin patrocinadores, no se puede |
| **Importar patrocinadores (archivo ZIP)** | Añade los de un archivo exportado en otra instalación, de la web o del programa. Un archivo que no es una biblioteca, está dañado, es de una versión posterior o lleva un logo no válido se rechaza con su motivo y la biblioteca no cambia |

Al importar, un patrocinador con el mismo nombre que otro de la biblioteca (sin distinguir mayúsculas ni acentos) no se duplica sin más: un aviso pregunta **Sustituir** (toma el logo y el lema del archivo y conserva el patrocinador de la biblioteca, para que los proyectos que lo usan puedan actualizarse) o **Conservar los dos**. **Cancelar** deja la biblioteca como estaba, aunque ya se hubiera aceptado algún otro.

La biblioteca vive en el navegador (en Windows, en el de la ventana del programa). Si se borran los datos del navegador, se pierde: **Exportar** sirve de copia de seguridad.

---

## 4. Programa de Windows

### 4.1 Ventana y elementos comunes

![Ventana principal](capturas/exe-00-ventana-principal.png)

- Una sola ventana, titulada **Marcador**, de 1280 × 860 al abrir y como mínimo 400 × 500. Abrir el programa otra vez trae al frente la que ya está abierta y no abre otra, para que dos ventanas no sobrescriban el mismo proyecto.
- La cabecera es translúcida y se queda fija arriba al desplazarse. Dentro de un proyecto tiene:

| Elemento | Función |
|---|---|
| **Marcador** (logotipo), a la izquierda | Vuelve al inicio |
| Nombre del partido y **lápiz**, a la derecha | Cambia el nombre allí mismo, en un campo como los demás (fondo, línea fina azul y anillo al escribir, de unos 16 caracteres como mínimo): Intro guarda, Esc cancela; un nombre vacío no se admite |
| **‹ Volver** | Vuelve al inicio |
| Secciones | **Partido, Equipos, Marcador, Cronología, Diseño, Vídeo**, como un control segmentado bajo el nombre, con la actual resaltada. No hay sección **Sets**: una dirección guardada de la antigua (`#/proyecto/<id>/sets`) abre **Partido**. Se puede pasar de una a otra en cualquier orden. Si la ventana es estrecha, se desplaza en horizontal hasta la sección actual |

- Al pie de las pantallas de un proyecto, una **barra de estado** discreta muestra:

| Elemento | Qué dice |
|---|---|
| Guardado | **Guardado**, **Guardando…** o, en un proyecto nuevo que aún no se ha cambiado, **Sin cambios** |
| Vídeo | Mientras se genera, la fase, el porcentaje y el tiempo restante, desde cualquier sección o proyecto, y, si hay otros esperando, **· 2 en cola**; con la cola en pausa, **Vídeo · 2 en pausa**. Después, **Vídeo terminado**, **Vídeo cancelado** o **No se ha podido generar el vídeo**, el del último vídeo de la cola. Es un botón: abre el panel [Trabajos pendientes](#trabajos-pendientes) |
| Versión | A la derecha, con su fecha. En ventanas de menos de 600 px de ancho no se muestra |

![Edición del nombre en la cabecera](capturas/exe-09-cabecera-editar-nombre.png)

- **Todo se guarda solo.** No hay botón de guardar. Los valores no válidos se explican y se conserva el anterior.

Si no se puede escribir en el disco, la barra de estado lo dice en naranja («No se han podido guardar los últimos cambios. Exporta el proyecto para no perderlos.») con **Reintentar**, y al cerrar se pide confirmación:

| No se puede guardar | Cerrar con cambios sin guardar |
|---|---|
| ![Aviso de que no se puede guardar](capturas/exe-48-aviso-no-se-puede-guardar.png) | ![Confirmación para cerrar sin guardar](capturas/exe-49-dialogo-cerrar-sin-guardar.png) |

### 4.2 Inicio

Es la portada del programa. **Nuevo proyecto** es el botón azul relleno; **Importar proyecto** y **Abrir proyecto existente**, azul claro, despliegan su contenido pegado a ellos y en su mismo color, de uno en uno. En una ventana ancha los tres van en fila (cuatro cuando hay «N vídeos en cola», todos del mismo ancho) y lo desplegado ocupa todo el ancho bajo su botón, sin recortes en la unión. Los campos de texto de **Importar proyecto** llevan la línea fina azul de los demás campos. Al pie se ve la versión y su fecha. Sigue el tema claro u oscuro del sistema.

![Inicio](capturas/exe-01-inicio.png)

Bajo los tres botones, **Patrocinadores** abre la [biblioteca de patrocinadores](#38-biblioteca-de-patrocinadores). Solo se ve si la biblioteca tiene algún patrocinador (en las capturas, vacía); con la biblioteca vacía se llega a ella desde **Patrocinadores** de un proyecto, con **Añadir el primero**.

Si hay vídeos generándose o esperando, junto a **Nuevo proyecto** aparece un botón («Generando un vídeo», «3 vídeos en cola») que abre el panel [Trabajos pendientes](#trabajos-pendientes); si solo quedan terminados, dice «Ver los vídeos generados». Sin ningún trabajo, el botón no aparece. Tras cerrar el programa con vídeos pendientes, al volver a abrirlo dice «3 vídeos en pausa» (ver [Cerrar y reanudar la cola](#cerrar-y-reanudar-la-cola)).

| Con vídeos en cola | Con vídeos en pausa |
|---|---|
| ![Inicio con vídeos en cola](capturas/exe-68-inicio-con-cola.png) | ![Inicio con vídeos en pausa](capturas/exe-69-inicio-con-cola-en-pausa.png) |

#### Nuevo proyecto

Abre directamente la sección **Partido** con el nombre «Partido sin nombre» seleccionado. El proyecto no se guarda hasta que se cambia algo.

#### Importar proyecto

![Importar proyecto](capturas/exe-03-importar.png)

**Desde un archivo ZIP** (exportado antes): al elegirlo se importa y se abre. Si ese proyecto ya existe, se pregunta qué hacer:

![El proyecto del ZIP ya existe](capturas/exe-43-dialogo-zip-conflicto.png)

Si trae patrocinadores que no están en la [biblioteca](#38-biblioteca-de-patrocinadores), un aviso los nombra y ofrece **Añadir a la biblioteca** o **Ahora no**. El proyecto los conserva en los dos casos. Si ya hay uno con el mismo nombre, se pregunta **Sustituir** o **Conservar los dos**:

![Patrocinadores que no están en la biblioteca](capturas/exe-72-dialogo-patrocinadores.png)

**Partido anotado en directo** (anotado en la web; necesita internet):

1. En **Código o enlace del partido** se escribe el código o se pega el enlace para seguirlo (`/v/<código>` o `#/ver/<código>`) y se pulsa **Buscar**.
2. Se muestran los equipos, los sets ganados, si ha terminado y el resultado de cada set.
3. Se elige **El partido entero, en un proyecto** o **Sets por separado, un proyecto por set** (marcando cuáles).
4. **Importar**. Con un proyecto se abre; con varios aparecen en la lista, nombrados «Local - Visitante · Set N».

El formato y las reglas de cada set llegan como estén en los ajustes del partido anotado.

| Partido encontrado | Importar por sets |
|---|---|
| ![Partido encontrado por código](capturas/exe-36-importar-codigo-encontrado.png) | ![Elegir sets](capturas/exe-37-importar-por-sets.png) |

Si ya se había importado, se puede **Reemplazar** (se pierden los cambios hechos en el programa) o **Guardar como copia**:

![Partido ya importado](capturas/exe-39-dialogo-ya-importado.png)

Mensajes posibles: texto que no es un código ni un enlace, enlace para anotar (no sirve para importar), sin conexión, partido no encontrado, servidor que no responde y ningún set elegido. Si el partido aún se está anotando, se avisa de que se importa lo anotado hasta ese momento.

![Texto no válido](capturas/exe-35-importar-codigo-no-valido.png)

#### Abrir proyecto existente

| Sin proyectos | Con proyectos |
|---|---|
| ![Lista vacía](capturas/exe-02-inicio-sin-proyectos.png) | ![Lista de proyectos](capturas/exe-38-lista-proyectos.png) |

Los proyectos son filas de una lista, ordenadas por la última modificación, con nombre, fecha, competición, categoría y sus botones.

| Botón | Función |
|---|---|
| **Abrir** | Abre el proyecto en **Partido** |
| **Duplicar** | Crea una copia con «(copia)» en el nombre. Sirve para partidos grabados en varios vídeos |
| **Exportar ZIP** | Guarda una copia (sin el vídeo) donde se elija. Nombre propuesto: `AAAA-MM-DD Nombre.zip` |
| **Eliminar** | Borra el proyecto tras confirmar. No se puede deshacer |

| Copia guardada | Proyecto incompleto | Eliminar |
|---|---|---|
| ![ZIP exportado](capturas/exe-40-lista-zip-exportado.png) | ![Exportar un proyecto incompleto](capturas/exe-41-dialogo-exportar-incompleto.png) | ![Confirmar la eliminación](capturas/exe-42-dialogo-eliminar-proyecto.png) |

Un proyecto dañado, o de una versión posterior, se señala sin borrarlo; los demás siguen funcionando:

![Proyecto dañado](capturas/exe-50-lista-proyecto-danado.png)

### 4.3 Partido

Datos del partido y su formato, en listas agrupadas: una fila por dato, con la etiqueta a la izquierda y el campo a la derecha (debajo, si no caben). Todo campo en el que se escribe lleva una línea fina azul en reposo (el color del foco), para que se vea dónde escribir; los desplegables, interruptores, casillas, colores y archivos no la llevan, ni los campos desactivados. Los títulos de cada grupo y las etiquetas sobre un campo van en un gris más oscuro que el de los textos de nota.

| Proyecto nuevo | Completo |
|---|---|
| ![Partido nuevo](capturas/exe-04-partido-nuevo.png) | ![Partido completo](capturas/exe-05-partido-portada.png) |

| Campo | Notas |
|---|---|
| **Nombre del partido** | Obligatorio. Da nombre al vídeo. Va en su propia línea, debajo de la etiqueta y a todo el ancho del grupo |
| **Fecha, Hora, Lugar, Competición, Categoría** | Opcionales. Salen en la portada. Los campos de fecha y de hora miden lo mismo, lo justo para una fecha (`dd/mm/aaaa`) y el icono del selector. **Lugar, Competición** y **Categoría** también miden lo mismo (lo que deja libre la etiqueta más larga, «Competición») |
| **Texto libre para la portada** | Opcional, una línea |
| **Formato** | Control segmentado, **Se juega al**: **Mejor de 3 sets**, **Mejor de 5 sets** (5 al crear) o **Amistoso**. Al pasar a un amistoso se conserva la regla del primer set para todos. Si el formato no es compatible con el estado inicial (ver [Inicio de set](#inicio-de-set)), se explica y no se cambia: antes del primer set, el aviso añade «Ajústalo antes en Marcador, en «El vídeo no comienza con el principio del partido».»; con algún set empezado, solo da el motivo. Debajo, en el mismo recuadro, las reglas (ver más abajo) |

**Reglas, en el recuadro Formato**: bajo el selector, el interruptor **Según reglas oficiales**, marcado al crear. Marcado, debajo se lee en gris «Sets a 25 puntos, salvo el último, a 15, siempre con diferencia de 2. Dos tiempos muertos por set y equipo.» (en un **Amistoso**, «Sets a 25 puntos con diferencia de 2; el partido termina cuando se indique. Dos tiempos muertos por set y equipo.») y no hay ningún campo de reglas. Un proyecto cuyas reglas no son las oficiales del formato (por ejemplo, el último set a 25) o que juega todos los sets se abre con el interruptor desmarcado y sus valores a la vista.

| Reglas propias | Jugar todos los sets |
|---|---|
| ![Formato con reglas propias](capturas/exe-10-sets.png) | ![Formato con Jugar todos los sets](capturas/exe-76-sets-todos-los-sets.png) |

| Campo, al desmarcarlo | Notas |
|---|---|
| **Jugar todos los sets** | Desmarcado de partida. Ver más abajo. No aparece en un amistoso |
| **Puntos set normal** | Todos los sets salvo el último (el decisivo); en un amistoso, todos. 25 de partida |
| **Puntos último set** | El decisivo: el 3.º al mejor de 3, el 5.º al mejor de 5. 15 de partida. No aparece en un amistoso |
| **Diferencia puntos para ganar set** | La misma en todos los sets. 2 de partida |
| **Número tiempos muertos** | Por set y equipo, los mismos en todos los sets, de 0 a 5. 2 de partida |

- Desmarcar el interruptor no cambia nada: los campos salen con los valores guardados, y cada cambio válido se guarda al momento. Si un proyecto anterior tenía sets normales con puntos distintos, se muestran los del set 1 y, al cambiar cualquier campo, todos los sets normales los toman.
- Volver a marcarlo restablece las reglas oficiales y quita **Jugar todos los sets**. Si el partido ya tiene ganador y juega todos los sets, se rechaza («El partido ya tiene ganador: no se puede dejar de jugar todos los sets.») y el interruptor sigue desmarcado.
- Con un valor no válido (vacío, 0 en los puntos o en la diferencia, más de 5 tiempos muertos), el aviso aparece al pie del recuadro, el campo se marca en rojo y las reglas guardadas no cambian. Si las reglas nuevas no son compatibles con el estado inicial, se explica también ahí y no se guardan.
- **Jugar todos los sets** (solo al mejor de 3 o de 5): las reglas de cada set no cambian, pero el partido no termina hasta que se cierra el último set, aunque un equipo ya haya ganado los necesarios; el resultado final cuenta todos los sets jugados. Con esta opción, **El vídeo no comienza con el principio del partido** (en **Marcador**, antes del primer set) admite empezar en el último set con un 2-0 (o 3-0 al mejor de 5) en los sets anteriores, que sin ella se rechaza porque el partido ya habría terminado. Se puede activar mientras el partido no haya terminado («El partido ya ha terminado: para jugar todos los sets, deshaz antes el final del último set.») y apagar solo mientras ningún equipo tenga los sets necesarios («El partido ya tiene ganador: no se puede dejar de jugar todos los sets.»); en ambos casos el interruptor vuelve a su sitio y el aviso queda al pie del recuadro. Al pasar a **Amistoso** la opción se pierde, y al volver está apagada; entre 3 y 5 se conserva.
- No se piden la duración de los tiempos muertos ni el tiempo entre sets: el vídeo no los usa.

### 4.4 Equipos

Dos columnas, una por equipo (una bajo otra en una ventana estrecha), con los grupos **Nombres**, **Escudo**, **Colores** y **Alineación**. El escudo va justo bajo los nombres para que, al cargarlo, los colores se precarguen y se puedan cambiar después.

| Sin rellenar | Completo |
|---|---|
| ![Equipos por defecto](capturas/exe-07-equipos-vacio.png) | ![Equipos con escudos, sus colores y la paleta «Sugerencias»](capturas/exe-08-equipos.png) |

| Campo | Notas |
|---|---|
| **Nombre** y **Abreviatura** | Obligatorios, de hasta 100 caracteres. Sus campos miden lo mismo y empiezan y terminan en el mismo punto |
| **Nombre corto para marcador (opc.)** | Opcional, de 3 caracteres como máximo. Su campo, estrecho, va en la misma línea que la etiqueta. Un nombre corto guardado con más de 3 caracteres se conserva y se muestra entero en el marcador hasta que se edite; al editarlo ya no se puede alargar |
| **Escudo** | PNG, JPEG, WebP o SVG, hasta 10 MB. Sin escudo se muestra el selector de archivos. Con escudo desaparece el selector y quedan la vista previa y, debajo, **Quitar escudo** (en rojo) y **Cambiar escudo** (con el icono de una foto), del mismo tamaño; **Tomar colores del escudo** va encima y solo aparece si se han cambiado los colores precargados. Quitar el escudo no cambia los colores |
| **Colores** | Principal, secundario y texto. Con escudo, debajo, **Sugerencias**: hasta seis colores del escudo, de más a menos representativos, y a cuál se aplican (**Principal**, **Secundario** o **Texto**; principal si no se elige otro). Un toque, o las flechas, aplica el color; cada muestra se anuncia con su código |
| **Alineación** | En su recuadro blanco desde el principio, aunque aún no haya nadie, con **Añadir a la alineación** dentro. Hasta 14 personas: dorsal (0–99, sin repetir en el equipo), nombre (opcional, hasta 100 caracteres), **Capitán/a** (una por equipo) y **Líbero**, como interruptores. Se ordena con ↑ ↓ y se borra con **Quitar** |

Mientras la alineación no sea válida se explica el motivo y se conserva la última válida.

**Colores sugeridos por el escudo.** Al cargar o sustituir un escudo, o con **Tomar colores del escudo**, los colores del equipo se rellenan con los del escudo:

- **Principal**: el color más representativo. No cuenta lo transparente ni un fondo liso que llegue a los bordes (el blanco de un JPEG), salvo que el escudo no tenga otro color. Un color vivo pequeño puede adelantar a un gris grande.
- **Secundario**: otro color del escudo que se distinga del principal; si no hay, blanco o negro.
- **Texto**: blanco o negro, el que mejor se lea sobre el principal.

Si el otro equipo ya tiene escudo o colores propios y el principal sugerido se le parece, se usa el siguiente color del escudo que se distinga (el sugerido pasa a secundario); si no hay ninguno, el sugerido se aclara u oscurece hasta distinguirse. Solo cambia el equipo del escudo.

Los colores aparecen sin aviso ni **Deshacer**; el cálculo puede tardar un instante. Se pueden cambiar después y el escudo no vuelve a cambiarlos. **Tomar colores del escudo** solo se ofrece cuando los colores ya no son los que dejó el escudo (porque se han cambiado a mano, o en un proyecto anterior); al usarlo vuelve a desaparecer.

Si los principales de los dos equipos se parecen, por elegirlos a mano o en un proyecto anterior, arriba se avisa «Los colores de los equipos se parecen.» con **Diferenciar**, que cambia los del equipo B: con su escudo, como al cargarlo; sin escudo, aclarando u oscureciendo su principal. Abrir un proyecto anterior no cambia sus colores.

### 4.5 Marcador

Panel para anotar el partido sobre el vídeo: arriba el vídeo sobre el [escenario](#escenario) y debajo la consola, con los dos equipos y los botones que corrigen.

#### Escenario

El vídeo del reproductor y las vistas previas del diseño y de la portada se muestran sobre un fondo oscuro con cuadrícula de transparencia, en cualquier modo de Windows. Arriba a la izquierda, una etiqueta dice de dónde viene el partido:

| Etiqueta | Cuándo |
|---|---|
| **● EN DIRECTO** (punto rojo) | El proyecto se importó de un partido en directo que aún no había terminado: el partido entero sin ganador, o el set importado sin cerrar |
| **LOCAL** | En el resto de casos |

La etiqueta no consulta la nube: no sabe si se ha seguido anotando el partido después de importarlo.

#### Reproductor

Antes de elegir el vídeo se puede anotar igualmente (los eventos quedan sin tiempo):

![Marcador sin vídeo](capturas/exe-12-marcador-sin-video.png)

| Elemento | Función |
|---|---|
| **Elegir vídeo… / Elegir otro vídeo…** | Abre el diálogo de Windows. El programa recuerda el vídeo; no lo copia |
| **Reproducir / Pausar** (Espacio) | También pulsando sobre la imagen |
| **−5 s / +5 s** (← →) y barra | Moverse por el vídeo |
| **Marcador** (interruptor) | Muestra u oculta el marcador sobre la imagen. Se ve como saldrá en ese instante |
| **Ampliar** | Muestra el vídeo a toda la ventana (ver [Reproductor ampliado](#reproductor-ampliado)) |
| **Modificar diseño** | Va a la sección **Diseño** |
| **Importar marcador** | Despliega, bajo el vídeo, la importación en este proyecto; al volver a pulsarlo se pliega |

En **Marcador**, el vídeo aprovecha el alto de la ventana y deja debajo sitio para los botones de punto y de tiempo muerto; al maximizar la ventana, crece. En una ventana baja ocupa como mínimo un tercio del alto. En **Cronología** ocupa siempre un tercio, para dejar ver la lista.

#### Reproductor ampliado

**Ampliar** muestra el vídeo, con su marcador, a toda la ventana, por encima de la cabecera y de la barra de estado. No es la pantalla completa de Windows: para el tamaño máximo, maximiza la ventana.

![Reproductor ampliado](capturas/exe-63-marcador-ampliado.png)

Al pie flota una barra con lo básico para anotar sin salir:

| Elemento | Función |
|---|---|
| **Punto** de cada equipo, con su color | Como en la consola. Sin set en juego, el primer punto lo empieza |
| **Tiempo muerto** de cada equipo, junto a su punto y con el borde y el fondo de su color | Como en la consola |
| **Deshacer** | Quita el último cambio |
| **Cambiar saque** | Corrige quién saca |
| **Finalizar set** | Solo cuando el set está ganado y sin cerrar; en un amistoso, con cualquier marcador salvo 0-0 |
| **Terminar partido** | Solo en un amistoso, entre dos sets |
| **Reproducir / Pausar**, **−5 s / +5 s**, barra y **Marcador** | Como en el reproductor |
| **Reducir** (Esc) | Vuelve al tamaño normal, con la consola debajo |

Si algo no se puede anotar (por ejemplo, un tiempo muerto sin disponibles), el aviso aparece en la barra. La barra se oculta, con el puntero, tras 3 segundos sin mover el ratón, y vuelve al moverlo o al pulsar una tecla; con el puntero encima no se oculta. Los atajos de teclado funcionan igual. Al cambiar de sección se vuelve al tamaño normal. En **Cronología** la barra solo tiene los controles del reproductor.

![Barra oculta](capturas/exe-64-marcador-ampliado-sin-barra.png)

#### Importar marcador en el proyecto

Para un proyecto ya preparado (equipos, alineaciones, diseño, vídeo) al que se le quiere incorporar un partido anotado aparte. Está en **Marcador** y en **Cronología**.

![Importar marcador](capturas/exe-56-marcador-importar.png)

- **Desde un archivo ZIP** de otro proyecto. Si no es válido, se explica; si no tiene ningún evento, se avisa de que no tiene nada anotado.
- **Desde un partido en directo**, con su código o enlace, como en **Inicio**. Se elige **El partido entero** o **Solo el set N**: en un proyecto cabe un partido o un set.

Antes de cambiar nada se pide confirmación:

![Confirmación para importar el marcador](capturas/exe-57-dialogo-importar-marcador.png)

| Elemento | Función |
|---|---|
| Correspondencia de equipos | Qué equipo importado pasa a cada equipo del proyecto |
| **Intercambiar los equipos** | El local importado pasa a ser el equipo B, con sus puntos, sets, saques y tiempos muertos |
| **Usar los nombres y colores del partido importado** | Trae nombre, abreviatura, nombre corto y colores. Aparece marcado si los equipos aún se llaman «Equipo A» y «Equipo B» |
| Aviso | Si ya había eventos, cuántos se sustituyen. La importación no se puede deshacer |

Se sustituyen los eventos, el estado de partida y las reglas de los sets. Los datos del partido, el diseño, la portada y la alineación, los escudos, las alineaciones y el vídeo no cambian, y no se crea otro proyecto.

#### Inicio de set

![Antes de empezar el primer set](capturas/exe-13-marcador-inicio-set.png)

- Se elige quién saca y **Empezar el set N desde 0-0**, o se pulsa directamente el primer punto, que empieza el set y cuenta.
- **Saca** propone el equipo contrario al que sacó al empezar el set anterior; en el primer set del proyecto, el del estado inicial. Si el saque de ese set anterior se corrigió en [Cronología](#46-cronología), la propuesta sigue la corrección. Se puede elegir el otro equipo antes de empezar.
- Si en el estado inicial hay un marcador de partida, aparece además, destacado, **Empezar el set N desde** ese resultado.
- En la línea del botón destacado, más discreto, **Modificar los puntos de partida** despliega el marcador inicial y los tiempos muertos ya pedidos del set propuesto.
- Si el primer set se empieza con un marcador distinto del indicado, se pide confirmación («…pero en el estado inicial está indicado que el vídeo empieza con 13-10. El estado inicial pasará a indicar 0-0.») y el estado inicial pasa a indicar el nuevo. El marcador, los tiempos muertos y el saque con los que empieza el primer set quedan siempre en el estado inicial, también cuando después se corrige, inserta, elimina o reordena ese inicio de set en [Cronología](#46-cronología), y al deshacerlo o rehacerlo; así el marcador muestra la corrección también antes del inicio del set. Un proyecto guardado con el estado inicial distinto del inicio de su primer set se corrige al abrirlo, y el vídeo generado y la copia exportada lo usan ya corregido, sin esperar a que se cambie algo. El número de set y los sets anteriores no cambian por ello.

**Vídeo empezado a mitad del partido.** Antes del primer set (sin ningún set empezado), en lugar de **Modificar los puntos de partida** está **El vídeo no comienza con el principio del partido**, que despliega en la tarjeta el estado inicial completo. Ese botón, como **Modificar los puntos de partida** y **Restablecer** de «Atajos de teclado», tiene forma de botón, con fondo de color suave. Entre las filas del estado inicial no hay líneas, salvo una, centrada, entre el marcador inicial y **Tiempos muertos ya pedidos**:

![Estado inicial desplegado antes del primer set](capturas/exe-77-marcador-estado-inicial.png)

| Campo | Qué indica |
|---|---|
| **Empieza en el set** | Un botón por set al mejor de 3 o de 5; en un amistoso se escribe, de 1 a 99 |
| **Marcador inicial** | Puntos de cada equipo al empezar el vídeo |
| **Tiempos muertos ya pedidos** | Por equipo, en ese set |
| **Sets anteriores** | A partir del set 2: **Con sus resultados** (una fila por set, **Set 1**, **Set 2**…, con los puntos de los dos equipos juntos) o **Solo cuántos ganó cada equipo**. En un amistoso, los resultados pueden ser empates y los sets ganados pueden sumar menos que los jugados (la diferencia son sets empatados) |

- Quién saca es la elección **Saca** de la propia tarjeta: antes del primer set, cambiarla lo guarda en el estado inicial.
- Se comprueba con las reglas guardadas en **Partido**. Cada cambio válido se guarda al momento, y la tarjeta se recalcula: set propuesto, botón destacado (por ejemplo, **Empezar el set 3 desde 4-6**) y sets ganados de la consola. Si falta un dato o no vale, los motivos se listan al pie del recuadro («Completa con números todos los campos.»), los campos se marcan en rojo, lo guardado no cambia y los botones de empezar el set se desactivan hasta corregirlo.
- Se ve desplegado al entrar si el estado guardado no es set 1, 0-0 y sin tiempos muertos. Plegarlo no cambia lo guardado; si estaba a medio corregir, los campos vuelven a lo guardado.
- Una vez empezado el primer set ya no se ofrece. Los sets anteriores se corrigen entonces en [Corregir los sets anteriores](#corregir-los-sets-anteriores); el saque, el marcador y los tiempos muertos se corrigen en el inicio del set, desde [Cronología](#46-cronología).

#### Durante el set

![Set en juego](capturas/exe-14-marcador-en-juego.png)

| Control | Tecla | Función |
|---|---|---|
| **Punto** del equipo | A / B | Botón grande con el color del equipo. Suma un punto; el saque cambia solo. Quien saca lleva la etiqueta verde **Saque** junto a su nombre |
| **Tiempo muerto** del equipo | Q / W | Lo registra. Sin disponibles, se desactiva |
| **Deshacer** / **Rehacer** | Z / Y | Recorre el historial de cambios |
| **Cambiar saque** | S | Corrige quién saca |
| **Empezar de nuevo** | — | Borra todos los eventos tras confirmar. Se puede deshacer |

Cada evento toma el momento en que está el vídeo, en marcha o en pausa. El tiempo muerto muestra su letrero sobre la imagen:

![Letrero de tiempo muerto](capturas/exe-15-marcador-tiempo-muerto.png)

Al ganar un equipo el set, se cierra solo, se avisa y se propone el siguiente:

![Set terminado](capturas/exe-16-marcador-set-terminado.png)

Con **Jugar todos los sets** (ver [Partido](#43-partido)), cuando un equipo gana los sets necesarios para el partido, bajo el título del set y encima de los equipos aparece la línea **Ganador: Ibaiondo · queda 1 set** (o «quedan N sets»). El partido no termina: se propone el set siguiente como siempre, con **Finalizar set** y el resto de controles, y la línea se mantiene hasta que se cierra el último set, que termina el partido. Si se corrige un set cerrado y el equipo deja de tener los sets necesarios, la línea desaparece. En el vídeo, el marcador de partido terminado y el letrero «FIN DEL PARTIDO» salen con el punto que gana el último set; en los sets anteriores, el marcador se comporta como en cualquier set ganado. En **Diseño**, el **Momento** del último punto muestra el letrero.

#### Amistoso: cerrar el set y terminar el partido

En un amistoso, el partido y cada set los cierra la persona:

- **Finalizar set** aparece en cuanto se ha anotado algún punto. Gana el set quien va por delante. Con empate, pide confirmación («Se cerrará en empate, sin ganador.»): el set queda con su marcador, no suma a ningún equipo y cuenta como jugado para numerar el siguiente.
- Al finalizar un set, pregunta **¿Partido terminado?**, con **No** (también al cerrar con Esc) y **Sí**. **Sí** registra el fin del partido en el mismo momento del vídeo que el final del set.

![¿Partido terminado?](capturas/exe-65-marcador-partido-terminado.png)

- Con **No**, la consola pasa al set siguiente, a 0-0 y con sus tiempos muertos, y el aviso recuerda cómo acabó el anterior («Set 1 para CV Marea (18-15)»). Entre dos sets queda **Terminar partido**, que pide confirmación («El partido terminará con 2-1 en sets.»). **Deshacer** quita el fin y vuelve al descanso.
- Con el partido terminado no se suman puntos ni empiezan sets. Gana quien tiene más sets; con los mismos, el partido termina en empate y el aviso lo dice.
- Un set que llega al objetivo con la diferencia se cierra solo, como en los demás formatos; entonces no se pregunta nada y el fin se indica con **Terminar partido**.

#### Corregir el marcador y atajos

![Corrección y atajos desplegados](capturas/exe-17-marcador-corregir-atajos.png)

- **Corregir el marcador** fija los puntos del set a partir del momento actual del vídeo.
- **Atajos de teclado**: se pulsa el botón de una acción y la tecla nueva (Esc cancela). Se admite una letra o un símbolo, sin Ctrl, Alt ni Windows, que no esté en uso; los números y `: . ,` se reservan para escribir tiempos. **Restablecer** recupera los de partida.

#### Corregir los sets anteriores

![Corregir los sets anteriores, con un resultado que no vale](capturas/exe-52-marcador-corregir-sets-anteriores.png)

Con el vídeo empezado en el set 2 o después, se pueden corregir los sets anteriores aunque ya se haya anotado, también entre sets y con el partido terminado.

- Aparece, plegado, bajo **Corregir el marcador**, desde que empieza el primer set y solo si el vídeo no empieza en el set 1. Antes del primer set no aparece: esos datos se indican en **El vídeo no comienza con el principio del partido**. El set en que empieza el vídeo no se puede cambiar.
- Al desplegarlo se ve lo guardado: **Con sus resultados** (una fila por set, **Set 1**, **Set 2**…) o **Solo cuántos ganó cada equipo**, y se puede pasar de una forma a la otra. Sirve, por ejemplo, para añadir los puntos de cada set cuando solo se sabía cuántos ganó cada equipo y se quieren ver en el marcador del vídeo.
- Se guarda con **Corregir**, no al escribir; entonces aparece «Sets anteriores corregidos.». Plegarlo con cambios sin confirmar los descarta: al desplegarlo se ve lo guardado. Anotar puntos con el apartado abierto no borra lo escrito, y las teclas de los atajos no actúan mientras se escribe en un campo.
- La corrección vale para todo el vídeo, no solo desde el momento actual: cambian los sets ganados de la consola, la vista previa de **Diseño**, el marcador de partido terminado y la línea de tiempo. Los eventos anotados, con sus tiempos, y **Deshacer** y **Rehacer** no cambian; **Deshacer** no revierte la corrección (se corrige de nuevo). Si la corrección cambia quién gana o si el partido ha terminado, el panel lo refleja (por ejemplo, un partido que deja de estar terminado propone empezar el siguiente set).
- No se guarda, y el motivo sale al pie con lo escrito intacto, si falta un dato («Completa con números todos los campos.», con los campos vacíos marcados), si un resultado no es el de un set terminado, si los sets ganados no suman los sets anteriores al del vídeo o ya darían el partido por terminado, o si con la corrección el partido habría terminado antes de un set ya anotado («Con esos sets el partido habría terminado en el set 3 y hay sets anotados después.»). Con **Jugar todos los sets** activado esto último se admite. En un amistoso, una incoherencia anterior a la corrección no la impide.
- Los vídeos ya generados o en la cola conservan los resultados anteriores: hay que volver a generarlos.

![Confirmación de Empezar de nuevo](capturas/exe-18-dialogo-empezar-de-nuevo.png)

#### Estadísticas del proyecto

**Estadísticas** (con el icono de gráfico), junto a **Cambiar saque**, aparece cuando el proyecto tiene al menos un punto. Da las mismas estadísticas que se ven al [anotar en directo](#estadísticas-del-partido), de un set o del partido entero, aunque el partido esté repartido en un proyecto por set. Se calculan en el equipo, sin conexión, y no cambian ningún proyecto.

![Botón Estadísticas en Marcador](capturas/exe-78-marcador-estadisticas.png)

- **Qué estadísticas.** Se ofrece un botón por cada set del proyecto con algún punto («Set 2») y, solo si con el proyecto termina el partido (también un amistoso con su fin), **Partido entero**. Si la única opción es un set, se abre sin preguntar. **Cancelar** deja en **Marcador**.
- **Sets anteriores.** Si el proyecto no empieza en el set 1, **Partido entero** pregunta qué proyecto guardado tiene cada set anterior, con un desplegable por set: **Sin datos** y los proyectos que tienen ese set terminado, del más reciente al más antiguo, con su nombre y cómo acabó ese set («Norte - Sur, set 1 · 25-21»). Se propone el único con los mismos nombres de equipo y el resultado que guarda el estado inicial (con solo los sets ganados, el único con los mismos equipos); si hay varios o ninguno, **Sin datos**. Si el elegido acabó distinto, debajo se indica «Acabó 25-19, no 25-21», y las estadísticas usan el resultado del elegido. **Ver estadísticas** sigue; **Cancelar** deja en **Marcador**.

![Sets anteriores, con un resultado distinto y un set sin datos](capturas/exe-79-dialogo-sets-anteriores.png)

- **Sets sin datos.** Si algún set queda en **Sin datos**, antes se avisa: «Solo los sets 1, 3 y 4 tendrán su cronología; el set 2, solo su resultado.». **Seguir** abre las estadísticas; **Volver** regresa a la elección, con lo elegido. Si todos tienen proyecto, no se avisa.

![Aviso de sets sin datos](capturas/exe-80-aviso-sets-sin-datos.png)

- **Pantalla.** La misma que en el directo, bajo la cabecera del programa y con **Marcador** marcado. **Volver** regresa a **Marcador** (el **‹ Volver** de la cabecera no se muestra). La fecha y la hora son las de **Partido**; si están vacías, no salen. De un set, el resultado es su tanteo; del partido entero, los sets ganados.
- **Duraciones.** Cada set se mide en el vídeo, de su primer punto a su cierre. Si a alguno de los dos le falta el tiempo y el proyecto se importó por código, se mide con la hora real a la que se anotaron, como en el móvil; si no, el set sale sin duración. Con todo el partido en un proyecto, la duración total va del primer punto al cierre del último set, descansos incluidos; al combinar proyectos, es la suma de los sets. Si falta la de algún set, no hay duración total.
- **Set sin datos.** Sale con su número y su tanteo en los colores de cada equipo y «Sin datos», sin duración ni cronología; si el estado inicial solo guarda cuántos sets ganó cada equipo, sin tanteo. El resultado del partido sigue siendo el correcto.
- Si el vídeo empezó a mitad de set, su cronología empieza con ese tanteo en gris, sin inventar los puntos anteriores.
- [Fallos de saque y rotación](#estadísticas-del-partido), como en el directo y también al combinar proyectos. Junto a cada dorsal va su nombre si está en la alineación de **Equipos** («14 Ane»).

![Estadísticas con un set sin datos](capturas/exe-81-estadisticas-set-sin-datos.png)

**Compartir** ofrece **Compartir imagen** y **Compartir PDF**, con el mismo contenido que en el directo y el tema del programa; no hay **Compartir historial**. Un set sin datos sale en la imagen con su tanteo y «Sin datos», y en el PDF con su tanteo en la tabla y «Set N  Sin datos». Al elegir una opción se abre la ventana de Windows para guardar, con el nombre «AAAA-MM-DD Local - Visitante» (sin fecha si **Partido** no la tiene) y el tipo `.pdf` o `.png`.

La dirección guarda qué proyectos se eligieron, pero no el proyecto: cada vez se proponen de nuevo. Si un proyecto elegido se ha eliminado, su set sale sin datos.

#### Eventos sin tiempo

Si quedan eventos sin tiempo, bajo el vídeo se indica cuál toca y **Ponerle este momento** se lo asigna. En un partido importado por código basta con situar un punto: **Situar todos desde aquí** coloca los demás según la hora real a la que se anotaron.

![Situar un partido importado](capturas/exe-44-marcador-situar-importado.png)

Si el vídeo se ha movido o renombrado, se pide elegirlo de nuevo. Si su formato no se puede reproducir, se puede anotar y generar igualmente.

![Vídeo no encontrado](capturas/exe-47-marcador-video-no-encontrado.png)

### 4.6 Cronología

Lista de todos los eventos, para revisarlos y corregirlos, con el mismo reproductor que **Marcador**.

![Cronología](capturas/exe-19-cronologia.png)

![Cronología filtrada por set](capturas/exe-20-cronologia-filtro-set.png)

Un partido anotado con rotación muestra además los dorsales puestos, los cambios y los puntos por fallo de saque. Se sitúan en el tiempo, se buscan y se eliminan como los demás eventos, y la rotación de los siguientes se recalcula sola. No cambian el marcador ni el vídeo.

![Cronología con dorsales, cambios y un fallo de saque](capturas/exe-84-cronologia-rotacion.png)

**Buscar:** por **Tipo** (desplegable; **Fallo de saque** deja solo los puntos anotados así, y en ellos **Equipo** es quien anota), **Equipo** y **Set** (controles segmentados), **Tiempo o marcador** (`18:30` o `18-20`) y el interruptor **Solo con problemas de tiempo**.

**Desplazar (segundos):** adelanta (negativo) o retrasa los eventos **marcados**, **desde el primero marcado** o **todos**, a elegir en un control segmentado.

**Acciones generales:** **Deshacer**, **Rehacer**, **Añadir al final**, **Eliminar marcados (N)**.

**Lista:** una fila por evento, con una casilla para marcarlo, el tiempo del vídeo, el tipo y el equipo, el set, el marcador y quién saca (en **Fin del partido**, los sets ganados y quién gana, o «empate»; en **Dorsales**, los seis, de la posición 1 a la 6; en **Cambio**, quién entra y por quién; un punto marcado como fallo de saque se llama **Punto por fallo de saque**), y las acciones (debajo, en una ventana estrecha). **Marcar todos los que se muestran** encabeza la lista.

| Botón | Acción |
|---|---|
| ▶ | Lleva el vídeo a 5 s antes del evento (con vídeo abierto) |
| ◎ | Situar en el vídeo |
| ✎ | Editar |
| ＋ | Insertar antes |
| ↑ ↓ | Cambiar el orden (desactivados mientras se filtra) |
| ✕ | Eliminar |

#### Avisos

Cada problema aparece bajo su fila en una etiqueta naranja con ⚠: falta el tiempo, es negativo, es anterior al del evento precedente, es posterior al final del vídeo o hay más tiempos muertos que el máximo. Con tiempos desordenados aparece además **Ordenar por tiempo**. Un **Fin del partido** que queda en mitad de un set, antes de que se cierre, repetido o en un partido al mejor de 3 o de 5 se señala con su motivo y no tiene efecto. Igual, unos **Dorsales** no válidos o un **Cambio** de alguien que no está en el campo o por alguien que ya está. Un fallo de saque en un punto de quien ya sacaba se señala con «Quien anota ya sacaba: el fallo de saque no cuenta.»: el punto vale.

![Filas con avisos](capturas/exe-24-cronologia-avisos.png)

#### Editar o insertar un evento

Campos comunes: **Tipo** (solo al insertar) y **Tiempo del vídeo** (vacío: pendiente; admite `1830`, `18:30` o `1:18:30.250`). El resto depende del tipo:

| Tipo | Campos |
|---|---|
| Punto | Equipo y el interruptor **Fallo de saque** (el saque lo falló el rival de quien anota) |
| Tiempo muerto, Cambio de saque | Equipo |
| Corrección | Marcador del set |
| Inicio de set | Número de set, saque, marcador inicial, tiempos muertos pedidos y reglas |
| Final de set, Fin del partido | Ninguno más |
| Cambio | Dorsal que **Sale** y que **Entra**, de 0 a 99 y distintos |
| Dorsales | Ninguno más |

**Dorsales** y **Cambio** no se pueden insertar: solo llegan al importar un partido.

Al insertar un inicio de set, el saque propuesto es el contrario al del último inicio de set anterior a esa posición (o el del estado inicial si no hay ninguno); se puede cambiar en el diálogo.

Corregir el saque, el marcador inicial o los tiempos muertos del inicio del primer set cambia también el estado inicial (ver [Inicio de set](#inicio-de-set)): el marcador muestra la corrección desde el principio del vídeo, y no solo desde el inicio del set.

| Editar | Insertar un inicio de set |
|---|---|
| ![Editar un evento](capturas/exe-21-dialogo-editar-evento.png) | <img src="capturas/exe-22-dialogo-insertar-evento.png" width="320" alt="Insertar un inicio de set"> |

#### Situar en el vídeo

Indica en qué momento ocurre un evento; los demás se colocan según el tiempo que pasó entre ellos al anotarlos. Se aplica a **Todos** o a **Este y los siguientes**. Si van a cambiar tiempos que ya existían, se pide confirmación.

![Situar en el vídeo](capturas/exe-23-dialogo-situar.png)

### 4.7 Diseño

![Diseño](capturas/exe-25-diseno.png)

#### Diseños guardados

Los ajustes están en listas agrupadas junto a la vista previa. En una ventana ancha, la columna izquierda lleva la sección **Vista previa** y, debajo, la portada y la alineación; la derecha, los diseños guardados y sus ajustes, empezando por **Formato**. La columna izquierda no queda fija: con la portada debajo es más alta que la ventana. En una estrecha, todo va en una sola columna: la ventana de la vista previa, con su control segmentado, encima, que se queda a la vista al desplazarse, y la portada y la alineación al final, tras los ajustes del marcador. «Diseño» no tiene botón para volver a **Marcador**: se vuelve con su pestaña.

**Diseño en uso**, **Nombre del diseño** y **Nuevo**, **Duplicar** y **Eliminar** (no se puede eliminar el único).

![Confirmación para eliminar un diseño](capturas/exe-28-dialogo-eliminar-diseno.png)

#### Vista previa

Una sola ventana, sobre el [escenario](#escenario), con un control segmentado encima: **Partido** (elegido al entrar), **Portada** y **Alineación**. Las tres se pueden ver aunque la portada o la alineación no vayan en el vídeo. El vídeo solo se ve en una vista a la vez: al cambiar, pasa a la que se ve, y al volver a **Partido** el marcador sigue sobre el fotograma en que estaba.

- **Partido**: el marcador; un filete marca dónde acaba el fotograma.
  - **Resolución** y **Momento** están al final de **Formato**, en los ajustes. **Resolución**: fotograma del vídeo, o 1280 × 720, 1920 × 1080 o 3840 × 2160 sobre la cuadrícula. **Momento**: cualquier evento, para ver cómo quedará el marcador entonces; solo aparece si hay algún evento anotado (sin eventos, se ve el estado inicial). Lo elegido se conserva al cambiar de diseño.
  - El marcador se **arrastra** con el ratón o el dedo, o se mueve con las flechas (0,5 % del vídeo; con Mayús, 5 %).
  - Debajo se indican su tamaño y posición en píxeles.
- **Portada**: la portada tal como saldrá, que se edita ahí mismo (ver [Editor de la portada](#editor-de-la-portada)).
- **Alineación**: la pantalla de la alineación, con los colores y la tipografía del diseño en uso. Si ningún equipo la tiene, la ventana dice que hay que añadirla en **Equipos**.

| Momento de tiempo muerto | Formato apilado con sets anteriores |
|---|---|
| ![Vista previa con tiempo muerto](capturas/exe-26-diseno-tiempo-muerto.png) | ![Vista previa apilada](capturas/exe-27-diseno-apilado.png) |

#### Portada y alineación (opcionales)

Debajo de la sección **Vista previa**, un recuadro **Portada** y, debajo, otro **Alineación**. Cada uno empieza por su interruptor; desactivado, el recuadro se pliega y solo muestra el interruptor, sin perder los ajustes, que reaparecen al activarlo. Sus avisos van al pie de su recuadro. Se ven en la propia ventana de la vista previa, con **Portada** o **Alineación**. El recuadro de la portada lleva, en este orden y sin recuadros propios: **Dónde va** (y **Empieza en**), la duración, **Plantilla** con **Restablecer**, y los apartados plegados **Fondo**, **Mostrar**, **Personalizar elementos** y **Añadir**. En «Partido» ya no están: allí solo se ven los datos del partido y el formato. Si se cambia un dato en «Partido» (por ejemplo, la competición), la vista previa lo muestra al volver a «Diseño».

| Elemento | Notas |
|---|---|
| **Portada en el vídeo** | Escudos, nombres y datos del partido. Activada al crear; 8 s. Los proyectos anteriores conservan lo que tenían |
| **Dónde va** | Control segmentado **Antes del vídeo / Encima del vídeo**. Antes del vídeo, la portada es una pantalla aparte y alarga el vídeo lo que dure. Encima, se ve sobre la grabación desde el momento que se escribe en **Empieza en (mm:ss)** (al principio, por defecto) y no la alarga; el marcador no se ve mientras tanto. Si el momento más la duración pasa del final de la grabación, un aviso lo dice, y el vídeo no se genera hasta corregirlo |
| **Alineación en el vídeo** | Una columna por equipo. Desactivada al crear; 10 s |
| Duración | De 3 a 30 segundos cada pantalla. El campo va a la derecha, en la misma línea que su etiqueta, con el ancho justo para dos cifras y el mismo en la portada y en la alineación |

La portada va siempre antes que la alineación. Si la alineación está activada y ningún equipo la tiene, se avisa y no se incluye.

<img src="capturas/exe-06-partido-alineacion.png" width="440" alt="Vista previa de la alineación">

#### Editor de la portada

Con **Portada** en la **Vista previa**, la ventana es también el editor: es la misma imagen que saldrá en el vídeo (solo cambia el suavizado de los bordes) y se edita directamente. Sus ajustes están en el recuadro **Portada**: la fila **Plantilla** y cuatro apartados plegados. Elegir un elemento en **Personalizar elementos** con otra vista en la ventana la pasa a **Portada**; los demás ajustes no cambian la vista. Cada cambio válido se guarda al momento. Mientras no se toca nada, el proyecto no guarda diseño propio: la portada es la **Clásica** de siempre, con los datos de cada momento.

| Cara a cara, con un elemento seleccionado | Encima del vídeo, desde 00:07 |
|---|---|
| ![Editor de la portada](capturas/exe-70-portada-editor.png) | ![Portada encima del vídeo](capturas/exe-71-portada-encima-del-video.png) |

- **Seleccionar**: con un clic o el tabulador sobre un elemento; se le dibuja un marco con un cuadrito en la esquina de abajo a la derecha. Pulsar donde no hay nada lo deselecciona. Solo se pueden seleccionar los elementos que se ven.
- **Mover**: arrastrando, con ratón o con el dedo, o con las flechas, de 0,5 % en 0,5 %, y de 5 % en 5 % con `Mayús`. Los elementos quedan siempre enteros dentro de la portada: si se arrastran más allá del borde, se quedan pegados a él. `Esc` cancela un arrastre.
- **Guías de centrado**: al acercar un elemento a menos de un 1 % del centro, queda centrado en ese eje y se ve una línea discontinua mientras se arrastra. Con las flechas no se imanta.
- **Tamaño**: arrastrando el cuadrito de la esquina o con las flechas cuando tiene el foco. En los escudos y las imágenes se conserva la proporción; en los textos, el alto de la caja marca el tamaño de la letra, que se reduce sola si el texto no cabe a lo ancho, sin cortarse.

| Ajuste | Qué hace |
|---|---|
| **Plantilla** | Una sola fila: el nombre, el desplegable (con borde de color de acento, el único que lo lleva) y **Restablecer** a continuación; si no caben, **Restablecer** pasa a la línea siguiente. **Clásica**, **Cara a cara** o **Franja inferior**. Elegir una vuelve a colocar los elementos de la portada y conserva los que se han añadido; lo que estaba oculto sigue oculto. **Restablecer** vuelve a la plantilla elegida, también sin quitar lo añadido. Si el resultado es la Clásica sin tocar, el proyecto vuelve a no tener diseño propio |
| **Fondo** | **Color** (el del diseño, o el que se elija, con **Color del diseño** para volver), **Degradado** (dos colores y su **Dirección** en grados: 0, de izquierda a derecha; 90, de arriba abajo), **Imagen** (**Elegir imagen…** mientras no hay ninguna; con una, **Cambiar imagen…** y **Eliminar imagen**, que vuelve al color de fondo del diseño, deja **Fondo** en **Imagen** y ofrece otra vez **Elegir imagen…**; **Recortada** para cubrir la portada o **Entera**, con el color del diseño alrededor) o **Primer fotograma** (sin pintar: se ve la grabación detrás). Debajo, un velo de color con su **Opacidad** de 0 a 100 %. Si cambia el fondo, la imagen anterior se descarta |
| **Mostrar** | Un interruptor por elemento: competición y categoría, nombre del partido, escudo y nombre de cada equipo, «vs», fecha y hora, lugar y texto libre, y los añadidos. Un elemento cuyo dato está vacío no se ve ni deja hueco, y lo dice con «(sin dato)» |
| **Personalizar elementos** | **Elemento** (para elegirlo también desde la lista, aunque esté oculto), **Texto** (en los textos añadidos), **Ancho** y **Alto** en %, **Alineación** (izquierda, centro, derecha), **Color**, **Opacidad** y **Tipografía** (la del diseño, salvo que se elija otra), **Traer delante** y **Enviar atrás** (se desactivan en el extremo) y **Quitar**. Quitar un añadido lo borra, con su imagen si nadie más la usa; quitar uno de los datos del partido lo oculta |
| **Añadir** | **Añadir texto** (aparece «Texto», centrado y delante de todo), **Añadir imagen…** (PNG, JPEG, WebP o SVG de hasta 10 MB, que se reduce a 1920 píxeles de lado; con la misma protección del SVG que los escudos) y **Añadir patrocinador…** (uno de la [biblioteca](#38-biblioteca-de-patrocinadores), como imagen con su logo; si el proyecto no lo tenía, se suma a sus [patrocinadores](#48-patrocinadores); con la biblioteca vacía, lleva a **Patrocinadores** del proyecto, sin diálogo). Si no es una imagen válida se explica el motivo bajo el botón |

Con **Primer fotograma** como fondo, o con la portada **Encima del vídeo**, y con el vídeo del proyecto abierto, la vista previa se dibuja sobre un fotograma de la grabación (el primero, o el del momento de **Empieza en**) y toma las proporciones del vídeo. Sin vídeo, o en un navegador, se ve sobre el color de fondo del diseño y un aviso lo dice.

Con teclado: todos los elementos se alcanzan con el tabulador y se mueven con las flechas, y cada elemento, el cuadrito de tamaño y cada control del editor tienen un nombre para los lectores de pantalla. El editor se ve igual en claro y en oscuro, en vertical y en horizontal; en una ventana estrecha, la vista previa queda fija arriba mientras se baja por los paneles.

#### Ajustes

| Grupo | Ajuste | Opciones o intervalo |
|---|---|---|
| Formato | **Formato** | Control segmentado: Horizontal o Apilado |
| | **Nombre que se muestra** | Control segmentado: completo, abreviatura o corto. En un diseño nuevo está elegida la abreviatura; los diseños ya creados conservan lo que tenían |
| | **Resolución** | De la vista previa: fotograma del vídeo, 1280 × 720, 1920 × 1080 o 3840 × 2160 |
| | **Momento** | De la vista previa: «Antes del primer evento» o cualquier evento. Solo si hay eventos |
| Cuándo se ve | **Aparece** | Al comenzar el vídeo (al crear el proyecto) o con el primer inicio de set; los proyectos anteriores conservan lo que tenían |
| | **Desaparece** | Al acabar el vídeo o en un tiempo dado |
| Se muestra | Un interruptor por elemento | Nombre y escudo de cada equipo, puntuaciones, sets ganados, saque, marcas de tiempos muertos, letrero de tiempo muerto y resultado de los sets anteriores (apagado al crear, solo mientras se juega: al terminar el partido se ven siempre los de todos los sets, y el saque y las marcas dejan de verse) |
| Apariencia | **Usar los colores de cada equipo** | Interruptor. Debajo, con sangría, **Principal** y **Secundario**, solo con el interruptor desactivado (ocultarlos no cambia su valor). **Fondo** y **Texto** van después, sin sangría y siempre visibles, porque se usan en la caja y en la presentación |
| | **Tipografía** | Inter, Oswald, Barlow Condensed o Rajdhani |
| | **Acabado** | Control segmentado: Televisivo (al crear un diseño) o Plano. El televisivo añade a cada placa un brillo en la mitad superior, una sombra en la inferior y un filete blanco fino por dentro, y pone los nombres en mayúsculas, con la misma tipografía. Los diseños anteriores a este ajuste son planos y se ven y generan como siempre |
| Tamaños | **Números**, **Nombres** y **Escudos** | 12–200, 8–150 y 8–250. Tres celdas en una fila, cada una con el nombre encima y un campo estrecho de fondo blanco debajo |
| Caja | **Opacidad**, **Esquinas** y **Separación** en la primera fila; **Borde** y **Color del borde** en la segunda | 0–100 % (con el «%» detrás del campo), 0–100, 0–60, 0–20 y color. Los lectores de pantalla anuncian «Radio de las esquinas» y «Grosor del borde» |
| Posición y escala | **Posición** | Nueve anclajes, a la izquierda |
| | **Horizontal** y **Vertical** | Alineados a la derecha de la tarjeta, separados de la cuadrícula: distancia al borde, 0–100 % del vídeo. El nombre va justo antes de su campo y los campos no se tocan |
| | **Escala** | 10–400 %, debajo de los dos anteriores, con el mismo formato |

Un valor fuera de rango muestra «Entre X y Y.» debajo de la fila de su celda, marca el campo y no cambia el marcador.

«Cuándo se ve» va a continuación de «Formato». Es del proyecto y vale para todos sus diseños. «Apariencia», «Posición y escala» y «Cuándo se ve» no llevan textos explicativos al pie; solo, en «Cuándo se ve», un aviso con ⚠ si el marcador desaparece antes de aparecer y no llegará a verse. Arrastrar el marcador en la vista previa sigue funcionando.

### 4.8 Patrocinadores

Pantalla del proyecto para montar los patrocinadores de un torneo: qué patrocinadores usa el proyecto y con qué piezas se ven en el vídeo. Está entre **Diseño** y **Vídeo**, en `#/proyecto/<id>/patrocinadores`. Se ve en claro u oscuro, en vertical y en horizontal, y se maneja con el teclado.

| Piezas sobre el fotograma, en 00:30 | Opciones de una pieza |
|---|---|
| ![Patrocinadores del proyecto](capturas/exe-73-patrocinadores-proyecto.png) | ![Opciones de la barra de desplazamiento](capturas/exe-74-patrocinadores-piezas.png) |

#### Vista previa

Arriba, las piezas sobre un fotograma del vídeo del proyecto (o sobre un fondo neutro, si no tiene vídeo, y entonces un aviso lo dice), con el marcador y una barra de tiempo para ver qué se ve en cada momento. La vista previa se queda fija arriba al desplazarse.

| Elemento | Notas |
|---|---|
| Barra de tiempo | Recorre la grabación y, al final, la pantalla final, si la hay. Se maneja con las flechas. Junto a ella, el tiempo en mm:ss |
| **Ir a** | Salta a cada aparición de las piezas (**Cortinilla · 05:00**…) y a la **Pantalla final** |
| Barra de desplazamiento | En la vista previa se mueve con la misma fórmula que en el vídeo, a la misma velocidad respecto al ancho. Con «reducir movimiento» activado en el sistema, se queda quieta |
| Arrastrar | **Logo fijo**, **Carrusel** y **Cortinilla** se mueven arrastrándolos, con ratón o con el dedo, o con las flechas (0,5 % en 0,5 %; 5 % con `Mayús`); `Esc` cancela un arrastre. **Pausas** va siempre en el centro, y la barra en un borde |
| Avisos de solape | Bajo la vista previa, uno por cada pieza que, a la vez en el tiempo y en el sitio, tapa al marcador («Se solapa con el marcador») o a otra pieza («Se solapa con «Barra de desplazamiento»»; la que queda encima es la que avisa). Es solo un aviso: se puede generar el vídeo igualmente |
| Aviso de pieza demasiado ancha | En la misma lista, con el nombre de la pieza: «Demasiados patrocinadores en la barra: quita alguno o sus lemas» (o «…en el logo fijo: quita alguno») si la barra o el logo fijo, con todos sus patrocinadores, pasan de las 100 000 unidades de lado que puede dibujar el renderer. Este aviso sí impide generar el vídeo: en **Vídeo** aparece entre lo que falta, con «Corrígelo en «Patrocinadores»» |

Mientras la portada va encima del vídeo no se ve ninguna pieza, y la vista previa lo dice.

#### Del proyecto

| Elemento | Notas |
|---|---|
| Lista de patrocinadores del proyecto | Con su logo y su nombre. **Subir** y **Bajar** cambian el orden, que es el que siguen las piezas que muestran varios a la vez o por turnos. **Quitar** lo saca del proyecto y de las piezas que lo mostraban; las piezas se conservan |
| **De la biblioteca** | Los de la [biblioteca](#38-biblioteca-de-patrocinadores) que el proyecto aún no tiene, cada uno con **Añadir**. El proyecto guarda su propia copia. Con la biblioteca vacía, **Añadir el primero** lleva a ella |
| **Actualizar desde la biblioteca** | Aparece si se ha cambiado en la biblioteca algún patrocinador del proyecto (su nombre, su lema o su logo). Hasta pulsarlo, el proyecto no cambia |

#### Piezas

**Añadir una pieza…** ofrece las seis. Como mucho hay 8 piezas, y solo una **Pantalla final**; lo que no se puede añadir aparece desactivado. Cada pieza es un plegado que dice su tipo y a cuántos patrocinadores muestra; dentro, un interruptor por patrocinador del proyecto, sus opciones y **Quitar**. Cada cambio válido se guarda al momento; un valor fuera de rango se explica y se conserva el anterior. Sin piezas, el vídeo sale como siempre.

| Pieza | Qué muestra y opciones |
|---|---|
| **Logo fijo** | Uno o varios logos juntos, **En fila** o **En columna**. **Posición** (esquina, borde o centro) y distancias horizontal y vertical en % del vídeo; **Tamaño** (alto del logo, de 40 a 400); **Opacidad** de 10 a 100 %; **Cuándo se ve**: **Todo el vídeo** o **Un intervalo** (**Desde** y **Hasta** en mm:ss de la grabación) |
| **Carrusel** | Los logos de uno en uno, por turnos, en el mismo hueco, con un fundido. **Posición**, **Tamaño**, **Cambia cada** de 5 a 60 segundos y **Cuándo se ve** |
| **Barra de desplazamiento** | Una franja de toda la anchura, **Arriba** o **Abajo**, por la que pasan de derecha a izquierda los logos y, si se activa **Mostrar los lemas**, sus lemas. **Alto de la franja**, **Velocidad** (lenta, media o rápida), **Color de la franja** y su **Opacidad**, y **Cuándo se ve**: **Siempre** o **A intervalos** (**Se ve cada** de 1 a 30 minutos, **Durante** de 5 segundos a 10 minutos, siempre menos que el tiempo entre una vez y la siguiente) |
| **Cortinilla** | Un rótulo con el logo, el nombre y el lema de un patrocinador, uno distinto cada vez, por turnos. **Posición**, **Dura** de 5 a 30 segundos y **Sale cada** de 1 a 30 minutos |
| **Pausas** | Un panel con los logos en cada tiempo muerto (**En los tiempos muertos**, que dura de 10 a 60 segundos) y en cada descanso entre sets (**Entre sets**, desde el final de un set hasta el inicio del siguiente). Un tiempo muerto que todavía no tiene su tiempo no muestra panel |
| **Pantalla final** | Una pantalla después de la grabación, con **Título** («Gracias a nuestros patrocinadores», hasta 80 caracteres) y los logos, con los colores del diseño. **Dura** de 3 a 30 segundos. Alarga el vídeo exactamente eso, con silencio |

Un proyecto con alguna pieza se exporta con una versión de paquete más nueva, que las aplicaciones anteriores no abren; sin piezas, la versión es la de siempre.

#### Patrocinador en la portada

En el editor de la portada (§[4.7](#editor-de-la-portada)), **Añadir** ofrece también **Añadir patrocinador…**: un diálogo con los de la biblioteca (o, si está vacía, un aviso que lo dice). El elegido se añade como imagen con su logo, centrada y delante de todo, y se mueve y se ajusta como cualquier otro elemento. Si el proyecto no lo tenía, se suma a sus patrocinadores.

![Elegir un patrocinador para la portada](capturas/exe-75-portada-anadir-patrocinador.png)

### 4.9 Vídeo

Genera el MP4 con el marcador.

![Vídeo listo para generar](capturas/exe-29-video.png)

| Elemento | Notas |
|---|---|
| **Vídeo del partido** | Ruta, resolución y duración; **Elegir otro vídeo…** |
| **Carpeta de destino** | Con el mismo formato que **Nombre del vídeo**: la etiqueta, la ruta a continuación y **Cambiar carpeta…** al final; si la ruta no cabe, ella y el botón pasan a la línea siguiente. Es la del vídeo (se lee «La del vídeo.» mientras no haya vídeo), salvo que se cambie |
| **Nombre del vídeo** | El del partido, salvo que se escriba otro. Nunca se sobrescribe: se añade un número, como `Final (1).mp4` |
| **Calidad** | Control segmentado: Rápida, Equilibrada (recomendada) o Alta; debajo se describe la elegida. Se aparta mientras hay un peso máximo |
| **Peso máximo** | Opcional, vacío de partida: un número y su unidad (MB o GB). Ver [Peso máximo](#peso-máximo). Si hay una barra de desplazamiento siempre visible, debajo aparece un aviso: con peso máximo, el movimiento continuo puede empeorar la calidad, y se sugiere mostrarla solo a intervalos |
| **Generar vídeo** | Desactivado mientras falte algo; encima se explica qué. Si ya se está generando otro vídeo (de este proyecto o de otro), el botón dice **Poner en cola**: ver [Varios vídeos seguidos](#varios-vídeos-seguidos) |
| **Ver la cola** | Aparece mientras haya algún trabajo, de este proyecto o de otro, y abre el panel [Trabajos pendientes](#trabajos-pendientes) |

#### Imagen

Ajustes opcionales de luz y color de la grabación, en un grupo **Imagen** entre **Vídeo del partido** y **Vídeo con marcador**. Solo cambian la grabación: el marcador, las pantallas y los patrocinadores conservan sus colores. Sin ajustes, el vídeo se genera como siempre.

El grupo aparece cuando hay un vídeo elegido que se puede leer, aunque todavía falte algo para generar. Empieza plegado y su cabecera dice **Sin ajustes** o **Con ajustes**.

| Elemento | Notas |
|---|---|
| **Imagen del partido** | Un momento de la grabación con los ajustes puestos, que cambia mientras se mueve un control, sin generar nada. Si la ventana es ancha, queda a la izquierda de los controles; si es estrecha, encima. Se ve también con formatos que el reproductor de **Marcador** no admite |
| **Momento** | El tiempo del vídeo que se ve: se escribe (`12:30` o `1230`) o se elige con la barra de debajo. De partida, el del primer evento con tiempo y, si no hay, un tercio de la grabación. No se guarda |
| **Original** / **Ajustada** | Para comparar. Al tocar cualquier ajuste se vuelve a **Ajustada** |
| **Brillo**, **Contraste**, **Sombras**, **Saturación** y **Temperatura** | De −100 a +100, con 0 (sin tocar) de partida. **Sombras** aclara u oscurece sobre todo las zonas oscuras; **Temperatura** hacia el positivo da un tono más cálido y hacia el negativo, más frío |
| **Automático** | Mira momentos repartidos por toda la grabación, calcula los ajustes y los pone en los controles, donde se pueden retocar. Parte siempre de la grabación original, así que pulsarlo otra vez da lo mismo. Mientras calcula dice «Analizando…»; si la grabación no necesita nada, los deja a 0 y dice «La imagen ya está bien.», y si no puede analizarla, lo avisa y no cambia nada. Si entretanto se elige otro vídeo, el resultado no se aplica |
| **Previsualizar 30 segundos** | Genera 30 segundos desde el **Momento**, con los ajustes, el marcador, los patrocinadores y el sonido, a la resolución y con la calidad del resultado, sin las pantallas de antes ni del final (mira [Previsualización](#previsualización-de-30-segundos)) |
| **Usar los últimos** | Copia los ajustes del último proyecto, distinto de este, en que se cambiaron (cada set es un proyecto). Cambiarlos después no afecta al otro. No aparece si no hay de dónde copiar |
| **Restablecer** | Pone todos a 0 |

![Grupo «Imagen» con los ajustes de «Automático»](capturas/exe-82-video-imagen.png)

##### Previsualización de 30 segundos

Está disponible cuando se puede pulsar **Generar vídeo**; los ajustes, la imagen y **Automático** funcionan aunque falte algo. Si quedan menos de 30 segundos hasta el final, son los últimos 30; si el vídeo dura menos, entero. Con **Peso máximo** y el modo **Lento** es una aproximación, porque se genera en un solo paso.

Mientras se genera, en lugar del botón se ven el avance, el tiempo que queda y **Cancelar**. No ocupa un puesto en la cola ni espera a que acabe el vídeo que se esté generando, y no deja archivos en la carpeta de destino. Al terminar, se reproduce donde estaba la imagen, se puede repetir y **Volver a la imagen** la quita. También se vuelve a la imagen al cambiar un ajuste o pulsar **Automático**, **Usar los últimos** o **Restablecer**. Generar el vídeo, salir de **Vídeo** o cerrar el programa la detienen; si falla, se avisa y los ajustes se conservan.

![Previsualización de 30 segundos](capturas/exe-83-video-previsualizacion.png)

Si no se puede leer la imagen de un momento, se avisa («No se puede leer la imagen de ese momento.») y los ajustes se pueden cambiar igualmente. El programa recuerda los ajustes de cada proyecto en ese equipo; no entran en la copia de seguridad ni en el ZIP, y un proyecto nuevo o duplicado empieza sin ellos. Cada vídeo puesto en cola se genera con los que tenía entonces.

#### Peso máximo

Para que el vídeo no pase de un peso dado (por ejemplo, el límite de una plataforma o de un correo). El programa ajusta la compresión, descuenta el audio y deja un margen del 5 %; no hace falta saber de formatos. El campo admite coma o punto (`1,5`), la unidad se elige a su derecha y vacío significa «sin peso máximo»; el programa recuerda lo escrito, la unidad y el modo para ese proyecto en ese equipo, y no entra en la copia de seguridad ni en el ZIP.

Al escribir un peso aparecen estos elementos y la **Calidad** queda apartada, sin descripción:

| Elemento | Notas |
|---|---|
| **Modo** | **Rápido** (de partida) o **Lento**, sin más texto. En **Rápido** se genera en un solo paso, como sin máximo, y puede pasarse un poco; si ocurre, se avisa al terminar. **Lento** analiza antes todo el vídeo, tarda más o menos el doble y se acerca mucho al máximo sin pasarse |
| **Aviso de cuánto se notará** | Con el peso estimado: «Sin pérdida apreciable», «Se nota algo» o «Se verá bastante peor». Se calcula con la resolución, las imágenes por segundo, la duración (con las pantallas previas y la final) y el audio del vídeo, no con su contenido: nunca promete que sea igual al original. Se actualiza solo, un instante después de dejar de escribir; mientras tanto dice «Calculando…» |
| **Propuesta de resolución** | Solo si se verá bastante peor y una resolución menor lo mejora (por ejemplo, Full HD en vez de 4K): se dice cómo quedaría y se puede **Usar esa resolución** o **Dejar como está**. Después se puede cambiar de idea con **Usar la resolución del vídeo** o **Ver la propuesta**. No se recuerda: se decide cada vez. Cambia solo el tamaño; la velocidad, los fotogramas y la duración se conservan, y el marcador mantiene su posición y proporción |

Si el peso máximo es mayor del que necesita la calidad Alta, se dice que sobra y que el vídeo pesará menos: no se infla hasta llegar a él. Si el programa no sabe cuánto ocupa el audio del original, indica que la estimación es aproximada. Si ninguna resolución basta, se dice cuánto haría falta para que solo se note algo.

| Peso máximo con propuesta | Resolución menor aceptada |
|---|---|
| ![Peso máximo con aviso y propuesta](capturas/exe-58-video-peso-maximo.png) | ![Resolución menor aceptada](capturas/exe-59-video-resolucion-menor.png) |

| Confirmación antes de generar | Peso demasiado pequeño |
|---|---|
| ![Confirmación: se verá bastante peor](capturas/exe-60-dialogo-peso-confirmar.png) | ![Peso máximo demasiado pequeño](capturas/exe-61-video-peso-pequeno.png) |

#### Qué impide generar

No haber elegido vídeo, una barra de desplazamiento o un logo fijo con tantos patrocinadores que no se puede dibujar (§[4.8](#48-patrocinadores)), que no esté o no se pueda leer, eventos sin tiempo, con tiempo negativo o desordenados, que todos los cambios sean posteriores al final del vídeo, que el marcador solo aparezca mientras la portada está encima, que la portada encima del vídeo pase del final de la grabación («La portada encima del vídeo termina en 25:08.000, después del final de la grabación (25:00.000): adelanta su inicio o acórtala.»), o un peso máximo que no es un número («El peso máximo tiene que ser un número…») o que no da ni para el audio («como mínimo, 1,8 MB»); en esos casos encima del botón dice «Falta corregir el peso máximo» y el campo se marca en rojo. **Ver esos eventos en la cronología** lleva a ellos ya filtrados.

| Eventos sin tiempo o desordenados | Partido recién importado | Vídeo no encontrado |
|---|---|---|
| ![Faltan datos](capturas/exe-30-video-faltan-datos.png) | ![Eventos sin tiempo](capturas/exe-45-video-eventos-sin-tiempo.png) | ![Vídeo no encontrado](capturas/exe-46-video-no-encontrado.png) |

#### Advertencias

No impiden generar, pero se pide confirmación antes de empezar: cambios posteriores al final del vídeo, poco espacio en la carpeta (con peso máximo se cuenta ese peso y, en **Lento**, los archivos del análisis, que pueden ocupar varios GB mientras dura), frecuencia de fotogramas variable, HDR o más de 8 bits, vídeo entrelazado y píxeles no cuadrados.

Con peso máximo, si el aviso es «Se verá bastante peor» y no se ha aceptado una resolución menor, antes de empezar se pregunta «¿Quieres continuar?» con **Cancelar** y **Continuar**. Se comprueba con lo que se va a generar de verdad, no con lo que se vio al escribir.

La alineación activada pero vacía solo se avisa encima del botón, sin pedir confirmación.

#### Varios vídeos seguidos

Mientras se genera un vídeo se puede pedir otro, de este proyecto o de otro: el botón **Generar vídeo** pasa a decir **Poner en cola**. Los vídeos se generan de uno en uno, en el orden en que se pidieron, y cada uno empieza en cuanto acaba el anterior, aunque falle o se cancele; así se pueden dejar todos los sets pedidos y no hay que volver al acabar cada uno.

- Al pulsar **Poner en cola** se hacen las mismas comprobaciones, avisos y confirmaciones que al generar, con el título «Antes de poner en cola:» en lugar de «Antes de empezar:». Se decide entonces, no al llegar su turno. Los avisos de espacio suman lo que ocuparán los vídeos que ya esperan en el mismo disco, y si el proyecto ya tiene un vídeo en marcha o esperando, se avisa de que ya hay uno en cola.
- Al ponerlo en cola, un aviso breve dice **Puesto en cola: va el 2.º** (el puesto, contando el que está generándose). Si no había nada en marcha, empieza en el momento y no hay aviso.
- Cada vídeo se genera con el proyecto y lo elegido tal como estaban al pulsar **Poner en cola**: lo que se edite o se cambie después no entra en él.
- La barra de estado dice el avance del que se genera y cuántos esperan, y lleva al panel [Trabajos pendientes](#trabajos-pendientes); **Cancelar** cancela el que está en marcha y, sin más, empieza el siguiente.
- El resultado que se ve en **Vídeo** es el del último vídeo terminado, fallido o cancelado de ese proyecto. Mientras se prepara o se genera un vídeo, de este proyecto o de otro, solo se ve su avance: el resultado anterior (texto, avisos y **Abrir carpeta**) se oculta y vuelve, ya el del nuevo, cuando acaba. Si solo hay vídeos esperando o la cola está en pausa, se sigue viendo el anterior.

![Poner en cola con un vídeo generándose](capturas/exe-66-video-poner-en-cola.png)

#### Trabajos pendientes

Un panel que se abre por la derecha (en una ventana estrecha, desde abajo) con **Ver la cola** en **Vídeo**, con el texto de la barra de estado o con el botón de la portada. Muestra tres apartados, que solo aparecen si tienen algo; sin ningún trabajo dice «No hay vídeos en la cola.»:

![Trabajos pendientes](capturas/exe-67-trabajos-pendientes.png)

| Apartado | Qué muestra | Qué se puede hacer |
|---|---|---|
| **En marcha** | El nombre del vídeo y del proyecto, el peso máximo con su modo si lo tiene (por ejemplo, «Peso máximo: 2,0 GB · Lento»), y la fase, el porcentaje y el tiempo restante con su barra | **Cancelar**, con confirmación «¿Cancelar el vídeo?» y las opciones **Seguir generando** y **Cancelar el vídeo**. No deja ningún archivo y empieza el siguiente |
| **En cola** | Los que esperan, en el orden en que se generarán, cada uno con un asa de seis puntos a la izquierda. Si la cola está en pausa, encima dice **En pausa** con el botón **Reanudar** | **Reanudar** empieza a generarlos, en ese orden. Se arrastran desde el asa a otro puesto (ver [Arrastrar para cambiar el orden](#arrastrar-para-cambiar-el-orden)); **Subir** y **Bajar** los cambian de puesto de uno en uno (el primero no tiene **Subir** y el último no tiene **Bajar**); **Quitar de la cola** lo saca sin afectar a los demás. El que está en marcha no se mueve |
| **Terminados** | Cada vídeo ya acabado: **Terminado**, **Cancelado** o **No se ha podido generar** con su motivo | **Abrir carpeta** (solo los terminados), **Quitar** de la lista y **Quitar los terminados** |

- Se guardan hasta 20 terminados; al pasar de ahí se olvidan los más antiguos.
- Al abrirlo, el foco va al título; al cambiar un puesto, se queda en el trabajo movido; al cerrarlo (**Cerrar** o Escape), vuelve a donde estaba. Se maneja entera con el teclado.
- Los lectores de pantalla oyen cuándo empieza, termina, falla o se cancela un vídeo, o cuando se cambia un puesto, pero no el porcentaje.
- El panel se actualiza solo mientras está abierto.

##### Arrastrar para cambiar el orden

Con ratón, dedo o lápiz, se agarra el asa de un trabajo que espera y se suelta en el puesto que se quiere, entre los que esperan:

- Mientras se arrastra, una copia con el nombre sigue al puntero, el trabajo original queda atenuado y una **línea de destino** marca dónde quedará.
- La línea no sale del conjunto de los que esperan: por encima del que se está generando, el destino es el primer puesto de los que esperan, y por debajo de ellos, el último. El que está en marcha y los terminados no tienen asa y no se pueden arrastrar.
- Cerca del borde superior o inferior de la lista, esta se desplaza sola mientras se mantiene el puntero ahí.
- **Esc**, o soltar fuera del panel, cancela: el trabajo vuelve a su puesto y el orden no cambia. **Esc** durante un arrastre no cierra el panel.
- Soltar cambia el orden en un solo paso y se anuncia «pasa al puesto 1». Los trabajos se generan en el nuevo orden, que también se conserva si se cierra el programa y se vuelve a abrir.
- Mientras se arrastra, el panel no se actualiza. Si el trabajo que se arrastra empieza a generarse antes de soltarlo, el arrastre se cancela, el orden de los demás no cambia y se avisa «ya no se puede mover».
- El asa no es un control de teclado: con el teclado se usan **Subir** y **Bajar**.

#### Cerrar y reanudar la cola

Cerrar el programa no pierde los vídeos pendientes:

- Si se cierra mientras se genera un vídeo, o con vídeos esperando, se pide confirmación: «Quedan 3 vídeos por generar. Si cierras, se pararán y podrás reanudarlos al volver a abrir.» (con uno, «Queda 1 vídeo por generar…»), con **Seguir** y **Cerrar**. **Seguir** deja la ventana abierta y la cola sigue.
- Con **Cerrar**, el vídeo en marcha se detiene sin dejar archivos y vuelve a la cola, el primero; los que esperaban se conservan en su orden, también si se había cambiado.
- Al volver a abrir el programa, la cola está **en pausa**: no empieza sola. La portada dice «3 vídeos en pausa», la barra de estado «Vídeo · 3 en pausa», y en [Trabajos pendientes](#trabajos-pendientes) **Reanudar** los genera en ese orden. También se pueden quitar o cambiar de orden antes. El que se detuvo al cerrar empieza de cero.
- Si la cola está en pausa y no hay nada en marcha, cerrar no pregunta: se queda igual para la próxima vez.
- Si se pide un vídeo con la cola en pausa, va al final y se pregunta «Hay vídeos en pausa. ¿Reanudar la cola?», con **Dejar en pausa** y **Reanudar**.
- Si el programa termina de forma inesperada mientras se genera (se cierra desde el Administrador de tareas o falla), la generación se para con él enseguida.
- Si el ordenador se apaga de golpe mientras se genera (un corte de luz), o el programa termina como en el punto anterior, al volver a abrir se borran el archivo a medias que quedó en la carpeta de destino y los temporales de esa generación, y ese vídeo vuelve a la cola, el primero, en pausa.
- Cada vídeo se comprueba al llegar su turno: si su vídeo original ya no está, ha cambiado o falta espacio, ese no se genera, dice por qué y sigue el siguiente. Si la copia del proyecto que se guardó al ponerlo en cola no se puede leer, aparece en **Terminados** como «No se ha podido generar. No se ha podido recuperar la copia del proyecto.».
- Mientras se genera, el ordenador no se suspende por inactividad (la pantalla sí puede apagarse); al terminar la cola, pausarla o cerrar el programa, vuelve a poder suspenderse según su configuración. Cerrar la tapa del portátil lo suspende igualmente.

![Cerrar mientras se genera](capturas/exe-33-dialogo-cerrar-generando.png)

#### Generación y resultado

| Generando | Terminado |
|---|---|
| ![Generando el vídeo](capturas/exe-32-video-generando.png) | ![Vídeo terminado](capturas/exe-34-video-terminado.png) |

- Se ven el avance y el tiempo restante, y se puede **Cancelar** (no queda ningún archivo a medias, tampoco los del análisis).
- En modo **Lento** el avance tiene dos fases, «Analizando el vídeo» y «Generando el vídeo», y el tiempo restante cuenta las dos:

![Analizando el vídeo](capturas/exe-62-video-analizando.png)

- Con peso máximo, si el vídeo pesa menos que el máximo o, en **Rápido**, algo más, el resultado lo dice con el peso real («El vídeo pesa 35,1 MB: no ha hecho falta llegar al máximo de 100,0 MB»).
- Se puede cambiar de sección o de proyecto; lo que se edite no entra en ese vídeo. El avance sigue a la vista en la barra de estado.
- Al terminar se muestra la ruta, los avisos si los hay y **Abrir carpeta**. Si el vídeo ya está guardado pero no se puede leer su peso, termina bien y solo falta el aviso del peso.
- Si la comprobación del vídeo generado se agota («No se ha podido comprobar el vídeo generado: ha tardado demasiado»), el vídeo se descarta, pero el aviso habla de esa comprobación, no de la lectura del original.
- Cerrar el programa mientras genera pide confirmación y el vídeo se puede reanudar al volver a abrir: ver [Cerrar y reanudar la cola](#cerrar-y-reanudar-la-cola).

---

## 5. Ventanas de Windows

Son diálogos del propio sistema, así que su aspecto depende de la versión de Windows. En las capturas se han tapado el panel lateral y alguna ruta para no mostrar carpetas personales.

### Elegir vídeo

Desde **Marcador**, **Cronología** o **Vídeo**. Filtra `mp4, mov, mkv, mts, m2ts, m4v, avi, webm`, con la opción «Todos los archivos».

![Diálogo para elegir vídeo](capturas/exe-51-dialogo-elegir-video.png)

### Elegir carpeta de destino

![Diálogo para elegir carpeta](capturas/exe-52-dialogo-elegir-carpeta.png)

### Guardar el ZIP

![Diálogo para guardar el ZIP](capturas/exe-53-dialogo-guardar-zip.png)

La misma ventana guarda la imagen y el PDF de las [estadísticas del proyecto](#estadísticas-del-proyecto), con el tipo «Imagen PNG» o «Documento PDF».

### Avisos de arranque

| Falta WebView2 | El programa no puede abrirse |
|---|---|
| ![Falta WebView2](capturas/exe-54-aviso-falta-webview2.png) | ![No se ha podido abrir](capturas/exe-55-aviso-no-arranca.png) |

**Sí** abre la página de descarga de WebView2. Los detalles técnicos de cualquier fallo quedan en `%LOCALAPPDATA%\VolleyScore\registro.txt`. Si el programa no puede ni crear ese registro, el aviso dice solo «No se ha podido abrir el programa.», sin citar ningún archivo.

---

## 6. El vídeo generado

MP4 con las pantallas previas activadas y la grabación con el marcador superpuesto. El vídeo original no se modifica.

| Portada | Alineación | Grabación con marcador |
|---|---|---|
| ![Portada](capturas/video-01-portada.png) | ![Alineación](capturas/video-02-alineacion.png) | ![Marcador sobre la grabación](capturas/video-03-marcador.png) |

- El vídeo dura lo mismo que la grabación más las pantallas previas y la pantalla final de patrocinadores, si la hay.
- Si la portada va encima de la grabación, no la alarga: se ve encima desde el momento indicado durante su duración, entera y centrada, con la grabación alrededor y, si no tiene fondo, también detrás. Entra y sale con un fundido de medio segundo, y mientras está no se ve el marcador, que vuelve con el resultado de ese momento. Con alineación, el vídeo empieza por ella y la portada se ve sobre la grabación, que va después. Sin pantallas previas, el audio se copia tal cual.
- Una portada sin fondo antes de la grabación deja ver detrás el primer fotograma.
- Las piezas de patrocinio del proyecto (se montan en [Patrocinadores](#48-patrocinadores)) se ven sobre la grabación y debajo del marcador, en la misma proporción a cualquier resolución: logos fijos, carrusel, cortinilla y panel en las pausas, que aparecen, cambian y desaparecen con un fundido de medio segundo salvo los logos fijos; y la barra de desplazamiento, debajo de las demás, con los logos pasando de derecha a izquierda sin saltos. Mientras la portada está encima no se ve ninguna.
- La pantalla final de patrocinadores va justo después de la grabación. Durante ella no hay sonido, y el audio de la grabación se copia tal cual si no hay pantallas previas.
- El letrero de tiempo muerto dura 30 s, o menos si antes hay un punto o empieza o termina un set.
- Al terminar el partido, el marcador muestra los sets ganados, los puntos de todos los sets (el último incluido, tenga o no activado el resultado de los sets anteriores) y el letrero «FIN DEL PARTIDO»; ya no muestra el indicador de saque ni las marcas de tiempos muertos, aunque el diseño los tenga activados, y el marcador no se mueve por ello. Con el diseño horizontal, entre los sets ganados de los dos equipos se ve un «-» centrado, con el mismo tono atenuado que el de los resultados de cada set, de modo que se lee «2 - 1»; si el hueco no basta para el guion, el marcador deja el sitio necesario (la imagen ya lo tiene reservado y mide igual en todos los momentos), y si sobra, el guion queda en el centro del hueco. No sale mientras se juega ni con el diseño apilado, donde los sets ganados van uno bajo otro.

![Marcador horizontal con el partido terminado: «2 - 1» entre los sets ganados](capturas/video-05-marcador-partido-terminado.png)

![Fotograma con un logo fijo, una cortinilla y la barra de desplazamiento](capturas/video-04-patrocinadores.png)

---

## 7. Reglas transversales

| Tema | Comportamiento |
|---|---|
| Guardado | Automático en las dos aplicaciones |
| Acciones destructivas | Piden confirmación; **Cancelar** (o Esc) es la respuesta por defecto |
| Marcador | Siempre se calcula a partir de la lista de eventos: al corregir uno, se actualiza todo lo posterior |
| Almacenamiento web | En el navegador del dispositivo y en la nube; los partidos se borran de la nube 30 días después del último cambio |
| Almacenamiento Windows | `%LOCALAPPDATA%\VolleyScore`: proyectos, preferencias y registro técnico |
| Conexión | La web anota y se abre sin conexión una vez visitada; el programa solo la necesita para importar por código |
| Idioma | Español |
| Letra | La del sistema en dispositivos de Apple; en los demás, Inter |
| Tema | La cabecera, la barra de estado, las portadas y los diálogos siguen el tema claro u oscuro del sistema, salvo en la web, donde la portada y el formulario de partido nuevo llevan el elegido en el dispositivo, claro mientras no se elija otro, igual que anotar y seguir, con el azul como color de lo que se puede pulsar. El resto de pantallas, también, salvo anotar y seguir, que son claras mientras no se elija oscuro, y el escenario, que es siempre oscuro. Las tarjetas y listas no tienen borde; las opciones de activar son interruptores y las de elegir una entre pocas, controles segmentados |
| Pulsar como en una aplicación | Los botones y las secciones no seleccionan su texto al pulsarlos varias veces y muestran la flecha, no la mano (la mano, solo en los enlaces). Los campos, códigos y rutas se pueden seleccionar y copiar |
| Diálogos | Se abren como una hoja sobre el fondo oscurecido y desenfocado, siguiendo el tema claro u oscuro del sistema (al anotar y al seguir, el de la pantalla). En pantallas de menos de 600 px de ancho suben desde abajo y ocupan todo el ancho. «Cancelar» (o «No»), con fondo azul suave, va a la izquierda y la acción a la derecha; la que borra o sustituye datos, en rojo. `Esc` los cierra sin cambiar nada |

Para el uso paso a paso, ver la [guía de uso](guia-de-uso.md) y los [problemas frecuentes](problemas-frecuentes.md).
