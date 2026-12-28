# Tasks

Cada grupo es una incidencia y un PR. El 2 y el 3 dependen del 1; el 4, del 2 y del 3. Los grupos 3 y 4 actualizan la documentación y las capturas en su mismo PR.

## 1. Renderer: aplicar los ajustes y dar una imagen

- [x] 1.1 `ImageAdjustments` y su fórmula en un módulo puro, con validación (D1, D2); pruebas de que 0 no cambia nada y de que la curva de luz nunca se invierte
- [x] 1.2 Fichero de casos compartido entre Python y TypeScript, con su prueba en Python (D4)
- [x] 1.3 Filtro en la cadena de la grabación (D3); pruebas: sin ajustes, la misma orden que antes; con ajustes, marcador, pantallas y patrocinadores con los mismos colores; grabaciones de rango completo y de 10 bits
- [x] 1.4 `RenderJob`, `VideoJobs.prepare`, `Order`, `cola.json` y `prepare_video` con los ajustes (D7); pruebas de reanudar y de una cola antigua
- [x] 1.5 `video_frame(video, ms)` en el puente (D4); pruebas con vídeo girado, momento fuera del vídeo y archivo ilegible
- [x] 1.6 `pytest`, `ruff` y lo que ejecute CI en `renderer/`; actualizar los módulos en `renderer/README.md`

## 2. Renderer: automático y previsualización

- [x] 2.1 Medir 24 momentos repartidos de la grabación (D5)
- [x] 2.2 Regla pura que propone los ajustes a partir de las medidas; pruebas con grabación oscura, clara, apagada, cálida, correcta y con suelo de color fuerte (D5)
- [x] 2.3 `suggest_adjustments` en el puente; prueba de extremo a extremo con un vídeo oscurecido a propósito
- [x] 2.4 Previsualización de 30 segundos (D6): marcador, capas y patrocinadores en su instante, sonido sincronizado, cerca del final y vídeo corto; medir el coste de las barras de desplazamiento con un inicio tardío
- [x] 2.5 Pedir, consultar, cancelar y servir la previsualización, a la vez que la cola y sin quitar el vídeo del reproductor; borrado al sustituirla, al cerrar y al volver a abrir (D6)
- [x] 2.6 A mano: resultado de los ajustes y del automático comprobado por la persona usuaria el 2026-12-28; las constantes de D2 y D5 se quedan como estaban. **No se han medido los tiempos** del automático, la previsualización y la generación: se descarta por decisión suya
- [x] 2.7 `pytest`, `ruff` y lo que ejecute CI en `renderer/`

## 3. Web: grupo «Imagen»

- [x] 3.1 La fórmula en TypeScript, probada con los casos compartidos (D4)
- [x] 3.2 `VideoSettings` con los ajustes y los últimos usados, con lectura tolerante, y `services/desktop.ts` (D7)
- [x] 3.3 Grupo «Imagen» plegable con deslizadores, «Usar los últimos» y «Restablecer» (D8)
- [x] 3.4 Imagen con ajustes en `canvas`, elección del momento y «Original» / «Ajustada» (D4, D8)
- [x] 3.5 Generar y poner en cola con los ajustes; pruebas de la pantalla
- [x] 3.6 Comprobar modo claro y oscuro, ventana estrecha y teclado
- [x] 3.7 `documento-funcional.md`, `guia-de-uso.md` y `problemas-frecuentes.md` («Cuánto tarda»)
- [x] 3.8 A mano, en el `.exe`: comparar la imagen con el mismo momento del vídeo generado (comprobado por la persona usuaria el 2026-12-28); capturas afectadas, repetidas con el programa desde el código

## 4. Web: automático y previsualización

- [x] 4.1 «Automático» con su estado, «La imagen ya está bien.» y el aviso de fallo; ignorar el resultado si se cambia de vídeo
- [x] 4.2 «Previsualizar 30 segundos»: avance, cancelar, ver dentro del programa y volver a la imagen (D6, D8)
- [x] 4.3 Volver a la imagen al cambiar un ajuste, cancelar al generar y soltar el archivo antes de pedir otra; pruebas de la pantalla
- [x] 4.4 Comprobar modo claro y oscuro, ventana estrecha y teclado
- [x] 4.5 `documento-funcional.md`, `guia-de-uso.md` y `problemas-frecuentes.md`
- [x] 4.6 A mano, en el `.exe`: los escenarios de «Previsualización de 30 segundos» (comprobado por la persona usuaria el 2026-12-28); capturas afectadas, repetidas con el programa desde el código
