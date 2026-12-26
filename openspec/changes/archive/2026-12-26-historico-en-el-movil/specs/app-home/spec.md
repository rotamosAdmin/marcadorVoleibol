# Spec Delta

## MODIFIED Requirements

### Requirement: Partidos anteriores al anotar
Si en el dispositivo hay partidos anotados que no están en el histórico, la pantalla de anotar MUST ofrecer «Partidos anteriores» entre el formulario y el botón «Volver», plegado de entrada, y al desplegarlo MUST permitir continuarlos y eliminarlos con confirmación. Si no hay ninguno, MUST NOT aparecer. Un partido que la nube ya no tiene (caducado o borrado) MUST pasar al «Histórico» y MUST NOT eliminarse del dispositivo.

#### Scenario: Continuar
- **WHEN** hay un partido a medias y se despliega «Partidos anteriores»
- **THEN** aparece con su opción de continuar

#### Scenario: Eliminar el último
- **WHEN** se elimina el único partido que quedaba
- **THEN** «Partidos anteriores» desaparece

#### Scenario: Ninguno
- **WHEN** no hay partidos en el dispositivo
- **THEN** solo se ven el formulario y «Volver»

#### Scenario: Caducado en la nube
- **WHEN** un partido guardado en el dispositivo ya no está en la nube
- **THEN** no aparece en «Partidos anteriores», aparece en «Histórico» y sigue guardado en el dispositivo

#### Scenario: Sin conexión
- **WHEN** se abre la pantalla de anotar sin conexión
- **THEN** aparecen en «Partidos anteriores» todos los partidos del dispositivo que no estaban ya en el histórico

## ADDED Requirements

### Requirement: Histórico de partidos
Si en el dispositivo hay partidos que la nube ya no tiene, la pantalla de anotar MUST ofrecer «Histórico» debajo de «Partidos anteriores», plegado de entrada, con esos partidos del más reciente al más antiguo. Cada uno MUST mostrar la fecha en que se creó, su nombre y su resultado en sets (o cómo quedó, si no terminó), y MUST ofrecer descargarlo y eliminarlo. MUST NOT ofrecer continuar el partido ni compartir su enlace. Si no hay ninguno, MUST NOT aparecer.

#### Scenario: Un partido caduca
- **WHEN** se abre la pantalla de anotar y la nube ya no tiene un partido del mes pasado
- **THEN** aparece en «Histórico» con su fecha, su nombre y su resultado, y no en «Partidos anteriores»

#### Scenario: Descargar
- **WHEN** se toca descargar en un partido del histórico
- **THEN** se guarda el ZIP del partido, que la aplicación de Windows puede importar

#### Scenario: Sin continuar ni compartir el enlace
- **WHEN** se despliega «Histórico»
- **THEN** ningún partido ofrece «Continuar» ni compartir su enlace

#### Scenario: Ninguno caducado
- **WHEN** ningún partido del dispositivo ha caducado
- **THEN** no aparece «Histórico»

#### Scenario: Sin volver a preguntar
- **WHEN** se abre la pantalla de anotar con partidos que ya están en el histórico
- **THEN** no se consulta a la nube por ellos

### Requirement: Abrir un partido del histórico
El resultado de un partido del «Histórico» MUST abrir su final con la copia del dispositivo, y MUST NOT enviar ni pedir nada a la nube.

#### Scenario: Abrir el final
- **WHEN** se pulsa el resultado de un partido del histórico, con o sin conexión
- **THEN** se abre su ventana de fin de partido con «Estadísticas», a partir de lo guardado en el dispositivo

#### Scenario: Partido sin terminar
- **WHEN** se abre un partido del histórico que caducó sin terminar
- **THEN** se ve su marcador y no se puede anotar

### Requirement: Eliminar del histórico
Eliminar un partido del «Histórico» MUST pedir confirmación, MUST borrarlo solo del dispositivo y MUST funcionar sin conexión.

#### Scenario: Eliminar sin conexión
- **WHEN** se elimina un partido del histórico sin conexión y se confirma
- **THEN** desaparece del histórico y del dispositivo

#### Scenario: Cancelar
- **WHEN** se pulsa eliminar en un partido del histórico y se cancela la confirmación
- **THEN** el partido sigue en el histórico
