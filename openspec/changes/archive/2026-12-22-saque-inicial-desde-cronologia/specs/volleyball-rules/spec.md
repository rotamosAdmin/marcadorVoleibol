## ADDED Requirements

### Requirement: Saque propuesto al empezar un set
Al proponer un set, el sistema MUST proponer como saque el del equipo contrario al que sacó al empezar el set anterior registrado en los eventos; sin ningún set anterior registrado, el del estado inicial. MUST seguir pudiéndose elegir el otro antes de empezar. Vale tanto para el set que se propone en el panel como para el inicio de set que se inserta en la cronología.

#### Scenario: Segundo set
- **WHEN** el set 1 empezó con saque de A y termina
- **THEN** se propone el set 2 con saque de B

#### Scenario: Elegir el otro
- **WHEN** se propone el set 3 con saque de A y se elige B antes de empezarlo
- **THEN** el set 3 empieza con saque de B

#### Scenario: Saque del set anterior corregido
- **WHEN** el set 1 empezó con saque de A, se corrige en la cronología a saque de B y el set 1 termina
- **THEN** se propone el set 2 con saque de A

#### Scenario: Primer set del proyecto
- **WHEN** el proyecto empieza en el set 3, el estado inicial indica saque de B y aún no hay ningún set empezado
- **THEN** se propone el set 3 con saque de B

#### Scenario: Insertar en la cronología
- **WHEN** se inserta en la cronología un inicio de set detrás del final de un set que empezó con saque de B
- **THEN** el inicio insertado propone saque de A
