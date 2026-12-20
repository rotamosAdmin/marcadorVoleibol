# Proposal

## Why

Si se cancela un vídeo con marcador y se vuelve a «Vídeo» para generarlo otra vez, bajo el texto del avance («Preparando el marcador…») sigue apareciendo «Cancelado. No se ha guardado ningún archivo.». Ese texto es el resultado del intento anterior, correcto en su momento, pero junto a la barra de progreso del nuevo contradice lo que está pasando: parece que el vídeo en marcha está cancelado. Pasa igual con un vídeo anterior terminado («Vídeo terminado: …», con su **Abrir carpeta**) o fallido.

## What Changes

- **El resultado anterior se oculta mientras hay un vídeo en marcha**: mientras se genera un vídeo, la tarjeta de «Vídeo» MUST mostrar solo su avance, sin el resultado (cancelado, terminado o fallido) de un vídeo anterior, ni los avisos y **Abrir carpeta** de un terminado. Ya se oculta mientras se prepara; ahora también mientras se genera.
- **Al acabar, el resultado vuelve**: cuando el vídeo en marcha termina, falla o se cancela, la tarjeta muestra su resultado, que es ya el último.
- **Sin cambios en lo demás**: el texto de cada resultado, «Trabajos pendientes» y la barra de estado no cambian.

Fuera de esta propuesta:
- «Trabajos pendientes» y la barra de estado, que ya distinguen cada vídeo.
- Los vídeos que solo esperan en la cola: no hay avance que mostrar y su resultado anterior se sigue viendo.

## Capabilities

### New Capabilities

Ninguna.

### Modified Capabilities

- `video-queue`: se añade el requisito «Resultado del último vídeo».

## Impact

- `web/src/app/video-view.ts`: `renderOutcome` (y su visibilidad con `result.hidden`).
- Pruebas de la vista de vídeo en `web/src/app/`.
- Documentación: `docs/documento-funcional.md` (la línea «El resultado que se ve en **Vídeo**…» de «Varios vídeos seguidos» y «Generar un vídeo») y, si afecta, `docs/guia-de-uso.md` y `docs/problemas-frecuentes.md`. Las capturas existentes no muestran un resultado anterior junto al avance; solo hay que repetirlas si alguna lo hace.
- Sin cambios de datos, de formato ni del `renderer`.
