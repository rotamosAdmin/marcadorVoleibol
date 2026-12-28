# image-adjustments Specification

## Purpose

Ajustar la luz y el color de la grabación (a mano o con una propuesta automática), ver cómo queda y previsualizar 30 segundos antes de generar el vídeo, sin cambiar los colores del marcador.

## Requirements

### Requirement: Ajustar la imagen de la grabación
En «Vídeo», el programa MUST permitir ajustar, de forma opcional, el brillo, el contraste, las sombras, la saturación y la temperatura de la grabación, cada uno de −100 a 100 con 0 de partida. Los ajustes MUST aplicarse a toda la grabación y MUST NOT cambiar los colores del marcador, las pantallas ni los patrocinadores. Con todos a 0, el vídeo MUST generarse como si no existieran.

#### Scenario: Grabación oscura
- **WHEN** se sube el brillo a 30 y se genera el vídeo
- **THEN** la grabación se ve más clara en todo el vídeo y el marcador conserva sus colores

#### Scenario: Sin ajustes
- **WHEN** todos los ajustes están a 0
- **THEN** el vídeo se genera con las mismas órdenes que antes de existir los ajustes

#### Scenario: Con pantallas y patrocinadores
- **WHEN** se genera con ajustes un proyecto con portada y patrocinadores
- **THEN** la portada y los patrocinadores tienen los mismos colores que sin ajustes

#### Scenario: Características del vídeo
- **WHEN** se genera un vídeo con ajustes
- **THEN** conserva la resolución, los fotogramas, la duración y el sonido igual que sin ellos

### Requirement: Imagen del partido con los ajustes
El programa MUST mostrar una imagen de la grabación con los ajustes aplicados, que cambie al mover cada control sin generar nada, y MUST permitir elegir el momento y compararla con la original. MUST verse igual que ese momento en el vídeo final, salvo diferencias inapreciables.

#### Scenario: Mover un control
- **WHEN** se mueve la saturación
- **THEN** la imagen cambia mientras se mueve

#### Scenario: Comparar
- **WHEN** se elige «Original»
- **THEN** se ve la imagen sin ajustes, y al elegir «Ajustada» vuelve a verse con ellos

#### Scenario: Otro momento
- **WHEN** se elige el minuto 12:30
- **THEN** la imagen pasa a ser la de ese momento, con los mismos ajustes

#### Scenario: Formato que el reproductor no admite
- **WHEN** el vídeo no se puede ver en «Marcador» pero sí se puede generar
- **THEN** la imagen se muestra igualmente

#### Scenario: Imagen no disponible
- **WHEN** no se puede leer la imagen de ese momento
- **THEN** se avisa y los ajustes se pueden cambiar igualmente

### Requirement: Ajuste automático
El programa MUST ofrecer «Automático», que MUST calcular los ajustes a partir de momentos repartidos por toda la grabación y ponerlos en los controles, donde se pueden cambiar. MUST NOT aplicarse sin pulsarlo, y el resultado MUST ser el mismo aunque los controles tuvieran otros valores.

#### Scenario: Grabación oscura
- **WHEN** se pulsa «Automático» con una grabación oscura
- **THEN** los controles pasan a unos valores que la aclaran y la imagen los muestra

#### Scenario: Retocar
- **WHEN** después se baja el contraste
- **THEN** los demás valores propuestos se conservan

#### Scenario: Imagen correcta
- **WHEN** la grabación no necesita ajustes
- **THEN** los controles quedan a 0 y se dice «La imagen ya está bien.»

#### Scenario: Suelo de un color fuerte
- **WHEN** el suelo naranja del pabellón ocupa casi toda la imagen y la luz es neutra
- **THEN** la temperatura no se corrige por el color del suelo

#### Scenario: Mientras calcula
- **WHEN** el cálculo está en marcha
- **THEN** se indica, y si se cambia de vídeo su resultado no se aplica

#### Scenario: Fallo
- **WHEN** no se puede analizar la grabación
- **THEN** se avisa y los controles conservan sus valores

### Requirement: Previsualización de 30 segundos
El programa MUST permitir generar 30 segundos desde el momento elegido, con los ajustes, el marcador, los patrocinadores y el sonido, a la resolución y con la calidad del resultado, y MUST mostrarlos dentro del programa. MUST NOT dejar archivos en la carpeta de destino ni ocupar un puesto en la cola. MUST mostrar el avance y poder cancelarse.

