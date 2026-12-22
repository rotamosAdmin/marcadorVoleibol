# Tasks

Un solo grupo, una incidencia y un PR. El PR actualiza en el mismo cambio `docs/documento-funcional.md`, la captura afectada y, si les afecta, `docs/guia-de-uso.md` y `docs/problemas-frecuentes.md`. El `.exe` no se regenera hasta que se pida.

## 1. Separador «-» entre los sets ganados

- [x] 1.1 En horizontal y con `matchEnd` no nulo, dibujar un «-» centrado entre las celdas de sets ganados de A y de B, con el tamaño de los sets ganados y `LOSER_OPACITY` (D1); prueba en `scoreboard-svg.test.ts`: A gana 3-1 y el SVG tiene el «-» entre el 3 y el 1, y no lo tiene en juego ni en el apilado
- [x] 1.2 Reservar el sitio mínimo del guion en el ancho de la fila solo al terminar (D2) y centrarlo cuando la franja sobra (D3); pruebas: con sobrante y sin él, el guion queda en el centro del hueco y no solapa las cifras
- [x] 1.3 Comprobar que nada se mueve: con dos momentos del mismo proyecto (último punto y el anterior), misma imagen de tamaño y mismos nombres, escudos y sets ganados en su sitio; el borde junto al que está colocado no cambia
- [x] 1.4 Casos límite con prueba: amistoso empatado 1 - 1, nombres y escudos ocultos, cinco sets, corrección que deja el partido sin terminar (el guion desaparece y vuelve la puntuación)
- [x] 1.5 Comprobar en la vista previa del estudio, con el diseño horizontal y como momento el punto que gana el partido, que se lee «3 - 1» sin hueco; revisar un vídeo corto en el `.exe`
- [x] 1.6 Documentación: describir el separador en `docs/documento-funcional.md`, repetir la captura afectada de `docs/capturas/` (cómo, en `docs/desarrollo.md`) y revisar `docs/guia-de-uso.md` y `docs/problemas-frecuentes.md`
- [x] 1.7 `npm test`, `npm run lint` y `npm run build` en `web/`
