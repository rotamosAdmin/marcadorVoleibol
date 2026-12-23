# Tasks

Un grupo, una incidencia y un PR.

## 1. Barreras del `renderer`

Incidencia: #364. Hallazgos: `AUD-SEC-REN-001`, `AUD-SEC-REN-002`, `AUD-SEC-REN-003`, `AUD-SEC-WEB-001` (lado del `.exe`).

- [ ] 1.1 Navegación limitada a la dirección del programa (D1); prueba con una ventana falsa
- [ ] 1.2 Política de contenido y `nosniff` en `local_server.py` (D2); prueba de las cabeceras
- [ ] 1.3 Profundidad máxima en `check_svg` (D3); pruebas con 16 y 60 niveles
- [ ] 1.4 `unblock` solo con los ficheros del programa (D4); prueba: un fichero ajeno conserva su marca
- [ ] 1.5 En el `.exe`: recorrer las pantallas sin violaciones en la consola y comprobar que una navegación externa se cancela
- [ ] 1.6 `ruff check` y `pytest` en `renderer/`
