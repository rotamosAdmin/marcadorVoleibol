# Spec Delta

## MODIFIED Requirements

### Requirement: Abuso
El sistema MUST limitar cuántos partidos se crean, cuántos envíos y relevos se hacen y cuántas consultas llegan desde un mismo origen en poco tiempo, sin afectar al uso normal de un partido; una IPv6 cuenta por su red `/64`. MUST limitar también los partidos nuevos del día en toda la web y el tamaño de cada partido, para que la nube no se llene.

#### Scenario: Probar códigos
- **WHEN** desde un mismo origen se prueban cientos de códigos en un minuto
- **THEN** se rechazan las consultas siguientes durante un tiempo

#### Scenario: Seguimiento normal
- **WHEN** cincuenta familias siguen el mismo partido durante dos horas
- **THEN** todas lo ven actualizado

#### Scenario: Envíos falsos
- **WHEN** desde un mismo origen se envían cientos de partidos con enlaces de edición inventados
- **THEN** se rechazan los envíos y relevos siguientes de ese origen durante un tiempo, y los demás orígenes no se ven afectados

#### Scenario: Varias pistas en la misma wifi
- **WHEN** se anotan a la vez cuatro partidos desde la misma conexión
- **THEN** todos los envíos se aceptan

#### Scenario: Muchos partidos nuevos
- **WHEN** se llega al tope de partidos nuevos del día, aunque se creen desde muchas redes
- **THEN** no se crean más hasta el día siguiente, y los partidos que ya existen se siguen enviando y viendo

#### Scenario: Partido demasiado grande
- **WHEN** se envía un partido que pasa del tamaño máximo
- **THEN** se rechaza, y un partido largo de cinco sets cabe de sobra
