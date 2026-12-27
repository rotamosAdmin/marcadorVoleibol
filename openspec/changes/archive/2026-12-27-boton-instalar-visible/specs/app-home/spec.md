# Spec Delta

## ADDED Requirements

### Requirement: Aspecto de «Instalar»
Cuando aparece en el pie de la portada, «Instalar» MUST verse como un botón: borde del color de acento, texto de acento e icono de descarga delante del texto. MUST quedar en el pie, junto a la versión y sin rellenar de color, y MUST NOT llevar texto explicativo. Su nombre accesible MUST ser «Instalar» y su zona de toque, la mínima de la aplicación.

#### Scenario: Se ve como botón
- **WHEN** el navegador ofrece instalar la web y se abre la portada
- **THEN** en el pie, junto a «Marcador v…», aparece «Instalar» con borde de acento e icono de descarga, en claro y en oscuro

#### Scenario: Nombre accesible
- **WHEN** un lector de pantalla llega a «Instalar»
- **THEN** lo anuncia como botón «Instalar», sin leer el icono

#### Scenario: Sigue sin aparecer donde no se puede instalar
- **WHEN** se abre la portada desde la aplicación instalada, en Safari de iPhone o en el `.exe`
- **THEN** no aparece «Instalar»
