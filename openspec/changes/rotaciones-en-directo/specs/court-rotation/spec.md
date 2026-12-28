# Spec Delta

## Purpose

Permite llevar la rotación de un equipo mientras se anotan los puntos, con el menor número de toques, y registrar los fallos de saque, para analizarlos después en las estadísticas.

## ADDED Requirements

### Requirement: Dorsales al empezar el set
Con la rotación activada, el sistema MUST pedir los seis dorsales del equipo, cada uno en su posición, antes de cada set. Desde el segundo set MUST proponer los del inicio del set anterior. MUST poder empezarse el set sin ponerlos y añadirlos en cualquier momento.

#### Scenario: Primer set
- **WHEN** se abre un partido recién creado con la rotación del local
- **THEN** sale una ventana con el campo, la red arriba, las posiciones 4, 3 y 2 en la primera fila y 5, 6 y 1 en la segunda, todas vacías

#### Scenario: Segundo set
- **WHEN** se cierra el descanso tras el set 1, que empezó con 14, 7, 12, 10, 9 y 3 en las posiciones 1 a 6
- **THEN** la ventana del set 2 sale con esos dorsales, y «Empezar set» lo empieza con el saque en quien le toca

#### Scenario: Sin dorsales
- **WHEN** se elige «Sin rotación» en esa ventana
- **THEN** el partido sigue sin rotación, no se vuelve a preguntar y se puede activar en los ajustes

#### Scenario: Ponerlos después
- **WHEN** se cierra la ventana sin rellenarla, el set va 5-3 y se pulsa «Rotación»
- **THEN** se pueden poner los dorsales tal como están en ese momento, y la rotación cuenta desde ahí

### Requirement: Dorsales válidos
Cada dorsal MUST ser un entero de 0 a 99, sin repetir entre los seis y el líbero. El sistema MUST NOT guardar una rotación incompleta o no válida y MUST decir qué falta.

#### Scenario: Repetido
- **WHEN** se escribe el 7 en dos posiciones
- **THEN** se indica que el 7 está repetido y no se guarda

#### Scenario: Incompleta
- **WHEN** se rellenan cinco posiciones y se pulsa «Empezar set»
- **THEN** se indica que falta un dorsal y el set no empieza

### Requirement: Rotación con los puntos
El equipo MUST rotar una posición cuando gana un punto sin tener el saque, y solo entonces. Corregir el marcador o el saque MUST NOT rotar.

#### Scenario: Recupera el saque
- **WHEN** saca el visitante, el local tiene el 14 en la posición 1 y el 7 en la 2, y el punto es del local
- **THEN** el 7 pasa a la posición 1 y saca, y el 14 pasa a la 6

#### Scenario: Punto con el saque
- **WHEN** saca el local y el punto es del local
- **THEN** su rotación no cambia

#### Scenario: Deshacer
- **WHEN** se deshace un punto que hizo rotar
- **THEN** la rotación vuelve a como estaba

#### Scenario: Corregir el saque
- **WHEN** se toca el indicador de saque apagado del equipo
- **THEN** pasa a sacar sin rotar, y saca quien está en la posición 1

### Requirement: Botón «Rotación»
Con la opción «Con botón», la tarjeta del equipo MUST llevar un botón «Rotación» que no reduce los puntos. Al tocarlo MUST abrirse una ventana con los dorsales, quien saca destacado y el líbero marcado. MUST poder cerrarse con «×», tocando fuera o con `Esc`.

#### Scenario: Consultar
- **WHEN** se pulsa «Rotación» con 18-16
- **THEN** se ven los seis dorsales en su posición, sin salir de la pantalla de anotar

#### Scenario: Cerrar tocando fuera
- **WHEN** con la ventana abierta se toca la tarjeta del rival
- **THEN** la ventana se cierra y no se suma ningún punto; el siguiente toque ya anota

#### Scenario: Móvil pequeño
- **WHEN** se abre en un móvil de 360 × 640, en vertical o en horizontal
- **THEN** la ventana cabe entera, sin desplazarse

#### Scenario: Equipo que recibe
- **WHEN** saca el rival
- **THEN** no se destaca a nadie al saque

### Requirement: Opciones de rotación
Los ajustes del partido MUST permitir elegir la rotación entre «No», «Con botón» y «Siempre visible», y su equipo. «Con botón» MUST ser la opción inicial, y el dispositivo MUST recordar la última elegida. Cambiar la opción MUST NOT borrar lo registrado.

#### Scenario: Siempre visible
- **WHEN** se elige «Siempre visible»
- **THEN** la tarjeta del equipo muestra el campo junto a los puntos, o debajo en horizontal, y tocarlo abre la misma ventana

#### Scenario: Desactivar a mitad
- **WHEN** en el set 2 se elige «No»
- **THEN** desaparece el botón, no se vuelven a pedir dorsales y las estadísticas conservan lo anotado hasta entonces

#### Scenario: Cambiar de equipo
- **WHEN** se elige el otro equipo
- **THEN** se piden sus dorsales, y lo registrado del primero se conserva