#### Scenario: Previsualizar
- **WHEN** se pide la previsualización desde 12:30
- **THEN** al terminar se puede ver y repetir ese fragmento, con el marcador que corresponde a cada instante

#### Scenario: Cerca del final
- **WHEN** se elige un momento a 10 segundos del final
- **THEN** se previsualizan los últimos 30 segundos

#### Scenario: Vídeo corto
- **WHEN** la grabación dura menos de 30 segundos
- **THEN** se previsualiza entera

#### Scenario: Cambiar un ajuste después
- **WHEN** se cambia un ajuste con la previsualización a la vista
- **THEN** se vuelve a la imagen con el nuevo ajuste y se puede pedir otra previsualización

#### Scenario: Con otro vídeo generándose
- **WHEN** se pide mientras se genera un vídeo
- **THEN** la previsualización se genera sin esperar a que acabe y la cola no cambia

#### Scenario: Cancelar o generar
- **WHEN** se cancela, o se pulsa «Generar vídeo» con la previsualización a medias
- **THEN** la previsualización se detiene sin dejar archivos

#### Scenario: Faltan datos
- **WHEN** el vídeo no se puede generar porque falta algo
- **THEN** la previsualización no está disponible, pero los ajustes, la imagen y «Automático» sí, si hay un vídeo legible

#### Scenario: Cerrar el programa
- **WHEN** se cierra el programa
- **THEN** la previsualización se detiene y se borra, y si no se pudo borrar, se borra al volver a abrir

### Requirement: Recordar y reutilizar los ajustes
El programa MUST recordar los ajustes de cada proyecto en el equipo, sin incluirlos en el ZIP. Un proyecto nuevo MUST empezar sin ajustes. «Usar los últimos» MUST copiar los del último proyecto en que se cambiaron, y «Restablecer» MUST ponerlos todos a 0.

#### Scenario: Volver al proyecto
- **WHEN** se cierra el programa y se vuelve a abrir el proyecto
- **THEN** los ajustes son los que se dejaron

#### Scenario: Siguiente set
- **WHEN** se ajusta el set 1, se abre el proyecto del set 2 y se pulsa «Usar los últimos»
- **THEN** el set 2 toma los ajustes del set 1, y cambiarlos después no afecta al set 1

#### Scenario: Nada que copiar
- **WHEN** no se ha ajustado ningún otro proyecto
- **THEN** «Usar los últimos» no aparece

#### Scenario: Restablecer
- **WHEN** se pulsa «Restablecer»
- **THEN** todos los ajustes quedan a 0

### Requirement: Ajustes en la cola
Cada vídeo encolado MUST generarse con los ajustes que tenía al ponerlo en cola, también después de cerrar y volver a abrir el programa.

#### Scenario: Cambiar después de encolar
- **WHEN** se encola un vídeo con brillo 30 y luego se cambia a 0
- **THEN** ese vídeo se genera con brillo 30

#### Scenario: Reanudar
- **WHEN** se cierra el programa con ese vídeo esperando y se reanuda la cola al volver a abrir
- **THEN** se genera con brillo 30

#### Scenario: Cola de una versión anterior
- **WHEN** se abre una cola guardada antes de existir los ajustes
- **THEN** sus vídeos se conservan y se generan sin ajustes

### Requirement: Grupo «Imagen» en la pestaña Vídeo
Los ajustes MUST estar en un grupo «Imagen» de «Vídeo», plegado de partida, que diga si hay ajustes sin tener que desplegarlo. MUST usar los mismos componentes, colores y modos claro y oscuro que el resto del programa, y MUST poder manejarse entero con el teclado.

#### Scenario: Plegado
- **WHEN** se abre «Vídeo» en un proyecto con ajustes
- **THEN** el grupo está plegado y dice «Con ajustes»

#### Scenario: Ventana estrecha
- **WHEN** la ventana no tiene ancho para la imagen y los controles juntos
- **THEN** la imagen queda encima de los controles, sin desplazamiento horizontal

#### Scenario: Sin vídeo
- **WHEN** no se ha elegido vídeo
- **THEN** el grupo «Imagen» no aparece

#### Scenario: Lector de pantalla
- **WHEN** se recorre el grupo con un lector de pantalla
- **THEN** cada control dice su nombre y su valor
