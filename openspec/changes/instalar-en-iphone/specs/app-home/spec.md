# Spec Delta

## MODIFIED Requirements

### Requirement: Instalar como aplicación
La web MUST poder instalarse en el móvil y en el ordenador como aplicación llamada «Marcador», con el icono de Rotamos, que se abre en la portada sin la barra del navegador. Cuando el navegador ofrezca instalarla, o en un iPhone o iPad, el pie de la portada MUST mostrar «Instalar» junto a la versión; MUST NOT mostrarlo si se abre ya instalada, en otro navegador que no lo ofrezca o en el `.exe`.

#### Scenario: Instalar en Android
- **WHEN** se abre la portada en Chrome de Android y se pulsa «Instalar»
- **THEN** el sistema pide confirmar y aparece «Marcador» con el icono de Rotamos en la pantalla de inicio

#### Scenario: Abrir la aplicación
- **WHEN** se abre «Marcador» desde la pantalla de inicio
- **THEN** se ve la portada a pantalla completa, sin la barra del navegador

#### Scenario: Ya instalada
- **WHEN** se abre la portada desde la aplicación instalada, también en iPhone o iPad
- **THEN** no aparece «Instalar»

#### Scenario: iPhone
- **WHEN** se abre la portada en el navegador de un iPhone o iPad
- **THEN** aparece «Instalar» en el pie, y «Añadir a pantalla de inicio» la instala con el mismo nombre e icono

#### Scenario: Ejecutable
- **WHEN** se abre la portada del `.exe`
- **THEN** no aparece «Instalar»

### Requirement: Aspecto de «Instalar»
Cuando aparece en el pie de la portada, «Instalar» MUST verse como un botón: borde del color de acento, texto de acento e icono de descarga delante del texto. MUST quedar en el pie, junto a la versión y sin rellenar de color, y MUST NOT llevar texto explicativo a su lado. Su nombre accesible MUST ser «Instalar» y su zona de toque, la mínima de la aplicación.

#### Scenario: Se ve como botón
- **WHEN** «Instalar» aparece en la portada
- **THEN** en el pie, junto a «Marcador v…», tiene borde de acento e icono de descarga, en claro y en oscuro

#### Scenario: Nombre accesible
- **WHEN** un lector de pantalla llega a «Instalar»
- **THEN** lo anuncia como botón «Instalar», sin leer el icono

#### Scenario: Sigue sin aparecer donde no se puede instalar
- **WHEN** se abre la portada desde la aplicación instalada o en el `.exe`
- **THEN** no aparece «Instalar»

## ADDED Requirements

### Requirement: Cómo instalar en iPhone y iPad
En iPhone y iPad, pulsar «Instalar» MUST abrir un diálogo titulado «Instalar» con los pasos «Compartir», junto al icono de compartir del sistema, y «Añadir a pantalla de inicio», y con la línea «Los partidos anotados aquí no pasan a la app.». MUST poder cerrarse con «Cerrar», y MUST NOT ocultar el botón al cerrarlo.

#### Scenario: Ver los pasos
- **WHEN** en un iPhone se pulsa «Instalar»
- **THEN** se abre el diálogo con los dos pasos y el aviso de los partidos

#### Scenario: Cerrar
- **WHEN** se pulsa «Cerrar»
- **THEN** el diálogo se cierra y «Instalar» sigue en el pie
