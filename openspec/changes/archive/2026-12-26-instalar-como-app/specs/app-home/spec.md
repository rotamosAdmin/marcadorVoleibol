# Spec Delta

## ADDED Requirements

### Requirement: Instalar como aplicación
La web MUST poder instalarse en el móvil y en el ordenador como aplicación llamada «Marcador», con el icono de Rotamos, que se abre en la portada sin la barra del navegador. Cuando el navegador ofrezca instalarla, el pie de la portada MUST mostrar «Instalar» junto a la versión; MUST NOT mostrarlo si ya está instalada, si el navegador no lo ofrece o en el `.exe`.

#### Scenario: Instalar en Android
- **WHEN** se abre la portada en Chrome de Android y se pulsa «Instalar»
- **THEN** el sistema pide confirmar y aparece «Marcador» con el icono de Rotamos en la pantalla de inicio

#### Scenario: Abrir la aplicación
- **WHEN** se abre «Marcador» desde la pantalla de inicio
- **THEN** se ve la portada a pantalla completa, sin la barra del navegador

#### Scenario: Ya instalada
- **WHEN** se abre la portada desde la aplicación instalada
- **THEN** no aparece «Instalar»

#### Scenario: iPhone
- **WHEN** se abre la portada en Safari de iPhone
- **THEN** no aparece «Instalar», y «Añadir a pantalla de inicio» la instala con el mismo nombre e icono

#### Scenario: Ejecutable
- **WHEN** se abre la portada del `.exe`
- **THEN** no aparece «Instalar»

### Requirement: Conservar los datos del dispositivo
Al crear el primer partido en un dispositivo, la web MUST pedir al navegador que conserve sus datos aunque le falte espacio, y MUST NOT avisar ni impedir nada si el navegador lo rechaza.

#### Scenario: Primer partido
- **WHEN** se crea un partido por primera vez en el dispositivo
- **THEN** la web pide conservar sus datos y el partido se crea igual, lo conceda o no el navegador

#### Scenario: Ejecutable
- **WHEN** se crea un partido en el `.exe`
- **THEN** no se pide nada