### Requirement: Líbero automático
Se MUST poder indicar un líbero y por quiénes entra: una persona, o dos en posiciones opuestas. El líbero MUST ocupar el sitio de esa persona cuando está en las posiciones 1, 5 o 6, salvo si le toca sacar, y MUST salir cuando pasa a la 4.

#### Scenario: Entra y sale
- **WHEN** el líbero 1 entra por el 12 y el 3, el 3 está en la posición 5 y el equipo rota
- **THEN** el 3 pasa a la posición 4 en el campo y el 12, que pasa a la 1, saca

#### Scenario: Pierde el saque
- **WHEN** el 12 está sacando y el punto es del rival
- **THEN** el líbero entra por el 12 en la posición 1, sin tocar nada

#### Scenario: Sin líbero
- **WHEN** se deja vacío el líbero
- **THEN** la rotación funciona solo con los seis dorsales

#### Scenario: No opuestas
- **WHEN** se elige entrar por las personas de las posiciones 1 y 2
- **THEN** se indica que deben estar en posiciones opuestas y no se guarda

### Requirement: Cambios
Tocar un dorsal en la ventana MUST permitir registrar quién entra en su lugar, ofreciendo los dorsales ya usados por el equipo que no están en el campo y «Otro» para escribirlo. El sistema MUST NOT contar ni limitar los cambios.

#### Scenario: Cambio
- **WHEN** se toca el 7 en la posición 2 y se elige el 5
- **THEN** el 5 ocupa la posición 2, y el cambio se puede deshacer

#### Scenario: Cambiar a quien sustituye el líbero
- **WHEN** el líbero está por el 3, se toca el líbero y se elige el 8
- **THEN** la ventana indica que el cambio es del 3, y desde entonces el líbero entra por el 8

#### Scenario: Ya en el campo
- **WHEN** en «Otro» se escribe un dorsal que está en el campo o el del líbero
- **THEN** se indica y no se registra

### Requirement: Corregir la rotación
La ventana MUST ofrecer «Rotar» y «Atrás», que mueven una posición sin cambiar el marcador ni el saque, y «Editar dorsales» para corregir los seis y el líbero. Cada corrección MUST poder deshacerse.

#### Scenario: Descuadrada
- **WHEN** la ventana muestra al 14 en la posición 1, saca el 7, que está en la 2, y se pulsa «Rotar»
- **THEN** el 7 pasa a la posición 1 y el marcador no cambia

### Requirement: Fallo de saque
Cada equipo MUST tener un botón «Fallo de saque», habilitado solo mientras se juega y saca ese equipo. Tocarlo MUST sumar el punto al rival, con la hora real, y registrar el fallo en un solo paso. MUST funcionar sin rotación y poder ocultarse en los ajustes.

#### Scenario: Falla el local
- **WHEN** saca el local con 18-16 y se pulsa su «Fallo de saque»
- **THEN** el marcador pasa a 18-17, saca el visitante y queda registrado un fallo del local

#### Scenario: Deshacer el fallo
- **WHEN** se pulsa «Deshacer» una vez después
- **THEN** vuelven el 18-16 y el saque del local, sin fallo registrado

#### Scenario: Equipo que recibe
- **WHEN** saca el visitante
- **THEN** el botón del local está deshabilitado

#### Scenario: Tras un tiempo muerto
- **WHEN** la cuenta atrás de un tiempo muerto sigue en marcha y el juego se reanuda con un fallo de saque
- **THEN** se puede pulsar «Fallo de saque» sin esperar a que termine

#### Scenario: Punto de set
- **WHEN** el fallo da al rival el punto que gana el set
- **THEN** se pregunta si se cierra el set, como con cualquier punto

### Requirement: Estadísticas de rotación y saque
Las estadísticas MUST mostrar, por set y en el partido entero, los fallos de saque de cada equipo y, si hubo rotación, por cada dorsal en la posición 1: puntos ganados y perdidos, y al saque, los ganados, los perdidos, la mejor racha y los fallos. Los puntos anotados sin rotación MUST NOT contar en esa tabla, y las correcciones de marcador no son puntos.

#### Scenario: Rotación
- **WHEN** con el 14 en la posición 1 el equipo pierde 2 puntos recibiendo, después recupera el saque y rota
- **THEN** la rotación del 14 suma 2 puntos perdidos y el que recupera el saque como ganado, sin puntos al saque

#### Scenario: Racha al saque
- **WHEN** saca el 7, su equipo gana 4 puntos seguidos y el 7 falla el saque
- **THEN** al saque del 7 constan 4 puntos ganados, 1 perdido, una mejor racha de 4 y 1 fallo

#### Scenario: Partido entero
- **WHEN** el 7 ha sacado en los sets 1 y 2
- **THEN** la tabla del partido suma sus puntos de los dos sets, y su mejor racha es la mayor de ambos

#### Scenario: Partido sin estos datos
- **WHEN** se abren las estadísticas de un partido sin rotación ni fallos registrados
- **THEN** se ven como hasta ahora, sin tablas vacías

#### Scenario: Fallos no marcados
- **WHEN** un fallo de saque se anotó como un punto normal
- **THEN** cuenta como punto y no como fallo
