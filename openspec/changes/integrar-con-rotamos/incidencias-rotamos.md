# Incidencias para Rotamos (`oianer/voleibol-app`)

Borradores con la plantilla de `docs/WORKFLOW.md` de ese repositorio. No están creadas. Las tres son hijas de una misma épica, «Marcador en directo», y van en orden. El contrato de la API está en [design.md](design.md), D1 y D5.

Decisiones de la usuaria (2026-12-28), para `docs/DECISIONES.md`:

- La integración se activa **por club** y viene desactivada.
- Anotan cualquier familia del equipo y sus entrenadores. Siguen el partido las familias, los deportistas y los entrenadores del equipo.
- Otra persona autorizada puede tomar el relevo, con confirmación.
- Rotamos guarda el resultado y la cronología.
- Con el partido ya finalizado (hay resultado de la federación o puesto a mano), no se ofrece anotarlo, aunque no hayan pasado las 4 horas.

---

## 1. [Feature] Marcador en directo: activarlo por club

**Prioridad:** Media

### Objetivo
Que cada club decida si usa el marcador en directo (`marcador.rotamos.es`). En Ajustes › General, un interruptor **«Marcador en directo»**, desactivado de entrada, que solo cambia quien tiene `gestionarClub`.

- Columna nueva `clubes.marcador_directo` (`boolean NOT NULL DEFAULT false`).
- Variables de entorno `MARCADOR_URL` y `MARCADOR_TOKEN` en cada instalación. Sin ellas, el interruptor sale deshabilitado con «Falta configurar la conexión con el marcador».
- Una sola función decide si está disponible: ajuste activado **y** variables puestas. La usan todas las pantallas y acciones.
- Cliente del marcador en `lib/marcador/`, con tiempo máximo de espera: si no responde, la app sigue funcionando.
- Al desactivarlo desaparecen «Anotar» y «Seguir en directo» y no se hacen más consultas. Los resultados y cronologías guardados se conservan y se siguen viendo. Los enlaces ya abiertos siguen sirviendo en el marcador.

Fuera de alcance: activarlo por equipo o por partido.

### Archivos afectados
- Migración nueva (la aplica la usuaria) y `docs/schema.sql`
- `lib/club.ts`, `lib/marcador/` (nuevo)
- `app/admin/ajustes/general/` (`page.tsx`, `PestanaGeneral.tsx`, `actions.ts`)
- `.env.club.example`, `docs/INSTALACION_CLUB.md`, `docs/DATABASE.md`, `docs/pantallas/ajustes.md`, `docs/CURRENT_STATE.md`

### Impacto
Los clubes que no lo quieren no ven nada nuevo.

### Riesgos
- La credencial no debe llegar al navegador: solo se usa en código de servidor.
- «Exportar configuración» no debe incluir el ajuste: depende de una credencial propia de cada instalación.

### Criterios de aceptación
- [ ] En un club existente y en uno nuevo, el interruptor sale desactivado y no hay ningún cambio en Familia, Deportista ni Entrenador.
- [ ] Un administrador lo activa y lo desactiva con «Guardar cambios»; quien no tiene `gestionarClub` no puede, tampoco llamando a la acción.
- [ ] Sin las variables, está deshabilitado y explica por qué.
- [ ] El fichero de «Exportar configuración» no lleva el ajuste ni la credencial.

### Relación
Primera de la épica. No depende de los cambios del marcador.

---

## 2. [Feature] Marcador en directo: anotar y seguir un partido del equipo

**Prioridad:** Media

### Objetivo
Con el marcador activado en el club, abrir desde un partido la pantalla de anotar con los equipos ya puestos, o seguirlo si alguien lo anota.

| Situación | Familia y entrenador del equipo | Deportista del equipo |
|---|---|---|
| Nadie lo anota | **Anotar** | Nada |
| En juego | **Seguir en directo** y **Anotar yo** | **Seguir en directo** |
| Terminado | El resultado (incidencia 3) | El resultado |

