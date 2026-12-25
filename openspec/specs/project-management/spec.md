# project-management Specification

## Purpose

Crear, conservar y organizar proyectos de partido en el propio equipo, sin cuentas ni servidores, y moverse con claridad entre las secciones de la aplicación.

## Requirements

### Requirement: Crear proyecto
El sistema MUST permitir crear un proyecto sin rellenar nada antes, con el nombre provisional «Partido sin nombre», y MUST NOT guardarlo hasta que se cambie algo. El nombre del partido MUST seguir siendo obligatorio.

#### Scenario: Solo con nombre
- **WHEN** en un proyecto nuevo se escribe el nombre
- **THEN** el proyecto se guarda y aparece en la lista

#### Scenario: Sin nombre
- **WHEN** se borra el nombre del partido
- **THEN** se indica que es obligatorio y se conserva el anterior

### Requirement: Guardado automático local
El sistema MUST guardar automáticamente cada cambio en el equipo y MUST avisar si el guardado falla. Un fallo a mitad de un guardado MUST NOT estropear lo guardado antes.

#### Scenario: Cerrar y volver
- **WHEN** el usuario modifica un proyecto, cierra la aplicación y la vuelve a abrir
- **THEN** el proyecto conserva equipos, escudos, eventos y diseños

#### Scenario: Fallo de guardado
- **WHEN** no se puede guardar, por ejemplo por falta de espacio
- **THEN** se muestra un aviso visible que recomienda exportar el proyecto

#### Scenario: Proyecto dañado
- **WHEN** un proyecto guardado no se puede leer
- **THEN** se indica, no se borra y los demás se pueden usar

### Requirement: Lista de proyectos
Al pulsar «Abrir proyecto existente», el sistema MUST mostrar los proyectos guardados, del más reciente al más antiguo, y permitir abrirlos, duplicarlos, exportarlos y eliminarlos.

#### Scenario: Sin proyectos
- **WHEN** no hay ningún proyecto
- **THEN** se ofrece crear uno o importarlo

### Requirement: Duplicar proyecto
El sistema MUST permitir duplicar un proyecto como copia independiente.

#### Scenario: Copia independiente
- **WHEN** el usuario duplica un proyecto y modifica la copia
- **THEN** el original no cambia

### Requirement: Eliminar proyecto con confirmación
El sistema MUST pedir confirmación, mostrando el nombre, antes de eliminar un proyecto.

#### Scenario: Cancelar
- **WHEN** el usuario cancela la confirmación
- **THEN** el proyecto se conserva

### Requirement: Navegación
El sistema MUST dar acceso directo a inicio, partido, equipos, marcador, cronología, diseño con vista previa, patrocinadores y vídeo, e indicar el proyecto y la sección actuales. Al inicio se vuelve pulsando el nombre de la aplicación. No hay sección de sets: una dirección guardada de la antigua MUST llevar a «Partido».

#### Scenario: Cambiar de sección
- **WHEN** el usuario pasa de la cronología al diseño de un proyecto
- **THEN** ve el diseño de ese proyecto y se indica la sección actual

#### Scenario: Dirección antigua de «Sets»
- **WHEN** se abre `#/proyecto/<id>/sets`
- **THEN** se ve «Partido» de ese proyecto

### Requirement: Interfaz adaptable
La interfaz MUST ser cómoda a pantalla completa y utilizable en una ventana estrecha.

#### Scenario: Ventana estrecha
- **WHEN** la ventana mide 400 píxeles de ancho
- **THEN** los controles siguen siendo accesibles sin desplazamiento horizontal

### Requirement: Privacidad
La aplicación MUST NOT enviar vídeos ni datos de los proyectos fuera del equipo, ni permitir que otros programas o páginas web los lean a través de ella.

#### Scenario: Uso completo
- **WHEN** el usuario crea un proyecto, ve su vídeo y genera el resultado
- **THEN** no se envía nada por la red

#### Scenario: Página ajena
- **WHEN** una página abierta en un navegador del equipo intenta leer el vídeo a través de la aplicación
- **THEN** se rechaza

### Requirement: Cabecera del proyecto
Con un proyecto abierto, la cabecera MUST mostrar su nombre, a su derecha un lápiz para cambiarlo allí mismo y, al final de la línea, «Volver». El campo que aparece al pulsar el lápiz MUST tener el mismo aspecto que los demás campos de texto, con su línea fina. Intro o salir del campo guarda; Escape cancela; un nombre vacío conserva el anterior. Las secciones MUST NOT repetir su nombre como título visible.

#### Scenario: Cambiar el nombre
- **WHEN** se pulsa el lápiz, se escribe otro nombre y se confirma con Intro
- **THEN** la cabecera, «Partido» y el nombre propuesto para el vídeo muestran el nuevo

#### Scenario: Cancelar
- **WHEN** se pulsa el lápiz, se escribe y se pulsa Escape
- **THEN** el nombre sigue siendo el anterior

#### Scenario: Aspecto del campo
- **WHEN** se pulsa el lápiz
- **THEN** el campo se ve con el fondo, la línea y el anillo de foco de los demás campos de texto

### Requirement: Almacenamiento intercambiable
Los proyectos, los partidos en directo y los patrocinadores guardados MUST leerse y escribirse a través de interfaces propias del estudio, y las migraciones de lo guardado MUST poder aplicarse con cualquier almacenamiento. Cambiar de almacenamiento MUST NOT obligar a tocar más que su adaptador y el punto donde se elige.

#### Scenario: Otro almacenamiento
- **WHEN** se sustituye IndexedDB por otro almacenamiento
- **THEN** basta con escribir su adaptador, y los proyectos y partidos guardados con versiones anteriores se abren igual

#### Scenario: Pruebas sin el navegador
- **WHEN** se prueban los servicios que guardan proyectos, partidos o patrocinadores
- **THEN** las pruebas usan un almacenamiento en memoria y no dependen de IndexedDB
