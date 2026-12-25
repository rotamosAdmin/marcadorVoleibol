# sponsor-overlays Specification

## Purpose

Mostrar en el vídeo generado los patrocinadores de un proyecto con distintas piezas (logo fijo, carrusel, barra de desplazamiento, cortinilla, panel en las pausas y pantalla final), configurables y combinables, sin estorbar al marcador.

## Requirements

### Requirement: Patrocinadores del proyecto
El sistema MUST permitir elegir de la biblioteca qué patrocinadores usa un proyecto y en qué orden, y añadirle piezas de patrocinio. Sin piezas, el vídeo MUST generarse como hasta ahora.

#### Scenario: Sin piezas
- **WHEN** un proyecto tiene patrocinadores elegidos pero ninguna pieza
- **THEN** el vídeo no muestra ningún patrocinador

#### Scenario: Orden
- **WHEN** se cambia el orden de los patrocinadores del proyecto
- **THEN** las piezas que los muestran varios a la vez o por turnos siguen ese orden

#### Scenario: Biblioteca vacía
- **WHEN** se abre «Patrocinadores» sin ninguno en la biblioteca
- **THEN** se ofrece añadir el primero desde ahí mismo

### Requirement: Logo fijo
La pieza «Logo fijo» MUST mostrar uno o varios patrocinadores juntos, en fila o en columna, junto a un borde o esquina con su distancia, con tamaño y opacidad de 10 a 100 %, durante todo el vídeo o en un intervalo de la grabación.

#### Scenario: Esquina
- **WHEN** se pone un logo fijo abajo a la derecha al 80 % de opacidad durante todo el vídeo
- **THEN** el logo se ve en esa esquina en todos los fotogramas de la grabación

#### Scenario: Intervalo
- **WHEN** se indica de 10:00 a 15:00
- **THEN** el logo solo se ve en ese intervalo de la grabación

### Requirement: Carrusel
La pieza «Carrusel» MUST mostrar en un hueco fijo los patrocinadores elegidos de uno en uno, por turnos, cambiando cada 5 a 60 segundos, 10 por defecto, con un fundido.

#### Scenario: Tres patrocinadores
- **WHEN** el carrusel tiene tres patrocinadores y cambia cada 10 segundos
- **THEN** en 00:00 se ve el primero, en 00:10 el segundo, en 00:20 el tercero y en 00:30 otra vez el primero

### Requirement: Barra de desplazamiento
La pieza «Barra de desplazamiento» MUST mostrar una franja, arriba o abajo y de toda la anchura del vídeo, por la que pasan de derecha a izquierda los logos y, si se elige, sus lemas, en bucle y sin saltos. MUST permitir elegir velocidad lenta, media o rápida, alto, color y opacidad de la franja, y verse siempre o a intervalos.

#### Scenario: Siempre
- **WHEN** la barra está abajo, siempre visible, a velocidad media
- **THEN** los logos pasan de derecha a izquierda de forma continua durante toda la grabación

#### Scenario: A intervalos
- **WHEN** la barra se ve 30 segundos cada 5 minutos
- **THEN** aparece en 05:00, desaparece en 05:30, vuelve en 10:00, y así hasta el final

#### Scenario: Mismo aspecto en cualquier resolución
- **WHEN** el mismo proyecto se genera a 1280x720 y a 3840x2160
- **THEN** la franja ocupa la misma proporción del vídeo y los logos tardan lo mismo en cruzarlo

### Requirement: Cortinilla a intervalos
La pieza «Cortinilla» MUST mostrar un rótulo con un patrocinador, su logo, su nombre y su lema, durante 5 a 30 segundos cada 1 a 30 minutos de grabación, con un patrocinador distinto cada vez, por turnos.

#### Scenario: Por turnos
- **WHEN** hay dos patrocinadores y la cortinilla dura 10 segundos cada 5 minutos
- **THEN** en 05:00 aparece el primero hasta 05:10 y en 10:00 el segundo hasta 10:10

### Requirement: En los tiempos muertos y entre sets
La pieza «Pausas» MUST mostrar un panel con los logos de los patrocinadores elegidos durante cada tiempo muerto, desde su momento y durante 10 a 60 segundos, 30 por defecto, y durante cada descanso entre sets, desde el final de un set hasta el inicio del siguiente. Se MUST poder elegir solo tiempos muertos, solo descansos o ambos.

#### Scenario: Tiempo muerto
- **WHEN** hay un tiempo muerto en 12:30 y la pieza dura 30 segundos
- **THEN** el panel se ve de 12:30 a 13:00

#### Scenario: Descanso
- **WHEN** el set 1 termina en 24:00 y el set 2 empieza en 27:00
- **THEN** el panel se ve de 24:00 a 27:00