- **Cuándo:** «Anotar» sale desde 60 minutos antes de la hora del partido hasta 4 horas después, **siempre que el partido no esté finalizado**. Una vez empezado, «Seguir en directo» y «Anotar yo» siguen hasta que termina o pasan 24 horas.
- **Cuándo no:** con el partido cancelado o aplazado, con la fecha por confirmar o con rival «DESCANSA».
- **Partido finalizado** (`partidos.estado = 'finalizado'`, por la federación o a mano): «Anotar» y «Anotar yo» desaparecen en ese momento, y la acción los rechaza si la pantalla se había quedado abierta. Si alguien lo estaba anotando, puede acabar, «Seguir en directo» se mantiene hasta que termine y la cronología se guarda igual (incidencia 3).
- **Dónde:** en el detalle del partido (`DetalleProximoPartidoModal`), en la tarjeta «Hoy» de Familia y en `/entrenador/partido/[id]`. No basta con la tarjeta «Próximo partido»: su consulta pide `fecha_hora >= now()`, así que el partido desaparece de ella al empezar.
- **Datos que se envían:** nombre del equipo propio y del rival (local primero), color principal del club para el equipo propio y número de sets de la competición, o 5 si no se conoce. Ningún nombre de persona.
- **Relevo:** «Anotar yo» abre el mismo enlace; la confirmación la pide el marcador, no se repite aquí.
- Los enlaces se abren en una pestaña nueva.

Tabla nueva `marcadores_partido` (`partido_id` único): id del partido en el marcador, clave de edición, código para seguirlo, estado y hora del último cambio. La fila se guarda antes de llamar al marcador, para que dos familias que pulsan a la vez acaben en el mismo partido.

### Archivos afectados
- Migración nueva con RLS (la aplica la usuaria) y `docs/schema.sql`
- `lib/marcador/`, con su Server Action para anotar
- `components/deportista/DetalleProximoPartidoModal.tsx`, `components/familia/HoyFamiliaCard.tsx`, `app/entrenador/partido/[id]/PantallaPartido.tsx`
- `docs/DATABASE.md`, `docs/ARCHITECTURE.md`, `docs/pantallas/deportista-familia.md`, `docs/pantallas/entrenador.md`, `docs/CURRENT_STATE.md`
- `compliance/05-proveedores-subencargados.md`: qué se envía al marcador

### Impacto
Las familias que no están en el pabellón siguen el partido, y quien anota no escribe nada.

### Riesgos
- **La clave de edición permite cambiar el partido.** Solo la lee el servidor y solo se entrega tras comprobar que quien la pide puede anotar ese partido. Nunca va en los datos de una página.
- El marcador puede no responder: se avisa y el resto de la pantalla funciona.
- No hay mockup: la posición y el aspecto de los botones se confirman con la usuaria antes de implementar.

### Criterios de aceptación
- [ ] Con el ajuste del club desactivado no aparece ningún botón, y la acción se rechaza aunque se llame directamente.
- [ ] Una familia del equipo pulsa «Anotar» dentro del plazo y llega al marcador con los dos equipos puestos, el local primero.
- [ ] La familia de una deportista de otro equipo convocada a ese partido también puede.
- [ ] La familia de una deportista fuera de convocatoria también puede.
- [ ] Una familia de otro equipo no ve los botones y la acción la rechaza.
- [ ] Una deportista ve «Seguir en directo» pero no «Anotar», y la página no contiene la clave de edición.
- [ ] Dos familias que pulsan «Anotar» a la vez acaban en el mismo partido.
- [ ] Con el partido ya empezado, los botones siguen en «Hoy» y en el detalle.
- [ ] A las 2 horas del partido, sin resultado, sale «Anotar»; si llega el de la federación o se pone a mano, deja de salir.
- [ ] Con la pantalla abierta desde antes de finalizar el partido, pulsar «Anotar» no crea nada y explica que ya hay resultado.
- [ ] Si el resultado llega mientras alguien anota, esa persona puede terminar y su cronología se guarda.
- [ ] Fuera de plazo, cancelado, aplazado, por confirmar o «DESCANSA»: sin botones.
- [ ] Si el marcador no responde, se explica y se puede reintentar.

