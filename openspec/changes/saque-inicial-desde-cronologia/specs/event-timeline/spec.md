## ADDED Requirements

### Requirement: Corregir el inicio del primer set
Una corrección en la cronología del saque, el marcador inicial o los tiempos muertos ya pedidos del inicio del primer set MUST verse en el marcador en todos los momentos del vídeo, también antes de ese inicio de set si el marcador ya es visible, y en la vista previa igual que en el vídeo generado.

#### Scenario: Marcador visible desde el principio del vídeo
- **WHEN** el marcador aparece al empezar el vídeo, el set 1 empieza en 0:40 con saque de A y en la cronología se cambia a saque de B
- **THEN** la vista previa y el vídeo generado muestran el saque en B desde 0:00, y no solo desde 0:40

#### Scenario: Proyecto guardado antes de la corrección
- **WHEN** se abre un proyecto cuyo saque del inicio del set 1 se corrigió en la cronología antes de que el estado inicial siguiera esa corrección, y sin cambiar nada más se genera el vídeo
- **THEN** el marcador del vídeo muestra desde su primer fotograma el mismo saque que la vista previa, no el anterior a la corrección

#### Scenario: Marcador inicial corregido
- **WHEN** en la cronología se cambia el marcador inicial del set 1 de 0-0 a 5-3
- **THEN** el marcador muestra 5-3 antes del inicio del set y desde él
