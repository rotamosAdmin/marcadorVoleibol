# windows-desktop-app Specification

## Purpose

Ofrecer en Windows una aplicación completa para preparar el partido, anotarlo viendo el vídeo y generar el resultado, sin consola, sin Python y sin conocer FFmpeg.

## Requirements

### Requirement: Progreso
La ventana MUST mostrar la fase, el porcentaje y el tiempo restante estimado, sin dejar de responder.

#### Scenario: Proceso largo
- **WHEN** el proceso dura varios minutos
- **THEN** la ventana responde y el progreso avanza

### Requirement: Cancelar
El programa MUST permitir cancelar el vídeo en marcha, deteniendo FFmpeg y borrando solo sus propios temporales. Cerrar la ventana MUST cancelar el vídeo en marcha de la misma forma y conservar en la cola los que esperaban, como dice «Cerrar con trabajos en cola».

#### Scenario: Cancelar
- **WHEN** el usuario cancela
- **THEN** no quedan procesos ni temporales, y los demás archivos siguen intactos

#### Scenario: Cerrar la ventana
- **WHEN** se cierra la ventana mientras se genera un vídeo y se confirma
- **THEN** no quedan procesos ni temporales y el vídeo vuelve a la cola, en pausa

### Requirement: Errores y registro
El programa MUST mostrar los errores en lenguaje comprensible y guardar un registro técnico en su carpeta de datos. La ventana MUST NOT ofrecer abrirlo, que confunde a quien no es técnico.

#### Scenario: Falla FFmpeg
- **WHEN** FFmpeg termina con error
- **THEN** se explica lo ocurrido y los detalles quedan en el registro

### Requirement: Finalización
Al terminar, la ventana MUST indicar los archivos generados y permitir abrir su carpeta.

#### Scenario: Abrir
- **WHEN** termina correctamente
- **THEN** se puede abrir la carpeta de resultados

### Requirement: Distribución
El programa MUST funcionar en Windows 10 y 11 de 64 bits sin instalar Python ni FFmpeg, y con rutas con espacios, tildes y eñes. Si al sistema le falta el componente WebView2 de Microsoft, MUST explicar cómo instalarlo.

#### Scenario: Equipo limpio
- **WHEN** se abre el ejecutable en un equipo con Windows 11 sin Python ni FFmpeg
- **THEN** se puede generar un vídeo

#### Scenario: Ruta con caracteres especiales
- **WHEN** el vídeo está en `C:\Vídeos\Temporada 26\Peñón.mp4`
- **THEN** se reproduce y se procesa con normalidad

#### Scenario: Sin WebView2
- **WHEN** se abre en un equipo sin WebView2
- **THEN** se explica qué falta y de dónde descargarlo

#### Scenario: Descargado de Internet
- **WHEN** el ZIP se descarga de GitHub y se descomprime con el Explorador, de modo que Windows marca sus ficheros como descargados
- **THEN** el programa quita esa marca al arrancar y abre la ventana sin que la persona usuaria haga nada, y si no puede quitarla lo registra y sigue arrancando

#### Scenario: Versión nueva
- **WHEN** el usuario sustituye la carpeta del programa por la de una versión posterior
- **THEN** conserva sus proyectos

### Requirement: Aplicación completa
La aplicación de Windows MUST permitir, en una sola ventana, sin navegador y sin conexión, crear el proyecto, anotar el partido, diseñar el marcador y generar el vídeo.

#### Scenario: De principio a fin
- **WHEN** el usuario crea un proyecto, elige su vídeo, anota un set y pulsa generar
- **THEN** obtiene el MP4 con el marcador sin usar la web ni exportar ningún archivo

### Requirement: Una sola ventana
El programa MUST abrir una sola ventana a la vez: abrirlo de nuevo MUST traer al frente la que ya está abierta, para que dos ventanas no sobrescriban el mismo proyecto.

#### Scenario: Doble clic otra vez
- **WHEN** se abre el programa estando ya abierto
- **THEN** aparece delante la ventana que ya estaba abierta y no se abre otra

### Requirement: Vídeo del proyecto
La aplicación MUST permitir elegir un vídeo para cada proyecto y recordarlo en ese equipo, sin copiarlo ni incluirlo en la copia de seguridad.

#### Scenario: Volver otro día
- **WHEN** el usuario cierra la aplicación y reabre el proyecto
- **THEN** su vídeo sigue elegido

