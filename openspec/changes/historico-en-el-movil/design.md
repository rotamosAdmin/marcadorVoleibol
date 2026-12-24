# Design

## Context

Cada partido que se anota en la web es un `LiveMatch` completo en IndexedDB (`LiveMatchRepository`): equipos, reglas, cronología y el enlace con la nube (`CloudLink`). Al abrir la pantalla de anotar, `availableMatches` pregunta a la nube por cada partido con código (`checkMatch`, de 4 en 4) y borra del dispositivo los que reciben `gone`. Un partido terminado abre su ventana de fin de partido desde «Partidos anteriores» por su código (`followHash`), que ya no funciona cuando caduca.

## Goals / Non-Goals

**Goals:**
- Conservar en el móvil los partidos que caducan y mostrarlos aparte.
- No gastar consultas a la nube en partidos que ya se sabe que no existen.

**Non-Goals:**
- Guardar el histórico fuera del móvil o recuperarlo en otro dispositivo.
- Sobrevivir al modo incógnito o a borrar los datos del navegador.
- Limitar el tamaño del histórico: como mucho unos 96 KB por partido (`MAX_BODY_BYTES`); cien partidos son menos de 10 MB.

## Decisions

### D1. Marcar, no borrar

`CloudLink` gana `gone?: Timestamp`, la hora en que la nube respondió `gone`. Es opcional, así que los partidos guardados antes se leen igual, sin cambio de versión. `availableMatches` pasa a devolver `{ active, history }`: no comprueba los que ya tienen `gone`; a los que reciben `gone` les pone la marca y los guarda. Sin conexión, 429 o error, nada cambia (como hasta ahora). *Alternativa descartada*: guardar en el histórico solo un resumen (fecha, equipos, resultado); pierde la descarga y la cronología, y no ahorra espacio que importe.

### D2. Orden y fecha

El histórico se ordena por `updatedAt`, del más reciente al más antiguo, y muestra `createdAt` como fecha corta («12 dic 2026»). La fecha de creación es la del partido; la del último cambio puede ser de una corrección días después.

### D3. Abrir el final sin la nube

El resultado de un partido del histórico abre la pantalla de anotar (`liveHash(id)`), que ya muestra la ventana de fin de partido de un partido terminado. Con `gone`, la pantalla MUST NOT enviar ni pedir nada a la nube, y oculta lo que la necesita (compartir el enlace, el indicador de envío, el relevo). Un partido que caducó sin terminar abre igual, sin poder anotar: muestra su marcador y «Estadísticas».

### D4. Eliminar del histórico

`removeLiveMatch` con `gone` borra solo del dispositivo, sin red, tras confirmar «¿Eliminar «…» de este dispositivo? Ya no está en la nube.». Es el mismo diálogo de confirmación que el resto.

### D5. Sin texto explicativo en la pantalla

El plegado se llama «Histórico» y no lleva explicación (textos de ayuda breves). Lo que se pierde en incógnito o al borrar los datos va en `docs/problemas-frecuentes.md` y en `docs/guia-de-uso.md`.

## Risks / Trade-offs

- [Un `gone` por error marcaría un partido vivo] → `gone` solo llega con un 403 del servidor al comprobar con el secreto (D6 de `ordenar-api-en-directo`); los fallos de red y los 429 no marcan nada.
- [La vista de anotar se conecta sin querer con un partido caducado] → Pruebas de la vista con `gone` y un cliente que falla si se le llama.
- [El navegador borra el almacenamiento] → Fuera del alcance; `instalar-como-app` pide almacenamiento persistente.

## Migration Plan

Sin migración: los partidos ya borrados por versiones anteriores no se recuperan; desde esta versión, los que caduquen pasan al histórico.
