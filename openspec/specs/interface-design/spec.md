# interface-design Specification

## Purpose

Dar a la web y al `.exe` un aspecto común de aplicación nativa, legible en claro y en oscuro, cómodo para operar con el dedo durante un partido y que pueda cambiar sin romper las pruebas.

## Requirements

### Requirement: Modo claro y oscuro
La interfaz MUST seguir el tema claro u oscuro del sistema operativo, en el navegador y en el `.exe`. La vista previa del marcador MUST verse siempre en oscuro. Las pantallas de anotar y de seguir un partido MUST verse en claro por defecto, con cualquier tema del sistema, y MUST ofrecer un botón para pasar a oscuro y volver a claro; la elección MUST recordarse en cada dispositivo y valer para ambas pantallas.

#### Scenario: Sistema en oscuro
- **WHEN** Windows está en modo oscuro y se abre el `.exe`
- **THEN** el fondo es negro, las tarjetas gris muy oscuro y el texto blanco

#### Scenario: Sistema en claro
- **WHEN** el móvil está en modo claro y se abre la portada de la web
- **THEN** el fondo es gris claro y las tarjetas blancas

#### Scenario: Anotar por primera vez
- **WHEN** el móvil está en modo oscuro y se anota un partido por primera vez en él
- **THEN** la pantalla de anotar se ve en claro, con un icono de luna bajo «Volver»

#### Scenario: Pasar a oscuro
- **WHEN** en la pantalla de anotar se toca la luna
- **THEN** la pantalla pasa a oscuro y el icono pasa a ser un sol, que la devuelve a claro

#### Scenario: Se recuerda
- **WHEN** se ha pasado a oscuro al anotar y luego se sigue un partido en el mismo móvil
- **THEN** la pantalla de seguir también se ve en oscuro, con el sol para volver a claro

### Requirement: Jerarquía sin bordes
Las tarjetas, paneles, listas y tablas MUST distinguirse del fondo por su color de superficie, no por un borde a su alrededor; dentro de ellas, las filas MUST separarse con divisores finos. El color de acento MUST reservarse para lo que se puede pulsar, lo seleccionado y el foco.

#### Scenario: Formulario de un equipo
- **WHEN** se abre la sección «Equipos» de un proyecto
- **THEN** cada grupo de datos es una tarjeta sin borde sobre el fondo, con una fila por dato

#### Scenario: Texto no pulsable
- **WHEN** se mira un título o una cifra
- **THEN** no usa el color de acento

### Requirement: Controles táctiles
Todo control pulsable MUST tener al menos 44 px de alto y de ancho de zona de pulsación, MUST responder visualmente al pulsarlo y MUST NOT seleccionar texto al pulsarlo varias veces seguidas. Los campos de texto, los códigos de partido y las rutas de archivo MUST seguir pudiéndose seleccionar y copiar.

#### Scenario: Sumar puntos deprisa
- **WHEN** en la pantalla de anotar se pulsa varias veces seguidas la zona de un equipo
- **THEN** cada pulsación suma un punto, la zona se encoge levemente al pulsarla y no se selecciona texto

#### Scenario: Copiar el código
- **WHEN** se mantiene pulsado o se arrastra sobre el código de lectura del partido
- **THEN** se puede seleccionar y copiar

### Requirement: Interruptores y selectores
Las opciones de activar o desactivar MUST mostrarse como interruptores y las de elegir una entre pocas como controles segmentados, y MUST seguir siendo casillas y botones de opción para el teclado y los lectores de pantalla.

#### Scenario: Mostrar el saque
- **WHEN** en «Diseño» se pulsa el interruptor del saque
- **THEN** cambia de posición con una animación y la vista previa deja de mostrar el saque

#### Scenario: Teclado
- **WHEN** se llega a un interruptor con el tabulador y se pulsa la barra espaciadora
- **THEN** cambia de estado, y el lector de pantalla lo anuncia como interruptor

### Requirement: Cifras tabulares
Los puntos, sets, tiempos, cuentas atrás, duraciones y contadores de la interfaz MUST usar cifras de ancho fijo.

#### Scenario: Cuenta atrás
- **WHEN** la cuenta atrás de un tiempo muerto pasa de 20 a 19
- **THEN** las cifras no se desplazan

### Requirement: Diálogos como hojas
Los diálogos MUST abrirse sobre un fondo oscurecido y desenfocado, con una entrada animada, y en pantallas estrechas MUST aparecer anclados abajo y a todo el ancho. MUST poder cerrarse con `Esc` cuando no exijan una respuesta.

#### Scenario: Eliminar un proyecto en el móvil
- **WHEN** a 375 px de ancho se pide eliminar un proyecto
- **THEN** la confirmación sube desde abajo, a todo el ancho, con la acción de eliminar en rojo

### Requirement: Barra de estado
Las pantallas de un proyecto MUST mostrar abajo una barra discreta con si el proyecto está guardado y, en el `.exe`, el progreso de la generación del vídeo mientras dure, desde cualquier sección. MUST NOT mostrar avisos sobre el envío a la nube mientras funcione.