#### Scenario: Archivo movido
- **WHEN** el vídeo ya no está donde estaba
- **THEN** se indica y se ofrece elegirlo de nuevo, sin perder nada del proyecto

#### Scenario: Duplicar
- **WHEN** se duplica un proyecto
- **THEN** la copia no tiene vídeo elegido

### Requirement: Generar desde el proyecto
La aplicación MUST generar el vídeo a partir del proyecto abierto, tal como está al pulsar generar, permitiendo elegir la calidad o, en su lugar, un peso máximo, y la carpeta de destino, que por defecto es la del vídeo. Si ya se está generando otro, MUST ponerlo en cola en lugar de impedirlo.

#### Scenario: Seguir trabajando
- **WHEN** el usuario cambia de sección o edita el proyecto mientras se genera
- **THEN** el proceso continúa, sin incluir esos cambios

#### Scenario: Uno cada vez
- **WHEN** se está generando un vídeo y se pide otro
- **THEN** no se generan dos a la vez: el nuevo queda en cola y empieza al acabar el anterior

#### Scenario: Falta algo
- **WHEN** hay eventos sin tiempo o no hay vídeo elegido
- **THEN** no se puede generar ni poner en cola, y se indica qué falta

#### Scenario: Confirmar antes de empezar
- **WHEN** con peso máximo el aviso es «se verá bastante peor» y no se ha aceptado bajar la resolución
- **THEN** antes de empezar o de ponerlo en cola se pregunta si se quiere continuar

### Requirement: Pantalla de vídeo
La sección «Vídeo» MUST mostrar el vídeo del partido con el botón de elegirlo en su misma línea y, debajo, un recuadro «Vídeo con marcador» con la carpeta de destino junto al botón de cambiarla, el nombre del vídeo en otra línea, la calidad y el peso máximo opcional. «Generar vídeo» MUST ir debajo, fuera del recuadro.

#### Scenario: Preparar el vídeo
- **WHEN** se abre «Vídeo» con un vídeo elegido
- **THEN** se ven el vídeo y «Elegir otro vídeo…», después «Vídeo con marcador» y, debajo, «Generar vídeo»

### Requirement: Nombre del vídeo
La aplicación MUST permitir elegir el nombre del MP4 antes de generarlo, proponiendo el nombre del partido, y recordar el elegido para ese proyecto en ese equipo.

#### Scenario: Por defecto
- **WHEN** el partido se llama «Peñón vs Rivas» y no se ha escrito otro nombre
- **THEN** se genera `Peñón vs Rivas.mp4`

#### Scenario: Elegir otro
- **WHEN** el usuario escribe «Set 1», cierra la aplicación y reabre el proyecto
- **THEN** el nombre sigue siendo «Set 1» y se genera `Set 1.mp4`

#### Scenario: Cambiar el nombre del partido
- **WHEN** no se ha escrito otro nombre y se cambia el del partido
- **THEN** se propone el nuevo

#### Scenario: Dejarlo vacío
- **WHEN** el usuario borra el nombre
- **THEN** vuelve a proponerse el del partido

#### Scenario: Escribir la extensión
- **WHEN** el usuario escribe `Set 1.mp4`
- **THEN** se genera `Set 1.mp4`, sin repetir la extensión

### Requirement: Nombres válidos en Windows
La aplicación MUST generar el vídeo aunque el nombre elegido o el del partido no sirvan como nombre de archivo en Windows, adaptándolo.

#### Scenario: Caracteres no admitidos
- **WHEN** el nombre es `Final: A/B`
- **THEN** se genera `Final A B.mp4`

#### Scenario: Nombre reservado
- **WHEN** el nombre es `CON`
- **THEN** se genera un archivo con un nombre parecido que Windows admite

#### Scenario: Nada aprovechable
- **WHEN** ni el nombre escrito ni el del partido tienen caracteres que se puedan usar
- **THEN** se genera `partido.mp4`

### Requirement: Versión visible
La aplicación MUST mostrar en un sitio siempre accesible, el pie de la pantalla de inicio, su versión y la fecha de esa versión, y MUST guardarlas en el registro al arrancar. La versión MUST ser la misma que comprueban el empaquetado y la etiqueta, y la que se escribe en los proyectos exportados. La fecha MUST ser la del commit con el que se compiló, fijada al empaquetar; sin empaquetar, «desarrollo».

