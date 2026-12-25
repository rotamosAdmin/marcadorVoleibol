# video-composition Specification

## Purpose

Fusionar el marcador con el vídeo original en un MP4 nuevo que conserve sus características y solo se dé por bueno tras comprobarlo.

## Requirements

### Requirement: Original intacto
El programa MUST NOT modificar, mover ni borrar el vídeo original.

#### Scenario: Salida sobre el original
- **WHEN** el nombre elegido es el del original y la carpeta de destino es la suya
- **THEN** el resultado se guarda con un número y el original queda intacto

### Requirement: Conservar el vídeo
El MP4, en H.264, MUST conservar resolución, relación de aspecto, orientación, velocidad, instantes de los fotogramas y duración de la grabación. La resolución es la única excepción, y solo si la persona acepta bajarla para cumplir el peso máximo. Si el proyecto tiene pantallas antes de la grabación, MUST ir antes, a la resolución del vídeo, y los instantes de la grabación se desplazan exactamente lo que duren. Una portada encima del vídeo MUST NOT desplazarlos.

#### Scenario: Comparar
- **WHEN** se procesa un vídeo 1920x1080 a 50 fps sin presentación
- **THEN** el resultado tiene la misma resolución, frecuencia y número de fotogramas

#### Scenario: Con presentación
- **WHEN** se procesa un vídeo de 25 minutos con 18 segundos de presentación antes de la grabación
- **THEN** el resultado dura 25 minutos y 18 segundos y la grabación está completa

#### Scenario: Portada encima del vídeo
- **WHEN** se procesa un vídeo de 25 minutos cuya única pantalla es la portada encima de él
- **THEN** el resultado dura 25 minutos, con el mismo número de fotogramas que el original

#### Scenario: Resolución reducida aceptada
- **WHEN** se acepta pasar un vídeo 3840x2160 a 50 fps a Full HD
- **THEN** el resultado mide 1920x1080, mantiene los 50 fps, el número de fotogramas, la duración, la relación de aspecto y la orientación, y el marcador conserva su posición y proporción

### Requirement: Conservar el audio
Sin pantallas antes de la grabación, el programa MUST copiar el audio sin recodificar si es compatible con MP4; si no, MUST recodificarlo con calidad alta e informar. Con pantallas antes de la grabación, MUST recodificarlo con calidad alta, con silencio mientras duren, e informar. La sincronización se mantiene.

#### Scenario: Compatible
- **WHEN** el original tiene audio AAC y no hay presentación
- **THEN** el resultado contiene ese audio sin recodificar

#### Scenario: Incompatible
- **WHEN** el original tiene un audio no admitido en MP4
- **THEN** se recodifica y se informa del motivo

#### Scenario: Con presentación
- **WHEN** el proyecto tiene pantallas antes de la grabación
- **THEN** el audio del juego sigue sincronizado con la imagen y se informa de que se ha recodificado

#### Scenario: Solo la portada encima del vídeo
- **WHEN** la única pantalla es la portada encima del vídeo y el audio es AAC
- **THEN** el audio se copia sin recodificar

#### Scenario: Sin audio
- **WHEN** el original no tiene audio
- **THEN** el vídeo se genera igualmente

### Requirement: Calidad
El programa MUST ofrecer perfiles de calidad comprensibles, con un valor equilibrado por defecto, y MUST NOT presentar ninguno como copia sin pérdidas.

#### Scenario: Elegir
- **WHEN** el usuario abre las opciones
- **THEN** puede elegir rápida, equilibrada o alta con una explicación breve

### Requirement: Espacio en disco
El programa MUST estimar el tamaño de salida y advertir antes de empezar si puede faltar espacio. Con peso máximo, MUST usar ese peso como tamaño de salida, más lo que ocupen los archivos de apoyo mientras dure el análisis si el modo es «Lento». Con vídeos en cola, MUST sumar los que esperan en el mismo disco y MUST volver a comprobarlo antes de empezar cada uno.

#### Scenario: Espacio justo
- **WHEN** la estimación supera el espacio libre
- **THEN** se advierte con ambas cifras

#### Scenario: Con peso máximo
- **WHEN** se pide un máximo de 2 GB y en la carpeta de destino quedan 1,5 GB
- **THEN** se advierte con ambas cifras

