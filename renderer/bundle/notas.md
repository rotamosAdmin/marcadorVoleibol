Programa para Windows 10 y 11 de 64 bits que permite anotar un partido de voleibol, diseñar su marcador y añadirlo al vídeo. No necesita Python ni FFmpeg.

## Novedades de la 1.7.0

Prepara el programa para los partidos que se empiezan a anotar ya comenzados, que llegarán a la web de anotar. Conviene actualizar antes: la 1.6.0 los importaría por código contando mal los sets, sin avisar.

- **Importar por código** partidos anotados desde la mitad, también más allá del primer set, con el set, los puntos y los sets anteriores con los que se empezó.

## Novedades de la 1.6.0

Prepara el programa para los partidos anotados con rotación y fallos de saque, que llegarán a la web de anotar. Conviene actualizar antes: la 1.5.0 no puede importar partidos con dorsales y perdería los fallos de saque sin avisar.

- **Importar** partidos con dorsales, cambios y fallos de saque.
- **Estadísticas**: fallos de saque de cada equipo y, por cada dorsal, los puntos de su rotación y los jugados con su saque.
- **Cronología**: se ven y se buscan los dorsales, los cambios y los puntos por fallo de saque; los cambios y los fallos, además, se corrigen.

## Novedades de la 1.5.0

- **Ajustes de imagen** en «Vídeo»: brillo, contraste, sombras, saturación y temperatura de la grabación, sin tocar los colores del marcador. «Automático» los propone, la imagen cambia al momento y se puede comparar con la original. «Usar los últimos» copia los del proyecto anterior.
- **Previsualizar 30 segundos**: el vídeo con los ajustes, el marcador y el sonido, antes de generarlo entero.
- **Cierres inesperados**: si el programa o el ordenador se apagan mientras se genera, al volver a abrir se borra lo que quedó a medias y el vídeo vuelve a la cola.
- **Avisos y lectura**: avisos de error más precisos, y mejor contraste y uso con lectores de pantalla.

## Novedades de la 1.4.0

- **Estadísticas en el estudio**: «Marcador» ofrece «Estadísticas» de un set o del partido entero, con duraciones, resultado y cronología, que se pueden compartir como imagen o PDF. Si el partido está repartido en un proyecto por set, se elige qué proyecto tiene cada set anterior.
- **Saque propuesto**: al empezar cada set se propone el saque del equipo contrario al que sacó al empezar el anterior, y una corrección del inicio del primer set en «Cronología» se ve también en el marcador y en el vídeo.
- **Portada**: los paneles de «Importar proyecto» y «Abrir proyecto existente» se ven unidos a su botón, también con vídeos en cola, y el campo del código del partido lleva su línea azul.

## Novedades de la 1.3.2

- **Marcador horizontal**: al terminar el partido, un «-» separa los sets ganados de cada equipo.
- **Vídeo**: mientras se genera un vídeo ya no se ve el resultado del anterior (por ejemplo, «Cancelado»), solo su avance; el resultado nuevo aparece al acabar.

## Novedades de la 1.3.1

- **Corregir los sets anteriores** en «Marcador», también con la anotación empezada, entre sets y con el partido terminado, cuando el vídeo no empieza en el set 1.

## Novedades de la 1.3.0

- **Nuevo aspecto** en todas las pantallas, en claro y oscuro, con acento azul y un acabado televisivo opcional para el marcador del vídeo.
- **Portada y patrocinadores**: la portada se personaliza y se coloca encima del vídeo, y hay una biblioteca de patrocinadores con su propia pantalla.
- **Colores desde el escudo** de cada equipo.
- **Cola de vídeos**: se pueden poner varios vídeos en cola, reordenarlos arrastrando y retomarlos al reabrir el programa. Se puede limitar el peso máximo del vídeo.
- **Jugar todos los sets** y partidos amistosos con el set empatado.
- **Anotar**: tema claro por defecto, resumen y estadísticas del partido, pausas con duración y partidos anteriores guardados.
- **Estudio más ordenado**: vista previa y portada en «Diseño», estado inicial en «Marcador» y campos numéricos más compactos.
- Los proyectos con acabado televisivo se abren también en la 1.2.1, que los muestra planos.

## Instalación

1. Descarga `VolleyScore-…-windows-x64.zip` y descomprímelo entero.
2. Abre `VolleyScore.exe`.

El programa no está firmado: si Windows muestra «Windows protegió su PC», pulsa **Más información** y **Ejecutar de todas formas**.

Incluye FFmpeg bajo la GNU GPL 3; las licencias están en la carpeta `licencias` y los avisos, en `LEEME.txt`.
