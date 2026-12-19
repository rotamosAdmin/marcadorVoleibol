# Proposal

## Why

Al terminar el partido, el marcador del vídeo sigue enseñando el punto verde del saque y las marcas de tiempos muertos, que ya no significan nada: nadie va a sacar ni a pedir tiempo. Además, lo que sí interesa en ese momento —quién ha ganado cada set y con qué puntos— depende de que el diseño tenga activada la opción de sets anteriores. Con la opción desactivada, que es la de partida, el vídeo acaba mostrando solo los sets ganados y no el resultado de cada set.

## What Changes

- **Saque y tiempos muertos fuera al terminar**: desde el momento en que termina el partido y hasta que el marcador desaparece, el marcador MUST NOT mostrar el indicador de saque ni las marcas de tiempos muertos, aunque el diseño los tenga visibles. El letrero «TIEMPO MUERTO» ya cede ante «FIN DEL PARTIDO» y no cambia.
- **Resultado de cada set, siempre**: al terminar el partido el marcador MUST mostrar los sets ganados de cada equipo y los puntos de todos los sets, el último incluido, tenga o no activada la opción de sets anteriores, y estén o no visibles los sets ganados y las puntuaciones en el diseño. Con la opción activada no cambia nada respecto a lo que ya hay.
- **El diseño no cambia**: «Saque», «Marcas de tiempos muertos» y «Sets anteriores» se conservan tal como se eligieron; solo se ignoran al terminar el partido. Mientras se juega, el marcador se ve igual que hasta ahora.

Fuera de esta propuesta:
- «Anotar» y «Seguir», que al terminar el partido ya sustituyen las zonas de los equipos por la ventana de fin de partido con sets y parciales.
- El panel de anotación del estudio (`scoring-and-events`).
- El formato del proyecto y el del paquete para el `renderer`: no cambian.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `scoreboard-designer`: «Elementos visibles», «Opción de sets anteriores», «Marcador al terminar el partido» y «Último set como los demás».

## Impact

- `web/src/domain/scoreboard-svg.ts`: dibujo del marcador de partido terminado (saque, marcas y resultados) y el sitio que reserva (`ScoreboardSlots`) para que la imagen mida siempre igual. Lo usan la vista previa, el reproductor, el panel de diseño y el vídeo, por lo que el `renderer` no necesita cambios.
- Pruebas de `web/src/domain/` del marcador (incluidas las de resultados al terminar y las de tamaño constante).
- Documentación: `docs/documento-funcional.md` y las capturas del marcador de partido terminado de `docs/capturas/`; `docs/guia-de-uso.md` y `docs/problemas-frecuentes.md` si mencionan el saque o las marcas al final.
- Cambia el aspecto de los vídeos que se generen a partir de ahora; los vídeos ya generados no se tocan.
