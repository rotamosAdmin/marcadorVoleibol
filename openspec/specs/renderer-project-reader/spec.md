# renderer-project-reader Specification

## Purpose

Comprobar de forma segura, antes de generar, que el proyecto abierto y su vídeo son compatibles.

## Requirements

### Requirement: Validar el paquete
Antes de generar, el programa MUST comprobar que los datos que recibe del proyecto abierto están completos, son aptos para vídeo y corresponden a ese proyecto.

#### Scenario: No válido
- **WHEN** los datos están dañados o incompletos
- **THEN** se explica el problema y no se inicia

#### Scenario: Incompleto
- **WHEN** el proyecto no es apto para vídeo
- **THEN** se explica qué hay que completar

### Requirement: Lectura segura
El programa MUST NOT escribir fuera de su carpeta temporal ni cargar recursos externos al paquete por el contenido de este.

#### Scenario: Ruta maliciosa
- **WHEN** el ZIP contiene una entrada con ruta `../../archivo`
- **THEN** no se escribe ningún archivo fuera de la carpeta temporal

#### Scenario: Referencia externa
- **WHEN** una imagen del marcador hace referencia a un archivo del equipo o a Internet
- **THEN** el paquete se rechaza

### Requirement: Analizar el vídeo
El programa MUST obtener del vídeo duración, resolución, orientación, frecuencia y audio, y rechazarlo si no es legible o no contiene vídeo.

#### Scenario: Grabado en vertical
- **WHEN** el vídeo lleva indicación de giro
- **THEN** se usan las dimensiones tal como se ve al reproducirlo

### Requirement: Errores críticos y advertencias
El programa MUST mostrar los problemas antes de comenzar; los errores críticos impiden iniciar y las advertencias requieren aceptación.

#### Scenario: Evento posterior al final
- **WHEN** un cambio de marcador cae después de la duración del vídeo
- **THEN** se advierte con su tiempo y se puede continuar

#### Scenario: Todos posteriores
- **WHEN** todos los cambios caen después del final
- **THEN** es un error crítico

#### Scenario: Características delicadas
- **WHEN** el vídeo tiene frecuencia variable, HDR o píxeles no cuadrados
- **THEN** se advierte de su posible efecto

#### Scenario: Vídeo entrelazado
- **WHEN** el vídeo indica que es entrelazado
- **THEN** se advierte de que pueden verse líneas en los movimientos rápidos y se puede continuar

#### Scenario: Sin indicación de entrelazado
- **WHEN** el vídeo es progresivo o no indica el orden de campos
- **THEN** no se advierte de entrelazado

#### Scenario: Sin FFmpeg
- **WHEN** no se encuentra FFmpeg
- **THEN** es un error crítico con instrucciones

### Requirement: SVG demasiado anidado
El renderer MUST rechazar, al validar el paquete, los dibujos con más niveles de los que genera la interfaz, con un aviso claro, en lugar de intentar dibujarlos.

#### Scenario: Paquete preparado con grupos anidados
- **WHEN** un paquete trae un dibujo con decenas de grupos anidados
- **THEN** el vídeo no empieza, se avisa de que el paquete contiene un dibujo con demasiados niveles y el programa sigue abierto
