# Spec Delta

## ADDED Requirements

### Requirement: Protección y carga de la web
La web publicada MUST enviar una política de contenido que solo permita los recursos del propio sitio, MUST impedir que otra web la muestre dentro de un marco y MUST pedir al navegador que guarde en caché los ficheros que no cambian entre versiones.

#### Scenario: Dentro de otra web
- **WHEN** otra web intenta mostrar la aplicación dentro de un marco
- **THEN** el navegador no la muestra

#### Scenario: Segunda visita
- **WHEN** se vuelve a abrir la web sin que haya una versión nueva
- **THEN** los ficheros de la aplicación salen de la caché del navegador sin preguntar al servidor
