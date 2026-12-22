## ADDED Requirements

### Requirement: Coherencia tras corregir el primer set
La coherencia entre el inicio del primer set y el estado inicial MUST mantenerse cuando ese inicio cambia después: al corregirlo, insertarlo, eliminarlo o reordenarlo en la cronología, y al deshacer o rehacer esos cambios. El número de set y los sets anteriores del estado inicial MUST NOT cambiar por ello.

#### Scenario: Saque corregido en la cronología
- **WHEN** el set 1 se ha empezado con saque de A y en la cronología se cambia su inicio a saque de B
- **THEN** el estado inicial indica que saca B

#### Scenario: Deshacer la corrección
- **WHEN** tras cambiar en la cronología el saque del inicio del set 1 de A a B se pulsa «Deshacer»
- **THEN** el inicio del set y el estado inicial vuelven a indicar que saca A

#### Scenario: Corrección de otro set
- **WHEN** se cambia en la cronología el saque del inicio del set 2
- **THEN** el estado inicial no cambia

#### Scenario: Proyecto guardado con el fallo
- **WHEN** se abre un proyecto cuyo estado inicial indica saque de A y el inicio de su primer set, saque de B
- **THEN** el estado inicial pasa a indicar saque de B, sin cambiar los eventos

#### Scenario: Leer un proyecto guardado con el fallo sin abrirlo ni cambiarlo
- **WHEN** se lee del almacén, para exportarlo o generar el vídeo, un proyecto guardado con el estado inicial distinto del inicio de su primer set
- **THEN** el proyecto leído tiene el estado inicial alineado con ese inicio de set, sin cambiar los eventos ni la fecha de modificación, y lo guardado no se altera
