# Plantilla del informe de un área

Copiar este fichero a `docs/auditoria/<NN>-<área>.md` (nombres en `design.md`, D6) y rellenarlo. Borrar los comentarios `<!-- -->` y las instrucciones en cursiva.

Reglas que se aplican a todos los informes:

- **Solo lectura.** El PR de un área solo toca `docs/auditoria/` (el del informe general, también `openspec/changes/`). Si `git status` muestra otra carpeta, algo va mal.
- **Evidencia.** Cada hallazgo cita `ruta:línea`, o la orden y su salida. Sin evidencia no hay hallazgo.
- **Sin suposiciones.** Lo que no se haya podido confirmar se marca «por confirmar», con lo que falta para confirmarlo, y no genera incidencia hasta confirmarse.
- **Sin secretos.** Si un hallazgo trata de un secreto o un token, se indica dónde está y de qué tipo es, pero nunca se copia su valor.
- **Críticos.** Un hallazgo Crítico confirmado abre su incidencia (`bug`) en la misma conversación y se avisa a la persona usuaria sin esperar al informe general.
- **Ruido de herramientas.** Se confirma leyendo el código; el ruido se resume, no se lista.
- **Herramientas.** Se ejecutan en local, sin dejarlas instaladas en el proyecto y sin enviar código ni informes a servicios externos (D2, D8). Si una herramienta no funciona o no aporta, se dice y se sigue sin ella.

---

## Formato del informe

````markdown
# <Área> (`AUD-<ÁREA>`)

- **Fecha:** AAAA-MM-DD
- **Commit de `main` auditado:** `<hash corto>`
- **Alcance:** ficheros y carpetas revisados (los del área en `00-inventario.md`) y lo que se dejó fuera, con el motivo.
- **Herramientas y órdenes:** una línea por herramienta, con su versión exacta y la orden completa (`npx --yes <herramienta>@<versión> …`).

## Resumen

| Severidad | Hallazgos |
|---|---:|
| Crítica | 0 |
| Alta | 0 |
| Media | 0 |
| Baja | 0 |
| Informativa | 0 |

<!-- Dos o tres frases: qué es lo más importante y qué decisión toca tomar. -->

## Hallazgos

<!-- Ordenados por severidad (Crítica primero) y, dentro de ella, por identificador. -->

### AUD-<ÁREA>-001 · <título breve>

- **Severidad:** Crítica | Alta | Media | Baja | Informativa
- **Categoría:** arquitectura | duplicidad | complejidad | tipos | errores | código muerto | textos | seguridad | dependencias | pruebas | CI | rendimiento | accesibilidad | contrato | documentación
- **Esfuerzo:** S | M | L
- **Decisión propuesta:** corregir | aceptar el riesgo | descartar
- **Estado:** confirmado | por confirmar (qué falta para confirmarlo)
- **Evidencia:** `ruta:línea`, `ruta:línea` … o la orden y su salida.
- **Impacto:** qué pasa y a quién; para seguridad, quién puede aprovecharlo (cualquiera en internet, quien recibe un enlace, quien abre un fichero importado, solo quien ya tiene el equipo) y qué consigue.
- **Recomendación:** qué cambiar, sin hacerlo.
- **Relacionado:** otros identificadores `AUD-…` que tratan lo mismo (el informe general los fusiona).

## Capas y proveedores

<!-- Solo en las áreas 2, 3 y 5 (D4). Tabla por proveedor: -->

| Proveedor | Dónde se usa | Interfaz propia | Adaptador | Fugas fuera del adaptador | Simulacro «cambiarlo» | Esfuerzo |
|---|---|---|---|---|---|---|

## Revisado sin hallazgos

<!-- Cada punto de la lista de comprobación del área (D4) que se revisó y está bien, con una línea de qué se miró. Un área sin hallazgos lo dice aquí y se da por terminada. -->
````

---

## Escala de severidad

| Severidad | Criterio | Qué se hace |
|---|---|---|
| **Crítica** | Cualquiera en internet puede leer o alterar datos ajenos, ejecutar código o dejar el servicio sin funcionar; o se pierden datos de forma silenciosa | Incidencia en cuanto se confirma, aviso inmediato |
| **Alta** | Explotable con un enlace o un fichero preparado; dominio o casos de uso acoplados a un proveedor (cambiarlo es esfuerzo L); error que da resultados incorrectos (marcador, vídeo) en casos reales; deuda que bloquea cambios previstos | Se corrige |
| **Media** | Riesgo limitado o con condiciones; duplicidad o complejidad que ya está causando errores o retrasos; huecos de pruebas en partes críticas | Se corrige o se acepta con motivo |
| **Baja** | Calidad, estilo, nombres, pequeñas duplicidades sin efecto | Opcional; agrupar si se corrige |
| **Informativa** | Observación o buena práctica ya cumplida | Solo informe |

Ejemplos:

- Cualquiera puede alterar un marcador en directo ajeno sin su código de control → **Crítica**.
- Un módulo podría leerse mejor, sin error ni riesgo → **Baja** o **Informativa**.
- Una abstracción con una sola implementación que no aísla a ningún proveedor ni ayuda a probar → **Baja** (complejidad innecesaria).

## Esfuerzo

| Esfuerzo | Significado |
|---|---|
| **S** | Un cambio pequeño y local; cabe en un PR corto |
| **M** | Varios ficheros de un mismo módulo; un PR |
| **L** | Cruza módulos o capas; hay que partirlo en varios PR |

## Prefijos de los identificadores

| Área | Informe | Prefijo |
|---|---|---|
| 2 | `02-estudio.md` | `AUD-WEB` |
| 3 | `03-api.md` | `AUD-API` |
| 4 | `04-seguridad-estudio.md` | `AUD-SEC-WEB` |
| 5 | `05-renderer.md` | `AUD-REN` |
| 6 | `06-seguridad-renderer.md` | `AUD-SEC-REN` |
| 7 | `07-contrato-y-coherencia.md` | `AUD-CON` |
| 8 | `08-pruebas-y-ci.md` | `AUD-QA` |
| 9 | `09-rendimiento-y-accesibilidad.md` | `AUD-PRF` |

La numeración es `NNN` con tres cifras, empieza en `001` en cada área y no se reutiliza aunque el hallazgo se descarte.
