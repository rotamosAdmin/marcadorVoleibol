# Spec Delta

## ADDED Requirements

### Requirement: Resultado del último vídeo
La pantalla «Vídeo» MUST mostrar el resultado del último vídeo terminado, fallido o cancelado del proyecto solo cuando no se esté generando ningún vídeo ni preparando uno. Mientras se genera uno, de este proyecto o de otro, MUST mostrar únicamente su avance, sin el resultado ni los avisos ni **Abrir carpeta** de un vídeo anterior.

#### Scenario: Volver a generar tras cancelar
- **WHEN** se cancela un vídeo, se vuelve a «Vídeo» y se pulsa **Generar vídeo**
- **THEN** se ve el avance del nuevo vídeo y no «Cancelado. No se ha guardado ningún archivo.»

#### Scenario: Volver a generar tras uno terminado
- **WHEN** hay un vídeo terminado, con su ruta y **Abrir carpeta**, y se genera otro
- **THEN** mientras se genera no se ven la ruta, los avisos ni **Abrir carpeta** del anterior

#### Scenario: Cancelar el nuevo
- **WHEN** se cancela el vídeo en marcha
- **THEN** pasa a verse «Cancelado. No se ha guardado ningún archivo.», que ya es el de este vídeo

#### Scenario: Termina el nuevo
- **WHEN** el vídeo en marcha termina
- **THEN** se ve su resultado, con su ruta y **Abrir carpeta**

#### Scenario: Otro proyecto en marcha
- **WHEN** se genera un vídeo de otro proyecto y se abre «Vídeo» en este
- **THEN** se ve el avance de aquel, con su nombre, y no el resultado anterior de este

#### Scenario: Cola en pausa
- **WHEN** no hay ningún vídeo en marcha, solo en pausa o esperando, y el proyecto tiene un resultado anterior
- **THEN** ese resultado se sigue viendo
