## MODIFIED Requirements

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