#### Scenario: Con otros en cola
- **WHEN** esperan en cola dos vídeos de 2 GB como máximo en el mismo disco, quedan 5 GB y se encola otro de 2 GB
- **THEN** se advierte de que los tres pueden ocupar 6 GB y quedan 5 GB libres

### Requirement: Comprobar el resultado
El programa MUST informar de éxito solo tras comprobar que cada archivo existe, es legible y tiene la resolución y duración esperadas, y MUST NOT dejar archivos parciales con el nombre definitivo.

#### Scenario: Fallo a mitad
- **WHEN** el proceso falla o se cancela
- **THEN** no se informa de éxito ni queda un archivo incompleto con el nombre final

### Requirement: Nunca sobrescribir
El programa MUST NOT reemplazar ningún archivo. Si el nombre del resultado está ocupado en la carpeta de destino, MUST añadir antes de la extensión ` (1)`, o el primer número libre, sin preguntar.

#### Scenario: Ya existe
- **WHEN** la carpeta contiene `Final.mp4` y se genera `Final.mp4`
- **THEN** se crea `Final (1).mp4` y el anterior queda intacto

#### Scenario: Varios
- **WHEN** existen `Final.mp4` y `Final (1).mp4`
- **THEN** se crea `Final (2).mp4`

#### Scenario: Hueco
- **WHEN** existen `Final.mp4` y `Final (2).mp4`
- **THEN** se crea `Final (1).mp4`

#### Scenario: Aparece mientras se genera
- **WHEN** alguien crea un archivo con ese nombre antes de que termine
- **THEN** el resultado se guarda con número y se indica su ruta

### Requirement: Peso máximo
El programa MUST permitir, de forma opcional, indicar cuánto puede pesar como máximo el vídeo final, y MUST ajustar la compresión para que no lo supere, descontando el audio y dejando un margen de seguridad. Sin peso máximo, MUST seguir usando la calidad elegida. Si el peso pedido es tan pequeño que no cabe ni el audio, MUST rechazarlo antes de empezar y decir cuál es el mínimo posible.

#### Scenario: Sin peso máximo
- **WHEN** no se indica peso máximo
- **THEN** el vídeo se genera con la calidad elegida, como hasta ahora

#### Scenario: Con peso máximo en modo rápido
- **WHEN** se pide un máximo de 2 GB en modo rápido y el vídeo dura 30 minutos
- **THEN** el resultado no pasa de 2 GB, o se queda por debajo si la imagen es sencilla, y el tiempo es parecido al de la misma calidad sin máximo

#### Scenario: Más que el original
- **WHEN** el peso máximo es mayor que el que tendría el vídeo con la calidad Alta
- **THEN** se indica que no hace falta ese margen y el vídeo no se infla hasta alcanzarlo

#### Scenario: Demasiado pequeño
- **WHEN** el máximo pedido no da ni para el audio
- **THEN** no se puede generar y se dice el peso mínimo posible

### Requirement: Modo del ajuste de peso
Con peso máximo, el programa MUST dejar elegir entre «Rápido» y «Lento», que MUST dar el mismo resultado en marcador, presentación, audio y sincronización. «Rápido» MUST generar en un solo paso, sin tardar más que sin máximo. «Lento» MUST analizar antes el vídeo entero para acercarse más al máximo, y tarda más o menos el doble.

#### Scenario: Rápido
- **WHEN** se genera en «Rápido» con un máximo de 2 GB
- **THEN** el vídeo no pasa de ese peso salvo un margen pequeño que se dice en pantalla, y puede quedar por debajo si la imagen es sencilla

#### Scenario: Lento
- **WHEN** se genera en «Lento» con un máximo de 2 GB
- **THEN** el vídeo se acerca mucho a ese peso sin pasarse

#### Scenario: Elegir
- **WHEN** se indica un peso máximo
- **THEN** se puede elegir «Rápido» o «Lento», sin textos explicativos

#### Scenario: Progreso en dos fases
- **WHEN** se genera un vídeo en modo «Lento»
- **THEN** el avance dice en qué fase está («Analizando el vídeo» o «Generando el vídeo») y el tiempo que queda cuenta ambas

