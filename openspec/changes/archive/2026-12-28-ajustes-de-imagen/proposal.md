# Proposal

## Why

Las grabaciones de pabellón salen a menudo oscuras, apagadas o con un tono amarillo o azul. Hoy la pestaña «Vídeo» solo permite decidir cuánto se comprime: para mejorar la imagen hay que pasar antes por otro programa, con una compresión más y la pérdida que eso supone. Además, comprobar cómo queda obliga a generar el set entero.

## What Changes

- **Ajustes de imagen** en «Vídeo», opcionales: brillo, contraste, sombras, saturación y temperatura. Solo cambian la grabación; el marcador, las pantallas y los patrocinadores conservan sus colores.
- **Automático**: un botón mira momentos repartidos por toda la grabación, propone los valores y los pone en los deslizadores, donde se pueden retocar.
- **Imagen del partido** que cambia al momento al mover los deslizadores, para comparar la original con la ajustada en el momento que se elija.
- **Previsualización de 30 segundos** desde ese momento, con marcador, sonido y los ajustes puestos, que se ve dentro del programa y no deja archivos en la carpeta de destino.
- **Usar los últimos**: copia los ajustes del último proyecto en que se cambiaron, porque cada set es un proyecto. **Restablecer** los quita.
- Sin ajustes, el vídeo se genera exactamente como hasta ahora.
- Fuera de esta propuesta: nitidez, reducción de ruido, estabilización, recorte, ajustes distintos por tramos y corregir los colores de los vídeos HDR.

## Capabilities

### New Capabilities

- `image-adjustments`: ajustes de luz y color de la grabación, propuesta automática, comparación con el original y previsualización de 30 segundos.

### Modified Capabilities

Ninguna.

## Impact

- `renderer/src/volleyscore_renderer/`: módulos nuevos para las reglas de los ajustes, la propuesta automática y la previsualización; `overlay.py`, `composition.py`, `render_job.py`, `video_job.py`, `queue_file.py`, `bridge.py` y `local_server.py`.
- `web/src/`: `app/video-view.ts`, componentes nuevos del grupo «Imagen», `services/desktop.ts`, `storage/video-settings.ts` y `styles/video.css`.
- El formato del proyecto, el ZIP, la nube y la web pública no cambian: lo elegido se guarda en el equipo, como la calidad.
- `docs/documento-funcional.md`, `docs/guia-de-uso.md`, `docs/problemas-frecuentes.md` y capturas.
- Generar con ajustes tarda más: en una prueba corta en Full HD, alrededor de un tercio. Hay que medirlo con grabaciones reales.