#### Scenario: Evento movido
- **WHEN** se mueve un tiempo muerto en la cronología
- **THEN** el panel se mueve con él

#### Scenario: Evento sin tiempo
- **WHEN** un tiempo muerto está pendiente de completar su tiempo
- **THEN** no muestra panel

### Requirement: Pantalla final
La pieza «Pantalla final» MUST añadir después de la grabación una pantalla de 3 a 30 segundos, 8 por defecto, con un título editable, «Gracias a nuestros patrocinadores» por defecto, y los logos de los patrocinadores elegidos, con los colores y la tipografía del diseño. Durante ella el audio MUST ser silencio y el vídeo MUST alargarse exactamente lo que dure.

#### Scenario: Duración
- **WHEN** la grabación dura 25 minutos y la pantalla final 8 segundos
- **THEN** el vídeo dura 25 minutos y 8 segundos y la grabación está completa

#### Scenario: Audio
- **WHEN** el original tiene audio AAC y solo hay pantalla final
- **THEN** el audio de la grabación se copia sin recodificar y suena sincronizado

### Requirement: Varias piezas a la vez
Las piezas MUST poder combinarse. Si dos se solapan en el vídeo, la vista previa MUST avisar. Si una pieza se solapa con el marcador en su posición, MUST avisarse, sin impedir generar el vídeo. Como mucho, un proyecto MUST tener 8 piezas.

#### Scenario: Solapa con el marcador
- **WHEN** el marcador está arriba a la izquierda y se pone un logo fijo en la misma esquina
- **THEN** se avisa «Se solapa con el marcador» y se puede mantener

#### Scenario: Logo fijo y barra
- **WHEN** hay un logo fijo abajo a la derecha y una barra abajo
- **THEN** se avisa del solape y, si se mantiene, el logo se ve encima de la barra

### Requirement: Debajo de la portada
Mientras la portada se ve encima del vídeo, las piezas MUST NOT verse.

#### Scenario: Portada encima
- **WHEN** la portada está encima de 00:00 a 00:08 y hay un logo fijo todo el vídeo
- **THEN** el logo aparece en 00:08

### Requirement: Vista previa de los patrocinadores
La pantalla «Patrocinadores» MUST mostrar las piezas sobre un fotograma del vídeo del proyecto, o sobre un fondo neutro si no tiene, con el marcador, y una barra de tiempo para ver qué se ve en cada momento, con la barra de desplazamiento en movimiento. Lo que se vea MUST coincidir con el vídeo generado.

#### Scenario: Elegir un momento
- **WHEN** se lleva la barra de tiempo a un tiempo muerto
- **THEN** la vista previa muestra el panel de las pausas

#### Scenario: Comparar
- **WHEN** se compara un fotograma del vídeo generado con la vista previa de ese momento
- **THEN** solo difieren en el suavizado de bordes y, en la barra de desplazamiento, en la posición de los logos dentro de un margen de un fotograma

### Requirement: Fidelidad en el vídeo
Cada pieza MUST verse en el vídeo en su posición y proporción en cualquier resolución y orientación, sin salirse del vídeo y sin deformar los logos, y MUST aparecer y desaparecer en su instante exacto respecto a la grabación.

#### Scenario: Vertical
- **WHEN** el vídeo es 1080x1920 y hay un carrusel abajo a la izquierda
- **THEN** el carrusel se ve completo y sin deformar

#### Scenario: Con presentación antes
- **WHEN** hay 18 segundos de presentación antes de la grabación y un tiempo muerto en 05:00
- **THEN** el panel de las pausas aparece en 05:18 del vídeo final

### Requirement: Paquete autosuficiente
El paquete exportado MUST llevar los logos de los patrocinadores que usa el proyecto y todo lo que necesita el renderer para dibujar las piezas, y MUST exportarse con la versión siguiente libre solo si el proyecto tiene alguna pieza.

#### Scenario: En otro equipo
- **WHEN** se importa en otro equipo un proyecto con piezas de patrocinio
- **THEN** se ven igual sin tener esos patrocinadores en su biblioteca

#### Scenario: Sin piezas
- **WHEN** se exporta un proyecto sin piezas de patrocinio
- **THEN** el paquete lleva la misma versión que llevaría sin este cambio

### Requirement: Demasiados patrocinadores en una pieza
Si una pieza de patrocinio es más ancha de lo que el renderer puede dibujar, el estudio MUST avisar en la propia pieza e impedir generar el vídeo hasta que se corrija, con un texto que diga qué quitar.

#### Scenario: Barra con decenas de patrocinadores
- **WHEN** una barra de desplazamiento lleva tantos patrocinadores con lema que pasa del ancho máximo
- **THEN** la pieza avisa «Demasiados patrocinadores en la barra: quita alguno o sus lemas» y no se puede generar el vídeo
