# live-scoring

## ADDED Requirements

### Requirement: Partido preparado por el club
Al abrir el enlace de edición de un partido que nadie ha empezado, el sistema MUST mostrar el formulario de partido nuevo con los equipos, los colores y el formato ya puestos, y dejar cambiarlos. **Empezar a anotar** MUST dar el control a ese dispositivo y abrir la pantalla de anotar a 0-0, con el mismo código y el mismo enlace.

#### Scenario: Primera persona
- **WHEN** una familia abre desde Rotamos un partido sin empezar
- **THEN** ve el formulario con los equipos puestos, elige quién saca y empieza a anotar

#### Scenario: Llegar con el partido empezado
- **WHEN** una familia abre un partido que nadie ha empezado a anotar, pero que ya va por el set 2
- **THEN** puede indicar el punto de partida en el mismo formulario

#### Scenario: Salir sin empezar
- **WHEN** se abre el formulario y se vuelve atrás
- **THEN** el partido sigue sin empezar y otra persona puede abrirlo igual

#### Scenario: Otra persona se adelanta
- **WHEN** alguien empieza el partido mientras otra persona tiene abierto el formulario, y esta pulsa **Empezar a anotar**
- **THEN** no se borra lo anotado: se le muestra la pantalla para tomar el control

#### Scenario: Sin conexión
- **WHEN** se abre por primera vez el enlace sin conexión
- **THEN** se explica que hace falta conexión y se puede reintentar

#### Scenario: Volver a entrar
- **WHEN** quien ya lo anota abre otra vez el enlace en el mismo dispositivo
- **THEN** va directamente a la pantalla de anotar

## MODIFIED Requirements

### Requirement: Tomar el control
Abrir en otro dispositivo el enlace de edición de un partido ya empezado MUST permitir que ese dispositivo pase a anotar desde el estado de la nube, tras confirmarlo; el dispositivo anterior MUST pasar a solo lectura y avisar.

#### Scenario: Relevo
- **WHEN** otra persona abre el enlace de edición y confirma que toma el control
- **THEN** anota desde el marcador de la nube y el móvil anterior muestra que ya no anota

#### Scenario: Eventos sin enviar al perder el control
- **WHEN** un móvil pierde el control con 2 eventos sin enviar
- **THEN** no se envían y se le indica que se han descartado