#### Scenario: Cancelar a mitad
- **WHEN** se cancela durante el análisis o durante la generación
- **THEN** no queda ningún archivo parcial, ni el vídeo ni los de apoyo del análisis

### Requirement: Aviso de pérdida de calidad
Antes de empezar, con un peso máximo, el programa MUST estimar cuánto se va a notar la compresión a partir de los datos del vídeo (resolución, imágenes por segundo, duración y audio) y MUST decirlo con tres niveles en lenguaje llano: «sin pérdida apreciable», «se nota algo» o «se verá bastante peor». MUST dar siempre el peso estimado y NUNCA presentar el resultado como igual al original. En el último nivel MUST pedir confirmación antes de generar.

#### Scenario: Sin pérdida apreciable
- **WHEN** el máximo es de 6 GB para un set de 30 minutos en Full HD a 50 imágenes por segundo
- **THEN** se indica «sin pérdida apreciable» y no se pide confirmación

#### Scenario: Se verá bastante peor
- **WHEN** el máximo es de 2 GB para un set de 30 minutos en 4K a 50 imágenes por segundo
- **THEN** se indica «se verá bastante peor» y se pide confirmar antes de generar

#### Scenario: Cambia al cambiar el máximo
- **WHEN** se sube o baja el peso máximo
- **THEN** el aviso y el peso estimado se actualizan al momento, sin generar nada

### Requirement: Proponer bajar la resolución
Cuando el aviso sea «se verá bastante peor», el programa MUST proponer una resolución menor con la que no se notaría tanto y MUST decir cuál sería el aviso con ella. La propuesta MUST NOT aplicarse sin que la persona la acepte; si no la acepta, MUST generar con la resolución del original.

#### Scenario: Proponer Full HD
- **WHEN** el aviso para un vídeo 4K es «se verá bastante peor» y en Full HD sería «se nota algo» o mejor
- **THEN** se propone Full HD, con el nuevo aviso, y se puede aceptar o seguir con 4K

#### Scenario: Aceptar
- **WHEN** se acepta la propuesta
- **THEN** el vídeo se genera en la resolución propuesta, con el marcador a la misma proporción respecto a la imagen, y con la misma duración y velocidad

#### Scenario: No aceptar
- **WHEN** no se acepta
- **THEN** el vídeo se genera en la resolución del original y se confirma el aviso de pérdida

#### Scenario: Sin resolución más baja
- **WHEN** el vídeo ya es de 1280x720 o menos
- **THEN** no se propone bajarla y solo se avisa

### Requirement: Carpeta de destino como una fila normal
En «Vídeo», «Carpeta de destino» MUST mostrarse con el mismo formato de etiqueta que el resto de las filas de «Vídeo con marcador» («Nombre del vídeo», «Calidad»), con la ruta de la carpeta a continuación y el botón «Cambiar carpeta…» después. Cuando no se ha elegido carpeta, MUST mostrarse «La del vídeo.» en lugar de la ruta.

#### Scenario: Etiqueta, ruta y botón
- **WHEN** se abre «Vídeo» con una carpeta de destino elegida
- **THEN** «Carpeta de destino» tiene el mismo tamaño y color que «Nombre del vídeo», seguida de la ruta y de «Cambiar carpeta…»

#### Scenario: Sin carpeta elegida
- **WHEN** no se ha elegido carpeta de destino
- **THEN** la ruta muestra «La del vídeo.»

#### Scenario: Ruta larga
- **WHEN** la ruta no cabe en la línea
- **THEN** la ruta y el botón pasan a la línea siguiente sin perder la etiqueta

### Requirement: Reglas del vídeo comprobables sin FFmpeg
Las reglas que no dependen de la herramienta de vídeo, como el cálculo del peso máximo o cuándo aparece cada patrocinador, MUST poder calcularse y probarse sin FFmpeg, y MUST dar el mismo resultado que hasta ahora.

#### Scenario: Peso máximo
- **WHEN** se calcula la propuesta de peso de un vídeo
- **THEN** se obtiene la misma que antes a partir de la duración y del tamaño del original, sin ejecutar FFmpeg

#### Scenario: Patrocinadores
- **WHEN** se calcula cuándo entra y sale cada patrocinador
- **THEN** se obtienen los mismos momentos que antes sin dibujar ninguna imagen
