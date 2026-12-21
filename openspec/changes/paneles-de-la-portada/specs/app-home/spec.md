## MODIFIED Requirements

### Requirement: Bloques desplegados
Lo que despliega un botón MUST verse unido a él, como un solo bloque del mismo color. En una pantalla ancha, el panel MUST empezar justo debajo de su botón, con este dentro de la fila de botones, y la esquina del panel que queda bajo un botón situado en un extremo de la fila MUST ser recta, sin dejar ver el fondo entre los dos. MUST ser así con cualquier número de botones en la fila, también cuando aparece «N vídeos en cola».

#### Scenario: Seguir o importar
- **WHEN** se pulsa «Seguir un partido» o «Importar proyecto»
- **THEN** su contenido aparece pegado al botón, sin separación y con su color

#### Scenario: Importar en una ventana ancha
- **WHEN** a 1280 px de ancho se pulsa «Importar proyecto»
- **THEN** el panel ocupa toda la fila y no queda ningún recorte del fondo en la unión con el botón

#### Scenario: Abrir proyecto existente con vídeos en cola
- **WHEN** a 1280 px de ancho, con «2 vídeos en cola» visible, se pulsa «Abrir proyecto existente»
- **THEN** los cuatro botones van en la misma fila, el panel ocupa toda la fila y su esquina superior derecha queda recta bajo el botón, continuando su borde

#### Scenario: Abrir proyecto existente sin vídeos en cola
- **WHEN** a 1280 px de ancho, sin trabajos en la cola, se pulsa «Abrir proyecto existente»
- **THEN** los tres botones van en la misma fila y el panel continúa el borde del botón, sin recorte en la esquina