#### Scenario: Generando desde otra sección
- **WHEN** se está generando el vídeo y se pasa a «Cronología»
- **THEN** la barra de estado sigue mostrando el porcentaje

#### Scenario: No se puede guardar
- **WHEN** falla el guardado del proyecto
- **THEN** la barra de estado lo indica con el color de aviso

### Requirement: Escenario de vista previa
La vista previa del marcador MUST mostrarse sobre un fondo oscuro con cuadrícula de transparencia y una etiqueta que diga «EN DIRECTO», con un punto rojo, si el partido procede de uno en directo que sigue abierto, o «LOCAL» en otro caso.

#### Scenario: Proyecto local
- **WHEN** se abre «Diseño» en un proyecto creado en el `.exe`
- **THEN** el marcador se ve sobre la cuadrícula oscura con la etiqueta «LOCAL»

### Requirement: Pruebas independientes del aspecto
Las pruebas automáticas que recorran la interfaz MUST localizar los elementos por su rol y nombre accesible, por atributos `aria-*` o por `data-testid`, y MUST NOT depender de clases de presentación. Cambiar el aspecto MUST NOT obligar a cambiar pruebas.

#### Scenario: Cambiar el estilo de un botón
- **WHEN** se cambia la clase de presentación de un botón de punto
- **THEN** todas las pruebas siguen pasando sin tocarlas

### Requirement: Campos editables visibles
Todo campo en el que se escribe (texto, número, fecha, hora y tiempo), en las secciones del proyecto, en sus diálogos, en la cabecera y en el panel «Importar proyecto» de los partidos disputados, MUST llevar en reposo una línea fina del color del foco, para que se vea dónde escribir. Con el foco MUST verse el anillo de siempre y, con un error, la línea roja. Desplegables, interruptores, casillas, selectores de color y de archivo MUST NOT llevarla.

#### Scenario: Campo sin tocar
- **WHEN** se abre «Partido» en un proyecto nuevo
- **THEN** «Nombre del partido», «Lugar» y los demás campos de texto se distinguen por su línea fina azul sin pulsarlos

#### Scenario: Campo numérico en una fila
- **WHEN** se mira «Opacidad (%)» en «Diseño»
- **THEN** el número lleva la misma línea, sin tocar los divisores de la lista

#### Scenario: Desplegable
- **WHEN** se mira «Tipografía» en «Diseño»
- **THEN** no lleva línea

#### Scenario: Importar por código
- **WHEN** se pulsa «Importar proyecto» en los partidos disputados
- **THEN** «Código o enlace del partido» lleva la línea fina azul sin pulsarlo, y el selector del archivo ZIP no la lleva

### Requirement: Títulos de grupo legibles
Los títulos de cada grupo («Partido», «Formato», «Se muestra», «Nombres»…) y las etiquetas que van encima de un campo MUST usar un gris más oscuro que el de los textos de nota, el mismo tono que la etiqueta «Código del partido» de la portada web, en modo claro y oscuro.

#### Scenario: Diseño en modo claro
- **WHEN** se abre «Diseño» en modo claro
- **THEN** «Formato» y «Se muestra» se leen con claridad sobre el fondo y los textos de nota siguen en su gris

### Requirement: Contraste del texto
Todo texto de la interfaz MUST tener un contraste de al menos 4,5:1 con su fondo en los dos temas, también los textos secundarios, los botones sobre fondo tintado y el indicador de saque con cualquier color de equipo.

#### Scenario: Al sol en el pabellón
- **WHEN** se mira el estado de envío o un botón secundario en la pantalla de anotar
- **THEN** su texto cumple el contraste mínimo en el tema claro y en el oscuro

#### Scenario: Color de equipo claro
- **WHEN** un equipo tiene un color muy claro y no saca
- **THEN** el indicador «Saque» de su tarjeta se sigue leyendo con el contraste mínimo

### Requirement: Nombres accesibles
El nombre accesible de cada botón MUST empezar por su texto visible, y cada pantalla MUST tener un encabezado de primer nivel.

#### Scenario: Control por voz
- **WHEN** quien anota dice «pulsar Saque» con el control por voz del móvil
- **THEN** se activa el botón de saque

#### Scenario: Partido que no existe
- **WHEN** se abre el enlace de un partido que no existe con un lector de pantalla
- **THEN** la pantalla anuncia un título que dice que no se ha encontrado

### Requirement: Pantallas con datos probadas
Las pantallas que cambian lo guardado (corregir eventos, la cola de vídeos, las reglas y el estado inicial, importar un marcador en directo) MUST tener pruebas automáticas que comprueben lo que queda guardado, y la cobertura MUST medirse sobre todos los ficheros del estudio.

#### Scenario: Error al corregir un evento
- **WHEN** un cambio hace que corregir un evento en la Cronología guarde otro distinto
- **THEN** las pruebas automáticas fallan antes de fusionarlo

#### Scenario: Cobertura sin trampas
- **WHEN** se mide la cobertura del estudio
- **THEN** cuentan también los ficheros que ninguna prueba carga