### Relación
Depende de la 1 y de los grupos 1 y 2 del cambio `integrar-con-rotamos` del marcador.

---

## 3. [Feature] Marcador en directo: guardar el resultado y la cronología

**Prioridad:** Media

### Objetivo
Al terminar un partido anotado, conservar en Rotamos los sets, los puntos de cada set y la cronología, que el marcador borra a los 30 días.

- **Cuándo se recoge:** al abrir una pantalla del equipo con ese partido, como mucho cada 30 segundos, y desde la tarea de `/api/actualizar-partidos-jugados`. Como esa tarea solo corre los fines de semana, una tarea diaria recoge lo pendiente.
- **Dónde se guarda:** en `marcadores_partido`, no en `partidos.sets_*`. **El resultado oficial es el de la federación** y esta incidencia no lo toca, ni tampoco el estado del partido o los avisos de partidos sin resultado.
- **Qué se ve:** si el partido no tiene resultado, el del marcador con la etiqueta «Provisional». Cuando llega el oficial, o uno puesto a mano, se muestra ese.
- **Cronología:** «Ver cronología» en el detalle del partido jugado, con los puntos de cada set, los tiempos muertos y las horas, reutilizando la presentación del acta de liga (`SetDelActa`). La ven familias, deportistas y entrenadores del equipo, y administración. Sigue disponible con el resultado oficial.
- **Anotado desde la mitad:** si se empezó con el partido ya comenzado, la cronología dice desde qué set y tanteo, y un set anterior del que no se saben los puntos sale sin ellos.
- **Si no coinciden**, el oficial no cambia y la cronología indica que se anotó con otro resultado.
- **Partidos sin federación:** en «Gestionar partido», el bloque «Resultado» propone el del marcador; se guarda solo si alguien con permiso lo confirma.
- **Sin terminar:** a las 24 horas de la hora del partido se guarda la cronología que haya, sin resultado.
- Al terminar de recogerlo se borra la clave de edición.

Fuera de alcance: web pública, clasificación, dorsales y estadísticas de la temporada.

### Archivos afectados
- Migración nueva (la aplica la usuaria) y `docs/schema.sql`
- `lib/marcador/`, `app/api/actualizar-partidos-jugados/route.ts` y la tarea diaria
- `components/deportista/DetallePartidoJugadoModal.tsx`, «Gestionar partido» y las listas de resultados
- `compliance/09-politica-conservacion.md`: la cronología se conserva como histórico deportivo, sin datos personales
- `docs/DATABASE.md`, `docs/pantallas/partidos.md`, `docs/CURRENT_STATE.md`

### Impacto
Resultado visible al acabar, sin esperar a la federación, y base para las estadísticas de la temporada.

### Riesgos
- Que un resultado provisional se confunda con el oficial: siempre lleva su etiqueta y no entra en la clasificación.
- Local y visitante: el marcador guarda local y visitante, y `partidos` guarda a favor y en contra. Hay que probar los dos casos.

### Criterios de aceptación
- [ ] Al terminar un partido, el resultado sale como «Provisional» sin que nadie lo escriba.
- [ ] En casa y fuera, los sets a favor y en contra son correctos.
- [ ] Cuando llega el resultado de la federación, sustituye al provisional y la cronología se conserva.
- [ ] La clasificación y los avisos de partidos sin resultado se comportan igual que antes.
- [ ] Si nadie abre la app, el resultado se guarda igualmente antes de 30 días.
- [ ] Un partido anotado desde el set 2, sin los puntos del primero, muestra bien los sets ganados y no inventa puntos.
- [ ] Un partido que se deja a medias guarda su cronología y no muestra resultado.
- [ ] Al desactivar el ajuste del club, lo guardado se sigue viendo.

### Relación
Depende de la 2.