#### Scenario: Ejecutable
- **WHEN** se abre el `.exe` generado con la versión `1.0.0` desde un commit del 9 dic 2026
- **THEN** el pie de la pantalla de inicio dice «Marcador v1.0.0 · 9 dic 2026» y el registro lo recoge

#### Scenario: Desarrollo
- **WHEN** se abre el programa desde el código fuente
- **THEN** el pie dice «Marcador v1.0.0 · desarrollo»

#### Scenario: Proyecto exportado
- **WHEN** se exporta un proyecto desde el `.exe` `1.0.0`
- **THEN** `metadata/version.json` indica la versión `1.0.0`

### Requirement: Peso máximo en la pantalla de vídeo
La sección «Vídeo» MUST ofrecer, en el recuadro «Vídeo con marcador» y debajo de la calidad, un campo opcional «Peso máximo» con su unidad, apagado por defecto. Al rellenarlo MUST mostrar la elección «Rápido» o «Lento», el peso estimado y cuánto se notará la compresión, sin términos técnicos, y la calidad MUST quedar apartada. Lo elegido MUST recordarse por proyecto en ese equipo, como la calidad, y MUST NOT incluirse en la copia de seguridad.

#### Scenario: Sin peso máximo
- **WHEN** se abre «Vídeo» sin haber elegido peso máximo
- **THEN** solo se ve el campo «Peso máximo» vacío y el resto de la pantalla es el de siempre

#### Scenario: Con peso máximo
- **WHEN** se escribe 2 GB en «Peso máximo»
- **THEN** aparecen «Rápido» y «Lento», el peso estimado y el aviso de cuánto se notará, y la calidad queda apartada

#### Scenario: Valor no válido
- **WHEN** se escribe un texto que no es un número o un peso menor del mínimo posible
- **THEN** se indica qué falta y no se puede generar

#### Scenario: Volver otro día
- **WHEN** se cierra la aplicación y se reabre el proyecto
- **THEN** siguen elegidos el peso máximo y el modo

#### Scenario: Aceptar bajar la resolución
- **WHEN** el aviso es «se verá bastante peor» y hay propuesta de resolución menor
- **THEN** la pantalla la muestra con el peso y el aviso resultantes y ofrece «Usar esa resolución» y «Dejar como está»

### Requirement: Ventana limitada al programa
La ventana del programa MUST mostrar solo la interfaz que sirve el propio programa: MUST cancelar cualquier navegación a otra dirección y MUST NOT dar acceso a sus funciones a ninguna otra página. Al arrancar, el programa MUST cambiar solo sus propios ficheros.

#### Scenario: Navegación externa
- **WHEN** algo intenta llevar la ventana a una dirección de internet
- **THEN** la ventana sigue en la interfaz del programa

#### Scenario: Programa copiado en Descargas
- **WHEN** el contenido del ZIP se copia directamente en una carpeta con otros ficheros descargados y se abre el programa
- **THEN** los demás ficheros conservan su marca de descargados de internet

### Requirement: Avisos que dicen lo que ha fallado
Cada aviso de error MUST referirse a lo que ha fallado de verdad y MUST NOT citar un fichero que no existe. Un vídeo ya guardado en su carpeta MUST NOT marcarse como fallido por un problema posterior al guardarlo.

#### Scenario: Comprobar el resultado tarda
- **WHEN** se agota el tiempo al comprobar el vídeo generado
- **THEN** el aviso dice que no se ha podido comprobar el vídeo generado, no que falla la lectura del original

#### Scenario: Sin registro
- **WHEN** el programa no puede abrirse y tampoco ha podido crear su registro
- **THEN** el aviso dice que no se ha podido abrir el programa, sin citar ningún fichero

#### Scenario: Tamaño ilegible tras guardar
- **WHEN** el vídeo ya está guardado pero no se puede leer su tamaño
- **THEN** el trabajo termina bien, sin el aviso de tamaño

### Requirement: Versión publicada con pruebas
Una versión del programa MUST publicarse solo desde un commit de la rama principal cuyas pruebas automáticas hayan pasado, y las dependencias del ejecutable MUST instalarse comprobando su contenido.

#### Scenario: Etiqueta sobre un commit sin probar
- **WHEN** se crea una etiqueta de versión sobre un commit cuyas pruebas no han pasado o que no está en la rama principal
- **THEN** no se empaqueta ni se crea el borrador de la versión

#### Scenario: Dependencia alterada
- **WHEN** una dependencia de Python descargada no coincide con la que se fijó
- **THEN** la compilación falla
