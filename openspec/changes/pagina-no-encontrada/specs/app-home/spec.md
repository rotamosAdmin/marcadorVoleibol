# Spec Delta

## ADDED Requirements

### Requirement: Página no encontrada
Una dirección de la web publicada que no existe MUST mostrar una página propia de Marcador, con el logotipo de Rotamos, «Marcador» y el aspecto de la web en claro u oscuro, en español, con un botón para ir a la portada. Pasados unos segundos MUST llevar sola a la portada, también sin JavaScript. La respuesta MUST seguir siendo un 404 y MUST NOT cambiar las respuestas de `/api/`.

#### Scenario: Enlace mal copiado
- **WHEN** se abre `https://marcador.rotamos.es/partido-que-no-existe`
- **THEN** se ve «Página no encontrada» con el logotipo de Rotamos y «Marcador», y a los pocos segundos se abre la portada `https://marcador.rotamos.es/`

#### Scenario: Volver sin esperar
- **WHEN** en esa página se pulsa «Ir a la portada»
- **THEN** se abre la portada enseguida

#### Scenario: Ruta profunda
- **WHEN** la dirección que no existe tiene varias carpetas, como `/a/b/c`
- **THEN** la página se ve igual, con sus estilos y su logotipo

#### Scenario: Tema oscuro
- **WHEN** el sistema está en oscuro
- **THEN** la página usa los colores oscuros de la web

#### Scenario: Buscadores y API
- **WHEN** un buscador o un programa pide una dirección que no existe
- **THEN** recibe el estado 404, y las rutas de `/api/` siguen respondiendo en JSON
