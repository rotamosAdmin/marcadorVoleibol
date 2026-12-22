# Tasks

Un solo grupo, una incidencia y un PR. El PR actualiza en el mismo cambio `docs/documento-funcional.md`, las capturas afectadas y, si les afecta, `docs/guia-de-uso.md` y `docs/problemas-frecuentes.md`. El `.exe` no se regenera hasta que se pida.

## 1. Marcador de partido terminado

- [x] 1.1 Con `matchEnd` no nulo, no dibujar el saque ni las marcas de tiempos muertos, conservando el tamaño del marcador anterior al final (D2); prueba en `scoreboard-svg.test.ts` de que el último punto no cambia el ancho ni el alto y de que no hay ni saque ni marcas, con el diseño que los muestra
- [x] 1.2 Al terminar el partido, mostrar el resultado de todos los sets y ocultar la puntuación aunque `previousSets` esté desactivada, en el apilado y en el horizontal (D1); pruebas: A gana 3-1 con la opción desactivada y activada dan las mismas cuatro columnas y los mismos sets ganados
- [x] 1.3 Reservar en `scoreboardSlots` y `drawScoreboard` el sitio de esos resultados forzados para que todas las imágenes midan igual (D3); prueba con dos momentos del mismo proyecto, uno en juego y otro terminado, que comprueba el mismo tamaño de imagen y que los bordes junto a los que está colocado no se mueven
- [x] 1.4 Casos límite con prueba: puntuaciones ocultas en el diseño, sets ganados ocultos, cinco sets en el horizontal, amistoso con fin del partido y con empate, proyecto que empieza en el 4.º set con «Solo cuántos ganó cada equipo» (D4), y una corrección que deja el partido sin terminar y devuelve saque, marcas y puntuación
- [x] 1.5 Comprobar que vista previa, reproductor y vídeo comparten el cambio: en la vista previa elegir como momento el punto que gana el partido y ver sets ganados, resultados de todos los sets, sin saque ni marcas y con el letrero «FIN DEL PARTIDO»; generar un vídeo corto y revisarlo en el `.exe`
- [x] 1.6 Documentación: describir el marcador de partido terminado en `docs/documento-funcional.md`, repetir la captura afectada de `docs/capturas/` (cómo, en `docs/desarrollo.md`), y revisar `docs/guia-de-uso.md` y `docs/problemas-frecuentes.md`
- [x] 1.7 `npm test`, `npm run lint` y `npm run build` en `web/`
